import { assertWithinLimit, giveawayInputSchema, t } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { sendBotCommand } from '../../lib/bot-bridge.js';
import { assertChannelTypes } from '../../lib/discord-data.js';
import { notFound, parse } from '../../lib/errors.js';
import { getEntitlements } from '../../lib/guild-cache.js';

/** Gewinnspiele, Zählkanal, Quiz, Statistik-Kanäle und Server-Backups. */
export async function guildActivityRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /* ---------------------------------------------------------------- Gewinnspiele */
  app.get('/giveaways', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const rows = await prisma.giveaway.findMany({
      where: { guildId },
      orderBy: [{ status: 'asc' }, { endsAt: 'desc' }],
      take: 100,
      include: { _count: { select: { entries: true } } },
    });
    return rows.map(({ _count, ...g }) => ({ ...g, entries: _count.entries }));
  });

  app.post('/giveaways', async (req, reply) => {
    const { guildId } = req.params as { guildId: string };
    const input = parse(giveawayInputSchema, req.body);
    const active = await prisma.giveaway.count({ where: { guildId, status: 'RUNNING' } });
    assertWithinLimit(await getEntitlements(app, guildId), 'giveaways.active', active);
    await assertChannelTypes(app, guildId, [input.channelId], [0, 5]);
    const hostId = req.session!.userId;
    const res = await sendBotCommand(app, { type: 'giveaway.start', guildId, hostId, input });
    const data = res.data as { id: string; url: string };
    await audit(app, { guildId, actorId: hostId, action: 'giveaways.start', target: data.id });
    return reply.code(201).send(data);
  });

  app.post('/giveaways/:id/:action', async (req, reply) => {
    const { guildId, id, action } = req.params as { guildId: string; id: string; action: string };
    const op = parse(z.enum(['end', 'reroll', 'cancel']), action);
    if (!(await prisma.giveaway.findFirst({ where: { id, guildId } }))) throw notFound(t('Gewinnspiel'));
    await sendBotCommand(app, { type: `giveaway.${op}`, guildId, giveawayId: id });
    await audit(app, { guildId, actorId: req.session!.userId, action: `giveaways.${op}`, target: id });
    return reply.code(204).send();
  });

  /* ---------------------------------------------------------------- Zählkanal und Quiz */
  app.get('/counting', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const s = await prisma.countingState.findUnique({ where: { guildId } });
    return { current: s?.current ?? 0, record: s?.record ?? 0, channelId: s?.channelId ?? null };
  });

  app.get('/quiz/scores', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.quizScore.findMany({
      where: { guildId },
      orderBy: [{ points: 'desc' }, { correct: 'desc' }],
      take: 50,
      select: { userId: true, points: true, correct: true },
    });
  });

  app.delete('/quiz/scores', async (req, reply) => {
    const { guildId } = req.params as { guildId: string };
    await prisma.quizScore.deleteMany({ where: { guildId } });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'quiz.reset' });
    return reply.code(204).send();
  });

  /* ---------------------------------------------------------------- Mitspielersuche und Frage des Tages */
  app.get('/lfg', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.lfgPost.findMany({
      where: { guildId, closedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  });

  app.post('/lfg/:id/close', async (req, reply) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    if (!(await prisma.lfgPost.findFirst({ where: { id, guildId } }))) throw notFound(t('Mitspielersuche'));
    await sendBotCommand(app, { type: 'lfg.close', guildId, lfgId: id });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'lfg.close', target: id });
    return reply.code(204).send();
  });

  app.get('/qotd', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const s = await prisma.qotdState.findUnique({ where: { guildId } });
    return { lastQuestion: s?.lastQuestion ?? null, lastPostedAt: s?.lastPostedAt ?? null };
  });

  app.post('/qotd/post', async (req, reply) => {
    const { guildId } = req.params as { guildId: string };
    const res = await sendBotCommand(app, { type: 'qotd.post', guildId });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'qotd.post' });
    return reply.code(201).send(res.data);
  });

  /* ---------------------------------------------------------------- Statistik-Kanäle */
  /** Sofort abgleichen; anders als beim Speichern kommen Fehler von Discord zurück. */
  app.post('/stat-channels/sync', async (req, reply) => {
    const { guildId } = req.params as { guildId: string };
    await sendBotCommand(app, { type: 'statChannels.sync', guildId });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'statChannels.sync' });
    return reply.code(204).send();
  });

  /* ---------------------------------------------------------------- Server-Backups */
  const summary = {
    id: true,
    name: true,
    createdBy: true,
    automatic: true,
    roleCount: true,
    channelCount: true,
    restore: true,
    createdAt: true,
  } as const;
  const findBackup = async (guildId: string, id: string) => {
    const row = await prisma.guildBackup.findFirst({ where: { id, guildId }, select: summary });
    if (!row) throw notFound(t('Backup'));
    return row;
  };

  app.get('/backups', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.guildBackup.findMany({
      where: { guildId },
      orderBy: { createdAt: 'desc' },
      select: summary,
    });
  });

  app.post('/backups', async (req, reply) => {
    const { guildId } = req.params as { guildId: string };
    const { name } = parse(z.object({ name: z.string().trim().min(1).max(80) }), req.body);
    const count = await prisma.guildBackup.count({ where: { guildId } });
    assertWithinLimit(await getEntitlements(app, guildId), 'backups.count', count);
    const actorId = req.session!.userId;
    const res = await sendBotCommand(app, { type: 'backup.create', guildId, actorId, name });
    const data = res.data as { id: string };
    await audit(app, { guildId, actorId, action: 'backups.create', target: data.id });
    return reply.code(201).send(data);
  });

  // Ansehen, Wiederherstellen und Löschen prüft der Bot live auf das Recht „Administrator“:
  // Zugang zum Dashboard reicht nicht, sonst ließen sich darüber Rollen mit mehr Rechten anlegen.
  app.get('/backups/:id/preview', async (req) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    await findBackup(guildId, id);
    const res = await sendBotCommand(app, {
      type: 'backup.preview',
      guildId,
      actorId: req.session!.userId,
      backupId: id,
    });
    return res.data;
  });

  app.post('/backups/:id/restore', async (req, reply) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    const { settings } = parse(z.object({ settings: z.boolean() }), req.body);
    await findBackup(guildId, id);
    const actorId = req.session!.userId;
    await sendBotCommand(app, { type: 'backup.restore', guildId, actorId, backupId: id, settings });
    await audit(app, { guildId, actorId, action: 'backups.restore', target: id, metadata: { settings } });
    return reply.code(202).send({ started: true });
  });

  app.delete('/backups/:id', async (req, reply) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    await findBackup(guildId, id);
    const actorId = req.session!.userId;
    await sendBotCommand(app, { type: 'backup.authorize', guildId, actorId, backupId: id });
    await prisma.guildBackup.deleteMany({ where: { id, guildId } });
    await audit(app, { guildId, actorId, action: 'backups.delete', target: id });
    return reply.code(204).send();
  });
}
