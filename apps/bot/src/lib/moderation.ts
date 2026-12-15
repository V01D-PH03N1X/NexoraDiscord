import { countActiveWarnings, createCase, type CaseType, type ModCase } from '@nexora/database';
import {
  t,
  CHANNELS,
  MAX_TIMEOUT_SECONDS,
  formatDuration,
  type DashboardEvent,
  type PunishmentJob,
} from '@nexora/shared';
import { EmbedBuilder, type Guild, type GuildMember, type User } from 'discord.js';
import type { BotContext } from './context.js';
import { COLORS, truncate } from './embeds.js';
import { logEvent } from '../modules/logging.js';

export type PunishAction =
  'warn' | 'timeout' | 'kick' | 'ban' | 'tempban' | 'softban' | 'unban' | 'untimeout' | 'unwarn';

const CASE_TYPE: Record<PunishAction, CaseType> = {
  warn: 'WARN',
  timeout: 'TIMEOUT',
  kick: 'KICK',
  ban: 'BAN',
  tempban: 'TEMPBAN',
  softban: 'SOFTBAN',
  unban: 'UNBAN',
  untimeout: 'UNTIMEOUT',
  unwarn: 'UNWARN',
};

const CASE_COLOR: Partial<Record<CaseType, number>> = {
  WARN: COLORS.warning,
  TIMEOUT: COLORS.warning,
  KICK: 0xf97316,
  BAN: COLORS.danger,
  TEMPBAN: COLORS.danger,
  SOFTBAN: COLORS.danger,
  UNBAN: COLORS.success,
  UNTIMEOUT: COLORS.success,
  UNWARN: COLORS.success,
};

const VERB: Partial<Record<CaseType, string>> = {
  WARN: 'verwarnt',
  TIMEOUT: 'stummgeschaltet (Timeout)',
  KICK: 'gekickt',
  BAN: 'gebannt',
  TEMPBAN: 'temporär gebannt',
  SOFTBAN: 'gesoftbannt',
};

export interface PunishOptions {
  guild: Guild;
  target: User;
  member?: GuildMember | null;
  moderator: User;
  action: PunishAction;
  reason?: string | null;
  durationSeconds?: number | null;
  automod?: boolean;
  deleteMessageSeconds?: number;
  /** Eskalationsprüfung nach Warnungen überspringen (verhindert Rekursion). */
  skipEscalation?: boolean;
}

export class ModerationError extends Error {}

/** Prüft die Rollenhierarchie: Moderator und Bot müssen über dem Ziel stehen. */
export function assertHierarchy(
  guild: Guild,
  moderator: GuildMember | null,
  target: GuildMember | null,
): void {
  if (!target) return;
  if (target.id === guild.ownerId)
    throw new ModerationError(t('Der Server-Eigentümer kann nicht bestraft werden.'));
  const me = guild.members.me;
  if (me && target.roles.highest.comparePositionTo(me.roles.highest) >= 0) {
    throw new ModerationError(t('Meine höchste Rolle liegt nicht über der des Mitglieds.'));
  }
  if (
    moderator &&
    moderator.id !== guild.ownerId &&
    target.roles.highest.comparePositionTo(moderator.roles.highest) >= 0
  ) {
    throw new ModerationError(t('Du kannst keine Mitglieder mit gleicher oder höherer Rolle bestrafen.'));
  }
}

/**
 * Führt eine Moderationsaktion vollständig aus: Discord-Aktion, Fall anlegen, DM, Modlog,
 * Planung der automatischen Aufhebung und Eskalation bei Warnschwellen.
 */
