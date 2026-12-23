import type { MetadataRoute } from 'next';
import { LEGAL_UPDATED } from '@/components/legal';
import { LANDING_UPDATES } from '@/lib/landing';
import { HOME_LANGUAGES, siteUrl } from '@/lib/seo';

// Domain steht erst zur Laufzeit fest
export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const languages = Object.fromEntries(
    Object.entries(HOME_LANGUAGES).map(([lang, path]) => [lang, `${base}${path}`]),
  );
  const legalDate = LEGAL_UPDATED.split('.').reverse().join('-');
  return [
    ...['/', '/en'].map((path) => ({
      url: `${base}${path}`,
      lastModified: LANDING_UPDATES[0]!.date,
      alternates: { languages },
    })),
    ...['/privacy', '/terms'].map((path) => ({ url: `${base}${path}`, lastModified: legalDate })),
  ];
}
