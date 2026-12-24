/* eslint-disable @typescript-eslint/no-explicit-any */
import { MODULE_CONFIG_SCHEMAS } from '@nexora/shared';
import { ChannelType, Collection, PermissionFlagsBits as P, PermissionsBitField } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import type { BotContext } from '../lib/context.js';
import { assertAdministrator, createBackup, planRestore, restore } from './backup.js';
import { handleCounting } from './counting.js';
import { endGiveaway, rerollGiveaway, sweepGiveaways } from './giveaways.js';
import { handleQuizButton, runQuiz, startQuiz } from './quiz.js';
import { QUIZ_QUESTIONS } from './quiz-questions.js';
import { syncStatChannels } from './stat-channels.js';

const GUILD = '200000000000000001';
const CHANNEL = '300000000000000001';
const later = () => new Promise((r) => setTimeout(r, 2));

describe('Zählkanal', () => {
  function setup(over: object = {}) {
    let row: any = null;
    const ctx = {
      prisma: {
        countingState: {
          // Die Wartezeiten machen fehlende Reihenfolge sichtbar
          findUnique: async () => (await later(), row && { ...row }),
          upsert: async ({ create, update }: any) => (
            await later(),
            (row = row ? { ...row, ...update } : create)
          ),
        },
      },
    } as unknown as BotContext;
    const rt = {
      settings: {
        enabled: { counting: true },
        configs: { counting: MODULE_CONFIG_SCHEMAS.counting.parse({ channelId: CHANNEL, ...over }) },
      },
    } as any;
    let id = 0;
    const say = async (userId: string, content: string, channelId = CHANNEL) => {
      const log: string[] = [];
      const handled = await handleCounting(ctx, rt, {
        id: `m${++id}`,
        guildId: GUILD,
        channelId,
        content,
        author: { id: userId },
        react: async (e: string) => void log.push(e),
        reply: async (m: any) => void log.push(m.content),
        delete: async () => void log.push('gelöscht'),
      } as any);
      return { handled, log };
    };
    return { say, row: () => row, age: () => (row.countedAt = new Date(0)) };
  }

  it('wertet zwei gleichzeitige gleiche Zahlen einmal und nicht als Fehler', async () => {
    const s = setup();
    await s.say('a', '1');
    const [x, y] = await Promise.all([s.say('b', '2'), s.say('c', '2')]);
    expect([x.log, y.log]).toEqual([['✅'], ['⏱️']]);
    expect(s.row()).toMatchObject({ current: 2, record: 2, lastUserId: 'b' });
  });

  it('beginnt nach einem Fehler von vorn und behält den Rekord', async () => {
    const s = setup();
    await s.say('a', '1');
    await s.say('b', '2');
    s.age();
    expect((await s.say('a', '2')).log[0]).toBe('❌');
    expect(s.row()).toMatchObject({ current: 0, record: 2 });
    const again = [await s.say('a', '1'), await s.say('b', '2'), await s.say('a', '3')];
    expect(again.map((r) => r.log)).toEqual([['✅'], ['🏆'], ['✅']]);
  });

  it('lässt niemanden zweimal hintereinander zählen, ohne den Stand zu verlieren', async () => {
    const s = setup();
    await s.say('a', '1');
    expect((await s.say('a', '2')).log[0]).toBe('✋');
    expect(s.row().current).toBe(1);
  });

  it('ignoriert andere Kanäle und löscht Text nur auf Wunsch', async () => {
    expect((await setup().say('a', '1', 'x')).handled).toBe(false);
    expect((await setup().say('a', 'hallo')).log).toEqual([]);
    expect((await setup({ numbersOnly: true }).say('a', 'hallo')).log).toEqual(['gelöscht']);
  });
});

