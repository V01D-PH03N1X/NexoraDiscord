import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'Nexora – Discord-Bot für Moderation & Community', template: '%s · Nexora' },
  description: 'Moderation, Automod, Reaction Roles, Logging, Levels, Custom Commands und mehr – über ein modernes Dashboard steuerbar.',
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: dark)', color: '#17161f' }, { color: '#fafafc' }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body className="min-h-dvh">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
