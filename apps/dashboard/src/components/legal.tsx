import Link from 'next/link';
import { Logo } from '@/components/logo';
import { getServerT } from '@/lib/i18n-server';

/** Datum der letzten inhaltlichen Änderung an Datenschutzerklärung und AGB. */
export const LEGAL_UPDATED = '24.12.2026';

/**
 * Betreiberangaben aus der Umgebung. Sie stehen bewusst nicht im Code: Jede Instanz hat eigene,
 * und das Repository ist öffentlich.
 */
export function getOperator() {
  const env = (key: string) => process.env[key]?.trim() ?? '';
  return {
    name: env('LEGAL_OPERATOR_NAME'),
    /** Anschrift, Zeilen durch Kommas getrennt */
    address: env('LEGAL_OPERATOR_ADDRESS')
      .split(',')
      .map((line) => line.trim())
      .filter(Boolean),
    email: env('LEGAL_CONTACT_EMAIL'),
    phone: env('LEGAL_CONTACT_PHONE'),
    vatId: env('LEGAL_VAT_ID'),
    hosting: env('LEGAL_HOSTING_PROVIDER'),
  };
}

export async function OperatorAddress({ contact = false }: { contact?: boolean }) {
  const t = await getServerT();
  const operator = getOperator();
  return (
    <address className="not-italic">
      {operator.name || t('Betreiber dieser Yukora-Instanz')}
      {operator.address.map((line) => (
        <span key={line} className="block">
          {line}
        </span>
      ))}
      {contact && operator.email && (
        <a href={`mailto:${operator.email}`} className="block text-primary hover:underline">
          {operator.email}
        </a>
      )}
    </address>
  );
}

/** Normale Links statt `<Link>`: von /en aus muss die Sprache der Zielseite neu bestimmt werden. */
export async function LegalLinks() {
  const t = await getServerT();
  return (
    <nav aria-label={t('Rechtliches')} className="flex flex-wrap justify-center gap-x-4 gap-y-1">
      <a href="/imprint" className="hover:text-foreground">
        {t('Impressum')}
      </a>
      <a href="/privacy" className="hover:text-foreground">
        {t('Datenschutz')}
      </a>
      <a href="/terms" className="hover:text-foreground">
        {t('AGB')}
      </a>
      <a href="/cancel" className="hover:text-foreground">
        {t('Verträge hier kündigen')}
      </a>
      <a href="/withdraw" className="hover:text-foreground">
        {t('Vertrag widerrufen')}
      </a>
    </nav>
  );
}

export async function LegalLayout({ title, children }: { title: string; children: React.ReactNode }) {
  const t = await getServerT();
  const operator = getOperator();
  const missing = [
    !operator.name && 'LEGAL_OPERATOR_NAME',
    operator.address.length === 0 && 'LEGAL_OPERATOR_ADDRESS',
    !operator.email && 'LEGAL_CONTACT_EMAIL',
  ].filter(Boolean);
  return (
    <div className="min-h-dvh">
      <header className="mx-auto max-w-3xl px-4 py-6">
        <Logo />
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-16 text-sm leading-relaxed [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        <h1 className="break-words text-3xl font-bold">{title}</h1>
        {missing.length > 0 && (
          <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
            {t('Hinweis für Betreiber: In der .env fehlen noch Angaben für die Rechtstexte: {missing}', {
              missing: missing.join(', '),
            })}
          </p>
        )}
        {children}
        <p className="pt-8">
          <Link href="/" className="text-primary hover:underline">
            {t('Zur Startseite')}
          </Link>
        </p>
      </main>
      <footer className="border-t border-border py-6 text-sm text-muted-foreground">
        <LegalLinks />
      </footer>
    </div>
  );
}
