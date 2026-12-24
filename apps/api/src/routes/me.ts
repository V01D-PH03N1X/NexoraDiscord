import { userAvatarUrl } from '@nexora/discord';
import type { MeDTO } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { audit } from '../lib/audit.js';
import { decrypt } from '../lib/crypto.js';
import { ApiError, notFound } from '../lib/errors.js';
import { publishConfigChange } from '../lib/guild-cache.js';
import { destroySession, destroyUserSessions, requireSession } from '../lib/session.js';
import { isPlatformAdmin } from '../lib/users.js';
import { t } from '@nexora/shared';

export async function meRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  app.get('/me', async (req): Promise<MeDTO> => {
    const s = requireSession(req);
    const [user, ann] = await Promise.all([
      prisma.user.findUnique({ where: { id: s.userId } }),
      prisma.globalConfig.findUnique({ where: { key: 'announcement' } }),
    ]);
    if (!user) throw notFound(t('Benutzer'));
    const announcement = typeof ann?.value === 'string' && ann.value.trim() ? ann.value : null;
    return {
      announcement,
      id: user.id,
      username: user.username,
      globalName: user.globalName,
      avatarUrl: userAvatarUrl(user.id, user.avatar),
      isPlatformAdmin: isPlatformAdmin(app, user.id),
      csrfToken: s.csrf,
    };
  });

  /** Alle anderen Sitzungen beenden. */
  app.post('/me/sessions/revoke-all', async (req, reply) => {
    const s = requireSession(req);
    const n = await destroyUserSessions(app, s.userId);
    await audit(app, { actorId: s.userId, action: 'auth.revokeAll', metadata: { sessions: n } });
    await destroySession(app, req, reply);
    return reply.status(204).send();
  });

  /** DSGVO Art. 15/20: Export aller personenbezogenen Daten als JSON. */
  app.get('/me/export', { config: { rateLimit: { max: 3, timeWindow: '1 hour' } } }, async (req, reply) => {
    const s = requireSession(req);
    const uid = s.userId;
    const [
      user,
      subscriptions,
      invoices,
      cases,
      casesAsModerator,
      notes,
      levels,
      reminders,
      suggestions,
      votes,
      stickyRoles,
      audits,
      birthdays,
      tempVoice,
      tickets,
      quizScores,
      giveawayEntries,
      giveawaysHosted,
      giveawaysWon,
      backupsCreated,
      playerSearches,
      contractDeclarations,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: uid },
        select: {
          id: true,
          username: true,
          globalName: true,
          avatar: true,
          createdAt: true,
          lastLoginAt: true,
        },
      }),
      prisma.subscription.findMany({ where: { userId: uid }, include: { guilds: true } }),
      prisma.invoice.findMany({ where: { userId: uid } }),
      prisma.modCase.findMany({ where: { userId: uid } }),
      prisma.modCase.findMany({
        where: { moderatorId: uid },
        select: { guildId: true, caseNumber: true, type: true, createdAt: true },
      }),
      prisma.modNote.findMany({ where: { OR: [{ userId: uid }, { authorId: uid }] } }),
      prisma.levelMember.findMany({ where: { userId: uid } }),
      prisma.reminder.findMany({ where: { userId: uid } }),
      prisma.suggestion.findMany({ where: { authorId: uid } }),
      prisma.suggestionVote.findMany({ where: { userId: uid } }),
      prisma.stickyRoleSnapshot.findMany({ where: { userId: uid } }),
      prisma.auditLog.findMany({ where: { actorId: uid }, orderBy: { createdAt: 'desc' }, take: 5000 }),
      prisma.birthday.findMany({ where: { userId: uid } }),
      prisma.tempVoicePreference.findMany({ where: { userId: uid } }),
      prisma.ticket.findMany({ where: { openerId: uid } }),
      prisma.quizScore.findMany({ where: { userId: uid } }),
      prisma.giveawayEntry.findMany({
        where: { userId: uid },
        include: { giveaway: { select: { guildId: true, prize: true, endsAt: true } } },
      }),
      prisma.giveaway.findMany({ where: { hostId: uid }, omit: { winnerIds: true } }),
      prisma.giveaway.findMany({
        where: { winnerIds: { has: uid } },
        select: { id: true, guildId: true, prize: true, endedAt: true },
      }),
      prisma.guildBackup.findMany({
        where: { createdBy: uid },
        select: { id: true, guildId: true, name: true, createdAt: true },
      }),
      // Ohne die Kennungen der anderen Mitspieler
      prisma.lfgPost.findMany({
        where: { OR: [{ hostId: uid }, { playerIds: { has: uid } }] },
        select: { id: true, guildId: true, game: true, createdAt: true, closedAt: true },
      }),
      prisma.contractDeclaration.findMany({ where: { userId: uid } }),
    ]);
    await audit(app, { actorId: uid, action: 'gdpr.export' });
    reply.header('Content-Disposition', `attachment; filename="yukora-export-${uid}.json"`);
    return {
      exportedAt: new Date().toISOString(),
      user,
      subscriptions,
      invoices,
      cases,
      casesAsModerator,
      notes,
      levels,
      reminders,
      suggestions,
      votes,
      stickyRoles,
      audits,
      birthdays,
      tempVoice,
      tickets,
      quizScores,
      giveawayEntries,
      giveawaysHosted,
      giveawaysWon,
      backupsCreated,
      playerSearches,
      contractDeclarations,
    };
  });

  /**
   * DSGVO Art. 17: Löschung. Personenbezogene Daten werden entfernt bzw. anonymisiert.
   * Moderationsfälle, die andere Server betreffen, werden pseudonymisiert (Grund entfernt),
   * damit Server-Moderationshistorien konsistent bleiben. Aktive Abos müssen zuerst gekündigt werden.
   */
  app.delete('/me', { config: { rateLimit: { max: 3, timeWindow: '1 hour' } } }, async (req, reply) => {
    const s = requireSession(req);
    const uid = s.userId;
    const activeSubs = await prisma.subscription.count({
      where: {
        userId: uid,
        provider: 'stripe',
        status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] },
        cancelAtPeriodEnd: false,
      },
    });
    if (activeSubs > 0)
      throw new ApiError(409, 'ACTIVE_SUBSCRIPTION', t('Bitte kündige zuerst dein aktives Abonnement.'));
    const user = await prisma.user.findUnique({ where: { id: uid } });
    if (user?.accessTokenEnc)
      await app.deps.oauth.revoke(decrypt(user.accessTokenEnc, app.deps.env.TOKEN_ENCRYPTION_KEY));
    const birthdayGuilds = await prisma.birthday.findMany({
      where: { userId: uid },
      select: { guildId: true },
    });
    await prisma.$transaction([
      prisma.levelMember.deleteMany({ where: { userId: uid } }),
      prisma.reminder.deleteMany({ where: { userId: uid } }),
      prisma.birthday.deleteMany({ where: { userId: uid } }),
      prisma.tempVoicePreference.deleteMany({ where: { userId: uid } }),
      prisma.suggestionVote.deleteMany({ where: { userId: uid } }),
      prisma.suggestion.updateMany({ where: { authorId: uid }, data: { authorId: '0', anonymous: true } }),
      prisma.ticket.updateMany({ where: { openerId: uid }, data: { openerId: '0', answer: null } }),
      prisma.ticket.updateMany({ where: { claimedById: uid }, data: { claimedById: null } }),
      prisma.ticket.updateMany({ where: { closedById: uid }, data: { closedById: '0' } }),
      prisma.quizScore.deleteMany({ where: { userId: uid } }),
      prisma.giveawayEntry.deleteMany({ where: { userId: uid } }),
      prisma.giveaway.updateMany({ where: { hostId: uid }, data: { hostId: '0' } }),
      prisma.$executeRaw`UPDATE "Giveaway" SET "winnerIds" = array_remove("winnerIds", ${uid}) WHERE ${uid} = ANY("winnerIds")`,
      prisma.$executeRaw`UPDATE "LfgPost" SET "playerIds" = array_remove("playerIds", ${uid}) WHERE ${uid} = ANY("playerIds")`,
      // Offene Suchen beendet der nächste Durchlauf des Bots
      prisma.lfgPost.updateMany({
        where: { hostId: uid },
        data: { hostId: '0', note: null, expiresAt: new Date() },
      }),
      prisma.countingState.updateMany({ where: { lastUserId: uid }, data: { lastUserId: null } }),
      prisma.guildBackup.updateMany({ where: { createdBy: uid }, data: { createdBy: '0' } }),
      prisma.stickyRoleSnapshot.deleteMany({ where: { userId: uid } }),
      prisma.modNote.deleteMany({ where: { userId: uid } }),
      prisma.modCase.updateMany({
        where: { userId: uid },
        data: { userTag: null, reason: t('[gelöscht auf Anfrage]') },
      }),
      prisma.auditLog.updateMany({ where: { actorId: uid }, data: { metadata: undefined } }),
      prisma.user.delete({ where: { id: uid } }),
    ]);
    // Geburtstagslisten auf den betroffenen Servern sofort aktualisieren
    for (const b of birthdayGuilds) await publishConfigChange(app, b.guildId, 'birthdays', '0');
    await destroyUserSessions(app, uid);
    await destroySession(app, req, reply);
    return reply.status(204).send();
  });
}
