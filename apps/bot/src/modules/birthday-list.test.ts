import { MessageFlags, type Message } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { moduleOffMessage } from '../events/interactions.js';
import type { BotContext } from '../lib/context.js';
import { SettingsCache } from '../lib/settings-cache.js';
import {
  handleBirthdayListButton,
  handleBirthdayListMessage,
  isListMessage,
  LIST_PAGE_SIZE,
  refreshBirthdayList,
  renderList,
  REPOST_DELAY_MS,
} from './birthday-list.js';

const CH = '500000000000000001';
const OTHER = '500000000000000002';
const BOT = '300000000000000001';
let seq = 0;

function setup(count: number) {
  const guildId = `2000000000000000${String(++seq).padStart(2, '0')}`;
  const birthdays = Array.from({ length: count }, (_, i) => ({
    userId: String(i).padStart(18, '1'),
    month: (i % 12) + 1,
    day: (i % 28) + 1,
    year: 1990,
    timezone: null,
  }));
  const gone = new Set<string>();
  const live = new Map<string, { channelId: string; view: ReturnType<typeof renderList> }>();
  let row: { guildId: string; channelId: string; messageId: string } | null = null;
  let id = 0;
  const calls = { send: 0, edit: 0 };
  const channel = (channelId: string) => ({
    isTextBased: () => true,
    send: async (view: ReturnType<typeof renderList>) => {
      calls.send++;
      const messageId = `m${++id}`;
      live.set(messageId, { channelId, view });
      return { id: messageId };
    },
    messages: {
      edit: async (messageId: string, view: ReturnType<typeof renderList>) => {
        if (!live.has(messageId)) throw Object.assign(new Error('Unknown Message'), { code: 10008 });
        calls.edit++;
        live.set(messageId, { channelId, view });
      },
      delete: async (messageId: string) => void live.delete(messageId),
    },
  });
  const guild = {
    id: guildId,
    channels: {
      cache: new Map([
        [CH, channel(CH)],
        [OTHER, channel(OTHER)],
      ]),
    },
    members: {
      cache: new Map(),
      fetch: async ({ user }: { user: string[] }) =>
        new Map(user.filter((u) => !gone.has(u)).map((u) => [u, {}])),
    },
  };
  const rt = {
    settings: {
      guildId,
      enabled: { birthdays: true },
      platformDisabled: [] as string[],
      configs: {
        general: { timezone: 'UTC', embedColor: '#6366f1' },
        birthdays: { listEnabled: true, channelId: CH as string | null, useMemberTimezone: true },
      },
    },
  };
  const warn = vi.fn();
  const ctx = {
    client: { user: { id: BOT }, guilds: { cache: new Map([[guildId, guild]]) } },
    env: { PUBLIC_DASHBOARD_URL: 'https://example.com/' },
    logger: { warn },
    settings: { get: async () => rt, localeOf: () => 'de' },
    prisma: {
      birthday: { findMany: async () => birthdays },
      birthdayList: {
        findUnique: async () => row,
        upsert: async ({ create }: { create: NonNullable<typeof row> }) => void (row = create),
        deleteMany: async () => void (row = null),
      },
    },
  } as unknown as BotContext;
  const message = (over: object = {}) =>
    ({
      inGuild: () => true,
      guildId,
      channelId: CH,
      webhookId: null,
      flags: { has: () => false },
      author: { id: 'u1', bot: false },
      components: [],
      ...over,
    }) as unknown as Message;
  return { ctx, guild, guildId, rt, birthdays, gone, live, calls, warn, message, row: () => row };
}

const only = (s: ReturnType<typeof setup>) => {
  expect(s.live.size).toBe(1);
  const [id, m] = [...s.live][0]!;
  expect(s.row()?.messageId).toBe(id);
  return { ...m, id, embed: m.view.embeds[0]!.toJSON() };
};

