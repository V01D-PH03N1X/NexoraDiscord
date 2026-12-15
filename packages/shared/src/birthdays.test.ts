import { describe, expect, it } from 'vitest';
import {
  ageInYear,
  celebrationDate,
  daysUntilBirthday,
  dueBirthdayYear,
  localParts,
  validateBirthday,
} from './birthdays.js';
import { renderTagScript } from './tagscript/index.js';
import { birthdaysConfigSchema } from './schemas/modules.js';

describe('Geburtstage', () => {
  it('validiert Daten', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    expect(validateBirthday(2, 29, null, now)).toBeNull();
    expect(validateBirthday(2, 29, 2000, now)).toBeNull();
    expect(validateBirthday(2, 29, 2001, now)).not.toBeNull();
    expect(validateBirthday(4, 31, null, now)).not.toBeNull();
    expect(validateBirthday(13, 1, null, now)).not.toBeNull();
    expect(validateBirthday(12, 1, 2026, now)).not.toBeNull(); // Zukunft
    expect(validateBirthday(1, 1, 1899, now)).not.toBeNull();
  });

  it('rechnet in der Zeitzone des Mitglieds', () => {
    // 22:30 UTC am 14.3. ist in Berlin 23:30 (UTC+1) – noch der 14.3.
    const now = new Date('2026-03-14T22:30:00Z');
    expect(localParts(now, 'Europe/Berlin')).toMatchObject({ month: 3, day: 14, hour: 23 });
    const later = new Date('2026-03-15T08:00:00Z'); // Berlin 09:00
    expect(dueBirthdayYear({ month: 3, day: 15 }, later, 'Europe/Berlin', 9)).toBe(2026);
    expect(dueBirthdayYear({ month: 3, day: 15 }, later, 'Europe/Berlin', 10)).toBeNull();
    expect(dueBirthdayYear({ month: 3, day: 15 }, later, 'America/New_York', 9)).toBeNull(); // dort erst 04:00
    expect(
      dueBirthdayYear({ month: 3, day: 15 }, new Date('2026-03-15T05:00:00Z'), 'America/New_York', 0),
    ).toBe(2026);
  });

  it('gratuliert nur einmal pro Jahr und holt bis Tagesende nach', () => {
    const now = new Date('2026-07-01T20:00:00Z');
    expect(dueBirthdayYear({ month: 7, day: 1, lastAnnouncedYear: 2026 }, now, 'UTC', 9)).toBeNull();
    expect(dueBirthdayYear({ month: 7, day: 1, lastAnnouncedYear: 2025 }, now, 'UTC', 9)).toBe(2026);
  });

  it('feiert den 29. Februar in Nicht-Schaltjahren am 28.', () => {
    expect(celebrationDate(2, 29, 2027)).toEqual({ month: 2, day: 28 });
    expect(celebrationDate(2, 29, 2028)).toEqual({ month: 2, day: 29 });
    expect(dueBirthdayYear({ month: 2, day: 29 }, new Date('2027-02-28T12:00:00Z'), 'UTC', 9)).toBe(2027);
  });

  it('berechnet Alter und verbleibende Tage', () => {
    expect(ageInYear(1990, 2026)).toBe(36);
    expect(ageInYear(null, 2026)).toBeNull();
    const now = new Date('2026-12-30T12:00:00Z');
    expect(daysUntilBirthday({ month: 12, day: 30 }, now, 'UTC')).toBe(0);
    expect(daysUntilBirthday({ month: 1, day: 2 }, now, 'UTC')).toBe(3);
  });

  it('Standardnachricht zeigt das Alter nur, wenn es bekannt ist', () => {
    const tpl = birthdaysConfigSchema.parse({}).message.content;
    const base = {
      user: { id: '1', username: 'a', displayName: 'Anna', avatarUrl: '', createdAt: new Date(0) },
      guild: { id: '2', name: 'G', memberCount: 1, iconUrl: null, ownerId: '3', createdAt: new Date(0) },
    };
    expect(renderTagScript(tpl, { ...base, vars: { age: 30 } }).output).toContain('**30**');
    expect(renderTagScript(tpl, { ...base, vars: { age: '' } }).output).not.toContain('wirst');
  });
});
