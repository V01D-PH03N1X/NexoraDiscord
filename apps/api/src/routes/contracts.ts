import { createHash } from 'node:crypto';
import { currentLocale, t } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { confirmByToken, contractName, declarationText, processDeclaration } from '../lib/contracts.js';
import { ApiError, badRequest, notFound, parse } from '../lib/errors.js';
import { requireSession } from '../lib/session.js';

const MAILS_PER_DAY = 5;
/** Eingaben landen in einer E-Mail an eine frei wählbare Adresse: keine Links, sonst wäre das ein Spam-Weg. */
const plain = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => !/:\/\/|www\./i.test(v), 'Bitte gib hier keine Links ein');

const PLANS = {
  'premium-month': ['PREMIUM', 'month'],
  'premium-year': ['PREMIUM', 'year'],
  'plus-month': ['PREMIUM_PLUS', 'month'],
  'plus-year': ['PREMIUM_PLUS', 'year'],
} as const;

const inputSchema = z.object({
  name: plain(100).pipe(z.string().min(1)),
  email: z.email().max(200),
  /** Angemeldet: eigenes Abo. Sonst Discord-Konto und Paket. */
  subscriptionId: z.string().max(50).optional(),
  discord: plain(100).optional(),
  plan: z.enum(Object.keys(PLANS) as [keyof typeof PLANS]).optional(),
  extraordinary: z.boolean().default(false),
  reason: plain(1000).optional(),
  wishedEnd: z.iso.date().optional(),
});

/** Kündigung (§ 312k BGB) und Widerruf (§ 356a BGB). Bewusst ohne Anmeldung nutzbar. */
export async function contractRoutes(app: FastifyInstance) {
  const { prisma, redis, stripe, mailer } = app.deps;

  /** Eigene Verträge zum Vorausfüllen. */
  app.get('/', async (req) => {
    const s = requireSession(req);
    const [user, subs] = await Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: s.userId } }),
      prisma.subscription.findMany({
        where: { userId: s.userId, provider: 'stripe', stripeSubscriptionId: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);
    const customer =
      stripe && user.stripeCustomerId
        ? await stripe.customers.retrieve(user.stripeCustomerId).catch(() => null)
        : null;
    return {
      name: customer && !customer.deleted ? (customer.name ?? '') : '',
      email: customer && !customer.deleted ? (customer.email ?? '') : '',
      contracts: subs.map((sub) => ({
        id: sub.id,
        label: contractName(sub.tier, sub.interval),
        since: sub.createdAt,
        active: ['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(sub.status),
      })),
    };
  });

  for (const kind of ['CANCEL', 'WITHDRAW'] as const)
    app.post(
      kind === 'CANCEL' ? '/cancel' : '/withdraw',
      { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } },
      async (req, reply) => {
        const body = parse(inputSchema, req.body);
        if (kind === 'CANCEL' && body.extraordinary && !body.reason)
          throw badRequest(t('Bitte nenne den Grund für die außerordentliche Kündigung'));
        const sub =
          body.subscriptionId && req.session
            ? await prisma.subscription.findFirst({
                where: { id: body.subscriptionId, userId: req.session.userId, provider: 'stripe' },
              })
            : null;
        if (body.subscriptionId && !sub?.stripeSubscriptionId) throw notFound(t('Abonnement'));
        if (!sub && (!body.plan || !body.discord))
          throw badRequest(t('Bitte gib dein Discord-Konto und das Paket an'));
        if (!sub) {
          // Begrenzt E-Mails an fremde Adressen, unabhängig von der IP-Adresse
          const key = `nexora:contract-mail:${createHash('sha256').update(body.email.toLowerCase()).digest('hex')}`;
          const count = await redis.incr(key);
          if (count === 1) await redis.expire(key, 86_400);
          if (count > MAILS_PER_DAY)
            throw new ApiError(
              429,
              'RATE_LIMITED',
              t('Für diese E-Mail-Adresse gab es heute schon mehrere Erklärungen. Bitte schreib uns direkt.'),
            );
        }
        const [tier, interval] = sub ? [sub.tier, sub.interval] : PLANS[body.plan!];
        const cancel = kind === 'CANCEL';
        // Erst speichern, dann ausführen: Ein Ausfall von Stripe oder Resend darf nichts verlieren
        const row = await prisma.contractDeclaration.create({
          data: {
            kind,
            name: body.name,
            email: body.email,
            contract: contractName(tier, interval),
            discord: sub ? null : body.discord,
            extraordinary: cancel && body.extraordinary,
            reason: cancel && body.extraordinary ? body.reason : null,
            wishedEnd: cancel && body.wishedEnd ? new Date(`${body.wishedEnd}T00:00:00Z`) : null,
            locale: currentLocale(),
            userId: sub ? req.session!.userId : null,
            stripeSubscriptionId: sub?.stripeSubscriptionId ?? null,
            verified: Boolean(sub),
          },
        });
        const base = { receivedAt: row.createdAt, receipt: declarationText(row), mail: Boolean(mailer) };
        if (!sub) {
          // Nicht abwarten: Weder Antwort noch Dauer verraten, ob es den Vertrag gibt
          void processDeclaration(app, row.id).catch((err) => app.log.error({ err }, 'Vertragserklärung'));
          return reply.status(201).send(base);
        }
        await processDeclaration(app, row.id);
        const done = await prisma.contractDeclaration.findUniqueOrThrow({ where: { id: row.id } });
        return reply.status(201).send({
          ...base,
          mail: Boolean(done.receiptSentAt),
          status: done.status,
          endsAt: done.endsAt,
          refundCents: done.refundCents,
        });
      },
    );

  /** Bestätigungslink aus der E-Mail (Widerruf ohne Anmeldung). */
  app.post('/confirm', { config: { rateLimit: { max: 30, timeWindow: '1 hour' } } }, async (req) => {
    const { token } = parse(z.object({ token: z.string().max(200) }), req.body);
    const row = await confirmByToken(app, token);
    if (!row) throw badRequest(t('Dieser Link ist ungültig'));
    return { status: row.status, refundCents: row.refundCents };
  });
}
