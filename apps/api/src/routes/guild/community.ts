import { levelFromXp } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { sendBotCommand } from '../../lib/bot-bridge.js';
import { notFound, parse } from '../../lib/errors.js';
import { getSettings } from '../../lib/guild-cache.js';

const snow = z.string().regex(/^\d{17,20}$/);

export async function guildCommunityRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /* ---------------------------------------------------------------- Levels */
  app.get('/levels/leaderboard', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const q = parse(z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(50) }), req.query);
    const settings = await getSettings(app, guildId);
    const where = { guildId, excluded: false };
    const [rows, total] = await Promise.all([
      prisma.levelMember.findMany({ where, orderBy: { xp: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      prisma.levelMember.count({ where }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((r, i) => ({ rank: (q.page - 1) * q.pageSize + i + 1, userId: r.userId, xp: r.xp, messages: r.messages, ...levelFromXp(r.xp, settings.configs.levels.curve) })),
    };
  });

  /** XP manuell setzen/ändern oder Benutzer ausschließen. */
  app.patch('/levels/members/:userId', async (req) => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    parse(snow, userId);
    const body = parse(z.object({ setXp: z.number().int().min(0).max(100_000_000).optional(), addXp: z.number().int().min(-100_000_000).max(100_000_000).optional(), excluded: z.boolean().optional() }), req.body);
    const settings = await getSettings(app, guildId);
    const current = await prisma.levelMember.findUnique({ where: { guildId_userId: { guildId, userId } } });
    let xp = current?.xp ?? 0;
    if (body.setXp !== undefined) xp = body.setXp;
    if (body.addXp !== undefined) xp = Math.max(0, xp + body.addXp);
    const level = levelFromXp(xp, settings.configs.levels.curve).level;
    const row = await prisma.levelMember.upsert({
      where: { guildId_userId: { guildId, userId } },
      create: { guildId, userId, xp, level, excluded: body.excluded ?? false },
      update: { xp, level, ...(body.excluded !== undefined ? { excluded: body.excluded } : {}) },
    });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'levels.edit', target: userId, metadata: body });
    return row;
  });

  app.post('/levels/reset', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const { count } = await prisma.levelMember.deleteMany({ where: { guildId } });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'levels.reset', metadata: { count } });
    return { deleted: count };
  });

  /* ---------------------------------------------------------------- Suggestions */
  app.get('/suggestions', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const q = parse(z.object({ status: z.enum(['PENDING', 'APPROVED', 'DENIED', 'CONSIDERED', 'IMPLEMENTED']).optional() }), req.query);
    const rows = await prisma.suggestion.findMany({ where: { guildId, ...(q.status ? { status: q.status } : {}) }, orderBy: { number: 'desc' }, take: 200 });
    // Anonyme Vorschläge: Autor wird auch im Dashboard nicht offengelegt.
    return rows.map((r) => ({ ...r, authorId: r.anonymous ? null : r.authorId }));
  });

  app.post('/suggestions/:id/decision', async (req) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    const body = parse(z.object({ status: z.enum(['APPROVED', 'DENIED', 'CONSIDERED', 'IMPLEMENTED']), reason: z.string().max(1000).nullable().default(null) }), req.body);
    const s = await prisma.suggestion.findFirst({ where: { id, guildId } });
    if (!s) throw notFound('Vorschlag');
    await sendBotCommand(app, { type: 'suggestion.decide', guildId, suggestionId: id, status: body.status, reason: body.reason, moderatorId: req.session!.userId });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'suggestions.decide', target: id, metadata: body });
    return prisma.suggestion.findUniqueOrThrow({ where: { id } });
  });

  /* ---------------------------------------------------------------- Starboard */
  app.get('/starboard', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.starboardEntry.findMany({ where: { guildId, starboardMessageId: { not: null } }, orderBy: { stars: 'desc' }, take: 100 });
  });

  /* ---------------------------------------------------------------- Temp Channels */
  app.get('/temp-channels', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.tempChannel.findMany({ where: { guildId }, orderBy: { createdAt: 'desc' } });
  });
}
