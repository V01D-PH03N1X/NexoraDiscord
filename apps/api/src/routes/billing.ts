import { GUILD_SLOTS } from '@nexora/database';
import { t, PLAN_DISPLAY, PLAN_TIERS, type PlanTier } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { ApiError, notFound, parse } from '../lib/errors.js';
import { invalidateEntitlements } from '../lib/guild-cache.js';
import { requireSession } from '../lib/session.js';
import { assertGuildAccess } from '../lib/users.js';

const ACTIVE = ['ACTIVE', 'TRIALING', 'PAST_DUE'] as const;

function priceFor(app: FastifyInstance, tier: PlanTier, interval: 'month' | 'year'): string | undefined {
  const e = app.deps.env;
  if (tier === 'PREMIUM')
    return interval === 'month' ? e.STRIPE_PRICE_PREMIUM_MONTHLY : e.STRIPE_PRICE_PREMIUM_YEARLY;
  if (tier === 'PREMIUM_PLUS')
    return interval === 'month' ? e.STRIPE_PRICE_PLUS_MONTHLY : e.STRIPE_PRICE_PLUS_YEARLY;
  return undefined;
}

function tierForPrice(app: FastifyInstance, priceId: string | undefined): PlanTier | null {
  const e = app.deps.env;
  if (!priceId) return null;
  if ([e.STRIPE_PRICE_PREMIUM_MONTHLY, e.STRIPE_PRICE_PREMIUM_YEARLY].includes(priceId)) return 'PREMIUM';
  if ([e.STRIPE_PRICE_PLUS_MONTHLY, e.STRIPE_PRICE_PLUS_YEARLY].includes(priceId)) return 'PREMIUM_PLUS';
  return null;
}

function mapStatus(s: Stripe.Subscription.Status) {
  switch (s) {
    case 'active':
      return 'ACTIVE' as const;
    case 'trialing':
      return 'TRIALING' as const;
    case 'past_due':
    case 'unpaid':
      return 'PAST_DUE' as const;
    case 'canceled':
    case 'incomplete_expired':
      return 'CANCELED' as const;
    default:
      return 'EXPIRED' as const;
  }
}

