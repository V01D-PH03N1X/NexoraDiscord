import { loadGuildSettings, type GuildSettings } from '@nexora/database';
import { renderMessage } from '@nexora/discord';
import { ageInYear, dueBirthdayYear, t, type MessageTemplate } from '@nexora/shared';
import { inGuild, type WorkerContext } from '../context.js';
import { workerTagContext } from '../tag.js';

const ROLE_DURATION_MS = 24 * 3_600_000;

/** Kalendertage (UTC) rund um jetzt – deckt alle Zeitzonen von UTC−12 bis UTC+14 ab. */
function candidateDays(now: Date): { month: number; day: number }[] {
  const out: { month: number; day: number }[] = [];
  for (const offset of [-1, 0, 1]) {
    const d = new Date(now.getTime() + offset * 86_400_000);
    out.push({ month: d.getUTCMonth() + 1, day: d.getUTCDate() });
    // 29. Februar wird in Nicht-Schaltjahren am 28. gefeiert
    if (d.getUTCMonth() === 1 && d.getUTCDate() === 28) out.push({ month: 2, day: 29 });
  }
  return out;
}

/**
 * Gratuliert zu Geburtstagen und vergibt die Geburtstagsrolle für 24 Stunden.
 * Die Gratulation erfolgt ab der eingestellten Stunde in der Zeitzone des Mitglieds (bzw. des Servers)
 * und wird bis Tagesende nachgeholt. `lastAnnouncedYear` wird atomar gesetzt – auch mit mehreren
 * Workern gibt es höchstens eine Gratulation pro Jahr.
 */
export async function processBirthdays(ctx: WorkerContext, now = new Date()): Promise<number> {
  const rows = await ctx.prisma.birthday.findMany({ where: { OR: candidateDays(now) }, take: 5000 });
  if (rows.length === 0) return 0;

  const guildIds = [...new Set(rows.map((r) => r.guildId))];
  const present = new Set(
    (
      await ctx.prisma.guild.findMany({
        where: { id: { in: guildIds }, botPresent: true },
        select: { id: true },
      })
    ).map((g) => g.id),
  );
  const settings = new Map<string, GuildSettings>();
  let sent = 0;

  for (const b of rows) {
    if (!present.has(b.guildId)) continue;
    if (await inGuild(ctx, b.guildId, () => announce(b))) sent++;
  }
  return sent;

  /** Gratuliert einem Mitglied; true, wenn eine Nachricht gesendet wurde. */
  async function announce(b: (typeof rows)[number]): Promise<boolean> {
    let s = settings.get(b.guildId);
    if (!s) {
      s = await loadGuildSettings(ctx.prisma, b.guildId);
      settings.set(b.guildId, s);
    }
    if (!s.enabled.birthdays) return false;
    const cfg = s.configs.birthdays;
    const tz = cfg.useMemberTimezone && b.timezone ? b.timezone : s.configs.general.timezone;
    const year = dueBirthdayYear(b, now, tz, cfg.announceHour);
    if (year === null) return false;

    const claimed = await ctx.prisma.birthday.updateMany({
      where: {
        guildId: b.guildId,
        userId: b.userId,
        OR: [{ lastAnnouncedYear: null }, { lastAnnouncedYear: { not: year } }],
      },
      data: { lastAnnouncedYear: year },
    });
    if (claimed.count === 0) return false;

    // Nur Mitglieder, die noch auf dem Server sind
    const member = await ctx.discord.getMember(b.guildId, b.userId).catch(() => null);
    if (!member) return false;

    if (cfg.roleId) {
      try {
        await ctx.discord.addRole(b.guildId, b.userId, cfg.roleId, t('Geburtstag'));
        const expiresAt = new Date(now.getTime() + ROLE_DURATION_MS);
        await ctx.prisma.temporaryRole.upsert({
          where: { guildId_userId_roleId: { guildId: b.guildId, userId: b.userId, roleId: cfg.roleId } },
          create: { guildId: b.guildId, userId: b.userId, roleId: cfg.roleId, expiresAt, source: 'birthday' },
          update: { expiresAt, source: 'birthday' },
        });
      } catch (err) {
        ctx.logger.warn({ err, guildId: b.guildId }, 'Geburtstagsrolle konnte nicht vergeben werden');
      }
    }

    if (cfg.channelId) {
      const age = cfg.allowYear ? ageInYear(b.year, year) : null;
      const tagCtx = await workerTagContext(ctx, b.guildId, b.userId);
      tagCtx.vars = { age: age ?? '', birthday_year: year };
      const rendered = renderMessage(cfg.message as MessageTemplate, tagCtx, {
        defaultColor: s.configs.general.embedColor,
        allowUserPings: false,
      });
      if (rendered.empty) return false;
      rendered.body.allowed_mentions = { parse: [], users: cfg.pingMember ? [b.userId] : [] };
      try {
        await ctx.discord.sendMessage(cfg.channelId, rendered.body);
        return true;
      } catch (err) {
        ctx.logger.warn({ err, guildId: b.guildId }, 'Geburtstagsnachricht konnte nicht gesendet werden');
      }
    }
    return false;
  }
}