describe('Gewinnspiele', () => {
  function setup(over: object = {}, entries = ['a', 'b', 'c', 'gone', 'norole']) {
    const row: any = {
      id: 'g1',
      guildId: GUILD,
      channelId: CHANNEL,
      messageId: 'm1',
      hostId: 'h',
      prize: 'Spiel',
      description: null,
      winnerCount: 2,
      requiredRoleId: 'role',
      minLevel: 0,
      status: 'RUNNING',
      winnerIds: [],
      endsAt: new Date(0),
      endedAt: null,
      announcedAt: null,
      ...over,
    };
    const sent: any[] = [];
    const channel = {
      isTextBased: () => true,
      failures: 0,
      messages: { edit: vi.fn(async () => undefined) },
      send: async (m: any) => {
        if (channel.failures-- > 0) throw new Error('Discord nicht erreichbar');
        sent.push(m);
        return { url: 'https://discord.test/m' };
      },
    };
    const members = new Map(
      ['a', 'b', 'c', 'norole'].map((id) => [
        id,
        { send: async () => undefined, roles: { cache: new Set(id === 'norole' ? [] : ['role']) } },
      ]),
    );
    const guild: any = {
      id: GUILD,
      name: 'Test',
      available: true,
      channels: { cache: new Map([[CHANNEL, channel]]) },
      members: {
        cache: members,
        fetch: async ({ user }: any) => (
          await later(),
          new Map([...members].filter(([k]) => user.includes(k)))
        ),
      },
    };
    const rt = {
      settings: {
        enabled: { giveaways: true },
        platformDisabled: [] as string[],
        configs: {
          general: { language: 'de', embedColor: '#6366f1' },
          giveaways: MODULE_CONFIG_SCHEMAS.giveaways.parse({}),
        },
      },
    };
    const ctx = {
      client: { guilds: { cache: new Map([[GUILD, guild]]) } },
      logger: { warn: vi.fn(), debug: vi.fn() },
      redis: { publish: vi.fn(async () => 1) },
      settings: { get: async () => rt },
      prisma: {
        giveaway: {
          findMany: async () =>
            row.status === 'RUNNING' || (row.status === 'ENDED' && !row.announcedAt) ? [{ ...row }] : [],
          findFirst: async ({ where }: any) => (where.guildId === row.guildId ? { ...row } : null),
          findUnique: async () => ({ ...row }),
          update: async ({ data }: any) => Object.assign(row, data),
          updateMany: async ({ where, data }: any) => {
            if (row.status !== where.status) return { count: 0 };
            Object.assign(row, data);
            return { count: 1 };
          },
        },
        giveawayEntry: {
          count: async () => entries.length,
          findMany: async () => entries.map((userId) => ({ userId })),
        },
      },
    } as unknown as BotContext;
    return { ctx, guild, row, sent, channel, rt };
  }

  it('lost bei zwei gleichzeitigen Durchläufen nur einmal aus', async () => {
    const s = setup();
    await Promise.all([sweepGiveaways(s.ctx), sweepGiveaways(s.ctx)]);
    expect(s.sent).toHaveLength(1);
    expect(s.row.winnerIds).toHaveLength(2);
    expect(new Set(s.row.winnerIds).size).toBe(2);
    // Ausgetreten oder ohne die nötige Rolle: nicht im Topf
    expect(['a', 'b', 'c']).toEqual(expect.arrayContaining(s.row.winnerIds));
  });

  it('holt eine gescheiterte Bekanntgabe mit denselben Gewinnern nach', async () => {
    const s = setup();
    s.channel.failures = 1;
    await sweepGiveaways(s.ctx);
    const winners = [...s.row.winnerIds];
    expect(s.row).toMatchObject({ status: 'ENDED', announcedAt: null });
    expect(winners).toHaveLength(2);
    await sweepGiveaways(s.ctx);
    expect(s.row.winnerIds).toEqual(winners);
    expect(s.sent[0].allowedMentions).toEqual({ users: winners });
    expect(s.row.announcedAt).toBeInstanceOf(Date);
    await sweepGiveaways(s.ctx);
    expect(s.sent).toHaveLength(1);
  });

  it('zieht beim Neuauslosen niemanden doppelt und meldet einen leeren Topf', async () => {
    const s = setup({ status: 'ENDED', winnerIds: ['a', 'b'], announcedAt: new Date() });
    expect(await rerollGiveaway(s.ctx, s.guild, 'g1')).toBe('c');
    await expect(rerollGiveaway(s.ctx, s.guild, 'g1')).rejects.toThrow('niemand mehr übrig');
  });

  it('nennt die neu gezogene Person, wenn Discord die Nachricht nicht annimmt', async () => {
    const s = setup({ status: 'ENDED', winnerIds: ['a', 'b'], announcedAt: new Date() });
    s.channel.failures = 1;
    await expect(rerollGiveaway(s.ctx, s.guild, 'g1')).rejects.toThrow('<@c>');
    expect(s.row.winnerIds).toEqual(['a', 'b', 'c']);
  });

  it('hält beim Notschalter an und kennt keine Gewinnspiele anderer Server', async () => {
    const s = setup();
    s.rt.settings.platformDisabled = ['giveaways'];
    await sweepGiveaways(s.ctx);
    expect(s.row.status).toBe('RUNNING');
    await expect(endGiveaway(s.ctx, { ...s.guild, id: 'fremd' }, 'g1')).rejects.toThrow('gibt es nicht mehr');
  });
});

