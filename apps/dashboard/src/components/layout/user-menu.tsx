'use client';
import { useQueryClient } from '@tanstack/react-query';
import { LogOut, Moon, Shield, Sun, User } from 'lucide-react';
import Link from 'next/link';
import { useTheme } from 'next-themes';
import { useEffect, useRef, useState } from 'react';
import { useMe } from '@/hooks/use-me';
import { api } from '@/lib/api';
import { LOCALE_NAMES, t, type Locale } from '@nexora/shared';
import { changeLocale, saveLocale, useLocale } from '@/lib/i18n';

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      className="rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
      aria-label={t('Farbschema wechseln')}
    >
      {mounted && resolvedTheme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

/**
 * Sprachumschalter (Deutsch/English); speichert die Wahl im Cookie und lädt neu.
 * Mit `hrefs` wird daraus ein Link auf die Adresse der jeweiligen Sprache, dem auch Suchmaschinen folgen.
 */
export function LanguageToggle({ hrefs }: { hrefs?: Record<Locale, string> }) {
  const locale = useLocale();
  const next: Locale = locale === 'de' ? 'en' : 'de';
  const props = {
    className:
      'rounded-lg px-2 py-1.5 text-xs font-semibold uppercase text-muted-foreground hover:bg-muted hover:text-foreground',
    // Der sichtbare Kürzel-Text muss im zugänglichen Namen vorkommen (WCAG 2.5.3)
    'aria-label': `${next.toUpperCase()} – ${t('Sprache wechseln: {language}', { language: LOCALE_NAMES[next] })}`,
    title: LOCALE_NAMES[next],
  };
  if (hrefs) {
    return (
      <a {...props} href={hrefs[next]} hrefLang={next} onClick={() => saveLocale(next)}>
        {next.toUpperCase()}
      </a>
    );
  }
  return (
    <button {...props} type="button" onClick={() => changeLocale(next)}>
      {next.toUpperCase()}
    </button>
  );
}

export function UserMenu() {
  const { data: me } = useMe();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  if (!me) return null;
  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    location.href = '/';
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 hover:bg-muted"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <img src={me.avatarUrl} alt="" className="size-7 rounded-full" />
        <span className="sr-only text-sm font-medium sm:not-sr-only">{me.globalName ?? me.username}</span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-56 rounded-lg border border-border bg-popover p-1 shadow-xl"
        >
          <p className="px-2 py-1.5 text-xs text-muted-foreground">@{me.username}</p>
          <Link
            href="/account"
            role="menuitem"
            className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
            onClick={() => setOpen(false)}
          >
            <User className="size-4" /> {t('Konto & Abrechnung')}
          </Link>
          {me.isPlatformAdmin && (
            <Link
              href="/admin"
              role="menuitem"
              className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted"
              onClick={() => setOpen(false)}
            >
              <Shield className="size-4" /> {t('Administration')}
            </Link>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-destructive hover:bg-muted"
          >
            <LogOut className="size-4" /> {t('Abmelden')}
          </button>
          <div
            role="group"
            aria-label={t('Rechtliches')}
            className="mt-1 flex flex-wrap gap-x-3 gap-y-1 border-t border-border px-2 pb-1 pt-2 text-xs text-muted-foreground"
          >
            <Link href="/imprint" role="menuitem" className="hover:text-foreground">
              {t('Impressum')}
            </Link>
            <Link href="/privacy" role="menuitem" className="hover:text-foreground">
              {t('Datenschutz')}
            </Link>
            <Link href="/terms" role="menuitem" className="hover:text-foreground">
              {t('AGB')}
            </Link>
            <Link href="/cancel" role="menuitem" className="hover:text-foreground">
              {t('Verträge hier kündigen')}
            </Link>
            <Link href="/withdraw" role="menuitem" className="hover:text-foreground">
              {t('Vertrag widerrufen')}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
