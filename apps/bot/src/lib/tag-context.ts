import type { TagContext, TagUser } from '@nexora/shared';
import type { Guild, GuildMember, GuildTextBasedChannel, User } from 'discord.js';

export function toTagUser(user: User, member?: GuildMember | null): TagUser {
  return {
    id: user.id,
    username: user.username,
    displayName: member?.displayName ?? user.globalName ?? user.username,
    avatarUrl: (member ?? user).displayAvatarURL({ size: 256 }),
    createdAt: user.createdAt,
    joinedAt: member?.joinedAt ?? null,
    roleIds: member ? [...member.roles.cache.keys()] : [],
    bot: user.bot,
  };
}

export function buildTagContext(opts: {
  guild: Guild;
  user: User;
  member?: GuildMember | null;
  channel?: GuildTextBasedChannel | null;
  target?: { user: User; member?: GuildMember | null } | null;
  args?: string[];
  vars?: Record<string, string | number>;
}): TagContext {
  const { guild } = opts;
  return {
    user: toTagUser(opts.user, opts.member),
    target: opts.target ? toTagUser(opts.target.user, opts.target.member) : undefined,
    guild: {
      id: guild.id,
      name: guild.name,
      memberCount: guild.memberCount,
      iconUrl: guild.iconURL({ size: 256 }),
      ownerId: guild.ownerId,
      createdAt: guild.createdAt,
    },
    channel: opts.channel
      ? {
          id: opts.channel.id,
          name: opts.channel.name,
          topic: 'topic' in opts.channel ? (opts.channel.topic ?? null) : null,
        }
      : undefined,
    args: opts.args,
    vars: opts.vars,
  };
}
