import { snowflakeAt } from '@nexora/shared';
import type { Message } from 'discord.js';
import { describe, expect, it } from 'vitest';
import type { BotContext } from '../lib/context.js';
import { isAutoPurged } from './logging.js';

const H = 3_600_000;
const rule = { channelId: 'c', enabled: true, maxAgeSeconds: 3600, authors: 'bots', keepPinned: true };
const ctx = {
  settings: {
    get: async () => ({
      settings: { enabled: { autoPurge: true }, configs: { autoPurge: { rules: [rule] } } },
      entitlements: { tier: 'PREMIUM' },
    }),
  },
} as unknown as BotContext;
const msg = (ageMs: number, bot: boolean | null, pinned = false) =>
  ({
    id: snowflakeAt(Date.now() - ageMs),
    author: bot === null ? null : { bot },
    pinned: bot === null ? null : pinned,
    webhookId: null,
  }) as unknown as Message;
const hidden = (channel: string, ...m: Message[]) => isAutoPurged(ctx, 'g', channel, m);

describe('Logging bei AutoPurge', () => {
  it('blendet nur Löschungen aus, die die Regel vorgenommen hätte', async () => {
    expect(await hidden('c', msg(2 * H, true))).toBe(true);
    expect(await hidden('c', msg(2 * H, null))).toBe(true); // nicht im Cache
    expect(await hidden('c', msg(2 * H, false))).toBe(false); // Mitglied: hat ein Moderator gelöscht
    expect(await hidden('c', msg(2 * H, true, true))).toBe(false); // angepinnt
    expect(await hidden('c', msg(H / 2, true))).toBe(false); // zu jung
    expect(await hidden('c', msg(15 * 24 * H, true))).toBe(false); // zu alt für AutoPurge
    expect(await hidden('anderer', msg(2 * H, true))).toBe(false);
    expect(await hidden('c', msg(2 * H, true), msg(2 * H, false))).toBe(false); // gemischte Sammellöschung
  });
});
