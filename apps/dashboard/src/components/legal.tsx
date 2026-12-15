import Link from 'next/link';
import { Logo } from '@/components/logo';

export function LegalLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto max-w-3xl px-4 py-6">
        <Logo />
      </header>
      <main className="mx-auto max-w-3xl space-y-4 px-4 pb-16 text-sm leading-relaxed [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          Hinweis für Betreiber: Ergänze Verantwortlichen, Kontaktdaten und Hosting-Anbieter (Umgebungsvariablen LEGAL_OPERATOR_NAME und LEGAL_CONTACT_EMAIL) und lasse die Texte rechtlich prüfen.
        </p>
        {children}
        <p className="pt-8">
          <Link href="/" className="text-primary hover:underline">
            Zur Startseite
          </Link>
        </p>
      </main>
    </div>
  );
}

export const operator = {
  name: process.env.LEGAL_OPERATOR_NAME ?? 'Betreiber dieser Nexora-Instanz',
  email: process.env.LEGAL_CONTACT_EMAIL ?? null,
};
