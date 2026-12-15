import path from 'node:path';
import type { NextConfig } from 'next';

const apiInternal = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
const root = path.resolve(import.meta.dirname, '../..');

/**
 * Sicherheits-Header. Die CSP erlaubt nur eigene Skripte; Bilder zusätzlich vom Discord-CDN.
 * `unsafe-inline` für Styles ist für Next/Tailwind-Laufzeitstile nötig.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://cdn.discordapp.com https://media.discordapp.net",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://discord.com https://checkout.stripe.com https://billing.stripe.com",
].join('; ');

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: root,
  // Webpack statt Turbopack: die Workspace-Pakete nutzen ESM-Importe mit `.js`-Endung auf `.ts`-Quellen,
  // die nur Webpack per extensionAlias auflösen kann.
  webpack(cfg) {
    cfg.resolve ??= {};
    cfg.resolve.extensionAlias = { ...cfg.resolve.extensionAlias, '.js': ['.ts', '.tsx', '.js'], '.mjs': ['.mts', '.mjs'] };
    return cfg;
  },
  transpilePackages: ['@nexora/shared', '@nexora/ui'],
  poweredByHeader: false,
  reactStrictMode: true,
  images: { unoptimized: true },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: csp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  /** Gleiche Herkunft für Cookies: /api/* wird an die API weitergeleitet (in Produktion zusätzlich per Reverse Proxy). */
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiInternal}/:path*` }];
  },
};

export default config;
