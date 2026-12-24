import { PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { describe, expect, it, vi } from 'vitest';
import '../lib/i18n.js';
import { handleInteraction } from '../events/interactions.js';
import { SettingsCache } from '../lib/settings-cache.js';

const GUILD = '200000000000000001';
const manager = new PermissionsBitField(PermissionFlagsBits.ManageGuild);
const member = new PermissionsBitField(PermissionFlagsBits.SendMessages);

function setup() {
  const rows = new Map<string, { module: string; enabled: boolean; config: object }>();
  const flags: { key: string; enabled: boolean; guildIds: string[] }[] = [];
  const none = { findMany: async () => [], findUnique: async () => null };
  const audit = vi.fn(async () => ({}));
  const prisma = {
    guildModule: {
      findMany: async (a: { select?: unknown }) => (a.select ? [] : [...rows.values()]),
      upsert: async (a: {
        where: { guildId_module: { module: string } };
        create: { module: string; enabled: boolean; config: object };
        update: { enabled: boolean };
      }) => {
        const key = a.where.guildId_module.module;
        const old = rows.get(key);
        rows.set(key, old ? { ...old, ...a.update } : a.create);
      },
    },
    featureFlag: { findMany: async () => flags },
    auditLog: { create: audit },
    guildPremium: none,
    entitlementOverride: none,
    automodRule: none,
    customCommand: none,
    trigger: none,
    stickyMessage: none,
    reactionRole: none,
    commandPermission: none,
  };
  const publish = vi.fn(async () => 1);
  const ctx = {
    prisma,
    settings: new SettingsCache(prisma as never),
    redis: { publish, get: async () => null, hincrby: async () => 1 },
    env: { PUBLIC_DASHBOARD_URL: 'https://example.com' },
    logger: { warn: vi.fn(), error: vi.fn() },
    stats: { inc: () => undefined },
  } as never;
  const interaction = (kind: 'command' | 'button', id: string, memberPermissions: PermissionsBitField) => {
    const i = {
      inCachedGuild: () => true,
      isChatInputCommand: () => kind === 'command',
      isAutocomplete: () => false,
      isButton: () => kind === 'button',
      isRepliable: () => true,
      isCommand: () => kind === 'command',
      commandName: id,
      customId: id,
      guildId: GUILD,
      guild: { shardId: 0 },
      user: { id: '100000000000000001' },
      memberPermissions,
      reply: vi.fn(async (_view: unknown) => undefined),
      deferUpdate: vi.fn(async () => undefined),
      editReply: vi.fn(async (_view: unknown) => undefined),
    };
    return i;
  };
  const run = async (i: ReturnType<typeof interaction>) => {
    await handleInteraction(ctx, i as never);
    return JSON.parse(JSON.stringify((i.editReply.mock.calls[0] ?? i.reply.mock.calls[0])![0])) as {
      embeds: { description: string }[];
      components?: { components: { custom_id: string }[] }[];
    };
  };
  return { rows, flags, audit, publish, ctx: ctx as { settings: SettingsCache }, interaction, run };
}

describe('Ausgeschaltetes Modul', () => {
  it('bietet Verwaltern den Knopf an und gibt den Befehl danach sofort frei', async () => {
    const s = setup();
    // Bisherige Einstellungen bleiben beim Einschalten erhalten
    s.rows.set('levels', { module: 'levels', enabled: false, config: { curve: 'x' } });
    const off = await s.run(s.interaction('command', 'rank', manager));
    expect(off.embeds[0]!.description).toContain('ausgeschaltet');
    const id = off.components![0]!.components[0]!.custom_id;
    const on = await s.run(s.interaction('button', id, manager));
    expect(on.embeds[0]!.description).toContain('eingeschaltet');
    expect(on.components).toEqual([]);
    expect(s.rows.get('levels')).toEqual({
      module: 'levels',
      enabled: true,
      config: { curve: 'x' },
      updatedBy: '100000000000000001',
    });
    expect((await s.ctx.settings.get(GUILD)).settings.enabled.levels).toBe(true);
    expect(s.publish).toHaveBeenCalledTimes(2);
    expect(s.audit).toHaveBeenCalledOnce();
  });

  it('zeigt Mitgliedern keinen Knopf und lehnt einen fremden Klick ab', async () => {
    const s = setup();
    expect((await s.run(s.interaction('command', 'rank', member))).components).toEqual([]);
    const click = await s.run(s.interaction('button', 'mod:on:levels', member));
    expect(click.embeds[0]!.description).toContain('Server verwalten');
    expect(s.rows.size).toBe(0);
  });

  it('achtet den Notschalter des Betreibers', async () => {
    const s = setup();
    s.flags.push({ key: 'disable.levels', enabled: true, guildIds: [] });
    expect((await s.run(s.interaction('command', 'rank', manager))).components).toEqual([]);
    const click = await s.run(s.interaction('button', 'mod:on:levels', manager));
    expect(click.embeds[0]!.description).toContain('Betreiber');
    expect(s.rows.size).toBe(0);
  });
});