export async function billingRoutes(app: FastifyInstance) {
  const { prisma, stripe, env } = app.deps;
  const dashboard = env.PUBLIC_DASHBOARD_URL.replace(/\/$/, '');

  app.get('/', async (req) => {
    const s = requireSession(req);
    const [subscriptions, invoices] = await Promise.all([
      prisma.subscription.findMany({
        where: { userId: s.userId },
        include: { guilds: { include: { guild: { select: { name: true, icon: true } } } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoice.findMany({ where: { userId: s.userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    ]);
    return {
      stripeEnabled: Boolean(stripe),
      plans: PLAN_TIERS.map((entry) => ({
        tier: entry,
        ...PLAN_DISPLAY[entry],
        guildSlots: GUILD_SLOTS[entry],
      })),
      subscriptions: subscriptions.map((sub) => ({
        ...sub,
        guildSlots: GUILD_SLOTS[sub.tier],
        usedSlots: sub.guilds.length,
      })),
      invoices,
    };
  });

  app.post('/checkout', async (req) => {
    const s = requireSession(req);
    if (!stripe)
      throw new ApiError(501, 'BILLING_DISABLED', t('Zahlungen sind auf dieser Instanz nicht aktiviert'));
    const body = parse(
      z.object({ tier: z.enum(['PREMIUM', 'PREMIUM_PLUS']), interval: z.enum(['month', 'year']) }),
      req.body,
    );
    const price = priceFor(app, body.tier, body.interval);
    if (!price)
      throw new ApiError(501, 'BILLING_DISABLED', t('Für diesen Tarif ist kein Preis konfiguriert'));
    const user = await prisma.user.findUniqueOrThrow({ where: { id: s.userId } });
    let customer = user.stripeCustomerId;
    if (!customer) {
      customer = (
        await stripe.customers.create({
          metadata: { userId: user.id },
          name: user.globalName ?? user.username,
        })
      ).id;
      await prisma.user.update({ where: { id: user.id }, data: { stripeCustomerId: customer } });
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      line_items: [{ price, quantity: 1 }],
      success_url: `${dashboard}/account/billing?success=1`,
      cancel_url: `${dashboard}/account/billing?canceled=1`,
      subscription_data: { metadata: { userId: user.id, tier: body.tier } },
      allow_promotion_codes: true,
    });
    return { url: session.url };
  });

  app.post('/portal', async (req) => {
    const s = requireSession(req);
    if (!stripe) throw new ApiError(501, 'BILLING_DISABLED', t('Zahlungen sind nicht aktiviert'));
    const user = await prisma.user.findUniqueOrThrow({ where: { id: s.userId } });
    if (!user.stripeCustomerId) throw new ApiError(400, 'NO_CUSTOMER', t('Kein Zahlungskonto vorhanden'));
    const portal = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${dashboard}/account/billing`,
    });
    return { url: portal.url };
  });

  /** Premium eines Abonnements einem Server zuweisen (begrenzt durch Server-Slots). */
  app.post('/assign', async (req) => {
    const s = requireSession(req);
    const body = parse(
      z.object({ subscriptionId: z.string().min(1), guildId: z.string().regex(/^\d{17,20}$/) }),
      req.body,
    );
    await assertGuildAccess(app, s.userId, body.guildId);
    const sub = await prisma.subscription.findFirst({
      where: { id: body.subscriptionId, userId: s.userId, status: { in: [...ACTIVE] } },
      include: { guilds: true },
    });
    if (!sub) throw notFound(t('Aktives Abonnement'));
    if (sub.guilds.length >= GUILD_SLOTS[sub.tier])
      throw new ApiError(409, 'NO_SLOTS', t('Alle Server-Slots dieses Abonnements sind belegt'));
    const guild = await prisma.guild.findUnique({ where: { id: body.guildId } });
    if (!guild) throw new ApiError(409, 'BOT_NOT_IN_GUILD', t('Der Bot ist nicht auf diesem Server'));
    const existing = await prisma.guildPremium.findUnique({ where: { guildId: body.guildId } });
    if (
      existing &&
      existing.subscriptionId !== sub.id &&
      (!existing.expiresAt || existing.expiresAt > new Date())
    ) {
      throw new ApiError(409, 'ALREADY_PREMIUM', t('Dieser Server hat bereits Premium'));
    }
    await prisma.guildPremium.upsert({
      where: { guildId: body.guildId },
      create: {
        guildId: body.guildId,
        tier: sub.tier,
        subscriptionId: sub.id,
        expiresAt: sub.currentPeriodEnd,
      },
      update: { tier: sub.tier, subscriptionId: sub.id, expiresAt: sub.currentPeriodEnd, grantedById: null },
    });
    await invalidateEntitlements(app, body.guildId);
    await audit(app, { guildId: body.guildId, actorId: s.userId, action: 'premium.assign', target: sub.id });
    return { ok: true };
  });

  app.delete('/assign/:guildId', async (req, reply) => {
    const s = requireSession(req);
    const { guildId } = req.params as { guildId: string };
    const gp = await prisma.guildPremium.findUnique({ where: { guildId }, include: { subscription: true } });
    if (!gp?.subscription || gp.subscription.userId !== s.userId) throw notFound(t('Zuweisung'));
    await prisma.guildPremium.delete({ where: { guildId } });
    await invalidateEntitlements(app, guildId);
    await audit(app, { guildId, actorId: s.userId, action: 'premium.unassign' });
    return reply.status(204).send();
  });

  /** Stripe-Webhook: Signaturprüfung mit Rohdaten, idempotente Verarbeitung. */
  await app.register(async (hook) => {
    hook.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_req, body, done) =>
      done(null, body),
    );
    hook.post('/webhook', { config: { rateLimit: false } }, async (req, reply) => {
      if (!stripe || !env.STRIPE_WEBHOOK_SECRET) return reply.status(501).send();
      const sig = req.headers['stripe-signature'];
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body as Buffer, String(sig), env.STRIPE_WEBHOOK_SECRET);
      } catch {
        return reply.status(400).send({ error: 'INVALID_SIGNATURE' });
      }
      await handleStripeEvent(app, event);
      return { received: true };
    });
  });
}

async function syncSubscription(app: FastifyInstance, sub: Stripe.Subscription): Promise<void> {
  const { prisma } = app.deps;
  const userId = sub.metadata.userId;
  if (!userId) return;
  const item = sub.items.data[0];
  const tier = tierForPrice(app, item?.price.id) ?? (sub.metadata.tier as PlanTier | undefined) ?? 'PREMIUM';
  const periodEnd = item?.current_period_end ? new Date(item.current_period_end * 1000) : null;
  const status = mapStatus(sub.status);
  const row = await prisma.subscription.upsert({
    where: { stripeSubscriptionId: sub.id },
    create: {
      userId,
      tier,
      status,
      provider: 'stripe',
      interval: item?.price.recurring?.interval ?? null,
      stripeSubscriptionId: sub.id,
      currentPeriodEnd: periodEnd,
      cancelAtPeriodEnd: sub.cancel_at_period_end,
    },
    update: { tier, status, currentPeriodEnd: periodEnd, cancelAtPeriodEnd: sub.cancel_at_period_end },
  });
  // Zugewiesene Server aktualisieren (Stufe/Ablauf) bzw. bei Ende freigeben.
  const guilds = await prisma.guildPremium.findMany({ where: { subscriptionId: row.id } });
  if (status === 'CANCELED' || status === 'EXPIRED') {
    await prisma.guildPremium.deleteMany({ where: { subscriptionId: row.id } });
  } else {
    await prisma.guildPremium.updateMany({
      where: { subscriptionId: row.id },
      data: { tier, expiresAt: periodEnd },
    });
  }
  for (const g of guilds) await invalidateEntitlements(app, g.guildId);
}

export async function handleStripeEvent(app: FastifyInstance, event: Stripe.Event): Promise<void> {
  const { prisma, stripe } = app.deps;
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      if (session.subscription && stripe) {
        const sub = await stripe.subscriptions.retrieve(String(session.subscription));
        await syncSubscription(app, sub);
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(app, event.data.object);
      break;
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.finalized': {
      const inv = event.data.object;
      const customer = typeof inv.customer === 'string' ? inv.customer : inv.customer?.id;
      const user = customer ? await prisma.user.findUnique({ where: { stripeCustomerId: customer } }) : null;
      if (!user || !inv.id) break;
      await prisma.invoice.upsert({
        where: { stripeInvoiceId: inv.id },
        create: {
          userId: user.id,
          stripeInvoiceId: inv.id,
          amountCents: inv.amount_due,
          currency: inv.currency,
          status: inv.status ?? 'open',
          hostedUrl: inv.hosted_invoice_url ?? null,
          pdfUrl: inv.invoice_pdf ?? null,
        },
        update: {
          status: inv.status ?? 'open',
          hostedUrl: inv.hosted_invoice_url ?? null,
          pdfUrl: inv.invoice_pdf ?? null,
        },
      });
      break;
    }
    default:
      break;
  }
}
