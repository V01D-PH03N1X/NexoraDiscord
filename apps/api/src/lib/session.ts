import { t, cacheKeys } from '@nexora/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { SessionData } from './context.js';
import { randomToken, safeEqual } from './crypto.js';
import { ApiError, unauthorized } from './errors.js';

export const SESSION_COOKIE = 'nx_sid';
const SESSION_TTL_SECONDS = 7 * 86400;

export async function createSession(
  app: FastifyInstance,
  reply: FastifyReply,
  userId: string,
): Promise<SessionData> {
  const sid = randomToken(32);
  const data: SessionData = { userId, csrf: randomToken(24), createdAt: Date.now() };
  await app.deps.redis.set(cacheKeys.session(sid), JSON.stringify(data), 'EX', SESSION_TTL_SECONDS);
  reply.setCookie(SESSION_COOKIE, sid, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: app.deps.env.COOKIE_SECURE || app.deps.env.NODE_ENV === 'production',
    signed: true,
    maxAge: SESSION_TTL_SECONDS,
  });
  return data;
}

export async function destroySession(
  app: FastifyInstance,
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (req.sessionId) await app.deps.redis.del(cacheKeys.session(req.sessionId));
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Alle Sitzungen eines Benutzers beenden (z. B. bei Sperrung oder Datenlöschung). */
export async function destroyUserSessions(app: FastifyInstance, userId: string): Promise<number> {
  let cursor = '0';
  let removed = 0;
  do {
    const [next, keys] = await app.deps.redis.scan(cursor, 'MATCH', cacheKeys.session('*'), 'COUNT', 200);
    cursor = next;
    for (const key of keys) {
      const raw = await app.deps.redis.get(key);
      if (raw && (JSON.parse(raw) as SessionData).userId === userId) {
        await app.deps.redis.del(key);
        removed++;
      }
    }
  } while (cursor !== '0');
  return removed;
}

/** Lädt die Sitzung aus dem signierten Cookie und verlängert sie gleitend. */
export async function loadSession(app: FastifyInstance, req: FastifyRequest): Promise<void> {
  req.session = null;
  req.sessionId = null;
  const raw = req.cookies[SESSION_COOKIE];
  if (!raw) return;
  const unsigned = req.unsignCookie(raw);
  if (!unsigned.valid || !unsigned.value) return;
  const key = cacheKeys.session(unsigned.value);
  const data = await app.deps.redis.get(key);
  if (!data) return;
  req.session = JSON.parse(data) as SessionData;
  req.sessionId = unsigned.value;
  await app.deps.redis.expire(key, SESSION_TTL_SECONDS);
}

export function requireSession(req: FastifyRequest): SessionData {
  if (!req.session) throw unauthorized();
  return req.session;
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF-Schutz: Für zustandsändernde Anfragen muss der Header `x-csrf-token` dem an die Sitzung
 * gebundenen Token entsprechen. Zusätzlich wird der Origin-Header gegen die Dashboard-URL geprüft.
 */
export function assertCsrf(app: FastifyInstance, req: FastifyRequest): void {
  if (SAFE_METHODS.has(req.method) || !req.session) return;
  const origin = req.headers.origin;
  const allowed = new URL(app.deps.env.PUBLIC_DASHBOARD_URL).origin;
  if (origin && origin !== allowed) throw new ApiError(403, 'CSRF', t('Ungültige Herkunft der Anfrage'));
  const token = req.headers['x-csrf-token'];
  if (typeof token !== 'string' || !safeEqual(token, req.session.csrf)) {
    throw new ApiError(403, 'CSRF', t('CSRF-Token fehlt oder ist ungültig'));
  }
}
