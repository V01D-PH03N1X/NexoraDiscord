import { CHANNELS, type DashboardEvent } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from '@fastify/websocket';
import { liveSockets } from '../lib/metrics.js';
import { assertGuildAccess } from '../lib/users.js';

/**
 * WebSocket für Live-Updates im Dashboard. Ein gemeinsamer Redis-Subscriber verteilt Ereignisse
 * an alle Sockets, die einen Server abonniert haben. Authentifizierung über das Session-Cookie.
 */
export async function liveRoutes(app: FastifyInstance) {
  const sockets = new Map<string, Set<WebSocket>>();
  await app.deps.redisSub.subscribe(CHANNELS.dashboardEvent);
  app.deps.redisSub.on('message', (channel, raw) => {
    if (channel !== CHANNELS.dashboardEvent) return;
    const ev = JSON.parse(raw) as DashboardEvent;
    for (const ws of sockets.get(ev.guildId) ?? []) if (ws.readyState === ws.OPEN) ws.send(raw);
  });

  app.get('/live/:guildId', { websocket: true }, async (socket, req) => {
    const { guildId } = req.params as { guildId: string };
    try {
      if (!req.session) throw new Error('unauthorized');
      // Origin prüfen (Cross-Site-WebSocket-Hijacking verhindern)
      const origin = req.headers.origin;
      if (origin && origin !== new URL(app.deps.env.PUBLIC_DASHBOARD_URL).origin) throw new Error('origin');
      await assertGuildAccess(app, req.session.userId, guildId);
    } catch {
      socket.close(4401, 'unauthorized');
      return;
    }
    const set = sockets.get(guildId) ?? new Set();
    set.add(socket);
    sockets.set(guildId, set);
    liveSockets.inc();
    const ping = setInterval(() => socket.ping(), 30_000);
    socket.on('close', () => {
      clearInterval(ping);
      liveSockets.dec();
      set.delete(socket);
      if (set.size === 0) sockets.delete(guildId);
    });
  });
}
