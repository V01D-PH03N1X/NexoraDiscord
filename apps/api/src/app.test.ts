import { createLogger } from '@nexora/config';
import { CARD_IMAGE_MAX_BYTES, cacheKeys } from '@nexora/shared';
import RedisMock from 'ioredis-mock';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildApp } from './app.js';
import type { AppDeps } from './lib/context.js';
import { decrypt, encrypt } from './lib/crypto.js';
import { hourGrid } from './routes/guild/insights.js';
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

/** Zustand für den Import (Reaction Roles, Level). */
const BOT_ROLE = '600000000000000002';
const ROLE_OK = '600000000000000001';
const TEXT = '500000000000000003';
const MSG = '700000000000000001';
const HUMAN_MSG = '700000000000000002';
const CLIENT_ID = '300000000000000001';
const SHOW_MSG = '700000000000000003';
const BOARD_MSG = '700000000000000004';
const GONE_MSG = '700000000000000009';
const OTHER_TEXT = '500000000000000004';
const CATEGORY = '500000000000000077';
/** Zuletzt an Prisma übergebene Filter für Tickets */
const ticketQueries: Record<string, unknown>[] = [];
/** Dasselbe für Gewinnspiele, Quiz, Zählkanal und Backups */
const activityQueries: unknown[] = [];
const activityTable = {
  findMany: async ({ where }: { where: unknown }) => (activityQueries.push(where), []),
  findFirst: async ({ where }: { where: unknown }) => (activityQueries.push(where), null),
  findUnique: async ({ where }: { where: unknown }) => (activityQueries.push(where), null),
  deleteMany: async ({ where }: { where: unknown }) => (activityQueries.push(where), { count: 0 }),
  count: async ({ where }: { where: unknown }) => (activityQueries.push(where), 99),
};
const insightRows = { days: [] as object[], channels: [] as object[] };
const GONE_USER = '900000000000000404';
const THREAD = '500000000000000005';
const FOREIGN_THREAD = '500000000000000006';
const HIDDEN = '500000000000000007';
const THREAD_MSG = '700000000000000005';
const importState = {
  adopted: [] as { messageId: string; type: string }[],
  levels: new Map<string, { userId: string; xp: number; level: number }>(),
};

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
  reactionRole: {
    count: async () => importState.adopted.length,
    findMany: async () => importState.adopted,
    findFirst: async ({ where }: { where: { messageId: string } }) =>
      importState.adopted.find((r) => r.messageId === where.messageId) ?? null,
    create: async ({ data }: { data: { messageId: string; type: string } }) => {
      importState.adopted.push(data);
      return { id: 'rr1', ...data };
    },
  },
  levelMember: {
    findMany: async () => [...importState.levels.values()],
    createMany: async ({ data }: { data: { userId: string; xp: number; level: number }[] }) =>
      data.forEach((d) => importState.levels.set(d.userId, d)),
    update: async (a: {
      where: { guildId_userId: { userId: string } };
      data: { xp: number; level: number };
    }) => Object.assign(importState.levels.get(a.where.guildId_userId.userId)!, a.data),
    updateMany: async (a: { where: { userId: { in: string[] } }; data: { level: number } }) =>
      a.where.userId.in.forEach((id) => Object.assign(importState.levels.get(id)!, a.data)),
  },
  $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  auditLog: { create: async () => ({}) },
  ticket: {
    findMany: async ({ where }: { where: Record<string, unknown> }) => {
      ticketQueries.push(where);
      return [];
    },
    findFirst: async ({ where }: { where: Record<string, unknown> }) => {
      ticketQueries.push(where);
      return null;
    },
  },
  giveaway: activityTable,
  countingState: activityTable,
  quizScore: activityTable,
  guildBackup: activityTable,
  lfgPost: activityTable,
  qotdState: activityTable,
  guildDailyStats: {
    findMany: async ({ where }: { where: unknown }) => (activityQueries.push(where), insightRows.days),
  },
  guildHourlyStats: activityTable,
  channelDailyStats: {
    groupBy: async ({ where }: { where: unknown }) => (activityQueries.push(where), insightRows.channels),
  },
  cardImage: {
    findUnique: async (q: { where: { guildId_kind: object } }) => (
      activityQueries.push(q.where.guildId_kind),
      null
    ),
    deleteMany: async ({ where }: { where: unknown }) => (activityQueries.push(where), { count: 0 }),
    upsert: async ({ create }: { create: object }) => (activityQueries.push(create), create),
  },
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
      getMember: async (_guild: string, id: string) => {
        if (id === GONE_USER) throw Object.assign(new Error('Unknown Member'), { status: 404 });
        return {
          nick: 'Lexi',
          user: { id, username: 'alex', global_name: 'Alex', avatar: null },
          roles: managerState.memberRoles.length ? managerState.memberRoles : [BOT_ROLE],
        };
      },
      getRoles: async () => [
        { id: BOT_ROLE, name: 'Bot', position: 10, managed: true, color: 0 },
        { id: ROLE_OK, name: 'Gamer', position: 1, managed: false, color: 0 },
      ],
      getMessage: async (channelId: string, id: string) => {
        const embed = (fields: object[], description?: string) => ({
          id,
          content: '',
          embeds: [{ title: 'x', description, fields }],
          author: { id: '1', bot: true },
        });
        if (id === SHOW_MSG)
          return embed([
            { name: MSG, value: `🎮 <@&${ROLE_OK}>\n🎲 <@&${BOT_ROLE}>` },
            { name: GONE_MSG, value: `🎮 <@&${ROLE_OK}>` },
          ]);
        if (id === BOARD_MSG) return embed([], '1. <@123456789012345678> 25xp lvl 0');
        const inThread = channelId === THREAD && id === THREAD_MSG;
        if (!inThread && (channelId !== TEXT || (id !== MSG && id !== HUMAN_MSG)))
          throw Object.assign(new Error('Unknown Message'), { status: 404 });
        return {
          id,
          content: `🎮 : <@&${ROLE_OK}>`,
          embeds: [],
          author: { id: '1', bot: id === MSG },
          reactions: [{ emoji: { id: null, name: '🎮' }, count: 3 }],
        };
      },
      getMessages: async () =>
        [
          { id: MSG, author: { id: '1', bot: true } },
          { id: HUMAN_MSG, author: { id: '2' } },
          { id: GONE_MSG, author: { id: CLIENT_ID, bot: true } },
        ].map((m) => ({
          ...m,
          content: '',
          embeds: [],
          reactions: [{ emoji: { id: null, name: '🎮' }, count: 1 }],
        })),
      searchMembers: async () => [
        { nick: 'Alice', user: { id: '1', username: 'eins', global_name: null } },
        { nick: null, user: { id: '2', username: 'alice', global_name: null } },
        { nick: 'Bob', user: { id: '3', username: 'b1', global_name: null } },
        { nick: 'Bob', user: { id: '4', username: 'b2', global_name: null } },
      ],
      // Threads stehen bei Discord nicht in der Kanalliste
      getChannel: async (id: string) => {
        if (id === THREAD) return { id, type: 11, guild_id: GUILD_OK };
        if (id === FOREIGN_THREAD) return { id, type: 11, guild_id: GUILD_NO_PERMS };
        throw Object.assign(new Error('Discord'), { status: id === HIDDEN ? 403 : 404 });
      },
      getChannels: async () => [
        { id: VOICE, name: 'Cam', type: 2 },
        { id: STAGE, name: 'Stage', type: 13 },
        { id: OTHER_TEXT, name: 'allgemein', type: 0 },
        { id: TEXT, name: 'rollen', type: 0 },
        { id: CATEGORY, name: 'Support', type: 4 },
      ],
    } as unknown as AppDeps['discord'],
    oauth: new DiscordOAuth(
      env.DISCORD_CLIENT_ID,
      env.DISCORD_CLIENT_SECRET,
      'http://localhost:3000/api/auth/callback',
      fakeFetch,
    ),
    stripe: null,
    mailer: null,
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

  it('verlangt für die Geburtstagsliste einen Kanal', async () => {
    const { cookie, csrf } = await sessionCookie();
    const put = (config: unknown) =>
      app.inject({
        method: 'PUT',
        url: `/guilds/${GUILD_OK}/modules/birthdays`,
        headers: { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' },
        payload: { config },
      });
    expect((await put({ listEnabled: true })).statusCode).toBe(400);
    expect((await put({ listEnabled: true, channelId: TEXT })).statusCode).toBe(200);
  });

  it('prüft Tickets: Limit, Kanalarten und Pflichtangaben', async () => {
    const { cookie, csrf } = await sessionCookie();
    const put = (config: unknown) =>
      app.inject({
        method: 'PUT',
        url: `/guilds/${GUILD_OK}/modules/tickets`,
        headers: { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' },
        payload: { config },
      });
    const cats = (n: number, more: object = {}) =>
      Array.from({ length: n }, (_, i) => ({ id: `a${i}`, name: `Art ${i}`, ...more }));
    expect((await put({ panelChannelId: TEXT, categories: cats(3) })).statusCode).toBe(200);
    expect((await put({ categories: cats(4) })).json()).toMatchObject({ error: 'ENTITLEMENT_LIMIT' });
    expect((await put({ panelChannelId: TEXT })).statusCode).toBe(400);
    expect((await put({ logChannelId: VOICE })).json()).toMatchObject({ error: 'INVALID_CHANNEL_TYPE' });
    expect((await put({ categories: cats(1, { parentId: TEXT }) })).json()).toMatchObject({
      error: 'INVALID_CHANNEL_TYPE',
    });
    expect((await put({ categories: cats(1, { parentId: CATEGORY }) })).statusCode).toBe(200);
    expect((await put({ categories: [...cats(1), ...cats(1)] })).statusCode).toBe(400);
  });

  it('zeigt und schließt Tickets nur auf dem eigenen Server', async () => {
    const { cookie, csrf } = await sessionCookie();
    const headers = { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' };
    const call = (method: 'GET' | 'POST', guild: string, path = '') =>
      app.inject({
        method,
        url: `/guilds/${guild}/tickets${path}`,
        headers,
        ...(method === 'POST' && { payload: { reason: null } }),
      });
    ticketQueries.length = 0;
    expect((await call('GET', GUILD_NO_PERMS)).statusCode).toBe(403);
    expect((await call('POST', GUILD_NO_PERMS, '/x/close')).statusCode).toBe(403);
    expect((await call('POST', GUILD_NO_PERMS, '/panel')).statusCode).toBe(403);
    expect(ticketQueries).toEqual([]);
    expect((await call('GET', GUILD_OK, '?status=OPEN')).json()).toEqual([]);
    expect((await call('GET', GUILD_OK, '?status=QUATSCH')).statusCode).toBe(400);
    // Kennung eines fremden Servers: Die Abfrage ist an diesen Server gebunden
    expect((await call('POST', GUILD_OK, '/fremd/close')).statusCode).toBe(404);
    expect(ticketQueries).toEqual([
      { guildId: GUILD_OK, status: 'OPEN' },
      { id: 'fremd', guildId: GUILD_OK, status: 'OPEN' },
    ]);
  });

  it('trennt Gewinnspiele, Quiz, Zählkanal und Backups nach Servern', async () => {
    const { cookie, csrf } = await sessionCookie();
    const headers = { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' };
    const giveaway = { channelId: TEXT, prize: 'Spiel', winnerCount: 1, durationSeconds: 3600 };
    // [Methode, Pfad, Körper, Antwort auf dem eigenen Server]
    const routes: ['GET' | 'POST' | 'PUT' | 'DELETE', string, object | undefined, number][] = [
      ['GET', '/giveaways', undefined, 200],
      ['POST', '/giveaways', giveaway, 402],
      ['POST', '/giveaways/fremd/end', {}, 404],
      ['POST', '/giveaways/fremd/loeschen', {}, 400],
      ['GET', '/counting', undefined, 200],
      ['GET', '/quiz/scores', undefined, 200],
      ['DELETE', '/quiz/scores', undefined, 204],
      ['GET', '/backups', undefined, 200],
      ['POST', '/backups', { name: 'x' }, 402],
      ['GET', '/backups/fremd/preview', undefined, 404],
      ['POST', '/backups/fremd/restore', { settings: true }, 404],
      ['DELETE', '/backups/fremd', undefined, 404],
      ['GET', '/lfg', undefined, 200],
      ['POST', '/lfg/fremd/close', {}, 404],
      ['GET', '/qotd', undefined, 200],
      ['GET', '/insights', undefined, 200],
      ['GET', '/cards/rank/image', undefined, 404],
      ['DELETE', '/cards/rank/image', undefined, 204],
      ['PUT', '/cards/rank/image', { image: 'data:image/jpeg;base64,AAAA' }, 402],
      ['GET', '/cards/quatsch/image', undefined, 400],
    ];
    const call = (guild: string, [method, path, payload]: (typeof routes)[number]) =>
      app.inject({ method, url: `/guilds/${guild}${path}`, headers, ...(payload && { payload }) });
    activityQueries.length = 0;
    for (const r of [
      ...routes,
      ['POST', '/stat-channels/sync', {}, 0] as (typeof routes)[number],
      ['POST', '/qotd/post', {}, 0] as (typeof routes)[number],
    ])
      expect((await call(GUILD_NO_PERMS, r)).statusCode, r[1]).toBe(403);
    expect(activityQueries).toEqual([]);
    for (const r of routes) expect((await call(GUILD_OK, r)).statusCode, `${r[0]} ${r[1]}`).toBe(r[3]);
    expect(activityQueries.length).toBeGreaterThanOrEqual(11);
    for (const where of activityQueries) expect(where).toMatchObject({ guildId: GUILD_OK });
  });

  it('prüft die Einstellungen der neuen Module', async () => {
    const { cookie, csrf } = await sessionCookie();
    const put = async (module: string, config: object) =>
      (
        await app.inject({
          method: 'PUT',
          url: `/guilds/${GUILD_OK}/modules/${module}`,
          headers: { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' },
          payload: { config },
        })
      ).json();
    const counters = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ id: `z${i}`, type: 'members', name: 'M: {count}' }));
    expect(await put('counting', { channelId: VOICE })).toMatchObject({ error: 'INVALID_CHANNEL_TYPE' });
    expect(await put('statChannels', { counters: counters(3) })).toMatchObject({
      error: 'ENTITLEMENT_LIMIT',
    });
    expect(await put('statChannels', { parentId: TEXT, counters: counters(1) })).toMatchObject({
      error: 'INVALID_CHANNEL_TYPE',
    });
    expect((await put('backups', { interval: 'daily' })).error).toMatch(/^ENTITLEMENT/);
    expect((await put('backups', { interval: 'off' })).error).toBeUndefined();
    expect(await put('lfg', { channelId: VOICE })).toMatchObject({ error: 'INVALID_CHANNEL_TYPE' });
    expect(await put('lfg', { voiceCategoryId: TEXT })).toMatchObject({ error: 'INVALID_CHANNEL_TYPE' });
    // Die Rolle mit der Server-ID ist @everyone
    expect(await put('lfg', { pingRoleId: GUILD_OK })).toMatchObject({ error: 'INVALID_ROLE' });
    expect(await put('qotd', { channelId: VOICE })).toMatchObject({ error: 'INVALID_CHANNEL_TYPE' });
    const many = Array.from({ length: 31 }, (_, i) => `Frage ${i}?`);
    expect(await put('qotd', { questions: many })).toMatchObject({ error: 'ENTITLEMENT_LIMIT' });
    expect((await put('qotd', { channelId: TEXT, questions: many.slice(1) })).error).toBeUndefined();
    // Ein eigenes Kartenbild darf eingestellt bleiben, wenn Premium endet
    expect((await put('levels', { card: { background: 'image' } })).error).toBeUndefined();
  });

  it('nimmt Kartenbilder nur mit Premium und in exakter Größe an', async () => {
    const { cookie, csrf } = await sessionCookie();
    // Kopf einer JPEG-Datei mit den angegebenen Maßen
    const jpeg = (width: number, height: number) =>
      Buffer.from([
        ...[0xff, 0xd8, 0xff, 0xc0, 0, 17, 8],
        ...[height >> 8, height & 255, width >> 8, width & 255],
        ...Array<number>(12).fill(0),
      ]);
    const put = async (kind: string, data: Buffer, type = 'image/jpeg') =>
      (
        await app.inject({
          method: 'PUT',
          url: `/guilds/${GUILD_OK}/cards/${kind}/image`,
          headers: { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' },
          payload: { image: `data:${type};base64,${data.toString('base64')}` },
        })
      ).statusCode;
    expect(await put('rank', jpeg(1000, 300))).toBe(402);
    const spy = vi
      .spyOn(prismaStub.entitlementOverride, 'findMany')
      .mockResolvedValue([{ feature: 'cards.image', limit: 1 }] as never);
    await redis.flushall();
    const again = await sessionCookie();
    expect(again.cookie).toBe(cookie);
    try {
      expect(await put('rank', jpeg(1000, 300))).toBe(204);
      // Knapp unter der Grenze: Das Größenlimit für Anfragen darf nicht vorher greifen
      const large = Buffer.concat([jpeg(1000, 300), Buffer.alloc(CARD_IMAGE_MAX_BYTES - 100)]);
      expect(await put('rank', large)).toBe(204);
      expect(await put('rank', Buffer.concat([large, Buffer.alloc(200)]))).toBe(400);
      expect(await put('welcome', jpeg(1000, 300))).toBe(400);
      expect(await put('rank', jpeg(30000, 30000))).toBe(400);
      expect(await put('rank', Buffer.from('<svg/>'), 'image/svg+xml')).toBe(400);
      expect(await put('rank', Buffer.from('kein Bild'))).toBe(400);
    } finally {
      spy.mockRestore();
      await redis.flushall();
    }
  });

  it('begrenzt den Statistik-Zeitraum auf den Tarif und füllt Lücken', async () => {
    const { cookie } = await sessionCookie();
    const get = (days: string) =>
      app.inject({ method: 'GET', url: `/guilds/${GUILD_OK}/insights?days=${days}`, headers: { cookie } });
    const day = (ago: number) => new Date(new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10));
    const row = { messages: 5, voiceMinutes: 3, joins: 1, leaves: 0 };
    insightRows.days = [
      { ...row, day: day(3), memberCount: 0 },
      { ...row, day: day(1), memberCount: 42 },
    ];
    insightRows.channels = [
      { channelId: TEXT, _sum: { messages: 9, voiceMinutes: 0 } },
      { channelId: 'weg1', _sum: { messages: 2, voiceMinutes: 30 } },
      { channelId: 'weg2', _sum: { messages: 1, voiceMinutes: 10 } },
    ];
    activityQueries.length = 0;
    try {
      const body = (await get('365')).json();
      expect(body).toMatchObject({ days: 7, maxDays: 7 });
      expect(activityQueries).toContainEqual({ guildId: GUILD_OK, day: { gte: day(6) } });
      expect(body.daily.map((d: { messages: number }) => d.messages)).toEqual([5, 0, 5, 0]);
      expect(body.daily.map((d: { memberCount: number | null }) => d.memberCount)).toEqual([
        null,
        null,
        42,
        null,
      ]);
      expect(body.channels).toEqual([
        { channelId: TEXT, messages: 9, voiceMinutes: 0 },
        { channelId: '', messages: 3, voiceMinutes: 40 },
      ]);
      expect((await get('8')).statusCode).toBe(400);
    } finally {
      insightRows.days = [];
      insightRows.channels = [];
    }
  });

  it('ordnet Stunden der Zeitzone des Servers zu', () => {
    // Sonntag, 23:00 UTC ist in Berlin schon Montag, 0:00
    const grid = hourGrid([{ hour: new Date('2026-12-20T23:00:00Z'), messages: 4 }], 'Europe/Berlin');
    expect(grid[0]![0]).toBe(4);
    expect(grid.flat().reduce((a, b) => a + b)).toBe(4);
  });

  it('findet Mitglieder für Erwähnungen, aber nur auf verwaltbaren Servern', async () => {
    const { cookie } = await sessionCookie();
    const get = (path: string, guild = GUILD_OK) =>
      app.inject({ method: 'GET', url: `/guilds/${guild}/members/${path}`, headers: { cookie } });
    const found = await get('search?q=al');
    expect(found.json()[0]).toMatchObject({ id: '1', username: 'eins', displayName: 'Alice' });
    expect((await get('search?q=%20')).statusCode).toBe(400);
    expect((await get('search?q=al', GUILD_NO_PERMS)).statusCode).toBe(403);
    expect((await get('123456789012345678', GUILD_NO_PERMS)).statusCode).toBe(403);
    expect((await get('123456789012345678')).json()).toMatchObject({ displayName: 'Lexi' });
    expect((await get(GONE_USER)).statusCode).toBe(404);
    expect((await get('abc')).statusCode).toBe(400);
  });

  describe('Import', () => {
    const post = async (path: string, payload: object, guild = GUILD_OK) => {
      const { cookie, csrf } = await sessionCookie();
      return app.inject({
        method: 'POST',
        url: `/guilds/${guild}${path}`,
        headers: { cookie, 'x-csrf-token': csrf, origin: 'http://localhost:3000' },
        payload,
      });
    };
    const link = (guild: string, channel = TEXT, msg = MSG) =>
      `https://discord.com/channels/${guild}/${channel}/${msg}`;

    it('liest nur Nachrichten des eigenen Servers', async () => {
      const path = '/import/reaction-messages';
      expect((await post(path, { link: link(GUILD_OK) }, GUILD_NO_PERMS)).statusCode).toBe(403);
      expect((await post(path, { link: link(GUILD_NO_PERMS) })).statusCode).toBe(400);
      expect((await post(path, { link: link(GUILD_OK, '500000000000000099') })).json().error).toBe(
        'INVALID_CHANNEL',
      );
      const ok = await post(path, { link: link(GUILD_OK) });
      expect(ok.json().messages).toMatchObject([
        { messageId: MSG, linked: false, reactions: [{ emoji: '🎮', suggestedRoleId: ROLE_OK }] },
      ]);
      // Texte von Mitgliedern gibt die API nicht heraus
      expect(
        (await post(path, { link: link(GUILD_OK, TEXT, HUMAN_MSG) })).json().messages[0].text,
      ).toBeNull();
    });

    it('liest und übernimmt Nachrichten aus Threads, aber nur aus dem eigenen Server', async () => {
      const path = '/import/reaction-messages';
      const ok = await post(path, { link: link(GUILD_OK, THREAD, THREAD_MSG) });
      expect(ok.json().messages).toMatchObject([{ messageId: THREAD_MSG, channelId: THREAD }]);
      const board = await post('/import/leaderboard', { link: link(GUILD_OK, THREAD, BOARD_MSG) });
      expect(board.json()).toHaveLength(1);
      // Übersicht im Thread: Nachrichten in anderen Kanälen werden weiterhin gefunden
      const show = await post(path, { link: link(GUILD_OK, THREAD, SHOW_MSG) });
      expect(show.json().messages).toMatchObject([{ messageId: MSG, channelId: TEXT }]);

      const adopt = (channelId: string) =>
        post('/reaction-roles/adopt', {
          messageId: THREAD_MSG,
          name: 'Thread',
          channelId,
          type: 'reaction',
          message: { content: 'x' },
          options: [{ emoji: '🎮', roleId: ROLE_OK }],
        });
      for (const res of [
        await post(path, { link: link(GUILD_OK, FOREIGN_THREAD, THREAD_MSG) }),
        await adopt(FOREIGN_THREAD),
      ])
        expect(res.json().error).toBe('INVALID_CHANNEL');
      expect((await post(path, { link: link(GUILD_OK, HIDDEN) })).json().error).toBe('CHANNEL_NOT_READABLE');
      expect((await adopt(THREAD)).statusCode).toBe(201);
      importState.adopted.length = 0;
    }, 20_000);

    it('findet über /reactionrole show alle Nachrichten samt Kanal', async () => {
      const res = await post('/import/reaction-messages', { link: link(GUILD_OK, OTHER_TEXT, SHOW_MSG) });
      expect(res.json()).toMatchObject({
        missing: [GONE_MSG],
        messages: [
          {
            messageId: MSG,
            channelId: TEXT,
            fromOverview: true,
            reactions: [
              { emoji: '🎮', count: 3, suggestedRoleId: ROLE_OK },
              { emoji: '🎲', count: 0, suggestedRoleId: BOT_ROLE },
            ],
          },
        ],
      });
    });

    it('findet beim Durchsuchen auch umbenannte Bots, aber nicht Yukora selbst', async () => {
      const res = await post('/import/reaction-messages', { channelId: TEXT });
      expect(res.json().messages.map((m: { messageId: string }) => m.messageId)).toEqual([MSG]);
    });

    it('liest die Rangliste und gibt keinen anderen Text heraus', async () => {
      const path = '/import/leaderboard';
      expect((await post(path, { link: link(GUILD_OK, TEXT, BOARD_MSG) })).json()).toEqual([
        { userId: '123456789012345678', xp: 25, level: undefined },
      ]);
      expect((await post(path, { link: link(GUILD_OK) })).statusCode).toBe(400);
      expect((await post(path, { link: link(GUILD_NO_PERMS, TEXT, BOARD_MSG) })).statusCode).toBe(400);
    });

    it('übernimmt eine Nachricht genau einmal und nur mit vergebbaren Rollen', async () => {
      const body = (roleId: string) => ({
        messageId: MSG,
        name: 'Rollen',
        channelId: TEXT,
        type: 'reaction',
        message: { content: 'x' },
        options: [{ emoji: '🎮', roleId }],
      });
      expect((await post('/reaction-roles/adopt', body(BOT_ROLE))).json().error).toBe('ROLE_NOT_ASSIGNABLE');
      expect((await post('/reaction-roles/adopt', body(ROLE_OK))).statusCode).toBe(201);
      expect(importState.adopted).toMatchObject([{ messageId: MSG, type: 'reaction' }]);
      expect((await post('/reaction-roles/adopt', body(ROLE_OK))).statusCode).toBe(409);
    }, 20_000);

    it('übernimmt Level, behält höhere Werte und rechnet bestehende Level um', async () => {
      const [a, b, c, d] = ['1', '2', '3', '4'].map((n) => n.repeat(18)) as [string, string, string, string];
      importState.levels.set(b, { userId: b, xp: 5000, level: 1 });
      importState.levels.set(c, { userId: c, xp: 255, level: 0 });
      const res = await post('/import/levels', {
        adoptCurve: true,
        entries: [
          { userId: a, xp: 100 },
          { userId: b, xp: 10 },
          { userId: d, level: 2 },
        ],
      });
      expect(res.json()).toEqual({ imported: 2, kept: 1 });
      expect(importState.levels.get(a)).toMatchObject({ xp: 100, level: 1 });
      expect(importState.levels.get(b)!.xp).toBe(5000);
      expect(importState.levels.get(c)).toMatchObject({ xp: 255, level: 2 });
      expect(importState.levels.get(d)).toMatchObject({ xp: 255, level: 2 });
      expect((await post('/import/levels', { adoptCurve: true, entries: [{ userId: a }] })).statusCode).toBe(
        400,
      );
    });

    it('löst Namen nur bei eindeutigem Treffer auf', async () => {
      const res = await post('/import/resolve-members', { names: ['alice', 'Bob', 'niemand'] });
      expect(res.json()).toEqual({ alice: '2', Bob: null, niemand: null });
    });
  });

  it('hält Kündigung und Widerruf auch im Wartungsmodus erreichbar', async () => {
    await redis.set(cacheKeys.maintenance, 'Wartung');
    try {
      expect((await app.inject({ method: 'GET', url: '/guilds' })).statusCode).toBe(503);
      for (const url of ['/contracts/cancel', '/contracts/withdraw'])
        expect((await app.inject({ method: 'POST', url, payload: {} })).json().error).toBe(
          'VALIDATION_ERROR',
        );
    } finally {
      await redis.del(cacheKeys.maintenance);
    }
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
