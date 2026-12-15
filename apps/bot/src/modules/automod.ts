import { createCase } from '@nexora/database';
import {
  t,
  accountAgeDays,
  cacheKeys,
  evaluateAutomod,
  isRaid,
  normalizeText,
  pickEscalation,
  renderTagScript,
  type HistoryEntry,
} from '@nexora/shared';
import { EmbedBuilder, type GuildMember, type Message } from 'discord.js';
import type { BotContext } from '../lib/context.js';
import { COLORS, truncate } from '../lib/embeds.js';
import { incShardMetric } from '../lib/metrics.js';
import { punish, sendModlog } from '../lib/moderation.js';
import type { GuildRuntime } from '../lib/settings-cache.js';
import { buildTagContext } from '../lib/tag-context.js';

const HISTORY_SIZE = 30;
const HISTORY_TTL = 3600;

/** Letzte Nachrichten eines Autors (Redis-Liste) für Spam-/Duplikat-Erkennung über Shards hinweg. */
async function pushHistory(ctx: BotContext, message: Message<true>): Promise<HistoryEntry[]> {
  const key = cacheKeys.automodHistory(message.guildId, message.author.id);
  const entry: HistoryEntry = {
    content: normalizeText(message.content).slice(0, 300),
    timestamp: message.createdTimestamp,
    attachments: message.attachments.size,
  };
  const res = await ctx.redis
    .multi()
    .rpush(key, JSON.stringify(entry))
    .ltrim(key, -HISTORY_SIZE, -1)
    .expire(key, HISTORY_TTL)
    .lrange(key, 0, -1)
    .exec();
  const list = (res?.[3]?.[1] as string[] | undefined) ?? [];
  return list.map((s) => JSON.parse(s) as HistoryEntry);
}

