import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/seo';

// Domain steht erst zur Laufzeit fest
export const dynamic = 'force-dynamic';

/** Dashboard-Seiten sind bewusst nicht gesperrt: sonst könnten Suchmaschinen ihr `noindex` nicht lesen. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
