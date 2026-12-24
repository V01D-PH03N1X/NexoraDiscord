/* eslint-disable @typescript-eslint/no-explicit-any */
import { CARD_SIZE, MODULE_CONFIG_SCHEMAS, cardText, jpegSize } from '@nexora/shared';
import { ChannelType, Collection, PermissionsBitField } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import { loadCanvas, renderCard } from '../lib/cards.js';
import type { BotContext } from '../lib/context.js';
import { StatsBuffer } from '../lib/stats.js';
import { closeLfg, handleLfgButton, handleLfgVoiceDeleted, startSearch, sweepLfg } from './lfg.js';
import { localClock, pickQuestion, postQuestion, sweepQotd } from './qotd.js';
import { QOTD_QUESTIONS } from './qotd-questions.js';
import { cleanupTempChannels, handleTempVoiceState } from './temp-voice.js';
import { sampleVoice } from './voice-stats.js';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';
const FREE = { tier: 'FREE' };

/** Kleine Tabelle im Speicher mit den Prisma-Abfragen, die beide Module brauchen. */
function table(key: string, rows: any[] = []) {
  const test = (row: any, where: any = {}): boolean =>
    Object.entries(where).every(([k, v]: [string, any]) => {
      if (k === 'OR') return v.some((w: any) => test(row, w));
      const x = row[k] ?? null;
      if (v && typeof v === 'object' && !(v instanceof Date)) {
        if ('in' in v) return v.in.includes(x);
        if ('lte' in v) return x !== null && x <= v.lte;
        if ('has' in v) return x.includes(v.has);
        if ('not' in v) return x !== v.not;
      }
      return x === v;
    });
  const find = (where: any) => rows.filter((r) => test(r, where));
  return {
    rows,
    findMany: async ({ where }: any = {}) => find(where).map((r) => ({ ...r })),
    findFirst: async ({ where }: any) => (find(where)[0] ? { ...find(where)[0] } : null),
    findUnique: async ({ where }: any) => (find(where)[0] ? { ...find(where)[0] } : null),
    count: async ({ where }: any) => find(where).length,
    create: async ({ data }: any) => {
      const row = { [key]: `id${rows.length + 1}`, closedAt: null, createdAt: new Date(), ...data };
      rows.push(row);
      return { ...row };
    },
    update: async ({ where, data }: any) => ({ ...Object.assign(find(where)[0], data) }),
    updateMany: async ({ where, data }: any) => {
      const hits = find(where);
      hits.forEach((r) => Object.assign(r, data));
      return { count: hits.length };
    },
    upsert: async ({ where, create, update }: any) => {
      const hit = find(where)[0];
      return { ...(hit ? Object.assign(hit, update) : (rows.push({ ...create }), create)) };
    },
    delete: async ({ where }: any) => rows.splice(rows.indexOf(find(where)[0]), 1)[0],
    deleteMany: async ({ where }: any) => {
      const hits = find(where);
      hits.forEach((r) => rows.splice(rows.indexOf(r), 1));
      return { count: hits.length };
    },
  };
}

