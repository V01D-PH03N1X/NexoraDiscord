'use client';
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  isLocale,
  registerCatalog,
  setLocaleResolver,
  type Locale,
} from '@nexora/shared';
import { EN_COMMON } from '@nexora/shared/i18n/en/common';
import { EN_DASHBOARD } from '@nexora/shared/i18n/en/dashboard';
import { createContext, use } from 'react';

registerCatalog('en', { ...EN_COMMON, ...EN_DASHBOARD });

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

/**
 * Im Browser gilt eine Sprache für die ganze Seite (aus <html lang>, vom Server gesetzt) – so funktioniert
 * `t()` auch in Event-Handlern. Beim Server-Rendering kommt sie pro Anfrage aus dem React-Kontext.
 */
let clientLocale: Locale =
  typeof document !== 'undefined' && isLocale(document.documentElement.lang)
    ? document.documentElement.lang
    : DEFAULT_LOCALE;

setLocaleResolver(() => {
  if (typeof window !== 'undefined') return clientLocale;
  try {
    // `use` darf außerhalb von Komponenten stehen; dieser Pfad läuft nur beim Server-Rendern.
    return use(LocaleContext);
  } catch {
    return DEFAULT_LOCALE;
  }
});

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  if (typeof window !== 'undefined') clientLocale = locale;
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

/** Speichert die Sprachwahl (1 Jahr) und lädt neu, damit alle Texte und Daten in der neuen Sprache erscheinen. */
export function changeLocale(locale: Locale): void {
  saveLocale(locale);
  location.reload();
}

/** Speichert die Sprachwahl für 1 Jahr. */
export function saveLocale(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
}

export function useLocale(): Locale {
  return use(LocaleContext);
}
