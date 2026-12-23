import './lib/i18n.js';
import { httpDuration, httpRequests } from './lib/metrics.js';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { withLocale } from '@nexora/config';
import { LOCALE_COOKIE, cacheKeys, isLocale, pickLocale, t } from '@nexora/shared';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import type { AppDeps } from './lib/context.js';
import { ApiError, errorHandler } from './lib/errors.js';
import { assertCsrf, loadSession } from './lib/session.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { billingRoutes } from './routes/billing.js';
import { contractRoutes } from './routes/contracts.js';
import { guildRoutes } from './routes/guilds.js';
import { healthRoutes } from './routes/health.js';
import { meRoutes } from './routes/me.js';
import { liveRoutes } from './routes/live.js';

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({
    loggerInstance: deps.logger as FastifyBaseLogger,
    trustProxy: true,
    bodyLimit: 3 * 1024 * 1024,
  });
  app.decorate('deps', deps);
  app.decorateRequest('session', null);
  app.decorateRequest('sessionId', null);
  app.setErrorHandler(errorHandler);

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  await app.register(cookie, { secret: deps.env.SESSION_SECRET });
  // Sprache der Antworten: Cookie aus dem Dashboard, sonst Accept-Language. Synchroner Hook mit done(),
  // damit alle folgenden Hooks und der Handler im selben AsyncLocalStorage-Kontext laufen.
  app.addHook('onRequest', (req, _reply, done) => {
    const cookieLang = req.cookies[LOCALE_COOKIE];
    const locale = isLocale(cookieLang) ? cookieLang : pickLocale(req.headers['accept-language']);
    withLocale(locale, done);
  });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    redis: deps.env.NODE_ENV === 'test' ? undefined : deps.redis,
    keyGenerator: (req) => req.session?.userId ?? req.ip,
    errorResponseBuilder: (_req, ctx) => ({
      statusCode: 429,
      error: 'RATE_LIMITED',
      message: t('Zu viele Anfragen. Bitte in {v}s erneut versuchen.', { v: Math.ceil(ctx.ttl / 1000) }),
    }),
  });
  await app.register(websocket);

  // Metriken: Route als Muster (z. B. /guilds/:guildId/...), damit IDs keine Label-Explosion erzeugen
  app.addHook('onResponse', async (req, reply) => {
    const route = req.routeOptions.url ?? 'unmatched';
    httpRequests.inc({ method: req.method, route, status: String(reply.statusCode) });
    httpDuration.observe({ method: req.method, route }, reply.elapsedTime / 1000);
  });
  app.addHook('onRequest', async (req) => {
    await loadSession(app, req);
    assertCsrf(app, req);
    const maintenance = await deps.redis.get(cacheKeys.maintenance);
    if (
      maintenance &&
      !req.url.startsWith('/admin') &&
      !req.url.startsWith('/health') &&
      !req.url.startsWith('/auth') &&
      // Kündigung und Widerruf müssen ständig erreichbar sein (§§ 312k, 356a BGB)
      !req.url.startsWith('/contracts') &&
      req.url !== '/me'
    ) {
      const isAdmin = req.session && deps.env.PLATFORM_ADMIN_IDS.includes(req.session.userId);
      if (!isAdmin) throw new ApiError(503, 'MAINTENANCE', maintenance);
    }
  });

  await app.register(healthRoutes);
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(meRoutes);
  await app.register(guildRoutes, { prefix: '/guilds' });
  await app.register(billingRoutes, { prefix: '/billing' });
  await app.register(contractRoutes, { prefix: '/contracts' });
  await app.register(adminRoutes, { prefix: '/admin' });
  await app.register(liveRoutes);
  return app;
}
