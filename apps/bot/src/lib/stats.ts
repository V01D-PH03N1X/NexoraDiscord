import { utcDay, type PrismaClient } from '@nexora/database';

type Field = 'messages' | 'joins' | 'leaves' | 'commands';

/**
 * Puffert hochfrequente Zähler (z. B. Nachrichten) im Speicher und schreibt sie gebündelt,
 * um die Datenbank bei vielen Servern nicht mit Einzel-Updates zu belasten.
 */
export class StatsBuffer {
  private buffer = new Map<string, Record<Field, number>>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly onError: (err: unknown) => void,
  ) {}

  inc(guildId: string, field: Field, by = 1): void {
    const row = this.buffer.get(guildId) ?? { messages: 0, joins: 0, leaves: 0, commands: 0 };
    row[field] += by;
    this.buffer.set(guildId, row);
  }

  start(intervalMs = 30_000): void {
    this.timer = setInterval(() => void this.flush(), intervalMs);
  }

  async flush(memberCounts?: Map<string, number>): Promise<void> {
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
            ...(memberCount !== undefined ? { memberCount } : {}),
          },
        });
      } catch (err) {
        this.onError(err);
      }
    }
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    await this.flush();
  }
}
