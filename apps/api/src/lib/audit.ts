import type { FastifyInstance } from 'fastify';

export async function audit(
  app: FastifyInstance,
  entry: {
    guildId?: string | null;
    actorId: string;
    action: string;
    target?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  try {
    await app.deps.prisma.auditLog.create({
      data: {
        guildId: entry.guildId ?? null,
        actorId: entry.actorId,
        action: entry.action,
        target: entry.target ?? null,
        metadata: (entry.metadata ?? undefined) as object | undefined,
      },
    });
  } catch (err) {
    app.log.warn({ err }, 'Audit-Log konnte nicht geschrieben werden');
  }
}
