/* eslint-disable @typescript-eslint/no-explicit-any */
import { ActionRow, DiscordAPIError, type Guild } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotContext } from '../lib/context.js';
import { handleInteraction } from '../events/interactions.js';
import { deleteReactionRoleMessage, publishReactionRole } from './reaction-roles.js';

vi.mock('../lib/send.js', () => ({ buildMessage: () => ({ content: 'Text', embeds: [] }) }));
vi.mock('../lib/tag-context.js', () => ({ buildTagContext: () => ({}) }));

const ME = 'bot';

function setup(authorId: string, type: 'reaction' | 'button') {
  const mk = (id: string, author: string) => ({
    id,
    url: `u/${id}`,
    author: { id: author },
    reactions: { cache: new Map(), removeAll: vi.fn(async () => undefined) },
    react: vi.fn(async () => undefined),
    edit: vi.fn(async () => undefined),
    delete: vi.fn(async () => undefined),
  });
  const existing = mk('alt', authorId);
  const fresh = mk('neu', ME);
  const channel = {
    isTextBased: () => true,
    messages: { fetch: async () => existing },
    send: vi.fn(async () => fresh),
  };
  const guild = {
    id: 'g',
    channels: { fetch: async () => channel, cache: new Map([['c', channel]]) },
  } as unknown as Guild;
  const update = vi.fn(async () => undefined);
  const rr = {
    id: 'rr',
    channelId: 'c',
    messageId: 'alt',
    type,
    mode: 'normal',
    message: {},
    maxSelect: 25,
    options: [{ roleId: '1', emoji: '🎮', label: 'Gamer', style: 'secondary' }],
  };
  const ctx = {
    client: { user: { id: ME } },
    prisma: { reactionRole: { findFirst: async () => rr, update } },
    settings: {
      get: async () => ({ entitlements: {}, settings: { configs: { general: {} } } }),
      invalidate: vi.fn(),
    },
  } as unknown as BotContext;
  return { ctx, guild, channel, existing, fresh, update };
}

describe('Übernommene Reaction Roles', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lässt fremde Nachrichten unverändert und ergänzt nur Reaktionen', async () => {
    const s = setup('carl', 'reaction');
    s.existing.react.mockRejectedValueOnce(new Error('Unknown Emoji'));
    await expect(publishReactionRole(s.ctx, s.guild, 'rr')).resolves.toMatchObject({
      messageId: 'alt',
      adopted: true,
    });
    expect(s.existing.react).toHaveBeenCalledWith('🎮');
    expect(s.existing.edit).not.toHaveBeenCalled();
    expect(s.channel.send).not.toHaveBeenCalled();
  });

  it('sendet für Buttons eine eigene Nachricht', async () => {
    const s = setup('carl', 'button');
    await expect(publishReactionRole(s.ctx, s.guild, 'rr')).resolves.toMatchObject({
      messageId: 'neu',
      adopted: false,
    });
    expect(s.existing.edit).not.toHaveBeenCalled();
  });

  it('bearbeitet eigene Nachrichten wie bisher', async () => {
    const s = setup(ME, 'reaction');
    await publishReactionRole(s.ctx, s.guild, 'rr');
    expect(s.existing.edit).toHaveBeenCalled();
  });

  it('löscht nur eigene Nachrichten', async () => {
    const foreign = setup('carl', 'reaction');
    await deleteReactionRoleMessage(foreign.ctx, foreign.guild, 'c', 'alt');
    expect(foreign.existing.delete).not.toHaveBeenCalled();
    const own = setup(ME, 'reaction');
    await deleteReactionRoleMessage(own.ctx, own.guild, 'c', 'alt');
    expect(own.existing.delete).toHaveBeenCalled();
  });
});