/** Prüft eine Nachricht gegen alle Automod-Regeln. Liefert true, wenn eine Regel ausgelöst hat. */
export async function handleAutomod(
  ctx: BotContext,
  rt: GuildRuntime,
  message: Message<true>,
): Promise<boolean> {
  if (!rt.settings.enabled.automod || rt.automodRules.length === 0) return false;
  const member = message.member;
  if (!member || member.permissions.has('Administrator') || message.author.id === message.guild.ownerId)
    return false;
  const global = rt.settings.configs.automod;
  const channelIds = [message.channelId, message.channel.isThread() ? message.channel.parentId : null].filter(
    Boolean,
  ) as string[];
  if (
    channelIds.some((c) => global.exemptChannelIds.includes(c)) ||
    global.exemptRoleIds.some((r) => member.roles.cache.has(r))
  )
    return false;

  const history = await pushHistory(ctx, message);
  const violation = evaluateAutomod(
    rt.automodRules.map((r) => ({ ...r })),
    {
      content: message.content,
      channelId: message.channelId,
      parentChannelId: message.channel.isThread() ? message.channel.parentId : null,
      authorRoleIds: [...member.roles.cache.keys()],
      userMentionCount: message.mentions.users.size,
      roleMentionCount: message.mentions.roles.size,
      mentionsEveryone: message.mentions.everyone,
      attachmentCount: message.attachments.size,
      history,
      now: Date.now(),
      ownInviteCodes: [
        ...(message.guild.invites.cache.keys() ?? []),
        ...(message.guild.vanityURLCode ? [message.guild.vanityURLCode] : []),
      ],
      slurList: ctx.settings.globalSlurList,
    },
  );
  if (!violation) return false;
  const rule = rt.automodRules.find((r) => r.id === violation.ruleId)!;

  // Rate-Limit pro Regel und Benutzer
  if (rule.cooldownSeconds > 0) {
    const ok = await ctx.redis.set(
      cacheKeys.commandCooldown(message.guildId, `am:${rule.id}`, member.id),
      '1',
      'EX',
      rule.cooldownSeconds,
      'NX',
    );
    if (!ok) {
      if (message.deletable) await message.delete().catch(() => undefined);
      return true;
    }
  }

  incShardMetric(ctx.redis, message.guild.shardId, 'automod_actions');
  const reason = t('Automod: {name} ({reason})', { name: rule.name, reason: violation.reason });
  const tagCtx = buildTagContext({
    guild: message.guild,
    user: message.author,
    member,
    channel: message.channel,
    vars: { rule: rule.name, reason: violation.reason },
  });
  const bot = ctx.client.user!;

  for (const action of violation.actions) {
    try {
      switch (action.type) {
        case 'delete':
          if (message.deletable) await message.delete();
          break;
        case 'warn':
          await punish(ctx, {
            guild: message.guild,
            target: message.author,
            member,
            moderator: bot,
            action: 'warn',
            reason,
            automod: true,
          });
          break;
        case 'timeout':
          await punish(ctx, {
            guild: message.guild,
            target: message.author,
            member,
            moderator: bot,
            action: 'timeout',
            reason,
            durationSeconds: action.durationSeconds ?? 600,
            automod: true,
          });
          break;
        case 'kick':
        case 'ban':
          await punish(ctx, {
            guild: message.guild,
            target: message.author,
            member,
            moderator: bot,
            action: action.type,
            reason,
            automod: true,
            deleteMessageSeconds: action.type === 'ban' ? 3600 : 0,
          });
          break;
        case 'tempban':
          await punish(ctx, {
            guild: message.guild,
            target: message.author,
            member,
            moderator: bot,
            action: 'tempban',
            reason,
            durationSeconds: action.durationSeconds ?? 86400,
            automod: true,
          });
          break;
        case 'addRole':
          if (action.roleId) await member.roles.add(action.roleId, reason);
          break;
        case 'alert': {
          const ch = action.channelId ? message.guild.channels.cache.get(action.channelId) : null;
          if (ch?.isTextBased()) {
            await ch.send({
              embeds: [
                new EmbedBuilder()
                  .setColor(COLORS.warning)
                  .setTitle(t('Automod: {name}', { name: rule.name }))
                  .setDescription(truncate(message.content || t('*(kein Text)*'), 1500))
                  .addFields(
                    { name: t('Mitglied'), value: `${message.author} (${message.author.id})`, inline: true },
                    { name: t('Kanal'), value: `${message.channel}`, inline: true },
                    { name: t('Grund'), value: violation.reason },
                  ),
              ],
              allowedMentions: { parse: [] },
            });
          }
          break;
        }
      }
    } catch (err) {
      ctx.logger.debug({ err, rule: rule.id }, 'Automod-Aktion fehlgeschlagen');
    }
  }

  // Protokollierung ohne Strafe (nur Löschung) als Automod-Fall im Modlog
  const punishedTypes = ['warn', 'timeout', 'kick', 'ban', 'tempban'];
  if (rule.logToModlog && !violation.actions.some((a) => punishedTypes.includes(a.type))) {
    const c = await createCase(ctx.prisma, {
      guildId: message.guildId,
      type: 'NOTE',
      userId: message.author.id,
      userTag: message.author.tag,
      moderatorId: bot.id,
      reason,
      automod: true,
    });
    await sendModlog(ctx, message.guild, c, message.author, bot);
  }
  await ctx.prisma.automodRule
    .update({ where: { id: rule.id }, data: { hits: { increment: 1 } } })
    .catch(() => undefined);

  if (rule.warnMessage) {
    const text = renderTagScript(t(rule.warnMessage), tagCtx).output;
    if (text) {
      const notice = await message.channel
        .send({ content: text, allowedMentions: { users: [message.author.id] } })
        .catch(() => null);
      if (notice) setTimeout(() => void notice.delete().catch(() => undefined), 8000);
    }
  }
  if (rule.dmMessage)
    await message.author.send(renderTagScript(t(rule.dmMessage), tagCtx).output).catch(() => undefined);

  await escalate(ctx, rt, member, reason);
  return true;
}

