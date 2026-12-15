import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration } from './duration.js';
import { levelFromXp, totalXpForLevel } from './levels.js';
import { reactionRoleInputSchema, triggerInputSchema, MODULE_CONFIG_SCHEMAS } from './schemas/index.js';

describe('Dauer', () => {
  it('parst Kombinationen', () => {
    expect(parseDuration('1h30m')).toBe(5400);
    expect(parseDuration('2d')).toBe(172800);
    expect(parseDuration('1w 1d')).toBe(691200);
    expect(parseDuration('abc')).toBeNull();
    expect(parseDuration('10x')).toBeNull();
    expect(formatDuration(5400)).toBe('1h 30m');
  });
});

describe('Levels', () => {
  it('ist konsistent zwischen XP und Level', () => {
    for (const lvl of [0, 1, 5, 20]) expect(levelFromXp(totalXpForLevel(lvl)).level).toBe(lvl);
    expect(levelFromXp(totalXpForLevel(3) - 1).level).toBe(2);
  });
});

describe('Schemas', () => {
  it('liefern vollständige Standardkonfigurationen', () => {
    for (const schema of Object.values(MODULE_CONFIG_SCHEMAS)) expect(() => schema.parse({})).not.toThrow();
  });
  it('validiert Reaction Roles', () => {
    const base = {
      name: 'x',
      channelId: '123456789012345678',
      type: 'reaction',
      message: { content: 'Wähle' },
      options: [{ roleId: '123456789012345678' }],
    };
    expect(reactionRoleInputSchema.safeParse(base).success).toBe(false);
    expect(
      reactionRoleInputSchema.safeParse({ ...base, options: [{ roleId: '123456789012345678', emoji: '✅' }] })
        .success,
    ).toBe(true);
  });
  it('validiert Trigger-Regex', () => {
    const t = {
      name: 't',
      event: 'message',
      matchType: 'regex',
      pattern: '([',
      actions: [{ type: 'react', emoji: '👍' }],
    };
    expect(triggerInputSchema.safeParse(t).success).toBe(false);
  });
});
