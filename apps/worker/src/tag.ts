import { guildIconUrl, snowflakeDate, userAvatarUrl } from '@nexora/discord';
import type { TagContext } from '@nexora/shared';
import type { WorkerContext } from './context.js';

/** TagScript-Kontext ohne Gateway: Serverdaten aus der Datenbank, Benutzer über REST. */
export async function workerTagContext(
  ctx: WorkerContext,
  guildId: string,
  userId?: string,
): Promise<TagContext> {
  const guild = await ctx.prisma.guild.findUnique({ where: { id: guildId } });
  let user = {
    id: userId ?? '0',
    username: 'Yukora',
    displayName: 'Yukora',
    avatarUrl: '',
    createdAt: new Date(0),
  };
  if (userId) {
    const u = (await ctx.discord.rest.get(`/users/${userId}`).catch(() => null)) as {
      id: string;
      username: string;
      global_name: string | null;
      avatar: string | null;
    } | null;
    if (u)
      user = {
        id: u.id,
        username: u.username,
        displayName: u.global_name ?? u.username,
        avatarUrl: userAvatarUrl(u.id, u.avatar),
        createdAt: snowflakeDate(u.id),
      };
  }
  return {
    user,
    guild: {
      id: guildId,
      name: guild?.name ?? '',
      memberCount: guild?.memberCount ?? 0,
      iconUrl: guild ? guildIconUrl(guild.id, guild.icon) : null,
      ownerId: guild?.ownerId ?? '0',
      createdAt: snowflakeDate(guildId),
    },
  };
}
