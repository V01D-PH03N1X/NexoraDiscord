import { createCase } from '@nexora/database';
import { renderMessage } from '@nexora/discord';
import { DEFAULT_LOCALE, t, tl, cacheKeys, nextCronRun, type MessageTemplate } from '@nexora/shared';
import { guildLocale, inGuild, type WorkerContext } from '../context.js';
import { workerTagContext } from '../tag.js';

/** Fällige Erinnerungen versenden. Atomare Übernahme verhindert Doppelversand bei mehreren Workern. */
export async function processReminders(ctx: WorkerContext): Promise<number> {
  const due = await ctx.prisma.reminder.findMany({
    where: { sentAt: null, remindAt: { lte: new Date() } },
    take: 100,
    orderBy: { remindAt: 'asc' },
  });
  let sent = 0;
  for (const r of due) {
    const claimed = await ctx.prisma.reminder.updateMany({
      where: { id: r.id, sentAt: null },
      data: { sentAt: new Date() },
    });
    if (claimed.count === 0) continue;
    const locale = r.guildId ? await guildLocale(ctx, r.guildId) : DEFAULT_LOCALE;
    const body = {
      content: tl(locale, '⏰ <@{userId}>{v} Erinnerung: {content}', {
        userId: r.userId,
        v: r.mentionRoleId ? ` <@&${r.mentionRoleId}>` : '',
        content: r.content,
      }).slice(0, 2000),
      allowed_mentions: { users: [r.userId], roles: r.mentionRoleId ? [r.mentionRoleId] : [] },
    };
    try {
      if (r.channelId) await ctx.discord.sendMessage(r.channelId, body);
      else await ctx.discord.sendDm(r.userId, body);
      sent++;
    } catch (err) {
      ctx.logger.warn({ err, reminder: r.id }, 'Erinnerung konnte nicht gesendet werden');
      // Fallback auf DM, falls der Kanal nicht mehr erreichbar ist
      if (r.channelId) await ctx.discord.sendDm(r.userId, body).catch(() => undefined);
    }
    if (r.repeatSeconds > 0) {
      let next = r.remindAt.getTime() + r.repeatSeconds * 1000;
      while (next <= Date.now()) next += r.repeatSeconds * 1000;
      await ctx.prisma.reminder.update({
        where: { id: r.id },
        data: { sentAt: null, remindAt: new Date(next) },
      });
    }
  }
  return sent;
}

/** Geplante Nachrichten (einmalig oder Cron) senden und nächsten Termin berechnen. */
export async function processScheduled(ctx: WorkerContext): Promise<number> {
  const now = new Date();
  const due = await ctx.prisma.scheduledMessage.findMany({
    where: { enabled: true, nextRunAt: { lte: now } },
    take: 100,
  });
  let sent = 0;
  for (const s of due) {
    const next = s.cron ? nextCronRun(s.cron, s.timezone, now) : null;
    const claimed = await ctx.prisma.scheduledMessage.updateMany({
      where: { id: s.id, nextRunAt: s.nextRunAt },
      data: { nextRunAt: next, lastRunAt: now, enabled: Boolean(next) },
    });
    if (claimed.count === 0) continue;
    const module = await ctx.prisma.guildModule.findUnique({
      where: { guildId_module: { guildId: s.guildId, module: 'scheduled' } },
    });
    if (module && !module.enabled) continue;
    const tagCtx = await workerTagContext(ctx, s.guildId);
    const rendered = renderMessage(s.message as unknown as MessageTemplate, tagCtx, {
      allowRoleIds: s.mentionRoleId ? [s.mentionRoleId] : [],
      allowUserPings: false,
    });
    if (rendered.empty) continue;
    if (s.mentionRoleId)
      rendered.body.content = `<@&${s.mentionRoleId}> ${rendered.body.content ?? ''}`.trim();
    try {
      await ctx.discord.sendMessage(s.channelId, rendered.body);
      sent++;
    } catch (err) {
      ctx.logger.warn({ err, scheduled: s.id }, 'Geplante Nachricht fehlgeschlagen');
    }
  }
  return sent;
}

