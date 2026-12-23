import { cacheKeys, snowflakeAt, type AutoPurgeRule } from '@nexora/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkerContext } from '../context.js';
import { processAutoPurge } from './auto-purge.js';

const NOW = Date.UTC(2026, 11, 22, 12);
const H = 3_600_000;
const G = '200000000000000001';
const CH = '500000000000000001';
type Msg = { id: string; pinned: boolean; type: number; author: { bot?: boolean } };
const msg = (ageMs: number, extra: Partial<Msg> = {}): Msg => ({
  id: snowflakeAt(NOW - ageMs),
  pinned: false,
  type: 0,
  author: {},
  ...extra,
});

let tier: 'FREE' | 'PREMIUM';
let messages: Msg[];
let rule: AutoPurgeRule;
let sticky: string | null;
let store: Map<string, string>;
let getMessages: ReturnType<typeof vi.fn>;

function context(): WorkerContext {
  getMessages = vi.fn(async (_c: string, before: string) =>
    messages
      .filter((m) => BigInt(m.id) < BigInt(before))
      .sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? 1 : -1))
      .slice(0, 100),
  );
  const none = async () => [];
  return {
    logger: { warn: vi.fn() },
    prisma: {
      guildModule: {
        findMany: async (q: { where: { guildId?: string } }) =>
          q.where.guildId
            ? [{ guildId: G, module: 'autoPurge', enabled: true, config: { rules: [rule] } }]
            : [{ guildId: G }],
        findUnique: async () => null,
      },
      featureFlag: { findMany: none },
      guildPremium: {
        findUnique: async () => (tier === 'FREE' ? null : { tier, expiresAt: null }),
        findMany: async () => (tier === 'FREE' ? [] : [{ tier, expiresAt: null }]),
      },
      entitlementOverride: { findMany: none },
      guildEntitlementOverride: { findMany: none },
      reactionRole: { findMany: none },
      stickyMessage: { findMany: async () => [{ lastMessageId: sticky }] },
      birthdayList: { findMany: async () => [] },
      suggestion: { findMany: none },
    },
    redis: {
      get: async (k: string) => store.get(k) ?? null,
      set: async (k: string, v: string) => void store.set(k, v),
      exists: async (k: string) => (store.has(k) ? 1 : 0),
    },
    discord: {
      getMessages,
      deleteMessages: async (_c: string, ids: string[]) => {
        messages = messages.filter((m) => !ids.includes(m.id));
      },
    },
  } as unknown as WorkerContext;
}

beforeEach(() => {
  tier = 'PREMIUM';
  sticky = null;
  store = new Map();
  rule = { channelId: CH, enabled: true, maxAgeSeconds: 3600, authors: 'all', keepPinned: true };
});

describe('AutoPurge', () => {
  it('löscht nur alte Nachrichten und schont angepinnte, geschützte, zu alte und Systemnachrichten', async () => {
    const keep = [
      msg(H / 2),
      msg(2 * H, { pinned: true }),
      msg(3 * H),
      msg(4 * H, { type: 4 }),
      msg(15 * 24 * H),
    ];
    sticky = keep[2]!.id;
    messages = [...keep, msg(5 * H), msg(13 * 24 * H), msg(6 * H, { author: { bot: true } })];
    expect(await processAutoPurge(context(), NOW)).toBe(3);
    expect(messages).toEqual(keep);
  });

  it('lässt fest gepostete Temp-Voice-Bedienfelder stehen', async () => {
    const button = (custom_id: string) => [{ type: 1, components: [{ type: 2, custom_id }] }];
    messages = [
      { ...msg(2 * H, { author: { bot: true } }), components: button('tv:b:lock') } as Msg,
      { ...msg(3 * H, { author: { bot: true } }), components: button('fun:ttt:x') } as Msg,
    ];
    expect(await processAutoPurge(context(), NOW)).toBe(1);
    expect(messages).toHaveLength(1);
  });

  it('beachtet den Autorenfilter', async () => {
    rule.authors = 'bots';
    messages = [msg(2 * H), msg(3 * H, { author: { bot: true } })];
    expect(await processAutoPurge(context(), NOW)).toBe(1);
    expect(messages).toHaveLength(1);
  });

  it('läuft ohne Premium nicht – auch wenn die Regel gespeichert ist', async () => {
    tier = 'FREE';
    messages = [msg(2 * H)];
    expect(await processAutoPurge(context(), NOW)).toBe(0);
    expect(getMessages).not.toHaveBeenCalled();
    expect(messages).toHaveLength(1);
  });

  it('setzt lange Durchläufe fort, auch wenn viele Nachrichten bleiben dürfen', async () => {
    rule.authors = 'bots';
    messages = Array.from({ length: 1200 }, (_, i) => msg(2 * H + i * 1000));
    messages.push(msg(10 * H, { author: { bot: true } }));
    const ctx = context();
    let deleted = 0;
    for (let run = 0; run < 3; run++) deleted += await processAutoPurge(ctx, NOW + run * 60_000);
    expect(deleted).toBe(1);
    // Danach ist alles geprüft: Es wird nur noch der neue Rand geladen
    getMessages.mockClear();
    await processAutoPurge(ctx, NOW + 4 * 60_000);
    expect(getMessages).toHaveBeenCalledTimes(1);
  });

  it('pausiert bei fehlenden Rechten und meldet das ans Dashboard', async () => {
    messages = [msg(2 * H)];
    const ctx = context();
    getMessages.mockRejectedValue(Object.assign(new Error('Missing Access'), { code: 50001 }));
    await processAutoPurge(ctx, NOW);
    await processAutoPurge(ctx, NOW + 60_000);
    expect(getMessages).toHaveBeenCalledTimes(1);
    expect(JSON.parse(store.get(cacheKeys.autoPurgeStatus(CH))!)).toMatchObject({ error: 'permissions' });
  });
});
