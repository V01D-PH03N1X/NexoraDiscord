import { createLogger } from '@nexora/config';
import { cacheKeys } from '@nexora/shared';
import RedisMock from 'ioredis-mock';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';
import type { AppDeps } from './lib/context.js';
import { decrypt, encrypt } from './lib/crypto.js';
import { assertGuildAccess } from './lib/users.js';
import { DiscordOAuth } from './lib/discord-oauth.js';

const KEY = 'a'.repeat(64);
const USER = '100000000000000001';
const GUILD_OK = '200000000000000001';
const VOICE = '500000000000000001';
const STAGE = '500000000000000002';
const GUILD_NO_PERMS = '200000000000000002';

/** Discord-Fake: liefert Server mit/ohne „Server verwalten“. */
const fakeFetch: typeof fetch = async (input) => {
  const url = String(input);
  if (url.includes('/users/@me/guilds')) {
    return new Response(
      JSON.stringify([
        { id: GUILD_OK, name: 'OK', icon: null, owner: false, permissions: String(1 << 5) },
        { id: GUILD_NO_PERMS, name: 'Nope', icon: null, owner: false, permissions: '0' },
      ]),
    );
  }
  return new Response('{}', { status: 404 });
};

/** Veränderbarer Zustand für die Manager-Rollen-Tests. */
const managerState = { roleIds: [] as string[], memberRoles: [] as string[], botPresent: true };

const guildRow = { id: GUILD_OK, name: 'OK', icon: null, ownerId: '1', memberCount: 5, botPresent: true };
/** Minimaler Prisma-Stub für die getesteten Pfade. */
const prismaStub = {
  user: {
    findUnique: async () => ({
      id: USER,
      username: 'u',
      globalName: null,
      avatar: null,
      accessTokenEnc: encrypt('tok', KEY),
      refreshTokenEnc: encrypt('ref', KEY),
      tokenExpiresAt: new Date(Date.now() + 3600_000),
    }),
  },
  guild: {
    findUnique: async ({ where }: { where: { id: string } }) =>
      where.id === GUILD_OK
        ? guildRow
        : where.id === GUILD_NO_PERMS
          ? { ...guildRow, id: GUILD_NO_PERMS, botPresent: managerState.botPresent }
          : null,
    findMany: async () => [guildRow],
  },
  guildPremium: { findMany: async () => [], findUnique: async () => null },
  featureFlag: { findMany: async () => [] },
  guildModule: {
    upsert: async () => ({}),
    findMany: async () => [],
    findUnique: async () =>
      managerState.roleIds.length ? { config: { managerRoleIds: managerState.roleIds } } : null,
  },
  globalConfig: { findUnique: async () => null },
  entitlementOverride: { findMany: async () => [] },
  auditLog: { create: async () => ({}) },
  $queryRaw: async () => 1,
};

let app: Awaited<ReturnType<typeof buildApp>>;
const redis = new RedisMock();

async function sessionCookie(): Promise<{ cookie: string; csrf: string }> {
  const sid = 'testsession';
  await redis.set(
    cacheKeys.session(sid),
    JSON.stringify({ userId: USER, csrf: 'csrf-token-123', createdAt: Date.now() }),
  );
  const signed = app.signCookie(sid);
  return { cookie: `nx_sid=${encodeURIComponent(signed)}`, csrf: 'csrf-token-123' };
}

