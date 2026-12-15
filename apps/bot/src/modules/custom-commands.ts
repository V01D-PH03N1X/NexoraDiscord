import { renderEmbed } from '@nexora/discord';
import { t, cacheKeys, getLimit, renderTagScript } from '@nexora/shared';
import type {
  APIEmbed,
  Guild,
  GuildMember,
  GuildTextBasedChannel,
  MessageCreateOptions,
  User,
} from 'discord.js';
import type { BotContext } from '../lib/context.js';
import type { CachedCommand, GuildRuntime } from '../lib/settings-cache.js';
import { buildTagContext } from '../lib/tag-context.js';

export interface CommandInvocation {
  guild: Guild;
  channel: GuildTextBasedChannel;
  user: User;
  member: GuildMember;
  args: string[];
  target?: { user: User; member?: GuildMember | null } | null;
}

export interface CommandOutput {
  message: MessageCreateOptions | null;
  dm: boolean;
  ephemeral: boolean;
  deleteTrigger: boolean;
  redirectChannelId?: string;
  reactions: string[];
  error?: string;
}

/** Prüft Kanal-/Rollenbeschränkungen und Cooldown eines Custom Commands. */
async function checkAccess(
  ctx: BotContext,
  cmd: CachedCommand,
  inv: CommandInvocation,
): Promise<string | null> {
  const channelIds = [inv.channel.id, inv.channel.isThread() ? inv.channel.parentId : null].filter(
    Boolean,
  ) as string[];
  if (cmd.allowedChannelIds.length && !channelIds.some((c) => cmd.allowedChannelIds.includes(c)))
    return t('Dieser Befehl ist hier nicht erlaubt.');
  if (channelIds.some((c) => cmd.deniedChannelIds.includes(c)))
    return t('Dieser Befehl ist hier nicht erlaubt.');
  const roles = inv.member.roles.cache;
  if (cmd.allowedRoleIds.length && !cmd.allowedRoleIds.some((r) => roles.has(r)))
    return t('Dir fehlt die erforderliche Rolle.');
  if (cmd.deniedRoleIds.some((r) => roles.has(r))) return t('Du darfst diesen Befehl nicht verwenden.');
  if (cmd.cooldownSeconds > 0) {
    const key = cacheKeys.commandCooldown(inv.guild.id, cmd.id, inv.user.id);
    const ok = await ctx.redis.set(key, '1', 'EX', cmd.cooldownSeconds, 'NX');
    if (!ok) {
      const ttl = await ctx.redis.ttl(key);
      return t('Bitte warte noch {ttl}s.', { ttl });
    }
  }
  return null;
}

/** Führt einen Custom Command bzw. Tag aus (TagScript-Auswertung, Aktionen). */
export async function runCustomCommand(
  ctx: BotContext,
  rt: GuildRuntime,
  cmd: CachedCommand,
  inv: CommandInvocation,
): Promise<CommandOutput> {
  const base: CommandOutput = {
    message: null,
    dm: false,
    ephemeral: cmd.replyEphemeral,
    deleteTrigger: cmd.deleteTrigger,
    reactions: [],
  };
  const denied = await checkAccess(ctx, cmd, inv);
  if (denied) return { ...base, error: denied };

  const template = cmd.responses[Math.floor(Math.random() * cmd.responses.length)]!;
  const tagCtx = buildTagContext({
    guild: inv.guild,
    user: inv.user,
    member: inv.member,
    channel: inv.channel,
    args: inv.args,
    target: inv.target,
  });
  const maxSteps = getLimit(rt.entitlements, 'tagscript.advanced');
  const result = renderTagScript(template, tagCtx, { maxSteps });
  if (result.blocked)
    return { ...base, error: result.blockedMessage ?? t('Du darfst diesen Befehl nicht verwenden.') };

  // Rollenaktionen nur mit Rollen unterhalb der Bot-Rolle
  const me = inv.guild.members.me;
  const manageable = (id: string) => {
    const role = inv.guild.roles.cache.get(id);
    return role && me && !role.managed && role.comparePositionTo(me.roles.highest) < 0;
  };
  const add = result.actions.addRoleIds.filter(manageable);
  const remove = result.actions.removeRoleIds.filter(manageable);
  if (add.length)
    await inv.member.roles.add(add, t('Custom Command {name}', { name: cmd.name })).catch(() => undefined);
  if (remove.length)
    await inv.member.roles
      .remove(remove, t('Custom Command {name}', { name: cmd.name }))
      .catch(() => undefined);

  await ctx.prisma.customCommand
    .update({ where: { id: cmd.id }, data: { uses: { increment: 1 } } })
    .catch(() => undefined);
  const embeds: APIEmbed[] = cmd.embed
    ? [renderEmbed(cmd.embed, tagCtx, { maxSteps }, rt.settings.configs.general.embedColor)]
    : [];
  const content = result.output;
  const message =
    !result.actions.silent && (content || embeds.length)
      ? { content: content || undefined, embeds, allowedMentions: { parse: ['users' as const] } }
      : null;
  return {
    message,
    dm: result.actions.dm,
    ephemeral: cmd.replyEphemeral,
    deleteTrigger: cmd.deleteTrigger || result.actions.deleteTrigger,
    redirectChannelId: result.actions.redirectChannelId,
    reactions: result.actions.reactions,
  };
}
