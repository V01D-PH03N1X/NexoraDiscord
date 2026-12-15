import { loadEntitlements, loadGuildSettings, type GuildSettings } from '@nexora/database';
import {
  CHANNELS,
  cacheKeys,
  type ConfigInvalidateMessage,
  type DashboardEvent,
  type EntitlementContext,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';

/** Entitlements eines Servers (30 s gecacht). Wird bei Premium-Änderungen invalidiert. */
export async function getEntitlements(app: FastifyInstance, guildId: string): Promise<EntitlementContext> {
  const key = cacheKeys.guildEntitlements(guildId);
  const cached = await app.deps.redis.get(key);
  if (cached) return JSON.parse(cached) as EntitlementContext;
  const ctx = await loadEntitlements(app.deps.prisma, guildId);
  await app.deps.redis.set(key, JSON.stringify(ctx), 'EX', 30);
  return ctx;
}

export function getSettings(app: FastifyInstance, guildId: string): Promise<GuildSettings> {
  return loadGuildSettings(app.deps.prisma, guildId);
}

/** Benachrichtigt Bot-Shards (Cache verwerfen) und offene Dashboards (Live-Update). */
export async function publishConfigChange(
  app: FastifyInstance,
  guildId: string,
  scope: string,
  actorId: string,
): Promise<void> {
  const { redis } = app.deps;
  const msg: ConfigInvalidateMessage = { guildId, scope };
  const ev: DashboardEvent = { type: 'config.updated', guildId, module: scope, by: actorId };
  await Promise.all([
    redis.del(cacheKeys.guildConfig(guildId)),
    redis.publish(CHANNELS.configInvalidate, JSON.stringify(msg)),
    redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev)),
  ]);
}

export async function invalidateEntitlements(app: FastifyInstance, guildId: string): Promise<void> {
  await app.deps.redis.del(cacheKeys.guildEntitlements(guildId));
  await app.deps.redis.publish(
    CHANNELS.configInvalidate,
    JSON.stringify({ guildId, scope: 'entitlements' } satisfies ConfigInvalidateMessage),
  );
}
