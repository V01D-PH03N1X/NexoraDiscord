import { t, levelFromXp, randomXp, cacheKeys } from '@nexora/shared';
import type { Message } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { buildMessage } from '../lib/send.js';
import { buildTagContext } from '../lib/tag-context.js';
import type { GuildRuntime } from '../lib/settings-cache.js';

/** Vergibt XP für eine Nachricht unter Beachtung von Cooldown, Ausschlüssen und Multiplikatoren. */
export async function handleXp(ctx: BotContext, rt: GuildRuntime, message: Message<true>): Promise<void> {
  const cfg = rt.settings.configs.levels;
  const member = message.member;
  if (!member) return;
  const channelIds = [message.channelId, message.channel.isThread() ? message.channel.parentId : null].filter(
    Boolean,
  ) as string[];
  if (channelIds.some((c) => cfg.ignoredChannelIds.includes(c))) return;
  if (cfg.ignoredRoleIds.some((r) => member.roles.cache.has(r))) return;

  // Cooldown atomar in Redis (funktioniert über mehrere Shards/Prozesse)
  if (cfg.cooldownSeconds > 0) {
    const ok = await ctx.redis.set(
      cacheKeys.xpCooldown(message.guildId, member.id),
      '1',
      'EX',
      cfg.cooldownSeconds,
      'NX',
    );
    if (!ok) return;
  }

  // Multiplikatoren sind ein Premium-Feature; ohne Berechtigung werden sie ignoriert.
  let multiplier = 1;
  if (rt.entitlements.tier !== 'FREE' || rt.entitlements.overrides?.['levels.multipliers']) {
    const ch = cfg.channelMultipliers.find((m) => channelIds.includes(m.channelId));
    if (ch) multiplier *= ch.multiplier;
    const roleMult = cfg.roleMultipliers
      .filter((m) => member.roles.cache.has(m.roleId))
      .map((m) => m.multiplier);
    if (roleMult.length) multiplier *= Math.max(...roleMult);
  }
  const gained = Math.round(randomXp(cfg.xpMin, cfg.xpMax) * multiplier);
  if (gained <= 0) return;

  const row = await ctx.prisma.levelMember.upsert({
    where: { guildId_userId: { guildId: message.guildId, userId: member.id } },
    create: { guildId: message.guildId, userId: member.id, xp: gained, messages: 1, lastXpAt: new Date() },
    update: { xp: { increment: gained }, messages: { increment: 1 }, lastXpAt: new Date() },
  });
  if (row.excluded) return;
  const { level } = levelFromXp(row.xp, cfg.curve);
  if (level <= row.level) return;
  await ctx.prisma.levelMember.update({
    where: { guildId_userId: { guildId: message.guildId, userId: member.id } },
    data: { level },
  });

  // Rollenbelohnungen
  const earned = cfg.roleRewards.filter((r) => r.level <= level).sort((a, b) => a.level - b.level);
  const toAdd = cfg.stackRewards ? earned.map((r) => r.roleId) : earned.slice(-1).map((r) => r.roleId);
  const toRemove = cfg.stackRewards ? [] : earned.slice(0, -1).map((r) => r.roleId);
  const add = toAdd.filter((id) => !member.roles.cache.has(id));
  const remove = toRemove.filter((id) => member.roles.cache.has(id));
  if (add.length) await member.roles.add(add, t('Level {level} erreicht', { level })).catch(() => undefined);
  if (remove.length) await member.roles.remove(remove, t('Level-Belohnung ersetzt')).catch(() => undefined);

  if (cfg.announce.mode === 'off') return;
  const tagCtx = buildTagContext({
    guild: message.guild,
    user: message.author,
    member,
    channel: message.channel,
    vars: { level, xp: row.xp },
  });
  const msg = buildMessage({ content: cfg.announce.message }, tagCtx, { ent: rt.entitlements });
  if (!msg) return;
  if (cfg.announce.mode === 'dm') await message.author.send(msg).catch(() => undefined);
  else {
    const target =
      cfg.announce.mode === 'channel' && cfg.announce.channelId
        ? message.guild.channels.cache.get(cfg.announce.channelId)
        : message.channel;
    if (target?.isTextBased()) await target.send(msg).catch(() => undefined);
  }
}
