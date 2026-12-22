import type { Guild } from 'discord.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotContext } from '../lib/context.js';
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