describe('Klick auf einen Rollen-Button', () => {
  const row = (o: object) => ({
    id: 'neu',
    guildId: 'g',
    channelId: 'c',
    messageId: null as string | null,
    type: 'button',
    mode: 'normal',
    name: 'Rollen',
    options: [{ roleId: '1' }, { roleId: '2' }],
    requiredRoleIds: [],
    blacklistedRoleIds: [],
    tempDurationSeconds: 0,
    ...o,
  });

  function click(rows: ReturnType<typeof row>[], id = 'alt') {
    const match = (where: Record<string, unknown>) =>
      rows.filter((r) => Object.entries(where).every(([k, v]) => r[k as keyof typeof r] === v));
    const add = vi.fn(async (_roles: string[]) => undefined);
    const reply = vi.fn(async (_: { content?: string }) => undefined);
    const logger = { warn: vi.fn(), error: vi.fn() };
    const ctx = {
      logger,
      redis: { hincrby: vi.fn(async () => 0) },
      settings: { invalidate: vi.fn() },
      prisma: {
        reactionRole: {
          findFirst: async ({ where }: any) => match(where)[0] ?? null,
          findMany: async ({ where }: any) => match(where),
          update: async ({ where, data }: any) => Object.assign(match(where)[0]!, data),
        },
      },
    } as unknown as BotContext;
    const i = {
      customId: `rr:${id}:1`,
      guildId: 'g',
      channelId: 'c',
      guild: { id: 'g', shardId: 0 },
      member: { id: 'u', guild: { id: 'g' }, roles: { cache: new Map(), add, remove: vi.fn() } },
      message: {
        id: 'm',
        components: [
          new (ActionRow as any)({
            type: 1,
            components: ['1', '2'].map((r) => ({ type: 2, style: 2, custom_id: `rr:${id}:${r}` })),
          }),
        ],
      },
      replied: false,
      deferred: false,
      reply,
      inCachedGuild: () => true,
      isRepliable: () => true,
      isChatInputCommand: () => false,
      isCommand: () => false,
      isAutocomplete: () => false,
      isStringSelectMenu: () => false,
      isModalSubmit: () => false,
      isButton: () => true,
    };
    return { run: () => handleInteraction(ctx, i as never), add, reply, logger };
  }

  it('vergibt die Rolle bei bekannter ID', async () => {
    const s = click([row({ id: 'alt' })]);
    await s.run();
    expect(s.add).toHaveBeenCalledWith(['1'], expect.any(String));
  });

  it('findet den Eintrag über die Nachricht, wenn sich die ID geändert hat', async () => {
    const s = click([row({ messageId: 'm' })]);
    await s.run();
    expect(s.add).toHaveBeenCalled();
  });

  it('verknüpft einen wiederhergestellten Eintrag mit genau dieser Rollenauswahl', async () => {
    const restored = row({});
    const s = click([restored, row({ id: 'x', options: [{ roleId: '1' }] })]);
    await s.run();
    expect(s.add).toHaveBeenCalled();
    expect(restored.messageId).toBe('m');
  });

  it.each([
    ['gelöscht', []],
    ['auf einem anderen Server', [row({ id: 'alt', guildId: 'fremd', messageId: 'm' })]],
    ['mit anderen Rollen', [row({ options: [{ roleId: '1' }] })]],
    ['nicht eindeutig', [row({}), row({ id: 'x' })]],
  ])('bleibt ungültig, wenn der Eintrag %s ist', async (_, rows) => {
    const s = click(rows);
    await s.run();
    expect(s.add).not.toHaveBeenCalled();
    expect(s.reply.mock.calls[0]![0].content).toContain('nicht mehr gültig');
    expect(s.logger.warn).toHaveBeenCalled();
  });

  it('meldet eine zweite Bot-Instanz im Protokoll', async () => {
    const s = click([row({ id: 'alt' })]);
    s.reply.mockRejectedValue(
      new DiscordAPIError(
        { code: 40060, message: 'Interaction has already been acknowledged.' },
        40060,
        400,
        'POST',
        '',
        {},
      ),
    );
    await s.run();
    expect(s.reply).toHaveBeenCalledTimes(1);
    expect(s.logger.error.mock.calls[0]![1]).toContain('andere Instanz');
  });
});
