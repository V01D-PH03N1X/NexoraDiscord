import { utcDay, type PrismaClient } from '@nexora/database';

type Field = 'messages' | 'joins' | 'leaves' | 'commands' | 'voiceMinutes';

const HOUR_MS = 3_600_000;
/** Stunden- und Kanalsummen betreffen viel mehr Zeilen und werden deshalb seltener geschrieben. */
const DETAIL_INTERVAL_MS = 5 * 60_000;

/**
 * Puffert hochfrequente Zähler (z. B. Nachrichten) im Speicher und schreibt sie gebündelt,
 * um die Datenbank bei vielen Servern nicht mit Einzel-Updates zu belasten.
 */
export class StatsBuffer {
  private buffer = new Map<string, Record<Field, number>>();
  private hours = new Map<string, { guildId: string; hour: Date; messages: number }>();
  private channels = new Map<
    string,
    { guildId: string; channelId: string; day: Date; messages: number; voiceMinutes: number }
  >();
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private readonly prisma: PrismaClient,
    private readonly onError: (err: unknown) => void,
  ) {}

  inc(guildId: string, field: Field, by = 1): void {
    const row = this.buffer.get(guildId) ?? {
      messages: 0,
      joins: 0,
      leaves: 0,
      commands: 0,
      voiceMinutes: 0,
    };
    row[field] += by;
    this.buffer.set(guildId, row);
  }

  private channel(guildId: string, channelId: string, field: 'messages' | 'voiceMinutes', by: number): void {
    const day = utcDay();
    const key = `${channelId}:${day.getTime()}`;
    const row = this.channels.get(key) ?? { guildId, channelId, day, messages: 0, voiceMinutes: 0 };
    row[field] += by;
    this.channels.set(key, row);
  }

  /** Zählt eine Nachricht für Tag, Stunde und Kanal. Wer sie schrieb und was darin steht, bleibt außen vor. */
  message(guildId: string, channelId: string): void {
    this.inc(guildId, 'messages');
    this.channel(guildId, channelId, 'messages', 1);
    const hour = new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS);
    const key = `${guildId}:${hour.getTime()}`;
    const row = this.hours.get(key) ?? { guildId, hour, messages: 0 };
    row.messages++;
    this.hours.set(key, row);
  }

  /** Minuten, die Mitglieder zusammen in einem Sprachkanal verbracht haben. */
  voice(guildId: string, channelId: string, minutes: number): void {
    this.inc(guildId, 'voiceMinutes', minutes);
    this.channel(guildId, channelId, 'voiceMinutes', minutes);
  }

  start(intervalMs = 30_000): void {
    this.timers = [
      setInterval(() => void this.flush(), intervalMs),
      setInterval(() => void this.flushDetails(), DETAIL_INTERVAL_MS),
    ];
  }

  async flushDetails(): Promise<void> {
    const hours = [...this.hours.values()];
    const channels = [...this.channels.values()];
    this.hours = new Map();
    this.channels = new Map();
    for (const { guildId, hour, messages } of hours)
      await this.prisma.guildHourlyStats
        .upsert({
          where: { guildId_hour: { guildId, hour } },
          create: { guildId, hour, messages },
          update: { messages: { increment: messages } },
        })
        .catch(this.onError);
    for (const { guildId, channelId, day, messages, voiceMinutes } of channels)
      await this.prisma.channelDailyStats
        .upsert({
          where: { guildId_day_channelId: { guildId, day, channelId } },
          create: { guildId, day, channelId, messages, voiceMinutes },
          update: { messages: { increment: messages }, voiceMinutes: { increment: voiceMinutes } },
        })
        .catch(this.onError);
  }

  /** Mit `memberCounts` bekommt auch jeder Server ohne Aktivität seine Mitgliederzahl für heute. */
  async flush(memberCounts?: Map<string, number>): Promise<void> {
    for (const guildId of memberCounts?.keys() ?? []) this.inc(guildId, 'messages', 0);
    const entries = [...this.buffer.entries()];
    this.buffer = new Map();
    const day = utcDay();
    for (const [guildId, v] of entries) {
      try {
        const memberCount = memberCounts?.get(guildId);
        await this.prisma.guildDailyStats.upsert({
          where: { guildId_day: { guildId, day } },
          create: { guildId, day, ...v, ...(memberCount !== undefined ? { memberCount } : {}) },
          update: {
            messages: { increment: v.messages },
            joins: { increment: v.joins },
            leaves: { increment: v.leaves },
            commands: { increment: v.commands },
            voiceMinutes: { increment: v.voiceMinutes },
            ...(memberCount !== undefined ? { memberCount } : {}),
          },
        });
      } catch (err) {
        this.onError(err);
      }
    }
  }

  async stop(): Promise<void> {
    this.timers.forEach((timer) => clearInterval(timer));
    await this.flush();
    await this.flushDetails();
  }
}
