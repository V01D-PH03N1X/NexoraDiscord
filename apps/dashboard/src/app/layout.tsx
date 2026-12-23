import type { Metadata, Viewport } from 'next';
import { siteUrl } from '@/lib/seo';
import { getServerLocale, getServerT } from '@/lib/i18n-server';
import './globals.css';
import { Providers } from './providers';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerT();
  return {
    metadataBase: new URL(siteUrl()),
    applicationName: 'Yukora',
    // Standard: nicht in den Suchindex. Öffentliche Seiten heben das über publicMetadata() auf.
    robots: { index: false, follow: true },
    title: { default: t('Yukora – Discord-Bot für Moderation & Community'), template: '%s · Yukora' },
    description: t(
      'Kostenloser Discord-Bot auf Deutsch und Englisch: Moderation, Automod, Reaction Roles, Levels, Logging und Sprachkanäle, einfach per Dashboard einstellbar.',
    ),
    icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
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
