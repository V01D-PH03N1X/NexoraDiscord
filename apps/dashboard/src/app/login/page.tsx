import { Alert } from '@nexora/ui';
import { LegalLinks } from '@/components/legal';
import { Logo } from '@/components/logo';
import { loginUrl } from '@/lib/api';
import { getServerT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const t = await getServerT();
  return { title: t('Anmelden') };
}

const ERRORS: Record<string, string> = {
  access_denied: 'Die Anmeldung wurde abgebrochen.',
  blocked: 'Dieses Konto wurde gesperrt. Bitte kontaktiere den Support.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const { error, next } = await searchParams;
  const t = await getServerT();
  const safeNext = next && /^\/(?!\/)[\w\-/?=&.%]*$/.test(next) ? next : undefined;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,_color-mix(in_oklch,var(--primary)_20%,transparent),transparent_60%)] p-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-border bg-card p-8 shadow-xl">
        <Logo />
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">{t('Willkommen zurück')}</h1>
          <p className="text-sm text-muted-foreground">
            {t('Melde dich mit deinem Discord-Konto an, um deine Server zu verwalten.')}
          </p>
        </div>
        {error && (
          <Alert variant="error">
            {t(ERRORS[error] ?? 'Die Anmeldung ist fehlgeschlagen. Bitte versuche es erneut.')}
          </Alert>
        )}
        <a
          href={loginUrl(safeNext)}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#5865f2] font-medium text-white hover:bg-[#4752c4]"
        >
          {t('Mit Discord anmelden')}
        </a>
        <p className="text-xs text-muted-foreground">
          {t(
            'Wir fragen nur die Berechtigungen „identify“ und „guilds“ an. Keine Nachrichten, keine E-Mail-Adresse.',
          )}
        </p>
        <div className="text-xs text-muted-foreground">
          <LegalLinks />
        </div>
      </div>
    </main>
  );
}