function setup(over: { lfg?: object; qotd?: object; general?: object } = {}) {
  const sent: any[] = [];
  const text: any = {
    id: TEXT,
    parentId: null,
    fail: null as null | { code?: number },
    isTextBased: () => true,
    isVoiceBased: () => false,
    isThread: () => false,
    messages: { edit: vi.fn(async () => undefined) },
    send: async (m: any) => {
      if (text.fail) throw Object.assign(new Error('Discord'), text.fail);
      const id = `m${sent.push(m)}`;
      return {
        id,
        url: `https://discord.test/${id}`,
        embeds: text.answers ?? [],
        startThread: text.startThread,
      };
    },
    startThread: vi.fn(async () => undefined),
  };
  const channels = new Collection<string, any>([[TEXT, text]]);
  const guild: any = {
    id: GUILD,
    name: 'Test',
    available: true,
    afkChannelId: 'afk',
    roles: { cache: new Collection<string, any>([['role', { id: 'role' }]]), everyone: { id: GUILD } },
    channels: {
      cache: channels,
      fetch: async (id: string) => channels.get(id) ?? null,
      delete: async (id: string) => void channels.delete(id),
      createError: null as Error | null,
      create: async (opts: any) => {
        if (guild.channels.createError) throw guild.channels.createError;
        const ch: any = {
          ...opts,
          id: `v${channels.size}`,
          guild,
          members: new Collection<string, any>(),
          isTextBased: () => true,
          isVoiceBased: () => true,
          send: vi.fn(async () => ({})),
          delete: vi.fn(async () => void channels.delete(ch.id)),
          permissionOverwrites: { set: vi.fn(async () => undefined), cache: new Collection() },
          edit: vi.fn(async () => ch),
        };
        channels.set(ch.id, ch);
        return ch;
      },
    },
    voiceStates: { cache: new Collection<string, any>() },
    members: { me: { permissions: new PermissionsBitField(8n) }, cache: new Collection() },
  };
  const rt: any = {
    entitlements: FREE,
    settings: {
      guildId: GUILD,
      enabled: { lfg: true, qotd: true, tempChannels: false },
      platformDisabled: [] as string[],
      configs: {
        general: MODULE_CONFIG_SCHEMAS.general.parse({ timezone: 'Europe/Berlin', ...over.general }),
        tempChannels: MODULE_CONFIG_SCHEMAS.tempChannels.parse({ blockedNameWords: ['böse'] }),
        lfg: MODULE_CONFIG_SCHEMAS.lfg.parse(over.lfg ?? {}),
        qotd: MODULE_CONFIG_SCHEMAS.qotd.parse({ channelId: TEXT, ...over.qotd }),
      },
    },
  };
  const keys = new Set<string>();
  const prisma = {
    lfgPost: table('id'),
    tempChannel: table('channelId'),
    qotdState: table('guildId'),
    guildModule: { findMany: async () => [{ guildId: GUILD }] },
  };
  const ctx = {
    client: { user: { id: 'bot' }, guilds: { cache: new Collection([[GUILD, guild]]) } },
    logger: { warn: vi.fn(), debug: vi.fn(), info: vi.fn(), error: vi.fn() },
    redis: {
      publish: vi.fn(async () => 1),
      set: async (k: string) => (keys.has(k) ? null : (keys.add(k), 'OK')),
    },
    settings: { get: async () => rt },
    prisma,
  } as unknown as BotContext;
  const start = (userId: string, input: object = {}) =>
    startSearch(ctx, { id: userId, guild } as any, text, {
      game: 'Minecraft',
      slots: 3,
      note: null,
      voice: true,
      ...input,
    }) as any;
  const press = async (userId: string, action: string, admin = false, id = prisma.lfgPost.rows[0].id) => {
    const answer: any[] = [];
    const push = async (m: any) => void answer.push(m);
    const error = await handleLfgButton(ctx, {
      customId: `lfg:${action}:${id}`,
      guildId: GUILD,
      guild,
      user: { id: userId },
      message: { id: 'm1' },
      memberPermissions: new PermissionsBitField(admin ? 8n : 0n),
      deferUpdate: async () => undefined,
      reply: push,
      update: push,
      editReply: push,
    } as any).catch((e: Error) => e.message);
    return error ?? answer;
  };
  return { ctx, guild, rt, text, sent, channels, prisma, start, press, keys };
}

