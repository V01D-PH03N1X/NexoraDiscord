import { t, FEATURES, cacheKeys } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { processDeclaration } from '../lib/contracts.js';
import { badRequest, forbidden, notFound, parse } from '../lib/errors.js';
import { invalidateEntitlements } from '../lib/guild-cache.js';
import { destroyUserSessions, requireSession } from '../lib/session.js';
import { isPlatformAdmin } from '../lib/users.js';

const snow = z.string().regex(/^\d{17,20}$/);
const page = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().max(100).optional(),
});

/** Interner Administrationsbereich – nur für IDs aus PLATFORM_ADMIN_IDS. */
export async function adminRoutes(app: FastifyInstance) {
  const { prisma, redis } = app.deps;

  app.addHook('preHandler', async (req) => {
    const s = requireSession(req);
    if (!isPlatformAdmin(app, s.userId)) throw forbidden(t('Nur für Plattform-Administratoren'));
  });
  const actor = (req: { session: { userId: string } | null }) => req.session!.userId;

  app.get('/status', async () => {
    const [users, guilds, activeGuilds, subs, errors24h, shardRaw, maintenance] = await Promise.all([
      prisma.user.count(),
      prisma.guild.count(),
      prisma.guild.count({ where: { botPresent: true } }),
      prisma.subscription.groupBy({ by: ['tier', 'status'], _count: { _all: true } }),
      prisma.errorLog.count({ where: { createdAt: { gte: new Date(Date.now() - 86_400_000) } } }),
      redis.hgetall(cacheKeys.shardStatus),
      redis.get(cacheKeys.maintenance),
    ]);
    const shards = Object.entries(shardRaw).map(([id, v]) => ({
      id: Number(id),
      ...(JSON.parse(v) as object),
    }));
    const mem = process.memoryUsage();
    return {
      users,
      guilds,
      activeGuilds,
      subscriptions: subs.map((s) => ({ tier: s.tier, status: s.status, count: s._count._all })),
      errors24h,
      shards,
      maintenance,
      api: { uptime: process.uptime(), rssMb: Math.round(mem.rss / 1e6) },
    };
  });

  app.get('/users', async (req) => {
    const q = parse(page, req.query);
    const where = q.q
      ? { OR: [{ id: q.q }, { username: { contains: q.q, mode: 'insensitive' as const } }] }
      : {};
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { lastLoginAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true,
          username: true,
          globalName: true,
          avatar: true,
          blocked: true,
          blockedReason: true,
          createdAt: true,
          lastLoginAt: true,
          subscriptions: { select: { id: true, tier: true, status: true, provider: true } },
        },
      }),
      prisma.user.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });

  /** Missbrauch: Benutzer sperren/entsperren (beendet alle Sitzungen). */
  app.post('/users/:userId/block', async (req) => {
    const { userId } = req.params as { userId: string };
    const body = parse(z.object({ blocked: z.boolean(), reason: z.string().max(500).optional() }), req.body);
    await prisma.user.update({
      where: { id: parse(snow, userId) },
      data: { blocked: body.blocked, blockedReason: body.reason ?? null },
    });
    if (body.blocked) await destroyUserSessions(app, userId);
    await audit(app, {
      actorId: actor(req),
      action: body.blocked ? 'admin.user.block' : 'admin.user.unblock',
      target: userId,
      metadata: body,
    });
    return { ok: true };
  });

  app.get('/guilds', async (req) => {
    const q = parse(page, req.query);
    const where = q.q ? { OR: [{ id: q.q }, { name: { contains: q.q, mode: 'insensitive' as const } }] } : {};
    const [items, total] = await Promise.all([
      prisma.guild.findMany({
        where,
        orderBy: { memberCount: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { premium: true, overrides: true },
      }),
      prisma.guild.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });

  /** Manuelle Premium-Vergabe an einen Server. */
  app.put('/guilds/:guildId/premium', async (req) => {
    const { guildId } = req.params as { guildId: string };
    const body = parse(
      z.object({
        tier: z.enum(['FREE', 'PREMIUM', 'PREMIUM_PLUS']),
        expiresAt: z.coerce.date().nullable().default(null),
        note: z.string().max(500).optional(),
      }),
      req.body,
    );
    const guild = await prisma.guild.findUnique({ where: { id: parse(snow, guildId) } });
    if (!guild) throw notFound(t('Server'));
    if (body.tier === 'FREE') await prisma.guildPremium.deleteMany({ where: { guildId } });
    else
      await prisma.guildPremium.upsert({
        where: { guildId },
        create: {
          guildId,
          tier: body.tier,
          expiresAt: body.expiresAt,
          grantedById: actor(req),
          note: body.note ?? null,
        },
        update: {
          tier: body.tier,
          expiresAt: body.expiresAt,
          grantedById: actor(req),
          note: body.note ?? null,
          subscriptionId: null,
        },
      });
    await invalidateEntitlements(app, guildId);
    await audit(app, { guildId, actorId: actor(req), action: 'admin.premium.set', metadata: body });
    return { ok: true };
  });

  /** Manuelles Abonnement für einen Benutzer (z. B. Partner, Gewinnspiel). */
  app.post('/users/:userId/subscriptions', async (req, reply) => {
    const { userId } = req.params as { userId: string };
    const body = parse(
      z.object({
        tier: z.enum(['PREMIUM', 'PREMIUM_PLUS']),
        currentPeriodEnd: z.coerce.date().nullable().default(null),
        note: z.string().max(500).optional(),
      }),
      req.body,
    );
    const sub = await prisma.subscription.create({
      data: {
        userId: parse(snow, userId),
        tier: body.tier,
        provider: 'manual',
        currentPeriodEnd: body.currentPeriodEnd,
        grantedById: actor(req),
        note: body.note ?? null,
      },
    });
    await audit(app, {
      actorId: actor(req),
      action: 'admin.subscription.grant',
      target: userId,
      metadata: body,
    });
    return reply.status(201).send(sub);
  });

  app.delete('/subscriptions/:id', async (req, reply) => {
    const { id } = req.params as { id: string };
    const sub = await prisma.subscription.findUnique({ where: { id }, include: { guilds: true } });
    if (!sub) throw notFound(t('Abonnement'));
    if (sub.provider !== 'manual')
      return reply
        .status(400)
        .send({ error: 'BAD_REQUEST', message: t('Stripe-Abos bitte über Stripe kündigen') });
    await prisma.subscription.update({ where: { id }, data: { status: 'CANCELED' } });
    await prisma.guildPremium.deleteMany({ where: { subscriptionId: id } });
    for (const g of sub.guilds) await invalidateEntitlements(app, g.guildId);
    await audit(app, { actorId: actor(req), action: 'admin.subscription.revoke', target: id });
    return reply.status(204).send();
  });

  /** Individuelle Limit-Erweiterungen. */
  app.put('/guilds/:guildId/overrides/:feature', async (req) => {
    const { guildId, feature } = req.params as { guildId: string; feature: string };
    if (!(feature in FEATURES)) throw notFound(t('Feature'));
    const body = parse(
      z.object({ limit: z.number().int().min(0).max(1_000_000), note: z.string().max(500).optional() }),
      req.body,
    );
    await prisma.entitlementOverride.upsert({
      where: { guildId_feature: { guildId, feature } },
      create: { guildId, feature, limit: body.limit, note: body.note ?? null, createdById: actor(req) },
      update: { limit: body.limit, note: body.note ?? null },
    });
    await invalidateEntitlements(app, guildId);
    await audit(app, {
      guildId,
      actorId: actor(req),
      action: 'admin.override.set',
      target: feature,
      metadata: body,
    });
    return { ok: true };
  });

  app.delete('/guilds/:guildId/overrides/:feature', async (req, reply) => {
    const { guildId, feature } = req.params as { guildId: string; feature: string };
    await prisma.entitlementOverride.deleteMany({ where: { guildId, feature } });
    await invalidateEntitlements(app, guildId);
    return reply.status(204).send();
  });

  /* ---------------------------------------------------------------- Feature-Flags & globale Konfiguration */
  app.get('/feature-flags', async () => prisma.featureFlag.findMany({ orderBy: { key: 'asc' } }));
  app.put('/feature-flags/:key', async (req) => {
    const { key } = req.params as { key: string };
    const body = parse(
      z.object({
        enabled: z.boolean(),
        description: z.string().max(300).optional(),
        guildIds: z.array(snow).max(1000).default([]),
      }),
      req.body,
    );
    const flag = await prisma.featureFlag.upsert({
      where: { key: parse(z.string().regex(/^[a-z0-9_.-]{2,64}$/), key) },
      create: { key, ...body },
      update: body,
    });
    // Bots laden die Server-Konfiguration neu (Notschalter wirken sofort)
    await redis.publish('nexora:config:invalidate', JSON.stringify({ guildId: '*', scope: 'flags' }));
    await audit(app, { actorId: actor(req), action: 'admin.flag.set', target: key, metadata: body });
    return flag;
  });

  app.get('/config', async () => prisma.globalConfig.findMany());
  app.put('/config/:key', async (req) => {
    const { key } = req.params as { key: string };
    const allowed = z.enum(['automod.slurList', 'announcement']);
    const k = parse(allowed, key);
    const value =
      k === 'automod.slurList'
        ? parse(z.array(z.string().min(1).max(100)).max(5000), (req.body as { value?: unknown })?.value)
        : parse(z.string().max(2000), (req.body as { value?: unknown })?.value);
    const row = await prisma.globalConfig.upsert({
      where: { key: k },
      create: { key: k, value },
      update: { value },
    });
    await redis.publish('nexora:config:invalidate', JSON.stringify({ guildId: '*', scope: 'global' }));
    await audit(app, { actorId: actor(req), action: 'admin.config.set', target: k });
    return row;
  });

  /** Wartungsmodus: API antwortet für Nicht-Admins mit 503, Bot ignoriert Befehle mit Hinweis. */
  app.put('/maintenance', async (req) => {
    const body = parse(
      z.object({
        enabled: z.boolean(),
        message: z
          .string()
          .max(300)
          .default(t('Yukora wird gerade gewartet. Bitte versuche es später erneut.')),
      }),
      req.body,
    );
    if (body.enabled) await redis.set(cacheKeys.maintenance, body.message);
    else await redis.del(cacheKeys.maintenance);
    await audit(app, { actorId: actor(req), action: 'admin.maintenance', metadata: body });
    return body;
  });

  /** Kündigungen und Widerrufe; offene zuerst. */
  app.get('/declarations', async () => {
    const [open, rest] = await Promise.all([
      prisma.contractDeclaration.findMany({
        where: { status: { in: ['REVIEW', 'AWAITING'] } },
        orderBy: { createdAt: 'asc' },
        take: 100,
      }),
      prisma.contractDeclaration.findMany({
        where: { status: { notIn: ['REVIEW', 'AWAITING'] } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    return [...open, ...rest];
  });

  /**
   * `approve` führt aus: Widerruf mit voller Erstattung, außerordentliche Kündigung sofort mit anteiliger
   * Erstattung. `close` schließt ab; eine bereits vorgemerkte ordentliche Kündigung bleibt bestehen.
   */
  app.post('/declarations/:id/:action', async (req) => {
    const { id, action } = parse(
      z.object({ id: z.string().max(50), action: z.enum(['approve', 'close']) }),
      req.params,
    );
    const { stripeSubscriptionId } = parse(
      z.object({
        stripeSubscriptionId: z
          .string()
          .regex(/^sub_\w+$/)
          .optional(),
      }),
      req.body ?? {},
    );
    const row = await prisma.contractDeclaration.findUnique({ where: { id } });
    if (!row || !['REVIEW', 'AWAITING'].includes(row.status)) throw notFound(t('Offene Erklärung'));
    const subId = row.stripeSubscriptionId ?? stripeSubscriptionId;
    if (action === 'approve' && !subId) throw badRequest(t('Bitte gib die Abo-ID aus Stripe an (sub_…)'));
    const { count } = await prisma.contractDeclaration.updateMany({
      where: { id, status: row.status },
      data:
        action === 'approve'
          ? {
              status: 'PENDING',
              approved: true,
              stripeSubscriptionId: subId,
              lastError: null,
              outcomeSentAt: null,
            }
          : { status: row.kind === 'CANCEL' && row.endsAt ? 'SCHEDULED' : 'DONE' },
    });
    if (count === 0) throw notFound(t('Offene Erklärung'));
    await audit(app, { actorId: actor(req), action: `contract.${action}`, target: id });
    if (action === 'approve') await processDeclaration(app, id);
    return prisma.contractDeclaration.findUnique({ where: { id } });
  });

  app.get('/errors', async (req) => {
    const q = parse(page, req.query);
    const [items, total] = await Promise.all([
      prisma.errorLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      prisma.errorLog.count(),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });

  app.get('/audit', async (req) => {
    const q = parse(page, req.query);
    const where = q.q ? { OR: [{ actorId: q.q }, { guildId: q.q }, { action: { startsWith: q.q } }] } : {};
    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
      prisma.auditLog.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });

  /** Missbrauchserkennung: auffällige Muster der letzten 24 h. */
  app.get('/abuse', async () => {
    const since = new Date(Date.now() - 86_400_000);
    const [topActors, rapidLogins] = await Promise.all([
      prisma.auditLog.groupBy({
        by: ['actorId'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
        orderBy: { _count: { actorId: 'desc' } },
        take: 20,
      }),
      prisma.auditLog.groupBy({
        by: ['actorId'],
        where: { createdAt: { gte: since }, action: 'auth.login' },
        _count: { _all: true },
        having: { actorId: { _count: { gt: 20 } } },
      }),
    ]);
    return {
      topActors: topActors.map((a) => ({
        actorId: a.actorId,
        actions: a._count._all,
        suspicious: a._count._all > 2000,
      })),
      rapidLogins: rapidLogins.map((a) => ({ actorId: a.actorId, logins: a._count._all })),
    };
  });
}