beforeAll(async () => {
  const env = {
    NODE_ENV: 'test',
    LOG_LEVEL: 'fatal',
    DATABASE_URL: 'postgresql://x@localhost/x',
    REDIS_URL: 'redis://localhost',
    DISCORD_CLIENT_ID: '300000000000000001',
    DISCORD_BOT_TOKEN: 'x'.repeat(60),
    DISCORD_CLIENT_SECRET: 's'.repeat(20),
    API_PORT: 4000,
    API_HOST: '127.0.0.1',
    PUBLIC_DASHBOARD_URL: 'http://localhost:3000',
    PUBLIC_API_URL: 'http://localhost:3000/api',
    SESSION_SECRET: 'z'.repeat(40),
    TOKEN_ENCRYPTION_KEY: KEY,
    PLATFORM_ADMIN_IDS: [],
    COOKIE_SECURE: false,
  } as unknown as AppDeps['env'];
  app = await buildApp({
    env,
    logger: createLogger('test', 'fatal'),
    prisma: prismaStub as unknown as AppDeps['prisma'],
    redis: redis as unknown as AppDeps['redis'],
    redisSub: new RedisMock() as unknown as AppDeps['redis'],
    redisBlocking: new RedisMock() as unknown as AppDeps['redis'],
    discord: {
      getMember: async () => ({ roles: managerState.memberRoles }),
      getChannels: async () => [
        { id: VOICE, name: 'Cam', type: 2 },
        { id: STAGE, name: 'Stage', type: 13 },
      ],
    } as unknown as AppDeps['discord'],
    oauth: new DiscordOAuth(
      env.DISCORD_CLIENT_ID,
      env.DISCORD_CLIENT_SECRET,
      'http://localhost:3000/api/auth/callback',
      fakeFetch,
    ),
    stripe: null,
  });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe('Sicherheit der API', () => {
  it('Health-Check ist öffentlich', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
  });

  it('verlangt Anmeldung', async () => {
    expect((await app.inject({ method: 'GET', url: '/me' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'GET', url: `/guilds/${GUILD_OK}/modules` })).statusCode).toBe(401);
  });

  it('antwortet in der gewählten Sprache (Cookie vor Accept-Language)', async () => {
    const de = await app.inject({ method: 'GET', url: '/me' });
    expect(de.json().message).toBe('Nicht angemeldet');
    const en = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { 'accept-language': 'en-US,en;q=0.9' },
    });
    expect(en.json().message).toBe('Not logged in');
    const cookie = await app.inject({
      method: 'GET',
      url: '/me',
      headers: { 'accept-language': 'en-US', cookie: 'nexora_lang=de' },
    });
    expect(cookie.json().message).toBe('Nicht angemeldet');
  });

  it('lehnt gefälschte Session-Cookies ab', async () => {
    const res = await app.inject({ method: 'GET', url: '/me', headers: { cookie: 'nx_sid=testsession' } });
    expect(res.statusCode).toBe(401);
  });

  it('liefert das eigene Profil mit CSRF-Token', async () => {
    const { cookie } = await sessionCookie();
    const res = await app.inject({ method: 'GET', url: '/me', headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json().csrfToken).toBe('csrf-token-123');
  });

  it('verweigert Zugriff auf Server ohne „Server verwalten“', async () => {
    const { cookie } = await sessionCookie();
    const res = await app.inject({
      method: 'GET',
      url: `/guilds/${GUILD_NO_PERMS}/modules`,
      headers: { cookie },
    });
    expect(res.statusCode).toBe(403);
  });

  it('erlaubt Zugriff mit „Server verwalten“ und liefert Standardkonfiguration', async () => {
    const { cookie } = await sessionCookie();
    const res = await app.inject({ method: 'GET', url: `/guilds/${GUILD_OK}/modules`, headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json().configs.levels.xpMin).toBe(15);
  });

  it('lehnt AutoPurge ohne Premium ab, CamOnly ist frei', async () => {
    const { cookie, csrf } = await sessionCookie();
    const put = (module: string, config: unknown) =>
      app.inject({
        method: 'PUT',
        url: `/guilds/${GUILD_OK}/modules/${module}`,
        headers: { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' },
        payload: { config },
      });
    const purge = await put('autoPurge', { rules: [{ channelId: VOICE, maxAgeSeconds: 3600 }] });
    expect(purge.json()).toMatchObject({ error: 'ENTITLEMENT_LIMIT' });
    expect(purge.statusCode).toBeGreaterThanOrEqual(400);
    expect((await put('camOnly', { channelIds: [VOICE] })).statusCode).toBe(200);
    // Stage-Kanäle werden abgelehnt
    expect((await put('camOnly', { channelIds: [STAGE] })).json()).toMatchObject({
      error: 'INVALID_CHANNEL_TYPE',
    });
  });

  it('listet nur verwaltbare Server', async () => {
    const { cookie } = await sessionCookie();
    const res = await app.inject({ method: 'GET', url: '/guilds', headers: { cookie } });
    expect(res.json().map((g: { id: string }) => g.id)).toEqual([GUILD_OK]);
  });

  it('blockiert zustandsändernde Anfragen ohne CSRF-Token', async () => {
    const { cookie } = await sessionCookie();
    const res = await app.inject({
      method: 'PUT',
      url: `/guilds/${GUILD_OK}/modules/levels`,
      headers: { cookie },
      payload: { config: {} },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('CSRF');
  });

  it('blockiert fremde Origins', async () => {
    const { cookie, csrf } = await sessionCookie();
    const res = await app.inject({
      method: 'PUT',
      url: `/guilds/${GUILD_OK}/modules/levels`,
      headers: { cookie, 'x-csrf-token': csrf, origin: 'https://evil.example' },
      payload: { config: {} },
    });
    expect(res.statusCode).toBe(403);
  });

  it('validiert Eingaben serverseitig', async () => {
    const { cookie, csrf } = await sessionCookie();
    const res = await app.inject({
      method: 'PUT',
      url: `/guilds/${GUILD_OK}/modules/levels`,
      headers: { cookie, 'x-csrf-token': csrf },
      payload: { config: { xpMin: -5 } },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('VALIDATION_ERROR');
  });

  it('verweigert den Admin-Bereich für normale Benutzer', async () => {
    const { cookie } = await sessionCookie();
    expect((await app.inject({ method: 'GET', url: '/admin/status', headers: { cookie } })).statusCode).toBe(
      403,
    );
  });

  it('verhindert Open Redirects beim Login', async () => {
    const res = await app.inject({ method: 'GET', url: '/auth/login?next=//evil.example' });
    expect(res.statusCode).toBe(302);
    const state = new URL(res.headers.location as string).searchParams.get('state')!;
    expect(await redis.get(`nexora:oauth:${state}`)).toBe('/servers');
  });

  it('lehnt OAuth-Callbacks ohne gültigen State ab', async () => {
    const res = await app.inject({ method: 'GET', url: '/auth/callback?code=abc&state=forged' });
    expect(res.statusCode).toBe(400);
  });
});

describe('Token-Verschlüsselung', () => {
  it('verschlüsselt authentifiziert', () => {
    const enc = encrypt('geheim', KEY);
    expect(enc).not.toContain('geheim');
    expect(decrypt(enc, KEY)).toBe('geheim');
    const tampered = enc.slice(0, -2) + (enc.endsWith('A') ? 'BB' : 'AA');
    expect(() => decrypt(tampered, KEY)).toThrow();
  });

  describe('Manager-Rollen', () => {
    const ROLE = '400000000000000001';
    const reset = async (state: Partial<typeof managerState>) => {
      Object.assign(managerState, { roleIds: [], memberRoles: [], botPresent: true }, state);
      await redis.del(`nexora:manager:${GUILD_NO_PERMS}:${USER}`);
    };

    it('gewährt Zugriff, wenn das Mitglied eine Manager-Rolle hat', async () => {
      await reset({ roleIds: [ROLE], memberRoles: [ROLE] });
      await expect(assertGuildAccess(app, USER, GUILD_NO_PERMS)).resolves.toMatchObject({
        id: GUILD_NO_PERMS,
      });
    });

    it('verweigert Zugriff ohne passende Rolle', async () => {
      await reset({ roleIds: [ROLE], memberRoles: ['400000000000000002'] });
      await expect(assertGuildAccess(app, USER, GUILD_NO_PERMS)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('verweigert Zugriff, wenn der Bot nicht auf dem Server ist', async () => {
      await reset({ roleIds: [ROLE], memberRoles: [ROLE], botPresent: false });
      await expect(assertGuildAccess(app, USER, GUILD_NO_PERMS)).rejects.toMatchObject({ statusCode: 403 });
    });

    it('verweigert Server, in denen der Benutzer gar nicht Mitglied ist', async () => {
      await reset({ roleIds: [ROLE], memberRoles: [ROLE] });
      await expect(assertGuildAccess(app, USER, '200000000000000099')).rejects.toMatchObject({
        statusCode: 403,
      });
    });
  });
});