describe('Mitspielersuche', () => {
  const post = (s: ReturnType<typeof setup>) => s.prisma.lfgPost.rows[0];

  it('legt Nachricht und Sprachkanal an und meldet die volle Gruppe einmal', async () => {
    const s = setup();
    const res = await s.start('a');
    const voice = s.channels.get(res.voiceChannelId);
    expect(voice).toMatchObject({ name: '🎮 Minecraft', userLimit: 3, type: ChannelType.GuildVoice });
    expect(s.prisma.tempChannel.rows[0]).toMatchObject({ ownerId: 'a', generatorId: 'lfg', locked: false });
    // Zwei Klicks zugleich: Beide zählen, der Platz wird nicht doppelt vergeben
    await Promise.all([s.press('b', 'join'), s.press('c', 'join')]);
    expect(post(s).playerIds).toEqual(['a', 'b', 'c']);
    expect(await s.press('d', 'join')).toBe('Die Gruppe ist voll.');
    expect(s.sent).toHaveLength(2);
    expect(s.sent[1].allowedMentions).toEqual({ users: ['a', 'b', 'c'] });
    await s.press('c', 'leave');
    await s.press('d', 'join');
    expect(s.sent).toHaveLength(2);
  });

  it('erlaubt je Mitglied eine Suche und beachtet das Tariflimit', async () => {
    const s = setup();
    await s.start('a', { voice: false });
    expect((await s.start('a')).existing).toMatchObject({ hostId: 'a' });
    for (const id of ['b', 'c', 'd', 'e']) await s.start(id, { voice: false });
    await expect(s.start('f')).rejects.toThrow();
    expect(s.prisma.lfgPost.rows).toHaveLength(5);
    expect(s.channels.size).toBe(1);
  });

  it('lässt nur die suchende Person oder das Team beenden', async () => {
    const s = setup();
    const { voiceChannelId } = await s.start('a');
    expect(await s.press('b', 'close')).toMatch(/^Beenden kann nur/);
    expect(await s.press('a', 'leave')).toMatch(/„Beenden“/);
    await s.press('mod', 'close', true);
    expect(post(s).closedAt).toBeInstanceOf(Date);
    expect(s.channels.has(voiceChannelId)).toBe(false);
    expect(s.prisma.tempChannel.rows).toEqual([]);
    expect(await s.press('b', 'join')).toBe('Diese Suche ist schon beendet.');
  });

  it('kennt keine Suchen anderer Server', async () => {
    const s = setup();
    await s.start('a');
    post(s).guildId = 'anderer';
    expect(await s.press('a', 'close', true)).toBe('Diese Suche ist schon beendet.');
    await expect(closeLfg(s.ctx, s.guild, post(s).id)).rejects.toThrow('schon beendet');
    expect(post(s).closedAt).toBeNull();
  });

  it('behält den leeren Kanal kurz und räumt ihn dann mit der Suche auf', async () => {
    const s = setup();
    const { voiceChannelId } = await s.start('a');
    const voice = s.channels.get(voiceChannelId);
    // Neustart, bevor jemand im Kanal war: Er gehört zur offenen Suche und bleibt
    await cleanupTempChannels(s.ctx, [GUILD]);
    expect(s.channels.has(voiceChannelId)).toBe(true);
    const state = (channel: any) => ({ id: 'a', guild: s.guild, channelId: channel?.id ?? null, channel });
    await handleTempVoiceState(s.ctx, state(voice) as any, state(null) as any);
    expect(post(s).emptySince).toBeInstanceOf(Date);
    await sweepLfg(s.ctx);
    expect(s.channels.has(voiceChannelId)).toBe(true);
    // Fünf Minuten später, aber es ist wieder jemand da
    post(s).emptySince = new Date(0);
    voice.members.set('b', { user: { bot: false } });
    await sweepLfg(s.ctx);
    expect(post(s)).toMatchObject({ emptySince: null, closedAt: null });
    voice.members.clear();
    post(s).emptySince = new Date(0);
    await sweepLfg(s.ctx);
    expect(post(s).closedAt).toBeInstanceOf(Date);
    expect(s.channels.has(voiceChannelId)).toBe(false);
  });

  it('beendet abgelaufene Suchen, ohne jemanden aus dem Sprachkanal zu werfen', async () => {
    const s = setup();
    const { voiceChannelId } = await s.start('a');
    const voice = s.channels.get(voiceChannelId);
    voice.members.set('a', { user: { bot: false } });
    post(s).expiresAt = new Date(0);
    await sweepLfg(s.ctx);
    expect(post(s).closedAt).toBeInstanceOf(Date);
    expect(s.channels.has(voiceChannelId)).toBe(true);
    voice.members.clear();
    const state = (channel: any) => ({ id: 'a', guild: s.guild, channelId: channel?.id ?? null, channel });
    await handleTempVoiceState(s.ctx, state(voice) as any, state(null) as any);
    expect(s.channels.has(voiceChannelId)).toBe(false);
  });

  it('läuft ohne Sprachkanal weiter, wenn Rechte fehlen oder er gelöscht wird', async () => {
    const s = setup();
    s.guild.channels.createError = new Error('Missing Permissions');
    expect(await s.start('a')).toMatchObject({ voiceChannelId: null, voiceFailed: true });
    s.guild.channels.createError = null;
    const { voiceChannelId } = await s.start('b');
    await handleLfgVoiceDeleted(s.ctx, s.guild, voiceChannelId);
    expect(s.prisma.lfgPost.rows[1]).toMatchObject({ voiceChannelId: null, closedAt: null });
  });

  it('hinterlässt nichts, wenn die Nachricht nicht gesendet werden kann', async () => {
    const s = setup();
    s.text.fail = { code: 50013 };
    await expect(s.start('a')).rejects.toThrow(/fehlen in <#/);
    expect(s.prisma.lfgPost.rows).toEqual([]);
    expect(s.prisma.tempChannel.rows).toEqual([]);
    expect(s.channels.size).toBe(1);
  });

  it('gibt bei „Nur für die Gruppe“ nur Mitspielern Zugang', async () => {
    const s = setup({ lfg: { playersOnly: true } });
    await s.start('a');
    const row = () => s.prisma.tempChannel.rows[0];
    expect(row()).toMatchObject({ locked: true, trustedIds: [] });
    await s.press('b', 'join');
    await vi.waitFor(() => expect(row().trustedIds).toEqual(['b']));
    await s.press('b', 'leave');
    await vi.waitFor(() => expect(row().trustedIds).toEqual([]));
  });

  it('entschärft Text, sperrt verbotene Wörter und erwähnt die Rolle nicht ständig', async () => {
    const s = setup({ lfg: { pingRoleId: null } });
    s.rt.settings.configs.lfg.pingRoleId = 'role';
    await expect(s.start('a', { note: 'Das ist böse' })).rejects.toThrow('nicht erlaubtes Wort');
    await s.start('a', { note: '[Klick](https://boese.test) @everyone' });
    expect(s.sent[0].embeds[0].data.description).toContain('\\[Klick](https');
    expect(s.sent[0].allowedMentions).toEqual({ roles: ['role'] });
    await s.start('b');
    expect(s.sent[1].content).toBeUndefined();
    expect(s.sent[1].allowedMentions).toEqual({ parse: [] });
  });
});

describe('Frage des Tages', () => {
  // Winterzeit: 11:00 UTC ist 12:00 in Berlin
  const at = (time: string, day = '2026-12-21') => new Date(`${day}T${time}:00Z`);

  it('stellt sie einmal am Tag zur Ortszeit und holt sie nur kurz nach', async () => {
    const s = setup();
    await sweepQotd(s.ctx, at('10:59'));
    expect(s.sent).toHaveLength(0);
    await Promise.all([sweepQotd(s.ctx, at('11:00')), sweepQotd(s.ctx, at('11:00'))]);
    await sweepQotd(s.ctx, at('11:30'));
    expect(s.sent).toHaveLength(1);
    expect(s.text.startThread).toHaveBeenCalledTimes(1);
    await sweepQotd(s.ctx, at('13:00', '2026-12-22'));
    expect(s.sent).toHaveLength(1);
    await sweepQotd(s.ctx, at('11:05', '2026-12-23'));
    expect(s.sent).toHaveLength(2);
  });

  it('versucht es bei einer Störung erneut, bei fehlenden Rechten erst am nächsten Tag', async () => {
    const s = setup();
    s.text.fail = { code: 500 };
    await sweepQotd(s.ctx, at('11:00'));
    s.text.fail = null;
    await sweepQotd(s.ctx, at('11:01'));
    expect(s.sent).toHaveLength(1);
    s.text.fail = { code: 50013 };
    await sweepQotd(s.ctx, at('11:00', '2026-12-22'));
    s.text.fail = null;
    await sweepQotd(s.ctx, at('11:01', '2026-12-22'));
    expect(s.sent).toHaveLength(1);
  });

  it('unterscheidet Server bei der Kennung gegen doppelte Nachrichten', async () => {
    const [a, b] = [setup(), setup()];
    b.guild.id = '200000000000000002';
    for (const s of [a, b]) await sweepQotd(s.ctx, at('11:00'));
    const nonces = [a, b].map((s) => s.sent[0].nonce);
    expect(new Set(nonces).size).toBe(2);
    expect(Math.max(...nonces.map((n) => n.length))).toBeLessThanOrEqual(25);
  });

  it('merkt sich die Frage, die nach einem zweiten Versuch wirklich im Kanal steht', async () => {
    const s = setup();
    s.text.answers = [{ description: 'Frage vom ersten Versuch?' }];
    await sweepQotd(s.ctx, at('11:00'));
    expect(s.prisma.qotdState.rows[0].lastQuestion).toBe('Frage vom ersten Versuch?');
    expect(s.text.startThread.mock.calls[0][0].name).toBe('Frage vom ersten Versuch?');
  });

  it('stellt von Hand eine Frage, ohne die planmäßige zu ersetzen', async () => {
    const s = setup({ qotd: { useBuiltin: false, questions: ['A?'], createThread: false } });
    await postQuestion(s.ctx, s.guild);
    expect(s.sent[0].embeds[0].data.description).toBe('A?');
    expect(s.text.startThread).not.toHaveBeenCalled();
    await sweepQotd(s.ctx, at('11:00'));
    expect(s.sent).toHaveLength(2);
    s.rt.settings.configs.qotd.questions = [];
    await expect(postQuestion(s.ctx, s.guild)).rejects.toThrow('Es gibt keine Fragen');
  });

  it('behält die Frage, wenn der Thread scheitert', async () => {
    const s = setup();
    s.text.startThread.mockRejectedValueOnce(new Error('Missing Permissions'));
    expect(await postQuestion(s.ctx, s.guild)).toMatchObject({ threadFailed: true });
    expect(s.prisma.qotdState.rows[0].usedKeys).toHaveLength(1);
  });

  it('wiederholt keine Frage, bevor alle dran waren', () => {
    const pool = ['A', 'B', 'C'];
    let used: string[] = [];
    let last: string | null = null;
    const asked: string[] = [];
    for (let i = 0; i < 6; i++) {
      const next = pickQuestion(pool, used, last);
      expect(next.question).not.toBe(last);
      used = next.used;
      last = next.question;
      asked.push(next.question);
    }
    expect(asked.slice(0, 3).sort()).toEqual(pool);
    expect(asked.slice(3).sort()).toEqual(pool);
  });

  it('hat in beiden Sprachen gleich viele, eindeutige Fragen', () => {
    for (const list of Object.values(QOTD_QUESTIONS)) {
      expect(new Set(list).size).toBe(100);
      expect(Math.max(...list.map((q) => q.length))).toBeLessThanOrEqual(100);
    }
  });

  it('rechnet die Ortszeit samt Tageswechsel um', () => {
    expect(localClock(at('23:30'), 'Europe/Berlin')).toEqual({ day: '2026-12-22', minutes: 30 });
    expect(localClock(at('00:00'), 'UTC')).toEqual({ day: '2026-12-21', minutes: 0 });
  });
});

describe('Statistik', () => {
  it('zählt Sprachminuten je Kanal ohne Bots und AFK-Kanal', () => {
    const s = setup();
    const state = (channelId: string | null, bot = false) => ({ channelId, member: { user: { bot } } });
    [state('v'), state('v'), state('v', true), state('afk'), state(null)].forEach((x, i) =>
      s.guild.voiceStates.cache.set(String(i), x),
    );
    const voice = vi.fn();
    sampleVoice({ ...s.ctx, stats: { voice } } as any);
    expect(voice.mock.calls).toEqual([[GUILD, 'v', 2]]);
  });

  it('hält die Mitgliederzahl auch auf stillen Servern fest', async () => {
    const upsert = vi.fn(async (_: any) => ({}));
    const stats = new StatsBuffer({ guildDailyStats: { upsert } } as any, () => undefined);
    await stats.flush(new Map([[GUILD, 42]]));
    expect(upsert.mock.calls[0]![0].create).toMatchObject({ guildId: GUILD, memberCount: 42, messages: 0 });
  });

  it('schreibt Summen gebündelt und nur einmal', async () => {
    const write = vi.fn(async (_: any) => ({}));
    const prisma: any = {
      guildDailyStats: { upsert: write },
      guildHourlyStats: { upsert: write },
      channelDailyStats: { upsert: write },
    };
    const stats = new StatsBuffer(prisma, (e) => {
      throw e;
    });
    stats.message(GUILD, TEXT);
    stats.message(GUILD, TEXT);
    stats.voice(GUILD, 'v', 4);
    await stats.flushDetails();
    await stats.flushDetails();
    expect(write.mock.calls.map(([q]) => q.create)).toMatchObject([
      { guildId: GUILD, messages: 2 },
      { channelId: TEXT, messages: 2, voiceMinutes: 0 },
      { channelId: 'v', messages: 0, voiceMinutes: 4 },
    ]);
  });
});

describe('Karten', () => {
  const rank = { name: 'Jörg', rank: 1, level: 3, current: 50, needed: 100, locale: 'de-DE' };
  const design = { background: 'aurora', accent: null } as const;

  it('zeichnet beide Karten in der richtigen Größe', async () => {
    const { loadImage } = await loadCanvas();
    const none = { avatarUrl: null, image: null };
    const welcome = { name: 'Jörg', headline: 'Willkommen', subline: 'Nr. 5' };
    for (const [kind, data] of [
      ['rank', rank],
      ['welcome', welcome],
    ] as const) {
      const img = await loadImage(await renderCard(kind, design, data, none));
      expect({ width: img.width, height: img.height }).toEqual(CARD_SIZE[kind]);
    }
  });

  it('nutzt das eigene Bild und kommt mit einem kaputten zurecht', async () => {
    const { createCanvas } = await loadCanvas();
    const canvas = createCanvas(CARD_SIZE.rank.width, CARD_SIZE.rank.height);
    const c = canvas.getContext('2d');
    c.fillStyle = '#ff0000';
    c.fillRect(0, 0, 1000, 300);
    const image = canvas.toBuffer('image/jpeg');
    expect(jpegSize(image)).toEqual(CARD_SIZE.rank);
    const draw = (img: Uint8Array | null) =>
      renderCard('rank', { background: 'image', accent: null }, rank, { avatarUrl: null, image: img });
    const [own, broken, preset] = await Promise.all([draw(image), draw(new Uint8Array(9)), draw(null)]);
    expect(own.equals(preset)).toBe(false);
    expect(broken.equals(preset)).toBe(true);
  });

  it('macht Namen lesbar', () => {
    expect(cardText('𝓐𝓵𝓮𝔁 ✨', 'alex')).toBe('Alex');
    expect(cardText('田中', 'tanaka')).toBe('tanaka');
    expect(cardText('✨', 'stern')).toBe('stern');
  });
});
