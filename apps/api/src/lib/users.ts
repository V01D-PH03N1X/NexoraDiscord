import { t, cacheKeys, canManageGuild } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { decrypt, encrypt } from './crypto.js';
import { ApiError } from './errors.js';
import type { DiscordPartialGuild, OAuthTokens } from './discord-oauth.js';

export function tokenFields(app: FastifyInstance, tokens: OAuthTokens) {
  const key = app.deps.env.TOKEN_ENCRYPTION_KEY;
  return {
    accessTokenEnc: encrypt(tokens.access_token, key),
    refreshTokenEnc: encrypt(tokens.refresh_token, key),
    tokenExpiresAt: new Date(Date.now() + (tokens.expires_in - 60) * 1000),
  };
}

/** Liefert ein gültiges Access-Token des Benutzers und erneuert es bei Bedarf. */
export async function getAccessToken(app: FastifyInstance, userId: string): Promise<string> {
  const { prisma, env, oauth } = app.deps;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.accessTokenEnc || !user.refreshTokenEnc)
    throw new ApiError(401, 'OAUTH_EXPIRED', t('Bitte erneut anmelden'));
  if (user.tokenExpiresAt && user.tokenExpiresAt > new Date())
    return decrypt(user.accessTokenEnc, env.TOKEN_ENCRYPTION_KEY);
  const tokens = await oauth.refresh(decrypt(user.refreshTokenEnc, env.TOKEN_ENCRYPTION_KEY));
  await prisma.user.update({ where: { id: userId }, data: tokenFields(app, tokens) });
  return tokens.access_token;
}

/** Server des Benutzers (60 s gecacht, um Discord-Rate-Limits zu schonen). */
export async function getUserGuilds(
  app: FastifyInstance,
  userId: string,
  fresh = false,
): Promise<DiscordPartialGuild[]> {
  const key = cacheKeys.userGuilds(userId);
  if (!fresh) {
    const cached = await app.deps.redis.get(key);
    if (cached) return JSON.parse(cached) as DiscordPartialGuild[];
  }
  const token = await getAccessToken(app, userId);
  const guilds = await app.deps.oauth.getUserGuilds(token);
  await app.deps.redis.set(key, JSON.stringify(guilds), 'EX', 60);
  return guilds;
}

export function isPlatformAdmin(app: FastifyInstance, userId: string): boolean {
  return app.deps.env.PLATFORM_ADMIN_IDS.includes(userId);
}

/**
 * Prüft, ob der Benutzer eine im Dashboard hinterlegte Manager-Rolle besitzt (Einstellungen → Allgemein).
 * Rollen werden über den Bot-Token gelesen; das Ergebnis wird 60 s gecacht.
 */
export async function hasManagerRole(
  app: FastifyInstance,
  guildId: string,
  userId: string,
): Promise<boolean> {
  const key = `nexora:manager:${guildId}:${userId}`;
  const cached = await app.deps.redis.get(key);
  if (cached !== null) return cached === '1';
  const [row, guild] = await Promise.all([
    app.deps.prisma.guildModule.findUnique({ where: { guildId_module: { guildId, module: 'general' } } }),
    app.deps.prisma.guild.findUnique({ where: { id: guildId }, select: { botPresent: true } }),
  ]);
  const roles = ((row?.config as { managerRoleIds?: unknown } | null)?.managerRoleIds ?? []) as unknown[];
  let ok = false;
  if (guild?.botPresent && Array.isArray(roles) && roles.length > 0) {
    const member = await app.deps.discord.getMember(guildId, userId).catch(() => null);
    ok = Boolean(member?.roles.some((r) => roles.includes(r)));
  }
  await app.deps.redis.set(key, ok ? '1' : '0', 'EX', 60);
  return ok;
}

/**
 * Zentrale Berechtigungsprüfung für alle serverbezogenen Anfragen:
 * Benutzer benötigt „Server verwalten“ oder Administrator (bzw. Eigentümer) im Ziel-Server –
 * oder eine vom Server festgelegte Manager-Rolle.
 * Plattform-Admins haben Lesezugriff auf alle Server mit Bot.
 */
export async function assertGuildAccess(
  app: FastifyInstance,
  userId: string,
  guildId: string,
): Promise<DiscordPartialGuild | null> {
  if (!/^\d{17,20}$/.test(guildId)) throw new ApiError(400, 'BAD_REQUEST', t('Ungültige Server-ID'));
  const guilds = await getUserGuilds(app, userId);
  const guild = guilds.find((g) => g.id === guildId);
  if (guild && canManageGuild(guild.permissions, guild.owner)) return guild;
  if (guild && (await hasManagerRole(app, guildId, userId))) return guild;
  if (isPlatformAdmin(app, userId)) return null;
  throw new ApiError(403, 'FORBIDDEN', t('Du hast keine Berechtigung, diesen Server zu verwalten'));
}