describe('Quiz', () => {
  function setup() {
    const store = new Map<string, any>();
    const multi: any = { lpush: () => multi, ltrim: () => multi, expire: () => multi, exec: async () => [] };
    const redis = {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string, ...o: unknown[]) =>
        o.includes('NX') && store.has(k) ? null : (store.set(k, v), 'OK'),
      exists: async (k: string) => Number(store.has(k)),
      del: async (k: string) => Number(store.delete(k)),
      expire: async () => 1,
      lrange: async () => [],
      multi: () => multi,
      hsetnx: async (k: string, f: string, v: string) => {
        const h = store.get(k) ?? {};
        store.set(k, h);
        return f in h ? 0 : ((h[f] = v), 1);
      },
      hgetall: async (k: string) => store.get(k) ?? {},
    };
    const scores: any[] = [];
    const sent: any[] = [];
    const edits: any[] = [];
    const rt = {
      entitlements: { tier: 'FREE' },
      settings: {
        enabled: { quiz: true },
        configs: {
          general: { embedColor: '#6366f1' },
          quiz: MODULE_CONFIG_SCHEMAS.quiz.parse({
            useBuiltin: false,
            questions: [{ question: 'Beine einer Spinne?', answers: ['Acht', 'Sechs'], correct: 0 }],
          }),
        },
      },
    } as any;
    const ctx = {
      redis,
      logger: { warn: vi.fn(), debug: vi.fn() },
      settings: { get: async () => rt },
      prisma: { quizScore: { upsert: async ({ create }: any) => void scores.push(create) } },
    } as unknown as BotContext;
    const channel = {
      id: Math.random().toString(),
      guild: { id: GUILD, members: { me: {} } },
      isThread: () => false,
      permissionsFor: () => ({ has: () => true }),
      send: async (m: any) => (sent.push(m), { edit: async (e: any) => void edits.push(e) }),
    } as any;
    const press = async (userId: string, answer: string) => {
      const text: string = sent.at(-1).embeds[0].data.description;
      const index = ['A', 'B'].findIndex((l) => text.includes(`**${l}** ${answer}`));
      const reply = vi.fn();
      await handleQuizButton(ctx, {
        customId: sent.at(-1).components[0].components[index].data.custom_id,
        user: { id: userId },
        reply,
      } as any);
      await later();
    };
    return { ctx, rt, redis, channel, press, scores, sent, edits };
  }

  it('gibt der schnellsten richtigen Antwort zwei Punkte und zählt nur die erste je Person', async () => {
    const s = setup();
    await s.redis.set(`nexora:quiz:channel:${s.channel.id}`, 'host');
    await runQuiz(s.ctx, s.channel, 1, async () => {
      await s.press('langsam', 'Sechs');
      await expect(s.press('langsam', 'Acht')).rejects.toThrow('schon geantwortet');
      await s.press('erste', 'Acht');
      await s.press('zweite', 'Acht');
    });
    expect(s.scores).toEqual([
      { guildId: GUILD, userId: 'erste', points: 2, correct: 1 },
      { guildId: GUILD, userId: 'zweite', points: 1, correct: 1 },
    ]);
    expect(s.edits[0].embeds[0].data.description).toContain('2 von 3');
    await expect(s.press('spät', 'Acht')).rejects.toThrow('schon vorbei');
    expect(s.scores).toHaveLength(2);
  });

  it('lässt je Kanal nur ein Quiz zu', async () => {
    const s = setup();
    await startQuiz(s.ctx, s.rt, s.channel, 'host', 1);
    await expect(startQuiz(s.ctx, s.rt, s.channel, 'host', 1)).rejects.toThrow('läuft schon ein Quiz');
  });
});

