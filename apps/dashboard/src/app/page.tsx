import { PLAN_DISPLAY } from '@nexora/shared';
import { Bell, Gavel, MessagesSquare, ScrollText, ShieldAlert, Smile, Sparkles, Tags, TrendingUp, Zap } from 'lucide-react';
import Link from 'next/link';
import { Logo } from '@/components/logo';
import { loginUrl } from '@/lib/api';

const FEATURES = [
  { icon: Gavel, title: 'Moderation', text: 'Ban, Kick, Timeout, Warnungen mit Fall-IDs, Notizen, Eskalationsstufen und Modlog.' },
  { icon: ShieldAlert, title: 'Automod', text: 'Spam, Links, Einladungen, Wortfilter, Caps, Zalgo, Raid-Schutz und eigene Regex-Regeln.' },
  { icon: Smile, title: 'Reaction Roles', text: 'Rollen per Reaktion, Button oder Auswahlmenü – mit Modi wie Unique, Verify und Binding.' },
  { icon: ScrollText, title: 'Logging', text: 'Über 20 Server-Ereignisse in beliebig viele Log-Kanäle mit eigener Auswahl.' },
  { icon: MessagesSquare, title: 'Welcome & Farewell', text: 'Begrüßungen, DMs, Abschiede und Bann-Ankündigungen mit Embed-Builder.' },
  { icon: Tags, title: 'Custom Commands', text: 'Eigene Befehle und Tags mit TagScript: Variablen, Bedingungen, Zufall und Rollenaktionen.' },
  { icon: Zap, title: 'Trigger & Zeitpläne', text: 'Automatische Antworten, Reaktionen und Cron-basierte Ankündigungen.' },
  { icon: TrendingUp, title: 'Levels & Community', text: 'XP, Rollenbelohnungen, Suggestions, Starboard, Sticky Messages und Temp Channels.' },
  { icon: Bell, title: 'Feeds', text: 'Twitch-Streams, YouTube-Videos, RSS-Feeds und kostenlose Spiele-Aktionen.' },
];

const eur = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

export default function Home() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <a href="#features" className="text-muted-foreground hover:text-foreground">
            Funktionen
          </a>
          <a href="#pricing" className="text-muted-foreground hover:text-foreground">
            Preise
          </a>
          <Link href="/servers" className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90">
            Dashboard
          </Link>
        </nav>
      </header>
      <main>
        <section className="mx-auto max-w-4xl px-4 py-20 text-center">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" /> Ein Bot für Moderation, Rollen und Community
          </p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Dein Discord-Server,{' '}
            <span className="bg-gradient-to-r from-indigo-400 to-fuchsia-500 bg-clip-text text-transparent">perfekt organisiert</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            Nexora vereint Moderation, Automod, Reaction Roles, Logging, Levels und Automatisierung in einem Bot – vollständig konfigurierbar über ein modernes Dashboard.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <a href={loginUrl('/servers')} className="rounded-lg bg-primary px-6 py-3 font-medium text-primary-foreground hover:bg-primary/90">
              Mit Discord anmelden
            </a>
            <a href="/api/auth/invite" className="rounded-lg border border-border px-6 py-3 font-medium hover:bg-muted">
              Bot einladen
            </a>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="mb-10 text-center text-3xl font-semibold">Alles, was dein Server braucht</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-xl border border-border bg-card p-5">
                <f.icon className="mb-3 size-6 text-primary" />
                <h3 className="font-semibold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="pricing" className="mx-auto max-w-5xl px-4 py-16">
          <h2 className="mb-2 text-center text-3xl font-semibold">Faire Preise</h2>
          <p className="mb-10 text-center text-muted-foreground">Alle Kernfunktionen sind kostenlos. Premium erweitert Limits und schaltet Extras frei.</p>
          <div className="grid gap-4 md:grid-cols-3">
            {(['FREE', 'PREMIUM', 'PREMIUM_PLUS'] as const).map((t) => (
              <div key={t} className={`rounded-xl border bg-card p-6 ${t === 'PREMIUM' ? 'border-primary' : 'border-border'}`}>
                <h3 className="font-semibold">{PLAN_DISPLAY[t].name}</h3>
                <p className="mt-2 text-3xl font-bold">
                  {eur(PLAN_DISPLAY[t].monthlyEur)}
                  <span className="text-sm font-normal text-muted-foreground">/Monat</span>
                </p>
                <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  {t === 'FREE' && ['Alle Kernmodule', '10 Automod-Regeln', '50 Custom Commands', '3 Feeds'].map((x) => <li key={x}>✓ {x}</li>)}
                  {t === 'PREMIUM' && ['1 Server', '30 Automod-Regeln + Regex', '250 Custom Commands', 'XP-Multiplikatoren', '90 Tage Statistiken'].map((x) => <li key={x}>✓ {x}</li>)}
                  {t === 'PREMIUM_PLUS' && ['3 Server', '100 Automod-Regeln', '1000 Custom Commands', 'Eigenes Bot-Branding', '365 Tage Statistiken'].map((x) => <li key={x}>✓ {x}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        <div className="flex justify-center gap-4">
          <Link href="/privacy" className="hover:text-foreground">
            Datenschutz
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            Nutzungsbedingungen
          </Link>
        </div>
        <p className="mt-2">© {new Date().getFullYear()} Nexora. Nicht mit Discord Inc. verbunden.</p>
      </footer>
    </div>
  );
}
