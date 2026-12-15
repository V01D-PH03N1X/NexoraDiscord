import Link from 'next/link';
import { getServerT } from '@/lib/i18n-server';

export default async function NotFound() {
  const t = await getServerT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
      <p className="text-6xl font-bold text-primary">404</p>
      <p className="text-muted-foreground">{t('Diese Seite existiert nicht.')}</p>
      <Link href="/" className="text-primary hover:underline">
        {t('Zur Startseite')}
      </Link>
    </main>
  );
}
