import { FEATURES, type EntitlementContext, type FeatureKey, type PlanTier } from '@nexora/shared';
import type { PrismaClient } from '../generated/prisma/client.js';

/** Ermittelt Stufe und individuelle Limits eines Servers. Abgelaufene Vergaben zählen nicht. */
export async function loadEntitlements(
  prisma: PrismaClient,
  guildId: string,
  now = new Date(),
): Promise<EntitlementContext> {
  const [premium, overrides] = await Promise.all([
    prisma.guildPremium.findUnique({ where: { guildId }, include: { subscription: true } }),
    prisma.entitlementOverride.findMany({ where: { guildId } }),
  ]);
  let tier: PlanTier = 'FREE';
  if (premium && (!premium.expiresAt || premium.expiresAt > now)) {
    const sub = premium.subscription;
    const subActive = !sub || ['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(sub.status);
    if (subActive) tier = premium.tier;
  }
  const map: Partial<Record<FeatureKey, number>> = {};
  for (const o of overrides) if (o.feature in FEATURES) map[o.feature as FeatureKey] = o.limit;
  return { tier, overrides: map };
}

/** Wie viele Server darf ein Abonnement mit Premium versorgen? */
export const GUILD_SLOTS: Record<PlanTier, number> = { FREE: 0, PREMIUM: 1, PREMIUM_PLUS: 3 };
