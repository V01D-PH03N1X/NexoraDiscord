import { AsyncLocalStorage } from 'node:async_hooks';
import { DEFAULT_LOCALE, setLocaleResolver, type Locale } from '@nexora/shared';

/**
 * Sprache pro Vorgang (Discord-Ereignis, Job, HTTP-Anfrage) über AsyncLocalStorage, damit `t()` überall
 * – auch in tief verschachteltem Code – die richtige Sprache kennt, ohne sie durchreichen zu müssen.
 */
const storage = new AsyncLocalStorage<Locale>();
setLocaleResolver(() => storage.getStore() ?? DEFAULT_LOCALE);

export function withLocale<T>(locale: Locale, fn: () => T): T {
  return storage.run(locale, fn);
}

/** Setzt die Sprache für den Rest des aktuellen asynchronen Ablaufs (z. B. in einem Fastify-Hook). */
export function enterLocale(locale: Locale): void {
  storage.enterWith(locale);
}
