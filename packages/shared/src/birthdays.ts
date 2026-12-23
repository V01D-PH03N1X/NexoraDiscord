/** Reine Hilfsfunktionen für das Geburtstagsmodul (Bot, Worker und API nutzen dieselbe Logik). */

import { intlLocale, t } from '@nexora/shared';
export const MONTH_NAMES_DE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
] as const;

export const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function daysInMonth(month: number, year?: number | null): number {
  if (month === 2) return year == null || isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Prüft ein Datum. Ohne Jahr ist der 29. Februar erlaubt. */
export function validateBirthday(
  month: number,
  day: number,
  year?: number | null,
  now = new Date(),
): string | null {
  if (!Number.isInteger(month) || month < 1 || month > 12) return t('Ungültiger Monat.');
  if (year != null) {
    if (!Number.isInteger(year) || year < 1900 || year > now.getUTCFullYear()) return t('Ungültiges Jahr.');
  }
  if (!Number.isInteger(day) || day < 1 || day > daysInMonth(month, year))
    return t('Diesen Tag gibt es in diesem Monat nicht.');
  if (year != null && Date.UTC(year, month - 1, day) > now.getTime())
    return t('Das Datum liegt in der Zukunft.');
  return null;
}

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
}

/** Datum und Stunde eines Zeitpunkts in einer IANA-Zeitzone. */
export function localParts(date: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (item: string) => Number(parts.find((p) => p.type === item)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24 };
}

/** Tag, an dem in einem Jahr gefeiert wird: 29. Februar in Nicht-Schaltjahren → 28. Februar. */
export function celebrationDate(month: number, day: number, year: number): { month: number; day: number } {
  if (month === 2 && day === 29 && !isLeapYear(year)) return { month: 2, day: 28 };
  return { month, day };
}

export interface BirthdayLike {
  month: number;
  day: number;
  year?: number | null;
  lastAnnouncedYear?: number | null;
}

/**
 * Ist jetzt (in der Zeitzone) Zeit für die Gratulation? Gibt das lokale Jahr zurück, sonst null.
 * Wird bis Tagesende nachgeholt, falls der Worker zur Stunde nicht lief.
 */
export function dueBirthdayYear(
  b: BirthdayLike,
  now: Date,
  timeZone: string,
  announceHour: number,
): number | null {
  const l = localParts(now, timeZone);
  if (b.lastAnnouncedYear === l.year) return null;
  const c = celebrationDate(b.month, b.day, l.year);
  if (c.month !== l.month || c.day !== l.day || l.hour < announceHour) return null;
  return l.year;
}

export function ageInYear(birthYear: number | null | undefined, year: number): number | null {
  if (birthYear == null) return null;
  const age = year - birthYear;
  return age > 0 && age < 150 ? age : null;
}

/** Tage bis zum nächsten Geburtstag (0 = heute) in der Zeitzone. */
export function daysUntilBirthday(b: BirthdayLike, now: Date, timeZone: string): number {
  const l = localParts(now, timeZone);
  const today = Date.UTC(l.year, l.month - 1, l.day);
  for (const y of [l.year, l.year + 1]) {
    const c = celebrationDate(b.month, b.day, y);
    const item = Date.UTC(y, c.month - 1, c.day);
    if (item >= today) return Math.round((item - today) / 86_400_000);
  }
  return 365;
}

export function formatBirthday(month: number, day: number, year?: number | null): string {
  // Schaltjahr als Platzhalter, damit auch der 29. Februar stimmt
  const date = new Date(Date.UTC(2000, month - 1, day)).toLocaleDateString(intlLocale(), {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
  return year ? `${date} ${year}` : date;
}

/** Sortiert nach dem nächsten Geburtstag; bei Gleichstand bleibt die Reihenfolge stabil. */
export function upcomingBirthdays<B extends BirthdayLike & { userId: string; timezone?: string | null }>(
  rows: B[],
  now: Date,
  guildTimezone: string,
  useMemberTimezone: boolean,
): (B & { daysUntil: number })[] {
  return rows
    .map((b) => ({
      ...b,
      daysUntil: daysUntilBirthday(b, now, (useMemberTimezone && b.timezone) || guildTimezone),
    }))
    .sort((a, b) => a.daysUntil - b.daysUntil || a.userId.localeCompare(b.userId));
}