/** Abgelaufene Strafen und temporäre Rollen bereinigen (Sicherheitsnetz zusätzlich zu verzögerten Jobs). */
export async function processExpirations(ctx: WorkerContext): Promise<void> {
  const now = new Date();
  // Discord beendet Timeouts selbst – nur Status aktualisieren
  await ctx.prisma.modCase.updateMany({
    where: { type: 'TIMEOUT', active: true, expiresAt: { lte: now } },
    data: { active: false },
  });

  const overdueBans = await ctx.prisma.modCase.findMany({
    where: { type: 'TEMPBAN', active: true, expiresAt: { lte: new Date(now.getTime() - 5 * 60_000) } },
    take: 50,
  });
  for (const c of overdueBans) {
    try {
      await inGuild(ctx, c.guildId, async () => {
        await ctx.discord
          .removeBan(
            c.guildId,
            c.userId,
            t('Temporärer Bann abgelaufen (Fall #{caseNumber})', { caseNumber: c.caseNumber }),
          )
          .catch((err: { status?: number }) => {
            if (err.status !== 404) throw err;
          });
        await ctx.prisma.modCase.update({ where: { id: c.id }, data: { active: false } });
        await createCase(ctx.prisma, {
          guildId: c.guildId,
          type: 'UNBAN',
          userId: c.userId,
          moderatorId: ctx.env.DISCORD_CLIENT_ID,
          reason: t('Automatisch: Tempban #{caseNumber} abgelaufen', { caseNumber: c.caseNumber }),
          automod: true,
        });
      });
    } catch (err) {
      ctx.logger.warn({ err, case: c.id }, 'Tempban-Aufhebung fehlgeschlagen');
    }
  }

  const roles = await ctx.prisma.temporaryRole.findMany({ where: { expiresAt: { lte: now } }, take: 200 });
  for (const r of roles) {
    await inGuild(ctx, r.guildId, () =>
      ctx.discord.removeRole(r.guildId, r.userId, r.roleId, t('Temporäre Rolle abgelaufen')),
    ).catch(() => undefined);
    await ctx.prisma.temporaryRole.delete({ where: { id: r.id } }).catch(() => undefined);
  }

  // Abgelaufene Premium-Vergaben: Entitlement-Caches invalidieren
  const expired = await ctx.prisma.guildPremium.findMany({
    where: { expiresAt: { lte: now, gte: new Date(now.getTime() - 120_000) } },
  });
  for (const p of expired) {
    await ctx.redis.del(cacheKeys.guildEntitlements(p.guildId));
    await ctx.redis.publish(
      'nexora:config:invalidate',
      JSON.stringify({ guildId: p.guildId, scope: 'entitlements' }),
    );
  }
}