/** Wiederholte Verstöße: Eskalationsstufen aus der globalen Automod-Konfiguration. */
async function escalate(
  ctx: BotContext,
  rt: GuildRuntime,
  member: GuildMember,
  reason: string,
): Promise<void> {
  const steps = rt.settings.configs.automod.escalation;
  if (steps.length === 0) return;
  const key = cacheKeys.automodViolations(member.guild.id, member.id);
  const now = Date.now();
  const maxWindow = Math.max(...steps.map((s) => s.windowMinutes)) * 60;
  await ctx.redis
    .multi()
    .zadd(key, now, `${now}:${Math.random()}`)
    .zremrangebyscore(key, 0, now - maxWindow * 1000)
    .expire(key, maxWindow)
    .exec();
  const timestamps = (await ctx.redis.zrange(key, 0, -1, 'WITHSCORES'))
    .filter((_, i) => i % 2 === 1)
    .map(Number);
  const step = pickEscalation(steps, timestamps, now);
  if (!step) return;
  await ctx.redis.del(key);
  await punish(ctx, {
    guild: member.guild,
    target: member.user,
    member,
    moderator: ctx.client.user!,
    action: step.action,
    durationSeconds: step.durationSeconds ?? null,
    reason: t('Wiederholte Verstöße: {reason}', { reason }),
    automod: true,
  }).catch(() => undefined);
}

/** Raid-Schutz und Account-Alter beim Beitritt. Liefert true, wenn das Mitglied entfernt wurde. */
export async function handleJoinProtection(
  ctx: BotContext,
  rt: GuildRuntime,
  member: GuildMember,
): Promise<boolean> {
  if (!rt.settings.enabled.automod || member.user.bot) return false;
  const cfg = rt.settings.configs.automod;
  const bot = ctx.client.user!;

  if (cfg.accountAge.enabled && accountAgeDays(member.user.createdAt) < cfg.accountAge.minDays) {
    await member.send(t(cfg.accountAge.dmMessage)).catch(() => undefined);
    const action = cfg.accountAge.action;
    await punish(ctx, {
      guild: member.guild,
      target: member.user,
      member,
      moderator: bot,
      action,
      durationSeconds: action === 'timeout' ? 86400 : null,
      reason: t('Account jünger als {minDays} Tage', { minDays: cfg.accountAge.minDays }),
      automod: true,
    }).catch(() => undefined);
    return action !== 'timeout';
  }

  if (cfg.raid.enabled) {
    const key = cacheKeys.joinWindow(member.guild.id);
    const now = Date.now();
    await ctx.redis
      .multi()
      .zadd(key, now, member.id)
      .zremrangebyscore(key, 0, now - cfg.raid.windowSeconds * 1000)
      .expire(key, cfg.raid.windowSeconds)
      .exec();
    const joins = (await ctx.redis.zrange(key, 0, -1, 'WITHSCORES'))
      .filter((_, i) => i % 2 === 1)
      .map(Number);
    if (isRaid(joins, now, cfg.raid.joinThreshold, cfg.raid.windowSeconds)) {
      const alertKey = `${key}:alerted`;
      if (cfg.raid.alertChannelId && (await ctx.redis.set(alertKey, '1', 'EX', 300, 'NX'))) {
        const ch = member.guild.channels.cache.get(cfg.raid.alertChannelId);
        if (ch?.isTextBased())
          await ch
            .send({
              embeds: [
                new EmbedBuilder()
                  .setColor(COLORS.danger)
                  .setTitle(t('🚨 Möglicher Raid erkannt'))
                  .setDescription(
                    t('{count} Beitritte in {windowSeconds}s. Aktion: **{action}**', {
                      count: joins.length,
                      windowSeconds: cfg.raid.windowSeconds,
                      action: cfg.raid.action,
                    }),
                  ),
              ],
            })
            .catch(() => undefined);
      }
      if (cfg.raid.action !== 'alert') {
        await punish(ctx, {
          guild: member.guild,
          target: member.user,
          member,
          moderator: bot,
          action: cfg.raid.action,
          durationSeconds: cfg.raid.action === 'timeout' ? 3600 : null,
          reason: t('Raid-Schutz'),
          automod: true,
        }).catch(() => undefined);
        return cfg.raid.action !== 'timeout';
      }
    }
  }
  return false;
}
