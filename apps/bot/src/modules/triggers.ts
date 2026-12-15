import { renderEmbed } from '@nexora/discord';
import { cacheKeys, getLimit, renderTagScript, type TriggerAction } from '@nexora/shared';
import type { Guild, GuildMember, GuildTextBasedChannel, Message } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import type { CachedTrigger, GuildRuntime } from '../lib/settings-cache.js';
import { buildTagContext } from '../lib/tag-context.js';

function matches(t: CachedTrigger, content: string): boolean {
  if (t.matchType === 'any') return true;
  const text = t.caseSensitive ? content : content.toLowerCase();
  const pattern = t.caseSensitive ? t.pattern : t.pattern.toLowerCase();
  switch (t.matchType) {
    case 'exact':
      return text.trim() === pattern;
    case 'startsWith':
      return text.startsWith(pattern);
    case 'keyword':
      return new RegExp(`(^|\\W)${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\W)`, 'u').test(text);
    case 'regex':
      try {
        return new RegExp(t.pattern, t.caseSensitive ? 'u' : 'iu').test(content.slice(0, 2000));
      } catch {
        return false;
      }
  }
}

function filtersPass(t: CachedTrigger, member: GuildMember, channelIds: string[]): boolean {
  if (t.allowedChannelIds.length && !channelIds.some((c) => t.allowedChannelIds.includes(c))) return false;
  if (channelIds.some((c) => t.ignoredChannelIds.includes(c))) return false;
  if (t.allowedRoleIds.length && !t.allowedRoleIds.some((r) => member.roles.cache.has(r))) return false;
  if (t.ignoredRoleIds.some((r) => member.roles.cache.has(r))) return false;
  return true;
}

async function execute(ctx: BotContext, rt: GuildRuntime, t: CachedTrigger, guild: Guild, member: GuildMember, channel: GuildTextBasedChannel | null, message: Message<true> | null): Promise<void> {
  const tagCtx = buildTagContext({ guild, user: member.user, member, channel, args: message?.content.split(/\s+/) ?? [] });
  const maxSteps = getLimit(rt.entitlements, 'tagscript.advanced');
  const maxActions = getLimit(rt.entitlements, 'triggers.actionsPerTrigger');
  const text = (tpl: string) => renderTagScript(tpl, tagCtx, { maxSteps }).output;
  const color = rt.settings.configs.general.embedColor;
  for (const a of t.actions.slice(0, maxActions) as TriggerAction[]) {
    try {
      switch (a.type) {
        case 'reply':
          if (message) await message.reply({ content: text(a.template) || undefined, embeds: a.embed ? [renderEmbed(a.embed, tagCtx, { maxSteps }, color)] : [], allowedMentions: { parse: ['users'], repliedUser: false } });
          else if (channel) await channel.send({ content: text(a.template), allowedMentions: { parse: ['users'] } });
          break;
        case 'sendMessage': {
          const target = guild.channels.cache.get(a.channelId);
          if (target?.isTextBased()) await target.send({ content: text(a.template) || undefined, embeds: a.embed ? [renderEmbed(a.embed, tagCtx, { maxSteps }, color)] : [], allowedMentions: { parse: ['users'] } });
          break;
        }
        case 'dm':
          await member.send({ content: text(a.template), allowedMentions: { parse: [] } });
          break;
        case 'react':
          if (message) await message.react(a.emoji);
          break;
        case 'addRole':
          await member.roles.add(a.roleId, `Trigger: ${t.name}`);
          break;
        case 'removeRole':
          await member.roles.remove(a.roleId, `Trigger: ${t.name}`);
          break;
        case 'deleteMessage':
          if (message?.deletable) await message.delete();
          break;
      }
    } catch (err) {
      ctx.logger.debug({ err, trigger: t.id }, 'Trigger-Aktion fehlgeschlagen');
    }
  }
  await ctx.prisma.trigger.update({ where: { id: t.id }, data: { fired: { increment: 1 } } }).catch(() => undefined);
}

/** Wertet Trigger nach Priorität aus (höchste zuerst); `stopProcessing` beendet die Kette. */
export async function runTriggers(ctx: BotContext, rt: GuildRuntime, event: 'message' | 'join' | 'leave', guild: Guild, member: GuildMember, message: Message<true> | null): Promise<void> {
  if (!rt.settings.enabled.triggers) return;
  const channel = message?.channel ?? null;
  const channelIds = channel ? ([channel.id, channel.isThread() ? channel.parentId : null].filter(Boolean) as string[]) : [];
  for (const t of rt.triggers) {
    if (t.event !== event) continue;
    if (event === 'message' && (!message || !matches(t, message.content))) continue;
    if (!filtersPass(t, member, channelIds)) continue;
    if (t.cooldownSeconds > 0) {
      const ok = await ctx.redis.set(cacheKeys.commandCooldown(guild.id, `trg:${t.id}`, member.id), '1', 'EX', t.cooldownSeconds, 'NX');
      if (!ok) continue;
    }
    await execute(ctx, rt, t, guild, member, channel, message);
    if (t.stopProcessing) break;
  }
}
