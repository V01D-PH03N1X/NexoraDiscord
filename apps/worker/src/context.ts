import { withLocale, type Logger, type WorkerEnv } from '@nexora/config';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@nexora/shared';
import type { PrismaClient } from '@nexora/database';
import type { DiscordRest } from '@nexora/discord';
import type { Redis } from 'ioredis';

export interface WorkerContext {
  env: WorkerEnv;
  logger: Logger;
  prisma: PrismaClient;
  redis: Redis;
  discord: DiscordRest;
}

const localeCache = new Map<string, { locale: Locale; at: number }>();

/** Sprache eines Servers (60 s gecacht). */
export async function guildLocale(ctx: WorkerContext, guildId: string): Promise<Locale> {
  const hit = localeCache.get(guildId);
  if (hit && Date.now() - hit.at < 60_000) return hit.locale;
  const row = await ctx.prisma.guildModule
    .findUnique({ where: { guildId_module: { guildId, module: 'general' } }, select: { config: true } })
    .catch(() => null);
  const raw = (row?.config as { language?: unknown } | null)?.language;
  const locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  localeCache.set(guildId, { locale, at: Date.now() });
  return locale;
}

/** Führt `fn` in der Sprache des Servers aus (für alle `t()`-Aufrufe darin). */
export async function inGuild<T>(ctx: WorkerContext, guildId: string, fn: () => Promise<T>): Promise<T> {
  return withLocale(await guildLocale(ctx, guildId), fn);
}
