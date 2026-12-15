import { createCase } from '@nexora/database';
import type { DelayedAutoroleJob, PunishmentJob } from '@nexora/shared';
import type { WorkerContext } from '../context.js';

/** Automatische Aufhebung zeitlich begrenzter Strafen. */
export async function processPunishment(ctx: WorkerContext, job: PunishmentJob): Promise<void> {
  if (job.kind === 'unban') {
    const c = await ctx.prisma.modCase.findUnique({ where: { guildId_caseNumber: { guildId: job.guildId, caseNumber: job.caseId } } });
    if (!c?.active) return; // bereits manuell aufgehoben
    await ctx.discord.removeBan(job.guildId, job.userId, `Temporärer Bann abgelaufen (Fall #${job.caseId})`).catch((err: { status?: number }) => {
      if (err.status !== 404) throw err; // 404 = nicht mehr gebannt
    });
    await ctx.prisma.modCase.update({ where: { id: c.id }, data: { active: false } });
    await createCase(ctx.prisma, { guildId: job.guildId, type: 'UNBAN', userId: job.userId, userTag: c.userTag ?? undefined, moderatorId: ctx.env.DISCORD_CLIENT_ID, reason: `Automatisch: Tempban #${job.caseId} abgelaufen`, automod: true });
    return;
  }
  await ctx.discord.removeRole(job.guildId, job.userId, job.roleId, job.reason).catch((err: { status?: number }) => {
    if (err.status !== 404) throw err;
  });
}

export async function processDelayedAutorole(ctx: WorkerContext, job: DelayedAutoroleJob): Promise<void> {
  const member = await ctx.discord.getMember(job.guildId, job.userId).catch(() => null);
  if (!member || member.roles.includes(job.roleId)) return; // hat den Server verlassen oder Rolle schon
  await ctx.discord.addRole(job.guildId, job.userId, job.roleId, 'Verzögerte Autorolle');
}
