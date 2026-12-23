import { EventEmitter } from 'node:events';
import { LOG_EVENTS } from '@nexora/shared';
import { AuditLogEvent, Collection, type Client, type EmbedBuilder } from 'discord.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotContext } from '../lib/context.js';
import { registerAuditLogging } from './logging-audit.js';

const HOUR = 3_600_000;

function setup(o: { audit?: boolean; ignored?: string[] } = {}) {
  const sent: { title?: string; description?: string; fields: string }[] = [];
  const log = {
    isTextBased: () => true,
    send: async ({ embeds }: { embeds: EmbedBuilder[] }) => {
      const d = embeds[0]!.data;
      sent.push({
        title: d.title,
        description: d.description,
        fields: (d.fields ?? []).map((f) => `${f.name}: ${f.value}`).join('\n'),
      });
    },
  };
  const client = Object.assign(new EventEmitter(), {
    users: { fetch: async (id: string) => ({ id, tag: `user${id}` }) },
  });
  const guild = {
    id: 'g',
    channels: { cache: new Collection([['log', log]]) },
    members: { cache: new Collection(), me: { permissions: { has: () => o.audit ?? true } } },
    fetchAuditLogs: async () => ({ entries: new Collection() }),
  };
  const logging = {
    routes: [{ channelId: 'log', events: [...LOG_EVENTS] }],
    ignoredChannelIds: o.ignored ?? [],
    ignoredRoleIds: [],
    ignoreBots: true,
  };
  const ctx = {
    logger: { debug: (e: unknown) => sent.push({ title: `Fehler ${JSON.stringify(e)}`, fields: '' }) },
    settings: { get: async () => ({ settings: { enabled: { logging: true }, configs: { logging } } }) },
  } as unknown as BotContext;
  registerAuditLogging(ctx, client as unknown as Client);
  const emit = async (event: string, ...args: unknown[]) => {
    client.emit(event, ...args);
    await vi.advanceTimersByTimeAsync(0);
  };
  const audit = (action: AuditLogEvent, e: object = {}) =>
    emit(
      'guildAuditLogEntryCreate',
      { action, targetId: '1', executorId: '9', reason: null, changes: [], extra: null, ...e },
      guild,
    );
  return { sent, guild, emit, audit };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('Logging über das Audit-Log', () => {
  const until = (value?: string) => [{ key: 'communication_disabled_until', new: value }];

  it('meldet Timeouts mit Ende, Grund und Auslöser sowie deren Aufhebung', async () => {
    const c = setup();
    await c.audit(AuditLogEvent.MemberUpdate, {
      reason: 'Spam',
      changes: until(new Date(Date.now() + HOUR).toISOString()),
    });
    await c.audit(AuditLogEvent.MemberUpdate, { changes: until() });
    await c.audit(AuditLogEvent.MemberUpdate, { changes: [{ key: 'nick', new: 'x' }] });
    expect(c.sent.map((s) => s.title)).toEqual(['Timeout verhängt', 'Timeout aufgehoben']);
    expect(c.sent[0]!.fields).toMatch(/Endet: <t:\d+:F>[^]*Grund: Spam\nVon: <@9>/);
  });

  it('nutzt ohne Audit-Log-Recht die Mitglieder-Änderung, sonst nicht doppelt', async () => {
    const member = (guild: object, ts: number | null) => ({
      id: '1',
      guild,
      communicationDisabledUntilTimestamp: ts,
    });
    const run = async (audit: boolean) => {
      const c = setup({ audit });
      const m = (ts: number | null) => member(c.guild, ts);
      await c.emit('guildMemberUpdate', m(null), m(Date.now() + HOUR));
      await c.emit('guildMemberUpdate', m(Date.now() + HOUR), m(null));
      await c.emit('guildMemberUpdate', m(Date.now() - HOUR), m(null)); // längst abgelaufen
      return c.sent.map((s) => s.title);
    };
    expect(await run(false)).toEqual(['Timeout verhängt', 'Timeout aufgehoben']);
    expect(await run(true)).toEqual([]);
  });

  it('meldet Kicks, Pins, Emojis und Webhooks', async () => {
    const c = setup();
    await c.audit(AuditLogEvent.MemberKick);
    await c.audit(AuditLogEvent.MessagePin, { extra: { channel: { id: 'c' }, messageId: 'm' } });
    await c.audit(AuditLogEvent.EmojiUpdate, { changes: [{ key: 'name', old: 'a', new: 'b' }] });
    await c.audit(AuditLogEvent.WebhookDelete, {
      changes: [
        { key: 'name', old: 'Hook' },
        { key: 'channel_id', old: 'c' },
      ],
    });
    await c.audit(AuditLogEvent.RoleCreate);
    expect(c.sent.map((s) => s.title)).toEqual([
      'Mitglied gekickt',
      'Nachricht angepinnt',
      'Emoji bearbeitet',
      'Webhook gelöscht',
    ]);
    expect(c.sent[2]!.description).toBe('Name: a → b');
    expect(c.sent[3]!.description).toBe('Hook\n<#c>');
  });
});

describe('Logging von Threads', () => {
  const thread = (guild: object, o: object = {}) => ({
    id: 't',
    guild,
    name: 'Hilfe',
    parentId: 'c',
    ownerId: '1',
    archived: false,
    locked: false,
    rateLimitPerUser: 0,
    toString: () => '<#t>',
    ...o,
  });
  const deletion = { targetId: 't', changes: [{ key: 'name', old: 'Hilfe' }] };

  it('meldet Löschungen genau einmal, auch wenn der Thread nicht im Cache lag', async () => {
    const cached = setup();
    await cached.audit(AuditLogEvent.ThreadDelete, deletion);
    await cached.emit('threadDelete', thread(cached.guild));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(cached.sent).toHaveLength(1);
    expect(cached.sent[0]!.fields).toContain('Kanal: <#c>');

    const uncached = setup();
    await uncached.audit(AuditLogEvent.ThreadDelete, deletion);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(uncached.sent).toMatchObject([{ title: 'Thread gelöscht', description: 'Hilfe' }]);
  });

  it('meldet nur neue Threads und echte Änderungen', async () => {
    const c = setup();
    const th = thread(c.guild);
    await c.emit('threadCreate', th, false);
    await c.emit('threadUpdate', th, th);
    expect(c.sent).toEqual([]);
    await c.emit('threadCreate', th, true);
    await c.emit('threadUpdate', th, thread(c.guild, { name: 'Neu', locked: true }));
    expect(c.sent.map((s) => s.title)).toEqual(['Thread erstellt', 'Thread bearbeitet']);
    expect(c.sent[1]!.description).toContain('Name: Hilfe → Neu\nGesperrt');
  });

  it('beachtet ignorierte Kanäle, auch bei Threads außerhalb des Caches', async () => {
    const c = setup({ ignored: ['c'] });
    await c.emit('threadCreate', thread(c.guild), true);
    await c.emit('threadDelete', thread(c.guild));
    await c.audit(AuditLogEvent.ThreadDelete, deletion);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(c.sent).toEqual([]);
  });
});