describe('Statistik-Kanäle', () => {
  function setup() {
    const rows: any[] = [];
    const channels = new Collection<string, any>([['fremd', { id: 'fremd', name: 'chat', delete: vi.fn() }]]);
    let next = 0;
    const guild: any = {
      id: `${GUILD}${Math.random()}`,
      memberCount: 1234,
      premiumSubscriptionCount: 3,
      channels: {
        cache: channels,
        create: async (o: any) => {
          await later();
          const c: any = {
            id: `s${++next}`,
            name: o.name,
            parentId: o.parent,
            setName: async (n: string) => void (c.name = n),
            delete: async () => void channels.delete(c.id),
          };
          channels.set(c.id, c);
          return c;
        },
      },
    };
    const counter = (id: string, type = 'members') => ({ id, type, roleId: null, name: `${type}: {count}` });
    const settings = {
      enabled: { statChannels: true },
      platformDisabled: [] as string[],
      configs: {
        statChannels: { parentId: null, counters: [counter('a'), counter('b', 'boosts'), counter('c')] },
      },
    };
    const ctx = {
      client: { user: { id: 'bot' } },
      settings: { get: async () => ({ entitlements: { tier: 'FREE' }, settings }) },
      prisma: {
        statChannel: {
          findMany: async () => rows.map((r) => ({ ...r })),
          deleteMany: async ({ where }: any) => {
            const i = rows.findIndex((r) => r.channelId === where.channelId);
            if (i >= 0) rows.splice(i, 1);
          },
          updateMany: async ({ where, data }: any) =>
            rows.filter((r) => r.channelId === where.channelId).forEach((r) => Object.assign(r, data)),
          upsert: async ({ create }: any) => {
            const i = rows.findIndex((r) => r.counterId === create.counterId);
            if (i >= 0) rows.splice(i, 1);
            rows.push(create);
          },
        },
      },
    } as unknown as BotContext;
    const sync = (create = true) => syncStatChannels(ctx, guild, create);
    const names = () => channels.map((c) => c.name);
    return { guild, channels, rows, settings, sync, names };
  }

  it('legt bei zwei gleichzeitigen Aufrufen jeden Kanal einmal an und beachtet das Tariflimit', async () => {
    const s = setup();
    await Promise.all([s.sync(), s.sync()]);
    expect(s.names()).toEqual(['chat', 'members: 1.234', 'boosts: 3']);
  });

  it('löscht beim Entfernen und Ausschalten nur selbst angelegte Kanäle', async () => {
    const s = setup();
    await s.sync();
    s.settings.configs.statChannels.counters.shift();
    s.settings.configs.statChannels.counters.pop();
    await s.sync();
    expect(s.names()).toEqual(['chat', 'boosts: 3']);
    s.settings.enabled.statChannels = false;
    await s.sync();
    expect(s.names()).toEqual(['chat']);
    expect(s.rows).toEqual([]);
  });

  it('fasst beim Notschalter des Betreibers nichts an', async () => {
    const s = setup();
    await s.sync();
    s.settings.enabled.statChannels = false;
    s.settings.platformDisabled = ['statChannels'];
    await s.sync();
    expect(s.names()).toHaveLength(3);
  });

  it('legt von Hand gelöschte Kanäle erst beim nächsten Speichern neu an', async () => {
    const s = setup();
    await s.sync();
    s.channels.delete(s.rows[0].channelId);
    await s.sync(false);
    expect(s.names()).toEqual(['chat', 'boosts: 3']);
    await s.sync(true);
    expect(s.names()).toHaveLength(3);
  });

  it('benennt höchstens alle fünf Minuten um', async () => {
    const s = setup();
    await s.sync();
    s.guild.memberCount = 1235;
    await s.sync(false);
    expect(s.names()).toContain('members: 1.234');
    s.rows.forEach((r) => (r.renamedAt = new Date(0)));
    await s.sync(false);
    expect(s.names()).toContain('members: 1.235');
  });
});

