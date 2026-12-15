import { describe, expect, it } from 'vitest';
import { checkRule, evaluateAutomod, isRaid, pickEscalation, type MessageContext } from './engine.js';
import { capsPercent, countEmojis, extractDomains, normalizeText } from './text.js';

const now = 1_700_000_000_000;
const base = (content: string, extra: Partial<MessageContext> = {}): MessageContext => ({
  content,
  channelId: '100000000000000001',
  authorRoleIds: [],
  userMentionCount: 0,
  roleMentionCount: 0,
  mentionsEveryone: false,
  attachmentCount: 0,
  history: [{ content, timestamp: now, attachments: 0 }],
  now,
  ...extra,
});

describe('Automod-Textfunktionen', () => {
  it('normalisiert Umgehungsversuche', () => {
    expect(normalizeText('Hééééllo W0rld')).toBe('heello world');
    expect(normalizeText('sh!t 100 b@d!')).toBe('shit 100 bad!');
  });
  it('erkennt Domains', () => {
    expect(extractDomains('schau https://www.example.com/x und evil.ru')).toEqual(['example.com', 'evil.ru']);
  });
  it('zählt Emojis', () => {
    expect(countEmojis('hi 😀😀 <:pepe:123456789012345678>')).toBe(3);
  });
  it('berechnet Caps-Anteil', () => {
    expect(capsPercent('HALLO hallo').percent).toBe(50);
  });
});

describe('Automod-Regeln', () => {
  it('Spam', () => {
    const history = Array.from({ length: 6 }, (_, i) => ({
      content: `m${i}`,
      timestamp: now - i * 500,
      attachments: 0,
    }));
    expect(checkRule({ type: 'spam', maxCount: 5, windowSeconds: 5 }, base('x', { history }))).not.toBeNull();
    expect(checkRule({ type: 'spam', maxCount: 10, windowSeconds: 5 }, base('x', { history }))).toBeNull();
  });
  it('Duplikate', () => {
    const history = [1, 2, 3].map((i) => ({ content: 'gleich', timestamp: now - i, attachments: 0 }));
    expect(
      checkRule({ type: 'duplicates', maxCount: 2, windowSeconds: 30 }, base('gleich', { history })),
    ).not.toBeNull();
  });
  it('Einladungen mit Ausnahme für eigenen Server', () => {
    const cond = { type: 'invites' as const, allowOwnGuild: true, allowedInviteCodes: [] };
    expect(checkRule(cond, base('komm auf discord.gg/abc123'))).not.toBeNull();
    expect(checkRule(cond, base('discord.gg/own', { ownInviteCodes: ['own'] }))).toBeNull();
  });
  it('Links: Whitelist und Blacklist', () => {
    expect(
      checkRule(
        { type: 'links', mode: 'whitelist', domains: ['youtube.com'] },
        base('https://youtube.com/watch'),
      ),
    ).toBeNull();
    expect(
      checkRule({ type: 'links', mode: 'whitelist', domains: ['youtube.com'] }, base('https://evil.xyz')),
    ).not.toBeNull();
    expect(
      checkRule({ type: 'links', mode: 'blacklist', domains: ['evil.xyz'] }, base('http://sub.evil.xyz/a')),
    ).not.toBeNull();
  });
  it('Wortfilter mit Normalisierung und Wortgrenzen', () => {
    const cond = { type: 'badWords' as const, words: ['mist'], matchMode: 'word' as const, normalize: true };
    expect(checkRule(cond, base('So ein M1ST!'))).not.toBeNull();
    expect(checkRule(cond, base('Mistel ist eine Pflanze'))).toBeNull();
  });
  it('Caps, Zalgo, Emojis, Zeilen, Erwähnungen', () => {
    expect(checkRule({ type: 'caps', minLength: 5, maxPercent: 70 }, base('DAS IST ZU LAUT'))).not.toBeNull();
    expect(checkRule({ type: 'zalgo', maxCombiningRatio: 0.3 }, base('h̷̢͓e̵̡͝l̸̰̈́l̶̙͝o̶͕͝'))).not.toBeNull();
    expect(checkRule({ type: 'emojiSpam', maxEmojis: 2 }, base('😀😀😀'))).not.toBeNull();
    expect(checkRule({ type: 'newlines', maxLines: 2 }, base('a\nb\nc'))).not.toBeNull();
    expect(
      checkRule({ type: 'mentionSpam', maxMentions: 3 }, base('x', { userMentionCount: 4 })),
    ).not.toBeNull();
    expect(checkRule({ type: 'massMention' }, base('@everyone'))).not.toBeNull();
  });
  it('Regex mit ungültigem Muster schlägt nicht fehl', () => {
    expect(checkRule({ type: 'regex', patterns: ['(['], flags: 'i' }, base('x'))).toBeNull();
    expect(
      checkRule({ type: 'regex', patterns: ['free\\s+nitro'], flags: 'i' }, base('FREE  Nitro hier')),
    ).not.toBeNull();
  });
  it('Slur-Filter nutzt globale Liste', () => {
    expect(checkRule({ type: 'slurs', normalize: true }, base('abc'))).toBeNull();
    expect(
      checkRule({ type: 'slurs', normalize: true }, base('a b c', { slurList: ['abc'] })),
    ).not.toBeNull();
  });
});

describe('Regelauswertung', () => {
  const rule = {
    id: 'r1',
    name: 'Links',
    enabled: true,
    conditions: { type: 'links' as const, mode: 'blockAll' as const, domains: [] },
    actions: [{ type: 'delete' as const }],
    exemptChannelIds: ['100000000000000002'],
    exemptRoleIds: ['200000000000000000'],
    onlyChannelIds: [],
  };
  it('respektiert Ausnahmen', () => {
    expect(evaluateAutomod([rule], base('https://a.com'))).not.toBeNull();
    expect(evaluateAutomod([rule], base('https://a.com', { channelId: '100000000000000002' }))).toBeNull();
    expect(
      evaluateAutomod([rule], base('https://a.com', { authorRoleIds: ['200000000000000000'] })),
    ).toBeNull();
    expect(evaluateAutomod([{ ...rule, enabled: false }], base('https://a.com'))).toBeNull();
  });
  it('Eskalation wählt die strengste Stufe', () => {
    const steps = [
      { violations: 3, windowMinutes: 10, action: 'timeout' as const, durationSeconds: 600 },
      { violations: 5, windowMinutes: 10, action: 'kick' as const },
    ];
    const ts = Array.from({ length: 5 }, (_, i) => now - i * 1000);
    expect(pickEscalation(steps, ts.slice(0, 3), now)?.action).toBe('timeout');
    expect(pickEscalation(steps, ts, now)?.action).toBe('kick');
    expect(pickEscalation(steps, ts.slice(0, 2), now)).toBeNull();
  });
  it('Raid-Erkennung', () => {
    expect(isRaid([now, now - 1000, now - 2000], now, 3, 10)).toBe(true);
    expect(isRaid([now, now - 60_000], now, 2, 10)).toBe(false);
  });
});
