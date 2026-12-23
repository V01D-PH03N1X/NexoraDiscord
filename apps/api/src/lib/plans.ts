import type { PlanTier } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';

function tierForPrice(app: FastifyInstance, priceId: string | undefined): PlanTier | null {
  const e = app.deps.env;
  if (!priceId) return null;
  if ([e.STRIPE_PRICE_PREMIUM_MONTHLY, e.STRIPE_PRICE_PREMIUM_YEARLY].includes(priceId)) return 'PREMIUM';
  if ([e.STRIPE_PRICE_PLUS_MONTHLY, e.STRIPE_PRICE_PLUS_YEARLY].includes(priceId)) return 'PREMIUM_PLUS';
  return null;
}

/** Tarif eines Abos anhand des Preises, sonst aus den Metadaten vom Kauf. */
export const subscriptionTier = (app: FastifyInstance, sub: Stripe.Subscription): PlanTier =>
  tierForPrice(app, sub.items.data[0]?.price.id) ?? (sub.metadata.tier as PlanTier | undefined) ?? 'PREMIUM';
