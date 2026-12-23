import { LOCALE_COOKIE, isLocale, pickLocale, registerCatalog, tl, type Locale } from '@nexora/shared';
import { EN_COMMON } from '@nexora/shared/i18n/en/common';
import { EN_DASHBOARD } from '@nexora/shared/i18n/en/dashboard';
import { cookies, headers } from 'next/headers';
import { LOCALE_HEADER } from './locale-header';

registerCatalog('en', { ...EN_COMMON, ...EN_DASHBOARD });

/** Sprache der Anfrage: feste Sprache der Adresse (/en), sonst gespeicherte Wahl, sonst Browser-Sprache. */
export async function getServerLocale(): Promise<Locale> {
  const fromPath = (await headers()).get(LOCALE_HEADER);
  if (isLocale(fromPath)) return fromPath;
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  return pickLocale((await headers()).get('accept-language'));
}

/** Übersetzer für Server-Komponenten. */
export async function getServerT(): Promise<(key: string, vars?: Parameters<typeof tl>[2]) => string> {
  const locale = await getServerLocale();
  return (key, vars) => tl(locale, key, vars);
}
