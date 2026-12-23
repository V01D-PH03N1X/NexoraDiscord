import type { Metadata } from 'next';
import { getServerLocale, getServerT } from './i18n-server';

/** Öffentliche Adresse ohne Schrägstrich am Ende, zur Laufzeit aus der Umgebung gelesen. */
export function siteUrl(): string {
  try {
    return new URL(process.env.PUBLIC_DASHBOARD_URL ?? '').origin;
  } catch {
    return 'http://localhost:3000';
  }
}

/** Die Startseite gibt es pro Sprache unter eigener Adresse; `/` richtet sich sonst nach dem Browser. */
export const HOME_LANGUAGES = { de: '/', en: '/en', 'x-default': '/' } as const;

/**
 * Metadaten einer öffentlichen Seite. Das Root-Layout setzt `noindex` als Standard –
 * nur Seiten, die diese Funktion nutzen, dürfen in den Suchindex.
 */
export async function publicMetadata({
  path,
  title,
  description,
  languages,
}: {
  path: string;
  title: Metadata['title'] & (string | { absolute: string });
  description: string;
  languages?: Record<string, string>;
}): Promise<Metadata> {
  const t = await getServerT();
  const locale = await getServerLocale();
  const ogTitle = typeof title === 'string' ? `${title} · Yukora` : title.absolute;
  return {
    title,
    description,
    alternates: { canonical: path, languages },
    robots: { index: true, follow: true, 'max-image-preview': 'large' },
    openGraph: {
      type: 'website',
      siteName: 'Yukora',
      url: path,
      title: ogTitle,
      description,
      locale: locale === 'de' ? 'de_DE' : 'en_US',
      images: [
        {
          url: `/og-${locale}.png`,
          width: 1200,
          height: 630,
          alt: t('Yukora – Discord-Bot für Moderation & Community'),
        },
      ],
    },
    twitter: { card: 'summary_large_image' },
  };
}
