/* eslint-disable @typescript-eslint/no-explicit-any -- Attrappen für discord.js und Prisma */
import type { Ticket } from '@nexora/database';
import { MODULE_CONFIG_SCHEMAS, type ModuleConfig } from '@nexora/shared';
import { PermissionFlagsBits as P, type Guild, type GuildMember } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import type { BotContext } from '../lib/context.js';
import {
  claimTicket,
  closeTicket,
  formatTranscript,
  handleTicketInteraction,
  openTicket,
  publishTicketPanel,
  setTicketMember,
  sweepTickets,
  TicketError,
} from './tickets.js';

const PANEL = '500000000000000001';
const LOG = '500000000000000002';
const PANEL2 = '500000000000000003';
const TEAM = '400000000000000001';
const EXTRA = '400000000000000002';
const GONE_ROLE = '400000000000000009';
const BOT = '300000000000000001';
const ME = '100000000000000001';
const STAFF = '100000000000000002';
const STAFF2 = '100000000000000003';
let seq = 0;

const discordError = (code: number) => Object.assign(new Error('Discord'), { code });

function setup(over: Partial<ModuleConfig<'tickets'>> = {}) {
  const guildId = `2000000000000001${String(++seq).padStart(2, '0')}`;
  const order: string[] = [];
  const rows: Ticket[] = [];
  let panel: { guildId: string; channelId: string; messageId: string } | null = null;
  let nextId = 700000000000000000n;
  const channels = new Map<string, any>();
  const state = { missing: 0n, sendFails: false, createFails: 0, dms: [] as any[] };

  const addChannel = (id: string, extra: object = {}) => {
    const live = new Map<string, any>();
    const ch = {
      id,
      name: id,
      live,
      history: [] as any[],
      lastMessageId: null as string | null,
      isTextBased: () => true,
      toString: () => `<#${id}>`,
      permissionsFor: () => ({ has: (p: bigint[]) => !p.some((x) => (state.missing & x) !== 0n) }),
      permissionOverwrites: { edit: vi.fn(async () => undefined), delete: vi.fn(async () => undefined) },
      send: vi.fn(async (body: any) => {
        if (state.sendFails) throw discordError(50013);
        order.push(`send:${id}`);
        const mid = String(++nextId);
        live.set(mid, body);
        return { id: mid, url: `https://discord.test/${mid}` };
      }),
      messages: {
        edit: async (mid: string, body: any) => {
          if (!live.has(mid)) throw discordError(10008);
          live.set(mid, body);
          return { id: mid, url: `https://discord.test/${mid}` };
        },
        delete: async (mid: string) => void live.delete(mid),
        fetch: async ({ limit, before }: { limit: number; before?: string }) => {
          // Discord liefert die neuesten zuerst
          const all = [...ch.history].reverse().filter((m) => !before || BigInt(m.id) < BigInt(before));
          const batch = new Map(all.slice(0, limit).map((m) => [m.id, m]));
          return Object.assign(batch, {
            map: (fn: (m: any) => unknown) => [...batch.values()].map(fn),
            lastKey: () => [...batch.keys()].at(-1),
          });
        },
      },
      delete: vi.fn(async () => {
        order.push(`delete:${id}`);
        channels.delete(id);
      }),
      ...extra,
    };
    channels.set(id, ch);
    return ch;
  };
  [PANEL, LOG, PANEL2].forEach((id) => addChannel(id));

  const create = vi.fn(async (o: any) => {
    if (state.createFails) throw discordError(state.createFails);
    return addChannel(String(++nextId), { name: o.name, options: o });
  });
  const guild = {
    id: guildId,
    name: 'Testserver',
    available: true,
    memberCount: 5,
    channels: { cache: channels, create },
    roles: { cache: new Map([TEAM, EXTRA].map((id) => [id, { id }])) },
    members: { me: { id: BOT }, cache: new Map() },
    iconURL: () => null,
    bannerURL: () => null,
  } as unknown as Guild;
  const member = (id: string, roles: string[] = [], manage = false) =>
    ({
      id,
      guild,
      displayName: `Name ${id}`,
      nickname: null,
      joinedAt: new Date(0),
      user: {
        id,
        tag: `u${id}`,
        username: `u${id}`,
        createdAt: new Date(0),
        displayAvatarURL: () => 'https://x.test/a.png',
      },
      permissions: { has: () => manage },
      displayAvatarURL: () => 'https://x.test/a.png',
      roles: { cache: new Map(roles.map((r) => [r, { id: r }])) },
    }) as unknown as GuildMember;

  const config = MODULE_CONFIG_SCHEMAS.tickets.parse({
    panelChannelId: PANEL,
    logChannelId: LOG,
    supportRoleIds: [TEAM, GONE_ROLE],
    categories: [
      { id: 'help', name: 'Hilfe', emoji: '💬' },
      { id: 'report', name: 'Meldung', roleIds: [EXTRA], question: 'Wen betrifft es?' },
    ],
    ...over,
  });
  const rt = {
    entitlements: { tier: 'FREE' },
    settings: {
      guildId,
      enabled: { tickets: true },
      platformDisabled: [],
      configs: { general: { timezone: 'UTC', embedColor: '#6366f1', language: 'de' }, tickets: config },
    },
  };
  const matches = (r: any, where: any) =>
    Object.entries(where).every(([k, v]: [string, any]) => (v?.in ? v.in.includes(r[k]) : r[k] === v));
  let counter = 0;
  const ctx = {
    client: {
      user: {
        id: BOT,
        username: 'bot',
        createdAt: new Date(0),
        displayAvatarURL: () => 'https://x.test/b.png',
      },
      guilds: {
        cache: Object.assign(new Map([[guildId, guild]]), {
          filter: (fn: (g: Guild) => boolean) => [guild].filter(fn),
        }),
      },
      users: { fetch: async () => ({ send: async (b: any) => void state.dms.push(b) }) },
    },
    env: { PUBLIC_DASHBOARD_URL: 'https://example.com/' },
    logger: { warn: vi.fn() },
    redis: { publish: vi.fn(async () => 1) },
    settings: { get: async () => rt, invalidate: vi.fn() },
    prisma: {
      guildCounter: { upsert: async () => ({ value: ++counter }) },
      $queryRaw: async () => [{ value: ++counter }],
      ticket: {
        findMany: async ({ where }: any) => rows.filter((r) => matches(r, where)).map((r) => ({ ...r })),
        findFirst: async ({ where }: any) => {
          const r = rows.find((x) => matches(x, where));
          return r ? { ...r } : null;
        },
        create: async ({ data }: any) => {
          const r = {
            id: `t${rows.length + 1}`,
            status: 'OPEN',
            claimedById: null,
            createdAt: new Date(),
            closedAt: null,
            ...data,
          };
          rows.push(r);
          return { ...r };
        },
        updateMany: async ({ where, data }: any) => {
          const hit = rows.filter((r) => matches(r, where));
          hit.forEach((r) => Object.assign(r, data));
          return { count: hit.length };
        },
        deleteMany: async ({ where }: any) => {
          for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i], where)) rows.splice(i, 1);
        },
      },
      ticketPanel: {
        findUnique: async () => panel,
        upsert: async ({ create: c }: any) => void (panel = c),
        deleteMany: async () => void (panel = null),
      },
    },
  } as unknown as BotContext;
  const write = (channelId: string, count: number, text = (i: number) => `Nachricht ${i}`) => {
    const ch = channels.get(channelId);
    for (let i = 1; i <= count; i++)
      ch.history.push({
        id: String(++nextId),
        createdAt: new Date(Date.UTC(2026, 0, 1, 12, 0)),
        author: { tag: 'kim', id: ME },
        cleanContent: text(i),
        embeds: [],
        attachments: [],
        stickers: [],
      });
  };
  return {
    ctx,
    guild,
    guildId,
    rt,
    config,
    rows,
    channels,
    create,
    member,
    state,
    order,
    write,
    panel: () => panel,
  };
}

