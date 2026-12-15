import type { CaseType, ModCase, PrismaClient } from '../generated/prisma/client.js';

/** Atomarer Zähler pro Server. */
export async function nextCounter(prisma: PrismaClient, guildId: string, key: string): Promise<number> {
  const row = await prisma.guildCounter.upsert({
    where: { guildId_key: { guildId, key } },
    create: { guildId, key, value: 1 },
    update: { value: { increment: 1 } },
  });
  return row.value;
}

export interface CreateCaseInput {
  guildId: string;
  type: CaseType;
  userId: string;
  userTag?: string;
  moderatorId: string;
  reason?: string | null;
  durationSeconds?: number | null;
  automod?: boolean;
}

export async function createCase(prisma: PrismaClient, input: CreateCaseInput): Promise<ModCase> {
  const caseNumber = await nextCounter(prisma, input.guildId, 'case');
  const expiresAt = input.durationSeconds ? new Date(Date.now() + input.durationSeconds * 1000) : null;
  const temporary = ['TEMPBAN', 'TIMEOUT'].includes(input.type);
  const c = await prisma.modCase.create({
    data: {
      guildId: input.guildId,
      caseNumber,
      type: input.type,
      userId: input.userId,
      userTag: input.userTag ?? null,
      moderatorId: input.moderatorId,
      reason: input.reason ?? null,
      durationSeconds: input.durationSeconds ?? null,
      expiresAt,
      active: input.type === 'WARN' || temporary,
      automod: input.automod ?? false,
    },
  });
  await incrementStat(prisma, input.guildId, input.automod ? 'automodHits' : 'modActions');
  return c;
}

/** Anzahl aktiver Warnungen (optional nur innerhalb von `expiryDays`). */
export async function countActiveWarnings(
  prisma: PrismaClient,
  guildId: string,
  userId: string,
  expiryDays: number,
): Promise<number> {
  return prisma.modCase.count({
    where: {
      guildId,
      userId,
      type: 'WARN',
      active: true,
      ...(expiryDays > 0 ? { createdAt: { gte: new Date(Date.now() - expiryDays * 86_400_000) } } : {}),
    },
  });
}

type StatField = 'messages' | 'joins' | 'leaves' | 'commands' | 'modActions' | 'automodHits';

export function utcDay(d = new Date()): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function incrementStat(
  prisma: PrismaClient,
  guildId: string,
  field: StatField,
  by = 1,
): Promise<void> {
  const day = utcDay();
  await prisma.guildDailyStats.upsert({
    where: { guildId_day: { guildId, day } },
    create: { guildId, day, [field]: by },
    update: { [field]: { increment: by } },
  });
}
