import { t, BOT_INVITE_PERMISSIONS } from '@nexora/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { audit } from '../lib/audit.js';
import { randomToken, safeEqual } from '../lib/crypto.js';
import { ApiError, parse } from '../lib/errors.js';
import { createSession, destroySession } from '../lib/session.js';
import { tokenFields } from '../lib/users.js';

const STATE_COOKIE = 'nx_oauth_state';

export async function authRoutes(app: FastifyInstance) {
  const { env, prisma, oauth } = app.deps;
  const dashboard = env.PUBLIC_DASHBOARD_URL.replace(/\/$/, '');

  /** Startet den OAuth2-Flow. `next` wird nur als relativer Pfad akzeptiert (kein Open Redirect). */
  app.get('/login', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const { next } = parse(z.object({ next: z.string().max(200).optional() }), req.query);
    const safeNext = next && /^\/(?!\/)[\w\-/?=&.%]*$/.test(next) ? next : '/servers';
    const state = randomToken(24);
    await app.deps.redis.set(`nexora:oauth:${state}`, safeNext, 'EX', 600);
    reply.setCookie(STATE_COOKIE, state, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE || env.NODE_ENV === 'production',
      maxAge: 600,
      signed: true,
    });
    return reply.redirect(oauth.authorizeUrl(state));
  });

  app.get('/callback', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const q = parse(
      z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }),
      req.query,
    );
    if (q.error) return reply.redirect(`${dashboard}/login?error=${encodeURIComponent(q.error)}`);
    const cookie = req.cookies[STATE_COOKIE];
    const unsigned = cookie ? req.unsignCookie(cookie) : null;
    if (!q.code || !q.state || !unsigned?.valid || !unsigned.value || !safeEqual(unsigned.value, q.state)) {
      throw new ApiError(400, 'INVALID_STATE', t('Ungültiger OAuth-Status. Bitte erneut anmelden.'));
    }
    const next = await app.deps.redis.getdel(`nexora:oauth:${q.state}`);
    if (!next) throw new ApiError(400, 'INVALID_STATE', t('Anmeldung abgelaufen. Bitte erneut anmelden.'));
    reply.clearCookie(STATE_COOKIE, { path: '/' });

    const tokens = await oauth.exchangeCode(q.code);
    const du = await oauth.getUser(tokens.access_token);
    const existing = await prisma.user.findUnique({ where: { id: du.id } });
    if (existing?.blocked) return reply.redirect(`${dashboard}/login?error=blocked`);

    const profile = { username: du.username, globalName: du.global_name, avatar: du.avatar };
    await prisma.user.upsert({
      where: { id: du.id },
      create: { id: du.id, ...profile, ...tokenFields(app, tokens) },
      update: { ...profile, ...tokenFields(app, tokens), lastLoginAt: new Date() },
    });
    await app.deps.redis.del(`nexora:user-guilds:${du.id}`);
    await createSession(app, reply, du.id);
    await audit(app, { actorId: du.id, action: 'auth.login', metadata: { ip: req.ip } });
    return reply.redirect(`${dashboard}${next}`);
  });

  app.post('/logout', async (req, reply) => {
    await destroySession(app, req, reply);
    return reply.status(204).send();
  });

  /** Weiterleitung zur Bot-Einladung (optional für einen bestimmten Server). */
  app.get('/invite', async (req, reply) => {
    const { guildId } = parse(
      z.object({
        guildId: z
          .string()
          .regex(/^\d{17,20}$/)
          .optional(),
      }),
      req.query,
    );
    return reply.redirect(oauth.inviteUrl(guildId, BOT_INVITE_PERMISSIONS));
  });
}
