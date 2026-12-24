import {
  t,
  cacheKeys,
  upcomingBirthdays,
  levelFromXp,
  validateBirthday,
  type AutoPurgeStatus,
} from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../../lib/audit.js';
import { sendBotCommand } from '../../lib/bot-bridge.js';
import { assertGuildChannels } from '../../lib/discord-data.js';
import { badRequest, notFound, parse } from '../../lib/errors.js';
import { getSettings, publishConfigChange } from '../../lib/guild-cache.js';

const snow = z.string().regex(/^\d{17,20}$/);

export async function guildCommunityRoutes(app: FastifyInstance) {
  const { prisma } = app.deps;

  /* ---------------------------------------------------------------- Levels */
  app.get('/levels/leaderboard', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const q = parse(
      z.object({
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(100).default(50),
      }),
      req.query,
    );
    const settings = await getSettings(app, guildId);
    const where = { guildId, excluded: false };
    const [rows, total] = await Promise.all([
      prisma.levelMember.findMany({
        where,
        orderBy: { xp: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      prisma.levelMember.count({ where }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((r, i) => ({
        rank: (q.page - 1) * q.pageSize + i + 1,
        userId: r.userId,
        xp: r.xp,
        messages: r.messages,
        ...levelFromXp(r.xp, settings.configs.levels.curve),
      })),
    };
  });

  /** XP manuell setzen/ändern oder Benutzer ausschließen. */
  app.patch('/levels/members/:userId', async (req) => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    parse(snow, userId);
    const body = parse(
      z.object({
        setXp: z.number().int().min(0).max(100_000_000).optional(),
        addXp: z.number().int().min(-100_000_000).max(100_000_000).optional(),
        excluded: z.boolean().optional(),
      }),
      req.body,
    );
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
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: 'levels.edit',
      target: userId,
      metadata: body,
    });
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
    const q = parse(
      z.object({ status: z.enum(['PENDING', 'APPROVED', 'DENIED', 'CONSIDERED', 'IMPLEMENTED']).optional() }),
      req.query,
    );
    const rows = await prisma.suggestion.findMany({
      where: { guildId, ...(q.status ? { status: q.status } : {}) },
      orderBy: { number: 'desc' },
      take: 200,
    });
    // Anonyme Vorschläge: Autor wird auch im Dashboard nicht offengelegt.
    return rows.map((r) => ({ ...r, authorId: r.anonymous ? null : r.authorId }));
  });

  app.post('/suggestions/:id/decision', async (req) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    const body = parse(
      z.object({
        status: z.enum(['APPROVED', 'DENIED', 'CONSIDERED', 'IMPLEMENTED']),
        reason: z.string().max(1000).nullable().default(null),
      }),
      req.body,
    );
    const s = await prisma.suggestion.findFirst({ where: { id, guildId } });
    if (!s) throw notFound(t('Vorschlag'));
    await sendBotCommand(app, {
      type: 'suggestion.decide',
      guildId,
      suggestionId: id,
      status: body.status,
      reason: body.reason,
      moderatorId: req.session!.userId,
    });
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: 'suggestions.decide',
      target: id,
      metadata: body,
    });
    return prisma.suggestion.findUniqueOrThrow({ where: { id } });
  });

  /* ---------------------------------------------------------------- Tickets */
  app.get('/tickets', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const q = parse(z.object({ status: z.enum(['OPEN', 'CLOSED']).optional() }), req.query);
    return prisma.ticket.findMany({
      where: { guildId, ...(q.status ? { status: q.status } : {}) },
      orderBy: { number: 'desc' },
      take: 200,
    });
  });

  /** Nachricht zum Öffnen neu senden, z. B. wenn sie gelöscht wurde. Fehler von Discord kommen zurück. */
  app.post('/tickets/panel', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const res = await sendBotCommand(app, { type: 'ticket.panel', guildId });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'tickets.panel' });
    return res.data as { url: string };
  });

  app.post('/tickets/:id/close', async (req, reply) => {
    const { guildId, id } = req.params as { guildId: string; id: string };
    const { reason } = parse(
      z.object({ reason: z.string().trim().max(500).nullable().default(null) }),
      req.body,
    );
    const row = await prisma.ticket.findFirst({ where: { id, guildId, status: 'OPEN' } });
    if (!row) throw notFound(t('Ticket'));
    await sendBotCommand(app, {
      type: 'ticket.close',
      guildId,
      ticketId: id,
      moderatorId: req.session!.userId,
      reason: reason || null,
    });
    await audit(app, { guildId, actorId: req.session!.userId, action: 'tickets.close', target: id });
    return reply.code(204).send();
  });

  /* ---------------------------------------------------------------- Starboard */
  app.get('/starboard', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.starboardEntry.findMany({
      where: { guildId, starboardMessageId: { not: null } },
      orderBy: { stars: 'desc' },
      take: 100,
    });
  });

  /* ---------------------------------------------------------------- Temp Voice */
  app.get('/temp-channels', async (req) => {
    const { guildId } = req.params as { guildId: string };
    return prisma.tempChannel.findMany({ where: { guildId }, orderBy: { createdAt: 'desc' } });
  });

  /** Aktiven temporären Kanal schließen (der Bot löscht ihn in Discord). */
  app.delete('/temp-channels/:channelId', async (req, reply) => {
    const { guildId, channelId } = req.params as { guildId: string; channelId: string };
    parse(snow, channelId);
    const row = await prisma.tempChannel.findFirst({ where: { guildId, channelId } });
    if (!row) throw notFound(t('Kanal'));
    await sendBotCommand(app, { type: 'tempVoice.delete', guildId, channelId });
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: 'tempVoice.delete',
      target: channelId,
    });
    return reply.code(204).send();
  });

  /** Zentrales Steuerungs-Interface in einen Textkanal senden. */
  app.post('/temp-channels/interface', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const body = parse(z.object({ channelId: snow }), req.body);
    await assertGuildChannels(app, guildId, [body.channelId]);
    const res = await sendBotCommand(app, {
      type: 'tempVoice.sendInterface',
      guildId,
      channelId: body.channelId,
    });
    await audit(app, {
      guildId,
      actorId: req.session!.userId,
      action: 'tempVoice.interface',
      target: body.channelId,
    });
    return res.data as { messageId: string; url: string };
  });

  /* ---------------------------------------------------------------- AutoPurge */
  /** Letztes Ergebnis je Kanal, damit fehlende Rechte im Dashboard sichtbar sind. */
  app.get('/auto-purge/status', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const { rules } = (await getSettings(app, guildId)).configs.autoPurge;
    if (rules.length === 0) return {};
    const raw = await app.deps.redis.mget(rules.map((r) => cacheKeys.autoPurgeStatus(r.channelId)));
    return Object.fromEntries(
      rules.flatMap((r, i) => (raw[i] ? [[r.channelId, JSON.parse(raw[i]) as AutoPurgeStatus]] : [])),
    );
  });

  /* ---------------------------------------------------------------- Geburtstage */
  app.get('/birthdays', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const settings = await getSettings(app, guildId);
    const rows = await prisma.birthday.findMany({ where: { guildId }, take: 5000 });
    const { general, birthdays } = settings.configs;
    return upcomingBirthdays(rows, new Date(), general.timezone, birthdays.useMemberTimezone).map((b) => ({
      userId: b.userId,
      username: b.username,
      month: b.month,
      day: b.day,
      // Geburtsjahr wird im Dashboard nicht angezeigt (Datensparsamkeit) – nur ob eines hinterlegt ist
      hasYear: b.year !== null,
      timezone: b.timezone,
      daysUntil: b.daysUntil,
    }));
  });

  app.put('/birthdays/:userId', async (req) => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    parse(snow, userId);
    const body = parse(
      z.object({
        month: z.number().int(),
        day: z.number().int(),
        year: z.number().int().nullable().default(null),
      }),
      req.body,
    );
    const invalid = validateBirthday(body.month, body.day, body.year);
    if (invalid) throw badRequest(invalid);
    const member = (await app.deps.discord.getMember(guildId, userId).catch(() => null)) as {
      nick?: string | null;
      user?: { username: string; global_name?: string | null };
    } | null;
    if (!member?.user) throw badRequest(t('Dieses Mitglied ist nicht auf dem Server'));
    const username = member.nick ?? member.user.global_name ?? member.user.username;
    const existing = await prisma.birthday.findUnique({ where: { guildId_userId: { guildId, userId } } });
    const changed = !existing || existing.month !== body.month || existing.day !== body.day;
    const data = {
      username,
      month: body.month,
      day: body.day,
      year: body.year,
      ...(changed ? { lastAnnouncedYear: null } : {}),
    };
    await prisma.birthday.upsert({
      where: { guildId_userId: { guildId, userId } },
      create: { guildId, userId, ...data },
      update: data,
    });
    await publishConfigChange(app, guildId, 'birthdays', req.session!.userId);
    await audit(app, { guildId, actorId: req.session!.userId, action: 'birthday.set', target: userId });
    return { ok: true };
  });

  app.delete('/birthdays/:userId', async (req, reply) => {
    const { guildId, userId } = req.params as { guildId: string; userId: string };
    parse(snow, userId);
    const res = await prisma.birthday.deleteMany({ where: { guildId, userId } });
    if (res.count === 0) throw notFound(t('Geburtstag'));
    await publishConfigChange(app, guildId, 'birthdays', req.session!.userId);
    await audit(app, { guildId, actorId: req.session!.userId, action: 'birthday.delete', target: userId });
    return reply.code(204).send();
  });
}
