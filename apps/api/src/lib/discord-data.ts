import { userAvatarUrl, type DiscordRest } from '@nexora/discord';
import type { GuildChannelDTO, GuildMemberDTO, GuildRoleDTO } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { ApiError } from './errors.js';
import { t } from '@nexora/shared';

async function cached<T>(app: FastifyInstance, key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = await app.deps.redis.get(key);
  if (hit) return JSON.parse(hit) as T;
  const value = await load();
  await app.deps.redis.set(key, JSON.stringify(value), 'EX', ttl);
  return value;
}

export function getGuildChannels(app: FastifyInstance, guildId: string): Promise<GuildChannelDTO[]> {
  return cached(app, `nexora:dc:channels:${guildId}`, 60, async () => {
    const channels = await app.deps.discord.getChannels(guildId);
    return channels
      .map((c) => ({
        id: c.id,
        name: 'name' in c && c.name ? c.name : c.id,
        type: c.type,
        parentId: 'parent_id' in c ? (c.parent_id ?? null) : null,
        position: 'position' in c ? c.position : 0,
      }))
      .sort((a, b) => a.position - b.position);
  });
}

export function getGuildRoles(app: FastifyInstance, guildId: string): Promise<GuildRoleDTO[]> {
  return cached(app, `nexora:dc:roles:${guildId}`, 60, async () => {
    const [roles, me] = await Promise.all([
      app.deps.discord.getRoles(guildId),
      app.deps.discord.getMember(guildId, app.deps.env.DISCORD_CLIENT_ID),
    ]);
    const byId = new Map(roles.map((r) => [r.id, r]));
    const botTop = Math.max(0, ...me.roles.map((id) => byId.get(id)?.position ?? 0));
    return roles
      .filter((r) => r.id !== guildId)
      .map((r) => ({
        id: r.id,
        name: r.name,
        color: r.color,
        position: r.position,
        managed: r.managed,
        assignable: !r.managed && r.position < botTop,
      }))
      .sort((a, b) => b.position - a.position);
  });
}

/**
 * Verwirft zwischengespeicherte Kanäle und Rollen, damit gerade in Discord angelegte sofort erscheinen.
 * Höchstens alle 5 Sekunden pro Server, damit wiederholtes Klicken Discord nicht mit Anfragen überzieht.
 */
export async function refreshGuildData(app: FastifyInstance, guildId: string): Promise<void> {
  const { redis } = app.deps;
  if (!(await redis.set(`nexora:dc:refresh:${guildId}`, '1', 'EX', 5, 'NX'))) return;
  await redis.del(`nexora:dc:channels:${guildId}`, `nexora:dc:roles:${guildId}`);
}

export function getGuildEmojis(app: FastifyInstance, guildId: string) {
  return cached(app, `nexora:dc:emojis:${guildId}`, 300, async () =>
    (await app.deps.discord.getEmojis(guildId)).map((e) => ({
      id: e.id ?? '',
      name: e.name ?? '',
      animated: Boolean(e.animated),
    })),
  );
}

const toMember = (m: Awaited<ReturnType<DiscordRest['getMember']>>): GuildMemberDTO => ({
  id: m.user.id,
  username: m.user.username,
  displayName: m.nick ?? m.user.global_name ?? m.user.username,
  avatarUrl: userAvatarUrl(m.user.id, m.user.avatar, 64),
});

/** Mitglieder, deren Name oder Nickname mit `query` beginnt. */
export async function searchGuildMembers(
  app: FastifyInstance,
  guildId: string,
  query: string,
): Promise<GuildMemberDTO[]> {
  return (await app.deps.discord.searchMembers(guildId, query, 15)).map(toMember);
}

/** Einzelnes Mitglied; null, wenn es nicht (mehr) auf dem Server ist. */
export function getGuildMember(
  app: FastifyInstance,
  guildId: string,
  userId: string,
): Promise<GuildMemberDTO | null> {
  return cached(app, `nexora:dc:member:${guildId}:${userId}`, 300, () =>
    app.deps.discord.getMember(guildId, userId).then(toMember, (err: { status?: number }) => {
      if (err.status === 404) return null;
      throw err;
    }),
  );
}

/** Prüft, ob die angegebenen Rollen vom Bot vergeben werden können. */
export async function assertAssignableRoles(
  app: FastifyInstance,
  guildId: string,
  roleIds: string[],
): Promise<void> {
  if (roleIds.length === 0) return;
  const roles = await getGuildRoles(app, guildId);
  const map = new Map(roles.map((r) => [r.id, r]));
  for (const id of roleIds) {
    const r = map.get(id);
    if (!r) throw new ApiError(400, 'INVALID_ROLE', t('Rolle {id} existiert nicht', { id }));
    if (!r.assignable)
      throw new ApiError(
        400,
        'ROLE_NOT_ASSIGNABLE',
        t('Die Rolle „{name}“ liegt über der Bot-Rolle oder wird verwaltet', { name: r.name }),
      );
  }
}

/** Prüft, ob Kanäle zum Server gehören. */
export async function assertGuildChannels(
  app: FastifyInstance,
  guildId: string,
  channelIds: (string | null | undefined)[],
): Promise<void> {
  const ids = channelIds.filter((c): c is string => Boolean(c));
  if (ids.length === 0) return;
  const channels = await getGuildChannels(app, guildId);
  const known = new Set(channels.map((c) => c.id));
  for (const id of ids)
    if (!known.has(id))
      throw new ApiError(400, 'INVALID_CHANNEL', t('Kanal {id} gehört nicht zu diesem Server', { id }));
}

/**
 * Wie `assertGuildChannels`, erlaubt aber auch Threads und Forenbeiträge. Discord führt sie nicht in
 * der Kanalliste, deshalb wird ein unbekannter Kanal einzeln abgefragt und seine Server-ID verglichen.
 */
export async function assertGuildChannelOrThread(
  app: FastifyInstance,
  guildId: string,
  channelId: string,
): Promise<void> {
  if ((await getGuildChannels(app, guildId)).some((c) => c.id === channelId)) return;
  const channel = await app.deps.discord.getChannel(channelId).catch((err: { status?: number }) => {
    if (err.status === 403)
      throw new ApiError(
        400,
        'CHANNEL_NOT_READABLE',
        t(
          'Der Bot kann diesen Kanal nicht lesen. Gib ihm dort „Kanal ansehen“ und „Nachrichtenverlauf anzeigen“.',
        ),
      );
    if (err.status === 404) return null;
    throw err;
  });
  if (!channel || !('guild_id' in channel) || channel.guild_id !== guildId)
    throw new ApiError(
      400,
      'INVALID_CHANNEL',
      t('Kanal {id} gehört nicht zu diesem Server', { id: channelId }),
    );
}

/** Prüft Zugehörigkeit zum Server und Kanaltyp (Discord-Typnummern). */
export async function assertChannelTypes(
  app: FastifyInstance,
  guildId: string,
  channelIds: string[],
  types: number[],
): Promise<void> {
  if (channelIds.length === 0) return;
  await assertGuildChannels(app, guildId, channelIds);
  const byId = new Map((await getGuildChannels(app, guildId)).map((c) => [c.id, c]));
  for (const id of channelIds) {
    const c = byId.get(id);
    if (c && !types.includes(c.type))
      throw new ApiError(
        400,
        'INVALID_CHANNEL_TYPE',
        t('Der Kanal „{name}“ wird für diese Funktion nicht unterstützt', { name: c.name }),
      );
  }
}