const fileOf = (body: any): string => (body.files[0].attachment as Buffer).toString('utf8');

describe('Tickets öffnen', () => {
  it('legt einen Kanal an, den nur Mitglied, Team und Bot sehen', async () => {
    const s = setup();
    const channel = await openTicket(s.ctx, s.member(ME), 'report', 'Es geht um X');
    const o = s.create.mock.calls[0]![0];
    expect(o.name).toMatch(/^ticket-\d{4}$/);
    const by = new Map<string, any>(o.permissionOverwrites.map((x: any) => [x.id, x]));
    expect(by.get(s.guildId)).toMatchObject({ deny: [P.ViewChannel] });
    // Gelöschte Rolle fehlt, Zusatzrolle der Ticket-Art ist dabei
    expect([...by.keys()].sort()).toEqual([s.guildId, BOT, ME, TEAM, EXTRA].sort());
    const first = [...(channel as any).live.values()][0];
    expect(first.allowedMentions).toEqual({ users: [ME], roles: [TEAM, EXTRA] });
    expect(JSON.stringify(first.embeds)).toContain('Es geht um X');
    expect(s.rows[0]).toMatchObject({ status: 'OPEN', openerId: ME, answer: 'Es geht um X' });
  });

  it('gibt der Zusatzrolle keinen Zugriff auf andere Ticket-Arten', async () => {
    const s = setup();
    await openTicket(s.ctx, s.member(ME), 'help', null);
    const ids = s.create.mock.calls[0]![0].permissionOverwrites.map((x: any) => x.id);
    expect(ids).not.toContain(EXTRA);
  });

  it('hält die Höchstzahl auch bei einem Doppelklick ein', async () => {
    const s = setup();
    const both = await Promise.allSettled([
      openTicket(s.ctx, s.member(ME), 'help', null),
      openTicket(s.ctx, s.member(ME), 'help', null),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    await expect(openTicket(s.ctx, s.member(ME), 'help', null)).rejects.toThrow('schon ein offenes Ticket');
    expect(s.rows).toHaveLength(1);
  });

  it('weist gesperrte Rollen und Arten über dem Tarif-Limit ab', async () => {
    const cat = (id: string) => ({
      ...MODULE_CONFIG_SCHEMAS.tickets.parse({ categories: [{ id, name: id }] }).categories[0]!,
    });
    // Der kostenlose Tarif erlaubt drei Arten, „d“ stammt aus einem früheren Premium-Tarif
    const s = setup({ blockedRoleIds: [EXTRA], categories: ['a', 'b', 'c', 'd'].map(cat) });
    await expect(openTicket(s.ctx, s.member(ME, [EXTRA]), 'a', null)).rejects.toThrow('keine Tickets öffnen');
    await expect(openTicket(s.ctx, s.member(ME), 'd', null)).rejects.toThrow('gibt es nicht mehr');
    expect(s.create).not.toHaveBeenCalled();
  });

  it('erklärt volle Kategorien und lässt nichts Halbes zurück', async () => {
    const s = setup();
    s.state.createFails = 30013;
    await expect(openTicket(s.ctx, s.member(ME), 'help', null)).rejects.toThrow('kein Platz');
    s.state.createFails = 0;
    s.state.sendFails = true;
    await expect(openTicket(s.ctx, s.member(ME), 'help', null)).rejects.toThrow();
    expect(s.rows).toHaveLength(0);
    expect(s.channels.size).toBe(3);
  });
});

describe('Tickets bearbeiten', () => {
  it('lässt nur das Team übernehmen, und nur eine Person', async () => {
    const s = setup();
    await openTicket(s.ctx, s.member(ME), 'help', null);
    const stale = { ...s.rows[0]! };
    await expect(claimTicket(s.ctx, s.member(ME), stale)).rejects.toThrow('nur das Team');
    // EXTRA gehört nur zur Art „Meldung“
    await expect(claimTicket(s.ctx, s.member(STAFF, [EXTRA]), stale)).rejects.toThrow('nur das Team');
    await claimTicket(s.ctx, s.member(STAFF, [TEAM]), stale);
    await expect(claimTicket(s.ctx, s.member(STAFF2, [TEAM]), stale)).rejects.toThrow(`<@${STAFF}>`);
    await claimTicket(s.ctx, s.member(STAFF, [TEAM]), { ...s.rows[0]! });
    expect(s.rows[0]!.claimedById).toBeNull();
  });

  it('holt Mitglieder dazu, entfernt aber weder Ersteller noch Team', async () => {
    const s = setup();
    const ch: any = await openTicket(s.ctx, s.member(ME), 'help', null);
    const staff = s.member(STAFF, [TEAM]);
    const row = s.rows[0]!;
    const guest = s.member('100000000000000009');
    await expect(setTicketMember(s.ctx, s.member(ME), row, guest, true)).rejects.toThrow(TicketError);
    await setTicketMember(s.ctx, staff, row, guest, true);
    expect(ch.permissionOverwrites.edit).toHaveBeenCalledOnce();
    await setTicketMember(s.ctx, staff, row, guest, false);
    expect(ch.permissionOverwrites.delete).toHaveBeenCalledWith(guest.id);
    await expect(setTicketMember(s.ctx, staff, row, s.member(ME), false)).rejects.toThrow(TicketError);
    await expect(setTicketMember(s.ctx, staff, row, staff, false)).rejects.toThrow(TicketError);
  });

  it('verweigert das Schließen, wenn Mitglieder das nicht dürfen', async () => {
    const s = setup({ allowUserClose: false });
    await openTicket(s.ctx, s.member(ME), 'help', null);
    const reply = vi.fn();
    const showModal = vi.fn();
    const click = (m: GuildMember) =>
      handleTicketInteraction(s.ctx, {
        customId: 'tk:close:t1',
        guildId: s.guildId,
        guild: s.guild,
        member: m,
        user: m.user,
        isStringSelectMenu: () => false,
        isModalSubmit: () => false,
        reply,
        showModal,
      } as any);
    await click(s.member(ME));
    expect(showModal).not.toHaveBeenCalled();
    expect(JSON.stringify(reply.mock.calls[0])).toContain('nur das Team');
    await click(s.member(STAFF, [TEAM]));
    expect(showModal).toHaveBeenCalledOnce();
  });
});

describe('Auswahlmenü', () => {
  it('setzt die Auswahl auch nach einer Absage zurück', async () => {
    const s = setup();
    await openTicket(s.ctx, s.member(ME), 'help', null);
    const edit = vi.fn(async () => undefined);
    const reply = vi.fn();
    await handleTicketInteraction(s.ctx, {
      customId: 'tk:menu',
      values: ['help'],
      guildId: s.guildId,
      member: s.member(ME),
      isStringSelectMenu: () => true,
      message: { components: [], edit },
      reply,
    } as any);
    expect(JSON.stringify(reply.mock.calls[0])).toContain('schon ein offenes Ticket');
    expect(edit).toHaveBeenCalledOnce();
  });
});

describe('Tickets schließen', () => {
  it('sendet erst das Protokoll und löscht dann den Kanal', async () => {
    const s = setup({ dmTranscript: true });
    const ch: any = await openTicket(s.ctx, s.member(ME), 'help', null);
    s.write(ch.id, 3);
    s.order.length = 0;
    await closeTicket(s.ctx, s.guild, 't1', STAFF, 'Erledigt');
    expect(s.order).toEqual([`send:${LOG}`, `delete:${ch.id}`]);
    const text = fileOf([...s.channels.get(LOG).live.values()][0]);
    expect(text.indexOf('Nachricht 1')).toBeLessThan(text.indexOf('Nachricht 3'));
    expect(s.state.dms[0].content).toContain('Erledigt');
    expect(s.rows[0]).toMatchObject({ status: 'CLOSED', closedById: STAFF, closeReason: 'Erledigt' });
    await expect(closeTicket(s.ctx, s.guild, 't1', STAFF, null)).rejects.toThrow('nicht mehr offen');
  });

  it('begrenzt das Protokoll auf die neuesten Nachrichten des Tarifs', async () => {
    const s = setup();
    const ch: any = await openTicket(s.ctx, s.member(ME), 'help', null);
    s.write(ch.id, 650, (i) => `Text-${i}.`);
    await closeTicket(s.ctx, s.guild, 't1', STAFF, null);
    const text = fileOf([...s.channels.get(LOG).live.values()][0]);
    expect(text.match(/Text-\d+\./g)).toHaveLength(500);
    expect(text).toContain('Text-650.');
    expect(text).not.toContain('Text-150.');
    expect(text).toContain('neuesten 500 Nachrichten');
  });

  it.each(['Kanal fehlt', 'Recht fehlt', 'Senden scheitert'])('behält das Ticket: %s', async (why) => {
    const s = setup();
    const ch: any = await openTicket(s.ctx, s.member(ME), 'help', null);
    if (why === 'Kanal fehlt') s.channels.delete(LOG);
    if (why === 'Recht fehlt') s.state.missing = P.AttachFiles;
    if (why === 'Senden scheitert') s.state.sendFails = true;
    await expect(closeTicket(s.ctx, s.guild, 't1', STAFF, null)).rejects.toThrow('bleibt offen');
    expect(s.rows[0]!.status).toBe('OPEN');
    expect(ch.delete).not.toHaveBeenCalled();
    // Danach geht es wieder, die Sperre hängt nicht
    s.config.logChannelId = null;
    s.state.missing = 0n;
    await closeTicket(s.ctx, s.guild, 't1', STAFF, null);
    expect(s.rows[0]!.status).toBe('CLOSED');
  });

  it('sagt Bescheid, wenn der Kanal nicht gelöscht werden kann', async () => {
    const s = setup();
    const ch: any = await openTicket(s.ctx, s.member(ME), 'help', null);
    ch.delete.mockRejectedValueOnce(discordError(50013));
    await expect(closeTicket(s.ctx, s.guild, 't1', STAFF, null)).rejects.toThrow('von Hand');
    expect(s.rows[0]!.status).toBe('CLOSED');
  });

  it('kürzt zu große Protokolle vorne', () => {
    const line = (n: number) => ({
      at: new Date(0),
      author: 'a',
      authorId: '1',
      text: `N${n} ${'ü'.repeat(100)}`,
      attachments: [],
    });
    const text = formatTranscript(['Kopf'], [line(1), line(2), line(3)], 'UTC', 500);
    expect(text).toContain('N3');
    expect(text).not.toContain('N1');
    expect(text).toContain('Ältere Nachrichten fehlen');
  });

  it('räumt auf: gelöschte Kanäle und Tickets ohne neue Nachricht', async () => {
    const s = setup({ autoCloseHours: 24, maxOpenPerUser: 3 });
    const a = await openTicket(s.ctx, s.member(ME), 'help', null);
    const b = await openTicket(s.ctx, s.member(ME), 'help', null);
    await openTicket(s.ctx, s.member(ME), 'help', null);
    s.channels.delete(a.id);
    const day = 25 * 3_600_000;
    // b hat eine alte letzte Nachricht, das dritte eine neue
    const snowflake = (ms: number) => String((BigInt(ms) - 1420070400000n) << 22n);
    s.channels.get(b.id).lastMessageId = snowflake(Date.now());
    s.channels.get(s.rows[2]!.channelId).lastMessageId = snowflake(Date.now() + day - 1000);
    await sweepTickets(s.ctx, Date.now() + day);
    expect(s.rows.map((r) => r.status)).toEqual(['CLOSED', 'CLOSED', 'OPEN']);
    expect(s.rows[1]!.closeReason).toContain('24');
  });
});

describe('Nachricht zum Öffnen', () => {
  const live = (s: ReturnType<typeof setup>, id: string) => [...s.channels.get(id).live.values()] as any[];

  it('bearbeitet die vorhandene, statt eine zweite zu senden', async () => {
    const s = setup();
    await Promise.all([publishTicketPanel(s.ctx, s.guild, false), publishTicketPanel(s.ctx, s.guild, false)]);
    expect(live(s, PANEL)).toHaveLength(1);
    const buttons = live(s, PANEL)[0].components[0].toJSON().components;
    expect(buttons.map((b: any) => b.custom_id)).toEqual(['tk:open:help', 'tk:open:report']);
    s.config.panelStyle = 'menu';
    await publishTicketPanel(s.ctx, s.guild, false);
    expect(live(s, PANEL)).toHaveLength(1);
    expect(live(s, PANEL)[0].components[0].toJSON().components[0].options).toHaveLength(2);
  });

  it('zieht beim Kanalwechsel um und ersetzt gelöschte Nachrichten', async () => {
    const s = setup();
    await publishTicketPanel(s.ctx, s.guild, false);
    s.config.panelChannelId = PANEL2;
    await publishTicketPanel(s.ctx, s.guild, false);
    expect([live(s, PANEL).length, live(s, PANEL2).length]).toEqual([0, 1]);
    s.channels.get(PANEL2).live.clear();
    await publishTicketPanel(s.ctx, s.guild, false);
    expect(live(s, PANEL2)).toHaveLength(1);
  });

  it('meldet fehlende Rechte verständlich und behält die alte Nachricht', async () => {
    const s = setup();
    await publishTicketPanel(s.ctx, s.guild, false);
    s.state.sendFails = true;
    await expect(publishTicketPanel(s.ctx, s.guild, true)).rejects.toThrow('fehlen im Ticket-Kanal Rechte');
    expect(live(s, PANEL)).toHaveLength(1);
  });

  it('lässt sie bei ausgeschaltetem Modul stehen', async () => {
    const s = setup();
    await publishTicketPanel(s.ctx, s.guild, false);
    s.rt.settings.enabled.tickets = false;
    await publishTicketPanel(s.ctx, s.guild, false);
    expect(live(s, PANEL)).toHaveLength(1);
    await expect(publishTicketPanel(s.ctx, s.guild, true)).rejects.toThrow('Schalte zuerst');
  });
});