describe('Geburtstagsliste', () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date('2026-06-01T12:00:00Z') }));
  afterEach(() => void vi.useRealTimers());

  it('hat auf jeder Seite eindeutige Buttons und begrenzt die Seitenzahl', () => {
    const entries = Array.from({ length: LIST_PAGE_SIZE * 2 + 1 }, (_, i) => ({
      userId: String(i),
      month: 1,
      day: 1,
      daysUntil: i,
    }));
    const row = (n: number, list = entries) =>
      renderList(list, n, 0).components[0]!.toJSON().components as {
        custom_id: string;
        disabled: boolean;
        label: string;
      }[];
    for (const r of [row(0), row(1), row(2), row(0, [])])
      expect(new Set(r.map((b) => b.custom_id)).size).toBe(3);
    expect(row(0).map((b) => b.disabled)).toEqual([true, true, false]);
    expect(row(1).map((b) => b.disabled)).toEqual([false, true, false]);
    expect(row(99)[1]!.label).toBe('3 / 3');
    expect(row(5, [])[1]!.label).toBe('1 / 1');
  });

  it('sendet einmal, bearbeitet nur bei Änderungen und zeigt kein Geburtsjahr', async () => {
    const s = setup(3);
    await refreshBirthdayList(s.ctx, s.guildId);
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(s.calls).toEqual({ send: 1, edit: 0 });
    expect(only(s).embed.description).not.toContain('1990');

    s.birthdays.pop();
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(s.calls).toEqual({ send: 1, edit: 1 });
    expect(only(s).embed.description!.split('\n')).toHaveLength(2);

    // Ein Tag später stimmt „in X Tagen“ wieder
    const before = only(s).embed.description;
    vi.setSystemTime(new Date('2026-06-02T12:00:00Z'));
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(only(s).embed.description).not.toBe(before);
  });

  it('blendet Mitglieder aus, die den Server verlassen haben', async () => {
    const s = setup(2);
    s.gone.add(s.birthdays[0]!.userId);
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(only(s).embed.description).not.toContain(s.birthdays[0]!.userId);
    expect(only(s).embed.description).toContain(s.birthdays[1]!.userId);
  });

  it('zieht bei Kanalwechsel um, verschwindet beim Ausschalten und kommt nach Löschen zurück', async () => {
    const s = setup(1);
    await refreshBirthdayList(s.ctx, s.guildId);
    s.rt.settings.configs.birthdays.channelId = OTHER;
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(only(s).channelId).toBe(OTHER);

    s.live.clear(); // von Hand gelöscht
    s.birthdays.pop();
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(only(s).embed.description).toBe('Noch keine Geburtstage eingetragen.');

    s.rt.settings.configs.birthdays.listEnabled = false;
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(s.live.size).toBe(0);
    expect(s.row()).toBeNull();
  });

  it('erzeugt bei gleichzeitigen Änderungen nur eine Liste', async () => {
    const s = setup(1);
    await Promise.all([1, 2, 3].map(() => refreshBirthdayList(s.ctx, s.guildId)));
    expect(s.calls.send).toBe(1);
  });

  it('behält die alte Liste, wenn das Senden scheitert', async () => {
    const s = setup(1);
    await refreshBirthdayList(s.ctx, s.guildId);
    s.guild.channels.cache.get(CH)!.send = async () => {
      throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
    };
    await refreshBirthdayList(s.ctx, s.guildId, true);
    only(s);
    expect(s.warn).toHaveBeenCalled();
  });

  it('rückt nach Nachrichten und eigenen Gratulationen nach unten, sonst nicht', async () => {
    const s = setup(1);
    await refreshBirthdayList(s.ctx, s.guildId);
    const first = only(s).id;
    const list = { components: only(s).view.components };
    expect(isListMessage(list as unknown as Message)).toBe(true);
    const own = { author: { id: BOT, bot: true } };
    const send = async (over: object) => {
      await handleBirthdayListMessage(s.ctx, s.message(over));
      await vi.advanceTimersByTimeAsync(REPOST_DELAY_MS + 1);
      await refreshBirthdayList(s.ctx, s.guildId);
      return only(s).id;
    };
    expect(await send({ ...own, ...list })).toBe(first);
    expect(await send({ author: { id: 'x', bot: true } })).toBe(first);
    expect(await send({ webhookId: 'w' })).toBe(first);
    expect(await send({ channelId: OTHER })).toBe(first);
    expect(await send({ ...own, flags: { has: (f: number) => f === MessageFlags.Ephemeral } })).toBe(first);
    const second = await send(own);
    expect(second).not.toBe(first);
    expect(await send({})).not.toBe(second);
  });

  it('blättert per Button und springt später auf Seite 1 zurück', async () => {
    const s = setup(LIST_PAGE_SIZE + 2);
    await refreshBirthdayList(s.ctx, s.guildId);
    const { id } = only(s);
    const reply = vi.fn();
    const press = {
      guildId: s.guildId,
      guild: s.guild,
      customId: 'bday:next:1',
      message: { id },
      deferUpdate: async () => undefined,
      editReply: async (view: ReturnType<typeof renderList>) => void s.live.set(id, { channelId: CH, view }),
      reply,
    } as never;
    await handleBirthdayListButton(s.ctx, press);
    expect(only(s).embed.description!.split('\n')).toHaveLength(2);
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(only(s).embed.description!.split('\n')).toHaveLength(2);
    vi.advanceTimersByTime(3 * 60_000);
    await refreshBirthdayList(s.ctx, s.guildId);
    expect(only(s).embed.description!.split('\n')).toHaveLength(LIST_PAGE_SIZE);

    s.rt.settings.enabled.birthdays = false;
    await handleBirthdayListButton(s.ctx, press);
    expect(reply).toHaveBeenCalledOnce();
  });

  it('erklärt bei ausgeschaltetem Modul, wo man es einschaltet', () => {
    const s = setup(0);
    const msg = moduleOffMessage(s.ctx, s.rt as never, 'birthdays');
    expect(msg).toContain('„Geburtstage“');
    expect(msg).toContain(`(https://example.com/servers/${s.guildId}/birthdays)`);
    s.rt.settings.platformDisabled.push('birthdays');
    expect(moduleOffMessage(s.ctx, s.rt as never, 'birthdays')).toContain('Betreiber');
  });
});

describe('SettingsCache', () => {
  it('behält keinen veralteten Stand, wenn sich beim Laden etwas ändert', async () => {
    let enabled = false;
    const release: (() => void)[] = [];
    const none = { findMany: async () => [] };
    const prisma = {
      guildModule: {
        findMany: async (a: { select?: unknown }) => {
          if (a.select) return [];
          const rows = [{ module: 'birthdays', enabled, config: {} }];
          await new Promise<void>((r) => release.push(r));
          return rows;
        },
      },
      featureFlag: none,
      guildPremium: { ...none, findUnique: async () => null },
      entitlementOverride: none,
      automodRule: none,
      customCommand: none,
      trigger: none,
      stickyMessage: none,
      reactionRole: none,
      commandPermission: none,
    };
    const cache = new SettingsCache(prisma as never);
    const first = cache.get('g');
    enabled = true; // im Dashboard eingeschaltet, während der Bot noch lädt
    cache.invalidate('g');
    const second = cache.get('g');
    release.splice(0).forEach((r) => r());
    expect((await first).settings.enabled.birthdays).toBe(true);
    expect((await second).settings.enabled.birthdays).toBe(true);
    expect((await cache.get('g')).settings.enabled.birthdays).toBe(true);
  });
});
