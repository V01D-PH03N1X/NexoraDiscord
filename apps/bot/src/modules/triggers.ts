import { renderEmbed } from '@nexora/discord';
import { cacheKeys, getLimit, renderTagScript, type TriggerAction } from '@nexora/shared';
import type { Guild, GuildMember, GuildTextBasedChannel, Message } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import type { CachedTrigger, GuildRuntime } from '../lib/settings-cache.js';
import { buildTagContext } from '../lib/tag-context.js';

function matches(item: CachedTrigger, content: string): boolean {
  if (item.matchType === 'any') return true;
  const text = item.caseSensitive ? content : content.toLowerCase();
  const pattern = item.caseSensitive ? item.pattern : item.pattern.toLowerCase();
  switch (item.matchType) {
    case 'exact':
      return text.trim() === pattern;
    case 'startsWith':
      return text.startsWith(pattern);
    case 'keyword':
      return new RegExp(`(^|\\W)${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\W)`, 'u').test(text);
    case 'regex':
      try {
        return new RegExp(item.pattern, item.caseSensitive ? 'u' : 'iu').test(content.slice(0, 2000));
      } catch {
        return false;
      }
  }
}

function filtersPass(item: CachedTrigger, member: GuildMember, channelIds: string[]): boolean {
  if (item.allowedChannelIds.length && !channelIds.some((c) => item.allowedChannelIds.includes(c)))
    return false;
  if (channelIds.some((c) => item.ignoredChannelIds.includes(c))) return false;
  if (item.allowedRoleIds.length && !item.allowedRoleIds.some((r) => member.roles.cache.has(r))) return false;
  if (item.ignoredRoleIds.some((r) => member.roles.cache.has(r))) return false;
  return true;
}

async function execute(
  ctx: BotContext,
  rt: GuildRuntime,
  item: CachedTrigger,
  guild: Guild,
  member: GuildMember,
  channel: GuildTextBasedChannel | null,
  message: Message<true> | null,
): Promise<void> {
  const tagCtx = buildTagContext({
    guild,
    user: member.user,
    member,
    channel,
    args: message?.content.split(/\s+/) ?? [],
  });
  const maxSteps = getLimit(rt.entitlements, 'tagscript.advanced');
  const maxActions = getLimit(rt.entitlements, 'triggers.actionsPerTrigger');
  const text = (tpl: string) => renderTagScript(tpl, tagCtx, { maxSteps }).output;
  const color = rt.settings.configs.general.embedColor;
  for (const a of item.actions.slice(0, maxActions) as TriggerAction[]) {
    try {
      switch (a.type) {
        case 'reply':
          if (message)
            await message.reply({
              content: text(a.template) || undefined,
              embeds: a.embed ? [renderEmbed(a.embed, tagCtx, { maxSteps }, color)] : [],
              allowedMentions: { parse: ['users'], repliedUser: false },
            });
          else if (channel)
            await channel.send({ content: text(a.template), allowedMentions: { parse: ['users'] } });
          break;
        case 'sendMessage': {
          const target = guild.channels.cache.get(a.channelId);
          if (target?.isTextBased())
            await target.send({
              content: text(a.template) || undefined,
              embeds: a.embed ? [renderEmbed(a.embed, tagCtx, { maxSteps }, color)] : [],
              allowedMentions: { parse: ['users'] },
            });
          break;
        }
        case 'dm':
          await member.send({ content: text(a.template), allowedMentions: { parse: [] } });
          break;
        case 'react':
          if (message) await message.react(a.emoji);
          break;
        case 'addRole':
          await member.roles.add(a.roleId, `Trigger: ${item.name}`);
          break;
        case 'removeRole':
          await member.roles.remove(a.roleId, `Trigger: ${item.name}`);
          break;
        case 'deleteMessage':
          if (message?.deletable) await message.delete();
          break;
      }
    } catch (err) {
      ctx.logger.debug({ err, trigger: item.id }, 'Trigger-Aktion fehlgeschlagen');
    }
  }
  await ctx.prisma.trigger
    .update({ where: { id: item.id }, data: { fired: { increment: 1 } } })
    .catch(() => undefined);
}

/** Wertet Trigger nach Priorität aus (höchste zuerst); `stopProcessing` beendet die Kette. */
export async function runTriggers(
  ctx: BotContext,
  rt: GuildRuntime,
  event: 'message' | 'join' | 'leave',
  guild: Guild,
  member: GuildMember,
  message: Message<true> | null,
): Promise<void> {
  if (!rt.settings.enabled.triggers) return;
  const channel = message?.channel ?? null;
  const channelIds = channel
    ? ([channel.id, channel.isThread() ? channel.parentId : null].filter(Boolean) as string[])
    : [];
  for (const item of rt.triggers) {
    if (item.event !== event) continue;
    if (event === 'message' && (!message || !matches(item, message.content))) continue;
    if (!filtersPass(item, member, channelIds)) continue;
    if (item.cooldownSeconds > 0) {
      const ok = await ctx.redis.set(
        cacheKeys.commandCooldown(guild.id, `trg:${item.id}`, member.id),
        '1',
        'EX',
        item.cooldownSeconds,
        'NX',
      );
      if (!ok) continue;
    }
    await execute(ctx, rt, item, guild, member, channel, message);
    if (item.stopProcessing) break;
  }
}
