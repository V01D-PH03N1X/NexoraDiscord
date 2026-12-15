import type { FastifyInstance } from 'fastify';

export async function healthRoutes(app: FastifyInstance) {
  app.get('/health', { config: { rateLimit: false } }, async () => ({
    status: 'ok',
    uptime: process.uptime(),
  }));

  /** Readiness: prüft Datenbank und Redis. */
  app.get('/ready', { config: { rateLimit: false } }, async (_req, reply) => {
    const checks: Record<string, boolean> = {};
    try {
      await app.deps.prisma.$queryRaw`SELECT 1`;
      checks.database = true;
    } catch {
      checks.database = false;
    }
    try {
      checks.redis = (await app.deps.redis.ping()) === 'PONG';
    } catch {
      checks.redis = false;
    }
    const ok = Object.values(checks).every(Boolean);
    return reply.status(ok ? 200 : 503).send({ status: ok ? 'ready' : 'degraded', checks });
  });
}