describe('Quizfragen', () => {
  it('haben je Sprache eindeutige Fragen und verschiedene, knopftaugliche Antworten', () => {
    for (const lang of ['de', 'en'] as const) {
      const list = QUIZ_QUESTIONS[lang];
      expect(list).toHaveLength(60);
      expect(new Set(list.map((q) => q.question)).size).toBe(60);
      for (const q of list) {
        expect(new Set(q.answers).size, q.question).toBe(q.answers.length);
        expect(q.answers[q.correct], q.question).toBeTruthy();
        expect(Math.max(...q.answers.map((a) => a.length)), q.question).toBeLessThanOrEqual(80);
      }
    }
  });
});

describe('Server-Backup', () => {
  const id = (n: number) => `40000000000000000${n}`;
  const role = (n: number, name: string, permissions = 0n) => ({
    id: id(n),
    name,
    color: 0,
    hoist: false,
    mentionable: false,
    permissions: String(permissions),
    position: n,
  });
  const channel = (n: number, name: string, over: object = {}) => ({
    id: id(n),
    name,
    type: ChannelType.GuildText as number,
    parentId: null as string | null,
    position: n,
    overwrites: [] as { roleId: string; allow: string; deny: string }[],
    ...over,
  });
  const BOT = '900000000000000001';

  function setup(own: bigint) {
    const roles = new Collection<string, any>([[GUILD, { id: GUILD, name: '@everyone', managed: false }]]);
    const channels = new Collection<string, any>();
    const made = { roles: [] as any[], channels: [] as any[] };
    let next = 0;
    const guild: any = {
      id: GUILD,
      features: [],
      maximumBitrate: 96_000,
      roles: {
        cache: roles,
        setPositions: vi.fn(async () => undefined),
        create: async (o: any) => {
          const r = { ...o, id: `50000000000000000${++next}` };
          made.roles.push(r);
          roles.set(r.id, r);
          return r;
        },
      },
      channels: {
        cache: channels,
        create: async (o: any) => {
          const c = { ...o, parentId: o.parent, id: `60000000000000000${++next}`, isThread: () => false };
          made.channels.push(c);
          channels.set(c.id, c);
          return c;
        },
      },
      members: {
        me: { permissions: new PermissionsBitField(own) },
        fetch: async ({ user }: any) => ({
          permissions: new PermissionsBitField(user === 'admin' ? P.Administrator : P.ManageGuild),
        }),
      },
    };
    const modules: { module: string; config: object; enabled?: boolean }[] = [
      { module: 'welcome', config: { channelId: id(5), text: `Hallo in <#${id(5)}>` } },
    ];
    const scheduled: any[] = [];
    const empty = {
      findMany: async () => [],
      update: vi.fn(),
      create: vi.fn(),
    };
    const saved: any[] = [];
    const ctx = {
      client: { user: { id: BOT } },
      logger: { warn: vi.fn() },
      redis: { publish: vi.fn(async () => 1) },
      settings: { invalidate: vi.fn(), get: async () => ({ entitlements: { tier: 'FREE' } }) },
      prisma: {
        guildBackup: { updateMany: async ({ data }: any) => void saved.push(structuredClone(data)) },
        guildModule: {
          findMany: async () => modules,
          update: async ({ where, data }: any) =>
            Object.assign(
              modules.find((m) => m.module === where.guildId_module.module)!,
              data,
            ),
          upsert: async ({ create, update }: any) => {
            const found = modules.find((m) => m.module === create.module);
            if (found) Object.assign(found, update);
            else modules.push(create);
          },
        },
        commandPermission: empty,
        automodRule: empty,
        customCommand: empty,
        trigger: empty,
        reactionRole: empty,
        stickyMessage: empty,
        scheduledMessage: { ...empty, create: async ({ data }: any) => void scheduled.push(data) },
        feed: empty,
      },
    } as unknown as BotContext;
    const run = (data: any, settings = false) =>
      restore(ctx, guild, { id: 'b1', data, saved: {}, actorId: 'admin', settings });
    return { guild, made, modules, saved, scheduled, run };
  }
  const data = (roles: any[], channels: any[]) => ({
    version: 1 as const,
    roles,
    channels,
    settings: { enabled: {}, configs: {}, collections: {} },
  });
  const OWN = P.ManageRoles | P.ManageChannels | P.ViewChannel | P.SendMessages | P.Connect;

  it('lässt nur Administratoren wiederherstellen', async () => {
    const { guild } = setup(OWN);
    await expect(assertAdministrator(guild, 'mod')).rejects.toThrow('Administrator');
    await expect(assertAdministrator(guild, 'admin')).resolves.toBeUndefined();
  });

  it('vergibt nie mehr Rechte, als der Bot selbst hat', async () => {
    const s = setup(OWN);
    const d = data([role(1, 'Chef', P.Administrator | P.BanMembers | P.SendMessages)], []);
    expect(planRestore(s.guild, d, {}).reducedRoles).toEqual(['Chef']);
    const state = await s.run(d);
    expect(s.made.roles[0].permissions).toBe(P.SendMessages);
    expect(state.notes.join()).toContain('Chef');
  });

  it('übernimmt Kategorien, Kanalrechte und Einstellungen mit neuen IDs', async () => {
    const s = setup(OWN);
    const state = await s.run(
      data(
        [role(1, 'Team', P.SendMessages)],
        [
          channel(5, 'intern', {
            parentId: id(6),
            overwrites: [
              { roleId: GUILD, allow: '0', deny: String(P.ViewChannel) },
              { roleId: id(1), allow: String(P.ViewChannel | P.ManageMessages), deny: '0' },
            ],
          }),
          channel(6, 'Bereich', { type: ChannelType.GuildCategory }),
        ],
      ),
    );
    expect(state).toMatchObject({ state: 'done', roles: 1, channels: 2 });
    const [category, text] = s.made.channels;
    expect(category.name).toBe('Bereich');
    expect(text.parent).toBe(category.id);
    expect(text.permissionOverwrites).toMatchObject([
      { id: GUILD, deny: P.ViewChannel },
      { id: s.made.roles[0].id, allow: P.ViewChannel },
      { id: BOT },
    ]);
    expect(s.modules[0]!.config).toEqual({ channelId: text.id, text: `Hallo in <#${text.id}>` });
  });

  it('lässt einen Kanal lieber weg, als ihn offen anzulegen', async () => {
    const s = setup(OWN & ~P.ViewChannel);
    const state = await s.run(
      data(
        [],
        [channel(5, 'geheim', { overwrites: [{ roleId: GUILD, allow: '0', deny: String(P.ViewChannel) }] })],
      ),
    );
    expect(s.made.channels).toEqual([]);
    expect(state.notes.join()).toContain('geheim');
  });

  it('legt beim zweiten Lauf nichts doppelt an und lässt Vorhandenes in Ruhe', async () => {
    const s = setup(OWN);
    const d = data([role(1, 'Team')], [channel(5, 'chat'), channel(6, 'chat')]);
    await s.run(d);
    expect(s.made.channels).toHaveLength(2);
    // Mit gemerkter Zuordnung und auch ohne sie (gleicher Name)
    expect(planRestore(s.guild, d, s.saved.at(-1).idMap)).toMatchObject({ roles: [], channels: [] });
    expect(planRestore(s.guild, d, {})).toMatchObject({ roles: [], channels: [] });
  });

  it('stellt Einstellungen mit neuen IDs her, aber nie über dem Tariflimit', async () => {
    const s = setup(OWN);
    const counters = Array.from({ length: 5 }, (_, i) => ({
      id: `z${i}`,
      type: 'members',
      name: 'M: {count}',
    }));
    const message = (name: string, runAt: string | null, cron: string | null = null) => ({
      name,
      channelId: id(5),
      message: { content: name },
      cron,
      runAt,
      timezone: 'UTC',
      mentionRoleId: null,
      enabled: true,
    });
    const d = {
      ...data([], [channel(5, 'zählen')]),
      settings: {
        enabled: { counting: true, statChannels: true },
        configs: { counting: { channelId: id(5) }, statChannels: { counters }, autoPurge: { rules: [] } },
        collections: {
          scheduledMessage: [
            message('vorbei', '2020-01-01T00:00:00.000Z'),
            message('täglich', null, '0 9 * * *'),
            message('später', '2099-01-01T00:00:00.000Z'),
          ],
        },
      },
    };
    const state = await s.run(d, true);
    expect(state.state).toBe('done');
    const fresh = s.made.channels[0].id;
    const of = (m: string) => s.modules.find((x) => x.module === m);
    expect(of('counting')).toMatchObject({ enabled: true, config: { channelId: fresh } });
    // Fünf Zähler stammen aus Premium; auf Free bleibt das Modul, wie es ist
    expect(of('statChannels')).toBeUndefined();
    expect(state.notes.join()).toContain('Statistik-Kanäle');
    expect(s.scheduled.map((x) => [x.name, x.channelId])).toEqual([
      ['täglich', fresh],
      ['später', fresh],
    ]);
    expect(s.scheduled[1].nextRunAt).toEqual(new Date('2099-01-01T00:00:00.000Z'));
    expect(s.scheduled[0].nextRunAt).toBeInstanceOf(Date);
  });

  it('entfernt ein altes automatisches Backup erst, wenn das neue gespeichert ist', async () => {
    const { guild } = setup(OWN);
    let rows = [{ id: 'alt', automatic: true }];
    let broken = true;
    const none = { findMany: async () => [] };
    const ctx = {
      redis: { publish: async () => 1 },
      settings: {
        get: async () => ({ entitlements: { tier: 'FREE' }, settings: { enabled: { backups: true } } }),
      },
      prisma: {
        ...Object.fromEntries(
          [
            'guildModule',
            'featureFlag',
            'ticket',
            'tempChannel',
            'statChannel',
            'automodRule',
            'customCommand',
            'trigger',
            'reactionRole',
            'stickyMessage',
            'scheduledMessage',
            'feed',
          ].map((k) => [k, none]),
        ),
        guildBackup: {
          count: async () => rows.length,
          findMany: async () => rows,
          create: ({ data }: any) => ({ ...data, id: 'neu' }),
          deleteMany: ({ where }: any) => ({ gone: where.id.in }),
        },
        $transaction: async ([created, removed]: any[]) => {
          if (broken) throw new Error('Datenbank nicht erreichbar');
          rows = [...rows.filter((r) => !removed.gone.includes(r.id)), created];
          return [created];
        },
      },
    } as unknown as BotContext;
    const auto = () => createBackup(ctx, guild, { actorId: BOT, name: 'Auto', automatic: true });
    guild.channels.cache.clear();
    guild.roles.cache.clear();
    await expect(auto()).rejects.toThrow('Datenbank');
    expect(rows.map((r) => r.id)).toEqual(['alt']);
    broken = false;
    expect(await auto()).toBe('neu');
    expect(rows.map((r) => r.id)).toEqual(['neu']);
  });
});
