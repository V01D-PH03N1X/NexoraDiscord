import { describe, expect, it } from 'vitest';
import {
  assertWithinLimit,
  EntitlementError,
  getLimit,
  hasFeature,
  requiredTierFor,
} from './entitlements.js';

describe('Entitlements', () => {
  it('liefert Limits je Stufe', () => {
    expect(getLimit({ tier: 'FREE' }, 'reactionRoles.messages')).toBe(10);
    expect(getLimit({ tier: 'PREMIUM' }, 'reactionRoles.messages')).toBe(50);
  });
  it('sperrt Premium-Features für Free', () => {
    expect(hasFeature({ tier: 'FREE' }, 'branding.customBot')).toBe(false);
    expect(hasFeature({ tier: 'PREMIUM_PLUS' }, 'branding.customBot')).toBe(true);
    expect(getLimit({ tier: 'FREE' }, 'levels.multipliers')).toBe(0);
  });
  it('berücksichtigt individuelle Overrides nur bei erweiterbaren Features', () => {
    expect(
      getLimit({ tier: 'FREE', overrides: { 'customCommands.count': 500 } }, 'customCommands.count'),
    ).toBe(500);
    expect(
      getLimit(
        { tier: 'FREE', overrides: { 'reactionRoles.rolesPerMessage': 99 } },
        'reactionRoles.rolesPerMessage',
      ),
    ).toBe(10);
  });
  it('wirft beim Überschreiten mit Upgrade-Hinweis', () => {
    expect(() => assertWithinLimit({ tier: 'FREE' }, 'sticky.count', 2)).toThrow(EntitlementError);
    try {
      assertWithinLimit({ tier: 'FREE' }, 'sticky.count', 2);
    } catch (e) {
      expect((e as EntitlementError).requiredTier).toBe('PREMIUM');
    }
    expect(() => assertWithinLimit({ tier: 'PREMIUM' }, 'sticky.count', 2)).not.toThrow();
    expect(requiredTierFor('sticky.count', 1000)).toBeNull();
  });
});
