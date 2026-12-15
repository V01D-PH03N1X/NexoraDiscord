import { createCase } from '@nexora/database';
import type { DelayedAutoroleJob, PunishmentJob } from '@nexora/shared';
import { inGuild, type WorkerContext } from '../context.js';
import { t } from '@nexora/shared';

/** Automatische Aufhebung zeitlich begrenzter Strafen. */
export async function processPunishment(ctx: WorkerContext, job: PunishmentJob): Promise<void> {
  return inGuild(ctx, job.guildId, () => runPunishment(ctx, job));
}

async function runPunishment(ctx: WorkerContext, job: PunishmentJob): Promise<void> {
  if (job.kind === 'unban') {
    const c = await ctx.prisma.modCase.findUnique({
      where: { guildId_caseNumber: { guildId: job.guildId, caseNumber: job.caseId } },
    });
    if (!c?.active) return; // bereits manuell aufgehoben
    await ctx.discord
      .removeBan(
        job.guildId,
        job.userId,
        t('Temporärer Bann abgelaufen (Fall #{caseId})', { caseId: job.caseId }),
      )
      .catch((err: { status?: number }) => {
        if (err.status !== 404) throw err; // 404 = nicht mehr gebannt
      });
    await ctx.prisma.modCase.update({ where: { id: c.id }, data: { active: false } });
    await createCase(ctx.prisma, {
      guildId: job.guildId,
      type: 'UNBAN',
      userId: job.userId,
      userTag: c.userTag ?? undefined,
      moderatorId: ctx.env.DISCORD_CLIENT_ID,
      reason: t('Automatisch: Tempban #{caseId} abgelaufen', { caseId: job.caseId }),
      automod: true,
    });
    return;
  }
  await ctx.discord
    .removeRole(job.guildId, job.userId, job.roleId, job.reason)
    .catch((err: { status?: number }) => {
      if (err.status !== 404) throw err;
    });
}

export async function processDelayedAutorole(ctx: WorkerContext, job: DelayedAutoroleJob): Promise<void> {
  const member = await ctx.discord.getMember(job.guildId, job.userId).catch(() => null);
  if (!member || member.roles.includes(job.roleId)) return; // hat den Server verlassen oder Rolle schon
  await inGuild(ctx, job.guildId, () =>
    ctx.discord.addRole(job.guildId, job.userId, job.roleId, t('Verzögerte Autorolle')),
  );
}