export async function punish(ctx: BotContext, o: PunishOptions): Promise<ModCase> {
  const { guild, target, moderator } = o;
  const rt = await ctx.settings.get(guild.id);
  const cfg = rt.settings.configs.moderation;
  const member = o.member ?? (await guild.members.fetch(target.id).catch(() => null));
  const reason = o.reason?.trim() || null;
  const auditReason = truncate(`${moderator.tag}: ${reason ?? t('Kein Grund angegeben')}`, 500);

  if (
    member &&
    cfg.protectedRoleIds.some((r) => member.roles.cache.has(r)) &&
    !['unban', 'untimeout', 'unwarn'].includes(o.action)
  ) {
    throw new ModerationError(t('Dieses Mitglied hat eine geschützte Rolle.'));
  }

  let duration = o.durationSeconds ?? null;
  if (o.action === 'timeout') {
    if (!member) throw new ModerationError(t('Mitglied ist nicht auf dem Server.'));
    duration = Math.min(duration ?? 3600, MAX_TIMEOUT_SECONDS);
  }
  if (o.action === 'tempban' && !duration)
    throw new ModerationError(t('Ein temporärer Bann benötigt eine Dauer.'));

  // DM vor Kick/Bann senden, da danach evtl. keine gemeinsame Guild mehr besteht.
  const dmActions: PunishAction[] = ['warn', 'timeout', 'kick', 'ban', 'tempban', 'softban'];
  if (cfg.dmOnAction && dmActions.includes(o.action) && !target.bot) {
    const verb = t(VERB[CASE_TYPE[o.action]] ?? o.action);
    const dm = new EmbedBuilder()
      .setColor(CASE_COLOR[CASE_TYPE[o.action]] ?? COLORS.brand)
      .setTitle(t('Du wurdest auf {name} {verb}', { name: guild.name, verb }))
      .addFields({ name: t('Grund'), value: reason ?? t('Kein Grund angegeben') });
    if (duration) dm.addFields({ name: t('Dauer'), value: formatDuration(duration), inline: true });
    await target.send({ embeds: [dm] }).catch(() => undefined);
  }

  switch (o.action) {
    case 'timeout':
      await member!.timeout(duration! * 1000, auditReason);
      break;
    case 'untimeout':
      if (member) await member.timeout(null, auditReason);
      break;
    case 'kick':
      if (!member) throw new ModerationError(t('Mitglied ist nicht auf dem Server.'));
      await member.kick(auditReason);
      break;
    case 'ban':
    case 'tempban':
      await guild.bans.create(target.id, {
        reason: auditReason,
        deleteMessageSeconds: o.deleteMessageSeconds ?? 0,
      });
      break;
    case 'softban':
      await guild.bans.create(target.id, {
        reason: auditReason,
        deleteMessageSeconds: o.deleteMessageSeconds ?? 86400,
      });
      await guild.bans.remove(target.id, t('Softban: sofortige Aufhebung'));
      break;
    case 'unban':
      await guild.bans.remove(target.id, auditReason);
      break;
    case 'warn':
    case 'unwarn':
      break;
  }

  if (o.action === 'unban')
    await ctx.prisma.modCase.updateMany({
      where: { guildId: guild.id, userId: target.id, type: { in: ['TEMPBAN', 'BAN'] }, active: true },
      data: { active: false },
    });
  if (o.action === 'untimeout')
    await ctx.prisma.modCase.updateMany({
      where: { guildId: guild.id, userId: target.id, type: 'TIMEOUT', active: true },
      data: { active: false },
    });

  const c = await createCase(ctx.prisma, {
    guildId: guild.id,
    type: CASE_TYPE[o.action],
    userId: target.id,
    userTag: target.tag,
    moderatorId: moderator.id,
    reason,
    durationSeconds: o.action === 'tempban' || o.action === 'timeout' ? duration : null,
    automod: o.automod,
  });

  if (o.action === 'tempban') {
    const job: PunishmentJob = { kind: 'unban', guildId: guild.id, userId: target.id, caseId: c.caseNumber };
    await ctx.queues.punishments.add('unban', job, {
      delay: duration! * 1000,
      jobId: `unban-${guild.id}-${target.id}-${c.caseNumber}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 60_000 },
      removeOnComplete: true,
    });
  }

  await sendModlog(ctx, guild, c, target, moderator);
  const ev: DashboardEvent = { type: 'case.created', guildId: guild.id, caseId: c.caseNumber };
  await ctx.redis.publish(CHANNELS.dashboardEvent, JSON.stringify(ev));

  if (o.action === 'warn' && !o.skipEscalation) await escalateWarnings(ctx, guild, target, member);
  return c;
}

/** Automatische Eskalation nach Anzahl aktiver Warnungen (z. B. 3 Warnungen → Timeout). */
async function escalateWarnings(
  ctx: BotContext,
  guild: Guild,
  target: User,
  member: GuildMember | null,
): Promise<void> {
  const cfg = (await ctx.settings.get(guild.id)).settings.configs.moderation;
  if (cfg.warnThresholds.length === 0) return;
  const count = await countActiveWarnings(ctx.prisma, guild.id, target.id, cfg.warnExpiryDays);
  const step = cfg.warnThresholds.find((item) => item.count === count);
  if (!step) return;
  await punish(ctx, {
    guild,
    target,
    member,
    moderator: ctx.client.user!,
    action: step.action,
    durationSeconds: step.durationSeconds ?? null,
    reason: t('Automatisch: {count} Warnungen erreicht', { count }),
    automod: true,
    skipEscalation: true,
  }).catch((err) => ctx.logger.warn({ err, guildId: guild.id }, 'Eskalation fehlgeschlagen'));
}

export function caseEmbed(
  c: ModCase,
  target: User | { id: string; tag?: string },
  moderator: User | { id: string; tag?: string },
): EmbedBuilder {
  const e = new EmbedBuilder()
    .setColor(CASE_COLOR[c.type] ?? COLORS.muted)
    .setAuthor({
      name: t('Fall #{caseNumber} · {type}{v}', {
        caseNumber: c.caseNumber,
        type: c.type,
        v: c.automod ? ' · Automod' : '',
      }),
    })
    .addFields(
      {
        name: t('Mitglied'),
        value: `<@${target.id}> (${'tag' in target && target.tag ? target.tag : target.id})`,
        inline: true,
      },
      { name: t('Moderator'), value: `<@${moderator.id}>`, inline: true },
      { name: t('Grund'), value: c.reason ?? t('Kein Grund angegeben') },
    )
    .setFooter({ text: t('Benutzer-ID: {id}', { id: target.id }) })
    .setTimestamp(c.createdAt);
  if (c.durationSeconds)
    e.addFields({ name: t('Dauer'), value: formatDuration(c.durationSeconds), inline: true });
  if (c.expiresAt)
    e.addFields({
      name: t('Läuft ab'),
      value: `<t:${Math.floor(c.expiresAt.getTime() / 1000)}:R>`,
      inline: true,
    });
  return e;
}

export async function sendModlog(
  ctx: BotContext,
  guild: Guild,
  c: ModCase,
  target: User | { id: string; tag?: string },
  moderator: User | { id: string; tag?: string },
): Promise<void> {
  await logEvent(ctx, guild, 'moderationAction', caseEmbed(c, target, moderator));
  const rt = await ctx.settings.get(guild.id);
  const channelId = rt.settings.configs.moderation.modlogChannelId;
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId);
  if (!channel?.isTextBased()) return;
  const msg = await channel
    .send({ embeds: [caseEmbed(c, target, moderator)], allowedMentions: { parse: [] } })
    .catch(() => null);
  if (msg) await ctx.prisma.modCase.update({ where: { id: c.id }, data: { modlogMessageId: msg.id } });
}
