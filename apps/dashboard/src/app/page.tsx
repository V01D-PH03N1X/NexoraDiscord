import { PLAN_DISPLAY, intlLocale } from '@nexora/shared';
import {
  Bell,
  Gavel,
  MessagesSquare,
  ScrollText,
  ShieldAlert,
  Smile,
  Sparkles,
  Tags,
  TrendingUp,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { loginUrl } from '@/lib/api';
import { getServerLocale, getServerT } from '@/lib/i18n-server';
import { LanguageToggle } from '@/components/layout/user-menu';

const FEATURES = [
  {
    icon: Gavel,
    title: 'Moderation',
    text: 'Ban, Kick, Timeout, Warnungen mit Fall-IDs, Notizen, Eskalationsstufen und Modlog.',
  },
  {
    icon: ShieldAlert,
    title: 'Automod',
    text: 'Spam, Links, Einladungen, Wortfilter, Caps, Zalgo, Raid-Schutz und eigene Regex-Regeln.',
  },
  {
    icon: Smile,
    title: 'Reaction Roles',
    text: 'Rollen per Reaktion, Button oder Auswahlmenü – mit Modi wie Unique, Verify und Binding.',
  },
  {
    icon: ScrollText,
    title: 'Logging',
    text: 'Über 20 Server-Ereignisse in beliebig viele Log-Kanäle mit eigener Auswahl.',
  },
  {
    icon: MessagesSquare,
    title: 'Welcome & Farewell',
    text: 'Begrüßungen, DMs, Abschiede und Bann-Ankündigungen mit Embed-Builder.',
  },
  {
    icon: Tags,
    title: 'Custom Commands',
    text: 'Eigene Befehle und Tags mit TagScript: Variablen, Bedingungen, Zufall und Rollenaktionen.',
  },
  {
    icon: Zap,
    title: 'Trigger & Zeitpläne',
    text: 'Automatische Antworten, Reaktionen und Cron-basierte Ankündigungen.',
  },
  {
    icon: TrendingUp,
    title: 'Levels & Community',
    text: 'XP, Rollenbelohnungen, Suggestions, Starboard, Sticky Messages und Temp Channels.',
  },
  {
    icon: Bell,
    title: 'Feeds',
    text: 'Twitch-Streams, YouTube-Videos, RSS-Feeds und kostenlose Spiele-Aktionen.',
  },
];

export default async function Home() {
  const t = await getServerT();
  const locale = await getServerLocale();
  const eur = (n: number) => n.toLocaleString(intlLocale(locale), { style: 'currency', currency: 'EUR' });
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <a href="#features" className="text-muted-foreground hover:text-foreground">
            {t('Funktionen')}
          </a>
          <a href="#pricing" className="text-muted-foreground hover:text-foreground">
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
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" /> {t('Ein Bot für Moderation, Rollen und Community')}
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            {t('Dein Discord-Server,')}{' '}
            <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-500 bg-clip-text text-transparent">
              {t('perfekt organisiert')}
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            {t(
              'Yukora vereint Moderation, Automod, Reaction Roles, Logging, Levels und Automatisierung in einem Bot – vollständig konfigurierbar über ein modernes Dashboard.',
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-border bg-card p-5">
                <f.icon className="mb-3 size-6 text-primary" />
                <h3 className="font-semibold">{t(f.title)}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{t(f.text)}</p>
              </div>
            ))}
          </div>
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
                      t('30 Automod-Regeln + Regex'),
                      t('250 Custom Commands'),
                      t('AutoPurge für 10 Kanäle'),
                      t('XP-Multiplikatoren'),
                      t('90 Tage Statistiken'),
                    ].map((x) => <li key={x}>✓ {x}</li>)}
                  {item === 'PREMIUM_PLUS' &&
                    [
                      t('3 Server'),
                      t('100 Automod-Regeln'),
                      t('1000 Custom Commands'),
                      t('AutoPurge für 50 Kanäle'),
                      t('Eigenes Bot-Branding'),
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