/** DSGVO: konfigurierbare Aufbewahrungsfristen durchsetzen. */
export async function processRetention(ctx: WorkerContext): Promise<void> {
  const modules = await ctx.prisma.guildModule.findMany({ where: { module: 'general' } });
  for (const m of modules) {
    const days = Number((m.config as { dataRetentionDays?: number }).dataRetentionDays ?? 0);
    if (!days) continue;
    const before = new Date(Date.now() - days * 86_400_000);
    await ctx.prisma.modCase.deleteMany({
      where: { guildId: m.guildId, createdAt: { lt: before }, active: false },
    });
    await ctx.prisma.modNote.deleteMany({ where: { guildId: m.guildId, createdAt: { lt: before } } });
    await ctx.prisma.ticket.deleteMany({
      where: { guildId: m.guildId, status: 'CLOSED', closedAt: { lt: before } },
    });
    await ctx.prisma.giveaway.deleteMany({
      where: { guildId: m.guildId, status: { not: 'RUNNING' }, endedAt: { lt: before } },
    });
    await ctx.prisma.guildDailyStats.deleteMany({ where: { guildId: m.guildId, day: { lt: before } } });
    await ctx.prisma.guildHourlyStats.deleteMany({ where: { guildId: m.guildId, hour: { lt: before } } });
    await ctx.prisma.channelDailyStats.deleteMany({ where: { guildId: m.guildId, day: { lt: before } } });
    await ctx.prisma.auditLog.deleteMany({ where: { guildId: m.guildId, createdAt: { lt: before } } });
  }
  // Plattformweite Fristen
  await ctx.prisma.errorLog.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 30 * 86_400_000) } },
  });
  // Beendete Gewinnspiele samt Teilnahmen: danach will niemand mehr neu auslosen
  await ctx.prisma.giveaway.deleteMany({
    where: { status: { not: 'RUNNING' }, endedAt: { lt: new Date(Date.now() - 90 * 86_400_000) } },
  });
  // Stunden- und Kanalsummen: länger als ein Jahr zeigt das Dashboard sie nicht an
  const yearAgo = new Date(Date.now() - 366 * 86_400_000);
  await ctx.prisma.guildHourlyStats.deleteMany({ where: { hour: { lt: yearAgo } } });
  await ctx.prisma.channelDailyStats.deleteMany({ where: { day: { lt: yearAgo } } });
  await ctx.prisma.lfgPost.deleteMany({
    where: { closedAt: { lt: new Date(Date.now() - 7 * 86_400_000) } },
  });
  // Kündigungen und Widerrufe: Nachweis bis zum Ende der Verjährung (drei Jahre ab Jahresende)
  await ctx.prisma.contractDeclaration.deleteMany({
    where: { status: 'DONE', createdAt: { lt: new Date(Date.UTC(new Date().getUTCFullYear() - 3, 0, 1)) } },
  });
  // Anmeldungen enthalten die IP-Adresse und gehören zu keinem Server
  await ctx.prisma.auditLog.deleteMany({
    where: { action: 'auth.login', createdAt: { lt: new Date(Date.now() - 30 * 86_400_000) } },
  });
  await ctx.prisma.reminder.deleteMany({
    where: { sentAt: { lt: new Date(Date.now() - 30 * 86_400_000) }, repeatSeconds: 0 },
  });
  // Server, die den Bot vor über 30 Tagen entfernt haben: Daten löschen
  const gone = await ctx.prisma.guild.findMany({
    where: { botPresent: false, leftAt: { lt: new Date(Date.now() - 30 * 86_400_000) } },
    select: { id: true },
  });
  for (const g of gone) await purgeGuild(ctx, g.id);
}

export async function purgeGuild(ctx: WorkerContext, guildId: string): Promise<void> {
  const where = { guildId };
  await ctx.prisma.$transaction([
    ctx.prisma.modCase.deleteMany({ where }),
    ctx.prisma.modNote.deleteMany({ where }),
    ctx.prisma.automodRule.deleteMany({ where }),
    ctx.prisma.reactionRole.deleteMany({ where }),
    ctx.prisma.temporaryRole.deleteMany({ where }),
    ctx.prisma.stickyRoleSnapshot.deleteMany({ where }),
    ctx.prisma.suggestion.deleteMany({ where }),
    ctx.prisma.ticket.deleteMany({ where }),
    ctx.prisma.ticketPanel.deleteMany({ where }),
    ctx.prisma.giveaway.deleteMany({ where }), // Teilnahmen hängen daran
    ctx.prisma.countingState.deleteMany({ where }),
    ctx.prisma.quizScore.deleteMany({ where }),
    ctx.prisma.statChannel.deleteMany({ where }),
    ctx.prisma.lfgPost.deleteMany({ where }),
    ctx.prisma.qotdState.deleteMany({ where }),
    ctx.prisma.guildBackup.deleteMany({ where }),
    ctx.prisma.starboardEntry.deleteMany({ where }),
    ctx.prisma.stickyMessage.deleteMany({ where }),
    ctx.prisma.levelMember.deleteMany({ where }),
    ctx.prisma.tempChannel.deleteMany({ where }),
    ctx.prisma.tempVoicePreference.deleteMany({ where }),
    ctx.prisma.birthday.deleteMany({ where }),
    ctx.prisma.birthdayList.deleteMany({ where }),
    ctx.prisma.customCommand.deleteMany({ where }),
    ctx.prisma.trigger.deleteMany({ where }),
    ctx.prisma.reminder.deleteMany({ where }),
    ctx.prisma.scheduledMessage.deleteMany({ where }),
    ctx.prisma.feed.deleteMany({ where }),
    ctx.prisma.embedTemplate.deleteMany({ where }),
    ctx.prisma.commandPermission.deleteMany({ where }),
    ctx.prisma.guildCounter.deleteMany({ where }),
    ctx.prisma.auditLog.deleteMany({ where }),
    ctx.prisma.guild.delete({ where: { id: guildId } }),
  ]);
  ctx.logger.info({ guildId }, 'Serverdaten nach Ablauf der Frist gelöscht');
}
