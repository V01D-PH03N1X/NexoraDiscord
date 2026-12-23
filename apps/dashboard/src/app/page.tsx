import { PLAN_DISPLAY, intlLocale } from '@nexora/shared';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { loginUrl } from '@/lib/api';
import { getServerLocale, getServerT } from '@/lib/i18n-server';
import { LanguageToggle } from '@/components/layout/user-menu';
import { LANDING_FEATURES, LANDING_UPDATES } from '@/lib/landing';

export default async function Home() {
  const t = await getServerT();
  const locale = await getServerLocale();
  const eur = (n: number) => n.toLocaleString(intlLocale(locale), { style: 'currency', currency: 'EUR' });
  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(intlLocale(locale), { dateStyle: 'long', timeZone: 'UTC' });
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <a href="#features" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            {t('Funktionen')}
          </a>
          <a href="#updates" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            {t('Neuigkeiten')}
          </a>
          <a href="#pricing" className="hidden text-muted-foreground hover:text-foreground sm:inline">
            {t('Preise')}
          </a>
          <LanguageToggle />
          <Link
            href="/servers"
            className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90"
          >
            {t('Dashboard')}
          </Link>
        </nav>
      </header>
      <main>
        <section className="mx-auto max-w-4xl px-4 py-20 text-center">
          <img src="/icon.svg" alt="" className="mx-auto mb-6 size-24" />
          <a
            href="#updates"
            className="mb-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:border-primary hover:text-foreground"
          >
            <span className="font-semibold text-primary">{t('Neu')}</span>
            {t(LANDING_UPDATES[0]!.title)} <ArrowRight className="size-3.5" />
          </a>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            {t('Dein Discord-Server,')}{' '}
            <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-500 bg-clip-text text-transparent">
              {t('perfekt organisiert')}
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            {t(
              'Yukora vereint Moderation, Rollen, Levels, Sprachkanäle, Spiele und Automatisierung in einem Bot – auf Deutsch und Englisch, vollständig konfigurierbar über ein modernes Dashboard.',
            )}
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <a
              href={loginUrl('/servers')}
              className="rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90"
            >
              {t('Mit Discord anmelden')}
            </a>
            <a
              href="/api/auth/invite"
              className="rounded-lg border border-border px-6 py-3 font-medium hover:bg-muted"
            >
              {t('Bot einladen')}
            </a>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="mb-10 text-center text-3xl font-semibold">{t('Alles, was dein Server braucht')}</h2>
          <div className="space-y-12">
            {LANDING_FEATURES.map((group) => (
              <div key={group.title}>
                <h3 className="mb-4 text-lg font-semibold">{t(group.title)}</h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.items.map((f) => (
                    <div key={f.title} className="rounded-xl border border-border bg-card p-5">
                      <div className="mb-3 flex items-center justify-between">
                        <f.icon className="size-6 text-primary" />
                        {f.badge && (
                          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                            {t(f.badge)}
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold">{t(f.title)}</h4>
                      <p className="mt-1 text-sm text-muted-foreground">{t(f.text)}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="updates" className="mx-auto max-w-3xl px-4 py-16">
          <h2 className="mb-2 text-center text-3xl font-semibold">{t('Neuigkeiten')}</h2>
          <p className="mb-10 text-center text-muted-foreground">
            {t('Yukora wächst weiter. Das ist zuletzt dazugekommen:')}
          </p>
          <ol className="relative space-y-8 before:absolute before:inset-y-2 before:left-5 before:w-px before:bg-border">
            {LANDING_UPDATES.map((u) => (
              <li key={u.title} className="relative pl-16">
                <span className="absolute left-0 top-0 flex size-10 items-center justify-center overflow-hidden rounded-xl border border-border bg-card">
                  {u.icon === 'logo' ? (
                    <img src="/icon.svg" alt="" className="size-10" />
                  ) : (
                    <u.icon className="size-5 text-primary" />
                  )}
                </span>
                <time dateTime={u.date} className="text-xs text-muted-foreground">
                  {day(u.date)}
                </time>
                <h3 className="font-semibold">{t(u.title)}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t(u.text)}</p>
                {u.points && (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground marker:text-primary">
                    {u.points.map((point) => (
                      <li key={point}>{t(point)}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </section>

        <section id="pricing" className="mx-auto max-w-5xl px-4 py-16">
          <h2 className="mb-2 text-center text-3xl font-semibold">{t('Faire Preise')}</h2>
          <p className="mb-10 text-center text-muted-foreground">
            {t('Alle Kernfunktionen sind kostenlos. Premium erweitert Limits und schaltet Extras frei.')}
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            {(['FREE', 'PREMIUM', 'PREMIUM_PLUS'] as const).map((item) => (
              <div
                key={item}
                className={`rounded-xl border bg-card p-6 ${item === 'PREMIUM' ? 'border-primary' : 'border-border'}`}
              >
                <h3 className="font-semibold">{PLAN_DISPLAY[item].name}</h3>
                <p className="mt-2 text-3xl font-bold">
                  {eur(PLAN_DISPLAY[item].monthlyEur)}
                  <span className="text-sm font-normal text-muted-foreground">{t('/Monat')}</span>
                </p>
                <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  {item === 'FREE' &&
                    [t('Alle Kernmodule'), t('10 Automod-Regeln'), t('50 Custom Commands'), t('3 Feeds')].map(
                      (x) => <li key={x}>✓ {x}</li>,
                    )}
                  {item === 'PREMIUM' &&
                    [
                      t('1 Server'),
                      t('30 Automod-Regeln, davon 15 mit Regex'),
                      t('250 Custom Commands'),
                      t('AutoPurge für 10 Kanäle'),
                      t('XP-Multiplikatoren'),
                      t('25 Feeds'),
                      t('90 Tage Statistiken'),
                    ].map((x) => <li key={x}>✓ {x}</li>)}
                  {item === 'PREMIUM_PLUS' &&
                    [
                      t('3 Server'),
                      t('100 Automod-Regeln'),
                      t('1000 Custom Commands'),
                      t('AutoPurge für 50 Kanäle'),
                      t('Eigenes Bot-Branding'),
                      t('100 Feeds'),
                      t('365 Tage Statistiken'),
                    ].map((x) => <li key={x}>✓ {x}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        <div className="flex justify-center gap-4">
          <Link href="/privacy" className="hover:text-foreground">
            {t('Datenschutz')}
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            {t('Nutzungsbedingungen')}
          </Link>
        </div>
        <p className="mt-2">
          {t('© {v} Yukora. Nicht mit Discord Inc. verbunden.', { v: new Date().getFullYear() })}
        </p>
      </footer>
    </div>
  );
}
