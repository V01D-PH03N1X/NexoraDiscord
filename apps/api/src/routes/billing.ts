import { GUILD_SLOTS } from '@nexora/database';
import { currentLocale, t, PLAN_DISPLAY, PLAN_TIERS, type PlanTier } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { handlePortalChange, sendContractConfirmation, settleSubscription } from '../lib/contracts.js';
import { ApiError, notFound, parse } from '../lib/errors.js';
import { subscriptionTier } from '../lib/plans.js';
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
      z.object({
        tier: z.enum(['PREMIUM', 'PREMIUM_PLUS']),
        interval: z.enum(['month', 'year']),
        startConsent: z.boolean().default(false),
      }),
      req.body,
    );
    if (!body.startConsent)
      throw new ApiError(
        400,
        'CONSENT_REQUIRED',
        t('Bitte bestätige zuerst den sofortigen Beginn von Premium'),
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
      metadata: { locale: currentLocale() },
      subscription_data: {
        metadata: {
          userId: user.id,
          tier: body.tier,
          locale: currentLocale(),
          // Nachweis am Vertrag selbst: Ohne ihn wird bei einem Widerruf alles erstattet
          startConsentAt: new Date().toISOString(),
        },
      },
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
    await prisma.$transaction(async (tx) => {
      // Zeile des Abos sperren: Gleichzeitige Zuweisungen und Tarifwechsel laufen nacheinander,
      // sonst könnten parallele Anfragen dieselben freien Slots mehrfach belegen.
      await tx.$queryRaw`SELECT "id" FROM "Subscription" WHERE "id" = ${body.subscriptionId} AND "userId" = ${s.userId} FOR UPDATE`;
      const sub = await tx.subscription.findFirst({
        where: { id: body.subscriptionId, userId: s.userId, status: { in: [...ACTIVE] } },
        include: { guilds: true },
      });
      if (!sub) throw notFound(t('Aktives Abonnement'));
      if (sub.guilds.length >= GUILD_SLOTS[sub.tier])
        throw new ApiError(409, 'NO_SLOTS', t('Alle Server-Slots dieses Abonnements sind belegt'));
      const guild = await tx.guild.findUnique({ where: { id: body.guildId } });
      if (!guild) throw new ApiError(409, 'BOT_NOT_IN_GUILD', t('Der Bot ist nicht auf diesem Server'));
      const existing = await tx.guildPremium.findUnique({ where: { guildId: body.guildId } });
      if (
        existing &&
        existing.subscriptionId !== sub.id &&
        (!existing.expiresAt || existing.expiresAt > new Date())
      ) {
        throw new ApiError(409, 'ALREADY_PREMIUM', t('Dieser Server hat bereits Premium'));
      }
      await tx.guildPremium.upsert({
        where: { guildId: body.guildId },
        create: {
          guildId: body.guildId,
          tier: sub.tier,
          subscriptionId: sub.id,
          expiresAt: sub.currentPeriodEnd,
        },
        update: {
          tier: sub.tier,
          subscriptionId: sub.id,
          expiresAt: sub.currentPeriodEnd,
          grantedById: null,
        },
      });
    });
    await invalidateEntitlements(app, body.guildId);
    await audit(app, {
      guildId: body.guildId,
      actorId: s.userId,
      action: 'premium.assign',
      target: body.subscriptionId,
    });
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

/**
 * Endet das Abo mit der laufenden Periode? Im flexiblen Abrechnungsmodus setzt Stripe bei einer Kündigung
 * nur `cancel_at`; `cancel_at_period_end` bleibt false. Ein späteres Enddatum zählt nicht, weil bis dahin
 * noch einmal abgebucht wird.
 */
function endsWithPeriod(sub: Stripe.Subscription): boolean {
  if (sub.cancel_at_period_end) return true;
  const periodEnd = sub.items.data[0]?.current_period_end;
  return sub.cancel_at !== null && periodEnd !== undefined && sub.cancel_at <= periodEnd;
}

async function syncSubscription(app: FastifyInstance, sub: Stripe.Subscription): Promise<void> {
  const { prisma } = app.deps;
  const userId = sub.metadata.userId;
  // Nach dem Löschen des Kontos gibt es nichts mehr zu aktualisieren
  if (!userId || !(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) return;
  const item = sub.items.data[0];
  const tier = subscriptionTier(app, sub);
  const paidUntil = item?.current_period_end ?? null;
  const cancelUnix = sub.cancel_at ?? (sub.cancel_at_period_end ? paidUntil : null);
  const cancelAt = cancelUnix === null ? null : new Date(cancelUnix * 1000);
  // Endet das Abo vor der bezahlten Periode, gilt Premium nur bis dahin (der Rest wird erstattet)
  const periodEnd = paidUntil === null ? null : new Date(Math.min(paidUntil, cancelUnix ?? paidUntil) * 1000);
  const status = mapStatus(sub.status);
  const cancelAtPeriodEnd = endsWithPeriod(sub);
  // Das Upsert sperrt die Zeile des Abos bis zum Ende der Transaktion (siehe /assign).
  const { row, guilds, excess } = await prisma.$transaction(async (tx) => {
    const row = await tx.subscription.upsert({
      where: { stripeSubscriptionId: sub.id },
      create: {
        userId,
        tier,
        status,
        provider: 'stripe',
        interval: item?.price.recurring?.interval ?? null,
        stripeSubscriptionId: sub.id,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd,
        cancelAt,
      },
      update: { tier, status, currentPeriodEnd: periodEnd, cancelAtPeriodEnd, cancelAt },
    });
    const guilds = await tx.guildPremium.findMany({
      where: { subscriptionId: row.id },
      orderBy: [{ createdAt: 'asc' }, { guildId: 'asc' }],
    });
    // Zugewiesene Server bei Ende freigeben, sonst Stufe und Ablauf aktualisieren.
    if (status === 'CANCELED' || status === 'EXPIRED') {
      await tx.guildPremium.deleteMany({ where: { subscriptionId: row.id } });
      return { row, guilds, excess: [] };
    }
    // Kleinerer Tarif: Nur so viele Server behalten Premium, wie Slots bezahlt sind (zuerst zugewiesene zuerst).
    const excess = guilds.slice(GUILD_SLOTS[tier]).map((g) => g.guildId);
    if (excess.length > 0)
      await tx.guildPremium.deleteMany({ where: { subscriptionId: row.id, guildId: { in: excess } } });
    await tx.guildPremium.updateMany({
      where: { subscriptionId: row.id },
      data: { tier, expiresAt: periodEnd },
    });
    return { row, guilds, excess };
  });
  for (const guildId of excess)
    await audit(app, {
      guildId,
      actorId: userId,
      action: 'premium.unassign',
      target: row.id,
      metadata: { reason: 'plan_change', tier },
    });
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
        // Rechnungsadresse merken: Damit lässt sich ein Widerruf ohne Anmeldung zuordnen
        const email = session.customer_details?.email;
        if (email && typeof session.customer === 'string') {
          const customer = await stripe.customers.retrieve(session.customer);
          if (!customer.deleted && !customer.email) await stripe.customers.update(customer.id, { email });
        }
        await sendContractConfirmation(app, session, sub, subscriptionTier(app, sub));
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      // Stripe garantiert keine Reihenfolge: aktuellen Stand abrufen, damit ein verspätetes Event
      // keinen alten (größeren) Tarif wiederherstellt.
      const sub = stripe ? await stripe.subscriptions.retrieve(event.data.object.id) : event.data.object;
      await syncSubscription(app, sub);
      if (event.type === 'customer.subscription.updated') await handlePortalChange(app, event, sub);
      if (sub.status === 'canceled') await settleSubscription(app, sub.id);
      break;
    }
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
