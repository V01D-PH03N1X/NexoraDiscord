import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import { cacheKeys } from '@nexora/shared';
import Fastify, { type FastifyBaseLogger, type FastifyInstance } from 'fastify';
import type { AppDeps } from './lib/context.js';
import { ApiError, errorHandler } from './lib/errors.js';
import { assertCsrf, loadSession } from './lib/session.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { billingRoutes } from './routes/billing.js';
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

  await app.register(helmet, { contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'same-site' } });
  await app.register(cookie, { secret: deps.env.SESSION_SECRET });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    redis: deps.env.NODE_ENV === 'test' ? undefined : deps.redis,
    keyGenerator: (req) => req.session?.userId ?? req.ip,
    errorResponseBuilder: (_req, ctx) => ({ statusCode: 429, error: 'RATE_LIMITED', message: `Zu viele Anfragen. Bitte in ${Math.ceil(ctx.ttl / 1000)}s erneut versuchen.` }),
  });
  await app.register(websocket);

  app.addHook('onRequest', async (req) => {
    await loadSession(app, req);
    assertCsrf(app, req);
    const maintenance = await deps.redis.get(cacheKeys.maintenance);
    if (maintenance && !req.url.startsWith('/admin') && !req.url.startsWith('/health') && !req.url.startsWith('/auth') && req.url !== '/me') {
      const isAdmin = req.session && deps.env.PLATFORM_ADMIN_IDS.includes(req.session.userId);
      if (!isAdmin) throw new ApiError(503, 'MAINTENANCE', maintenance);
    }
  });

  await app.register(healthRoutes);
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(meRoutes);
  await app.register(guildRoutes, { prefix: '/guilds' });
  await app.register(billingRoutes, { prefix: '/billing' });
  await app.register(adminRoutes, { prefix: '/admin' });
  await app.register(liveRoutes);
  return app;
}
