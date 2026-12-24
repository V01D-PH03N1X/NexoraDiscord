import { INSIGHT_DAYS, getLimit, type InsightsDTO } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { parse } from '../../lib/errors.js';
import { getGuildChannels } from '../../lib/discord-data.js';
import { getEntitlements, getSettings } from '../../lib/guild-cache.js';

const DAY_MS = 86_400_000;
const TOP_CHANNELS = 10;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Verteilt Stundensummen (UTC) auf Wochentag und Stunde einer Zeitzone. */
export function hourGrid(rows: { hour: Date; messages: number }[], timeZone: string): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  for (const row of rows) {
    const parts = format.formatToParts(row.hour);
    const get = (type: string) => parts.find((p) => p.type === type)!.value;
    grid[WEEKDAYS.indexOf(get('weekday'))]![Number(get('hour'))]! += row.messages;
  }
  return grid;
}

export async function guildInsightRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  app.get('/insights', async (req): Promise<InsightsDTO> => {
    const { guildId } = req.params as { guildId: string };
    const { days: wanted } = parse(
      z.object({
        days: z.coerce
          .number()
          .refine((d) => (INSIGHT_DAYS as readonly number[]).includes(d))
          .default(7),
      }),
      req.query,
    );
    const maxDays = getLimit(await getEntitlements(app, guildId), 'stats.retentionDays');
    const days = Math.min(wanted, maxDays);
    const today = new Date(`${isoDay(new Date())}T00:00:00Z`);
    const since = new Date(today.getTime() - (days - 1) * DAY_MS);
    const where = { guildId, day: { gte: since } };
    const [settings, rows, channels, hours, existing] = await Promise.all([
      getSettings(app, guildId),
      prisma.guildDailyStats.findMany({ where, orderBy: { day: 'asc' } }),
      prisma.channelDailyStats.groupBy({
        by: ['channelId'],
        where,
        _sum: { messages: true, voiceMinutes: true },
      }),
      prisma.guildHourlyStats.findMany({
        where: { guildId, hour: { gte: since } },
        select: { hour: true, messages: true },
      }),
      getGuildChannels(app, guildId).catch(() => null),
    ]);

    // Lücken füllen, aber erst ab dem ersten erfassten Tag: Davor war der Bot vielleicht noch nicht da
    const byDay = new Map(rows.map((r) => [isoDay(r.day), r]));
    const daily: InsightsDTO['daily'] = [];
    if (rows[0])
      for (let at = rows[0].day.getTime(); at <= today.getTime(); at += DAY_MS) {
        const day = isoDay(new Date(at));
        const r = byDay.get(day);
        daily.push({
          day,
          messages: r?.messages ?? 0,
          voiceMinutes: r?.voiceMinutes ?? 0,
          joins: r?.joins ?? 0,
          leaves: r?.leaves ?? 0,
          memberCount: r?.memberCount || null, // 0 = an diesem Tag noch nicht gezählt
        });
      }

    // Gelöschte Kanäle (darunter jeder Temp-Voice-Kanal) zählen gemeinsam
    const known = existing && new Set(existing.map((c) => c.id));
    const merged = new Map<string, InsightsDTO['channels'][number]>();
    for (const c of channels) {
      const channelId = !known || known.has(c.channelId) ? c.channelId : '';
      const sum = merged.get(channelId) ?? { channelId, messages: 0, voiceMinutes: 0 };
      sum.messages += c._sum.messages ?? 0;
      sum.voiceMinutes += c._sum.voiceMinutes ?? 0;
      merged.set(channelId, sum);
    }
    const totals = [...merged.values()];
    const top = (field: 'messages' | 'voiceMinutes') =>
      totals
        .filter((c) => c[field] > 0)
        .sort((a, b) => b[field] - a[field])
        .slice(0, TOP_CHANNELS);
    const { timezone } = settings.configs.general;
    return {
      days,
      maxDays,
      timezone,
      daily,
      channels: [...new Set([...top('messages'), ...top('voiceMinutes')])],
      hours: hourGrid(hours, timezone),
    };
  });
}
