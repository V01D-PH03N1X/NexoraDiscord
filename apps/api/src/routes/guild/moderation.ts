import type { ModCase } from '@nexora/database';
import type { CaseDTO, GuildMemberDTO, Paginated } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { getGuildMember, searchGuildMembers } from '../../lib/discord-data.js';
import { notFound, parse } from '../../lib/errors.js';
import { t } from '@nexora/shared';

export function toCaseDTO(c: ModCase): CaseDTO {
  return {
    id: c.id,
    caseNumber: c.caseNumber,
    type: c.type,
    userId: c.userId,
    userTag: c.userTag,
    moderatorId: c.moderatorId,
    reason: c.reason,
    durationSeconds: c.durationSeconds,
    expiresAt: c.expiresAt?.toISOString() ?? null,
    active: c.active,
    automod: c.automod,
    createdAt: c.createdAt.toISOString(),
  };
}

const CASE_TYPES = [
  'WARN',
  'UNWARN',
  'TIMEOUT',
  'UNTIMEOUT',
  'KICK',
  'BAN',
  'TEMPBAN',
  'SOFTBAN',
  'UNBAN',
  'NOTE',
  'PURGE',
  'LOCK',
  'UNLOCK',
  'SLOWMODE',
  'NICKNAME',
] as const;
const snow = z.string().regex(/^\d{17,20}$/);

export async function guildModerationRoutes(app: FastifyInstance) {
  const { prisma, discord } = app.deps;

  app.get('/cases', async (req): Promise<Paginated<CaseDTO>> => {
    const { guildId } = req.params as { guildId: string };
    const q = parse(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(25),
        userId: snow.optional(),
        moderatorId: snow.optional(),
        type: z.enum(CASE_TYPES).optional(),
        active: z.enum(['true', 'false']).optional(),
        automod: z.enum(['true', 'false']).optional(),
      }),
      req.query,
    );
    const where = {
      guildId,
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.moderatorId ? { moderatorId: q.moderatorId } : {}),
      ...(q.type ? { type: q.type } : {}),
      ...(q.active ? { active: q.active === 'true' } : {}),
      ...(q.automod ? { automod: q.automod === 'true' } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.modCase.findMany({
        where,
        orderBy: { caseNumber: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      prisma.modCase.count({ where }),
    ]);
    return { items: items.map(toCaseDTO), total, page: q.page, pageSize: q.pageSize };
  });

  /** Aktive zeitlich begrenzte Strafen. */
  app.get('/cases/active', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const rows = await prisma.modCase.findMany({
      where: { guildId, active: true, type: { in: ['TEMPBAN', 'TIMEOUT'] } },
      orderBy: { expiresAt: 'asc' },
    });
    return rows.map(toCaseDTO);
  });

  app.patch('/cases/:caseNumber', async (req) => {
    const { guildId, caseNumber } = req.params as { guildId: string; caseNumber: string };
    const { reason } = parse(z.object({ reason: z.string().min(1).max(1000) }), req.body);
    const n = parse(z.coerce.number().int().positive(), caseNumber);
    const existing = await prisma.modCase.findUnique({
      where: { guildId_caseNumber: { guildId, caseNumber: n } },
    });
    if (!existing) throw notFound(t('Fall'));
    const updated = await prisma.modCase.update({ where: { id: existing.id }, data: { reason } });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'case.reason', target: String(n) });
    return toCaseDTO(updated);
  });

  /** Strafe aufheben: Warnung deaktivieren, Timeout beenden oder temporären Bann aufheben. */
  app.post('/cases/:caseNumber/revoke', async (req) => {
    const { guildId, caseNumber } = req.params as { guildId: string; caseNumber: string };
    const n = parse(z.coerce.number().int().positive(), caseNumber);
    const c = await prisma.modCase.findUnique({ where: { guildId_caseNumber: { guildId, caseNumber: n } } });
    if (!c) throw notFound(t('Fall'));
    const reason = t('Aufgehoben über Dashboard (Fall #{n})', { n });
    if (c.active && (c.type === 'TEMPBAN' || c.type === 'BAN'))
      await discord.removeBan(guildId, c.userId, reason).catch(() => undefined);
    if (c.active && c.type === 'TIMEOUT')
      await discord.setTimeout(guildId, c.userId, null, reason).catch(() => undefined);
    const updated = await prisma.modCase.update({ where: { id: c.id }, data: { active: false } });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'case.revoke', target: String(n) });
    return toCaseDTO(updated);
  });

  /** Mitgliedersuche für Erwähnungen in Nachrichten. */
  app.get(
    '/members/search',
    { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } },
    async (req): Promise<GuildMemberDTO[]> => {
      const { guildId } = req.params as { guildId: string };
      const { q } = parse(z.object({ q: z.string().trim().min(1).max(100) }), req.query);
      return searchGuildMembers(app, guildId, q);
    },
  );

  app.get('/members/:userId', async (req): Promise<GuildMemberDTO> => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    const member = await getGuildMember(app, guildId, parse(snow, userId));
    if (!member) throw notFound(t('Mitglied'));
    return member;
  });

  /** Benutzerprofil mit Verstoßübersicht und Notizen. */
  app.get('/members/:userId/moderation', async (req) => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    parse(snow, userId);
    const [cases, notes] = await Promise.all([
      prisma.modCase.findMany({ where: { guildId, userId }, orderBy: { createdAt: 'desc' } }),
      prisma.modNote.findMany({ where: { guildId, userId }, orderBy: { createdAt: 'desc' } }),
    ]);
    const counts = cases.reduce<Record<string, number>>(
      (acc, c) => ((acc[c.type] = (acc[c.type] ?? 0) + 1), acc),
      {},
    );
    return {
      userId,
      counts,
      activeWarnings: cases.filter((c) => c.type === 'WARN' && c.active).length,
      cases: cases.map(toCaseDTO),
      notes,
    };
  });

  app.post('/members/:userId/notes', async (req, reply) => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    parse(snow, userId);
    const { content } = parse(z.object({ content: z.string().min(1).max(2000) }), req.body);
    const note = await prisma.modNote.create({
      data: { guildId, userId, authorId: req.session!.userId, content },
    });
    return reply.status(201).send(note);
  });

  app.delete('/members/:userId/notes/:noteId', async (req, reply) => {
    const { guildId, noteId } = req.params as { guildId: string; noteId: string };
    const { count } = await prisma.modNote.deleteMany({ where: { id: noteId, guildId } });
    if (count === 0) throw notFound(t('Notiz'));
    return reply.status(204).send();
  });

  /** Moderationsstatistiken: Aktionen nach Typ und Moderator. */
  app.get('/moderation/stats', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const since = new Date(Date.now() - 30 * 86_400_000);
    const [byType, byModerator, automod] = await Promise.all([
      prisma.modCase.groupBy({
        by: ['type'],
        where: { guildId, createdAt: { gte: since } },
        _count: { _all: true },
      }),
      prisma.modCase.groupBy({
        by: ['moderatorId'],
        where: { guildId, createdAt: { gte: since }, automod: false },
        _count: { _all: true },
        orderBy: { _count: { moderatorId: 'desc' } },
        take: 10,
      }),
      prisma.modCase.count({ where: { guildId, automod: true, createdAt: { gte: since } } }),
    ]);
    return {
      byType: byType.map((b) => ({ type: b.type, count: b._count._all })),
      byModerator: byModerator.map((b) => ({ moderatorId: b.moderatorId, count: b._count._all })),
      automod,
    };
  });
}
