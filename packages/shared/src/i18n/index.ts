/**
 * Mehrsprachigkeit (Deutsch/Englisch).
 *
 * Der deutsche Text ist der Schlüssel: `t('Gespeichert')`. Die Kataloge bilden ihn auf die
 * Übersetzung ab; fehlt ein Eintrag, bleibt der deutsche Text stehen. Platzhalter: `{name}`.
 * Welche Sprache gilt, bestimmt ein Resolver, den jede App setzt (Bot/Worker/API: pro Server bzw.
 * Anfrage über AsyncLocalStorage, Dashboard: Benutzereinstellung).
 */
export const LOCALES = ['de', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'de';
export const LOCALE_NAMES: Record<Locale, string> = { de: 'Deutsch', en: 'English' };

export type Catalog = Record<string, string>;
// Objekte (z. B. Discord-Kanäle) werden wie in Template-Strings über toString() eingesetzt.
type Vars = Record<string, string | number | bigint | boolean | null | undefined | { toString(): string }>;

const catalogs: Record<Locale, Catalog> = { de: {}, en: {} };
let resolver: () => Locale = () => DEFAULT_LOCALE;

export function registerCatalog(locale: Locale, catalog: Catalog): void {
  Object.assign(catalogs[locale], catalog);
}

export function setLocaleResolver(fn: () => Locale): void {
  resolver = fn;
}

export function currentLocale(): Locale {
  return resolver();
}

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** Wählt aus einem Accept-Language-Header oder Discord-Locale ("en-US", "de") die passende Sprache. */
export function pickLocale(input: string | null | undefined, fallback: Locale = DEFAULT_LOCALE): Locale {
  if (!input) return fallback;
  for (const part of input.split(',')) {
    const tag = part.split(';')[0]!.trim().toLowerCase().slice(0, 2);
    if (isLocale(tag)) return tag;
  }
  return fallback;
}

function interpolate(msg: string, vars: Vars): string {
  return msg.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? '') : m));
}

/** Übersetzt in die aktuelle Sprache. */
export function t(key: string, vars?: Vars): string {
  return tl(resolver(), key, vars);
}

/** Übersetzt in eine bestimmte Sprache. */
export function tl(locale: Locale, key: string, vars?: Vars): string {
  const msg = locale === DEFAULT_LOCALE ? key : (catalogs[locale][key] ?? key);
  return vars ? interpolate(msg, vars) : msg;
}

/** Hat der Schlüssel eine Übersetzung (für Tests/Prüfskripte)? */
export function hasTranslation(locale: Locale, key: string): boolean {
  return locale === DEFAULT_LOCALE || key in catalogs[locale];
}

/** BCP-47-Tag für Datums- und Zahlenformatierung. */
export function intlLocale(locale: Locale = resolver()): string {
  return locale === 'en' ? 'en-GB' : 'de-DE';
}

/** Cookie mit der Sprachwahl im Dashboard (wird auch von der API gelesen). */
export const LOCALE_COOKIE = 'nexora_lang';
