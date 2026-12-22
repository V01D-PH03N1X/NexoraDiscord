import type { Metadata, Viewport } from 'next';
import { getServerLocale, getServerT } from '@/lib/i18n-server';
import './globals.css';
import { Providers } from './providers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerT();
  return {
    title: { default: t('Yukora – Discord-Bot für Moderation & Community'), template: '%s · Yukora' },
    description: t(
      'Moderation, Automod, Reaction Roles, Logging, Levels, Custom Commands und mehr – über ein modernes Dashboard steuerbar.',
    ),
    icons: { icon: '/icon.svg' },
  };
}

export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#17161f' }, { color: '#fafafc' }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getServerLocale();
  return (
    <html lang={locale} suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers locale={locale}>{children}</Providers>
      </body>
    </html>
  );
}
