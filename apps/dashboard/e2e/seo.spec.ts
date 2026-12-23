import { expect, test } from '@playwright/test';

// PUBLIC_DASHBOARD_URL in playwright.config.ts
const SITE = 'https://yukora.example';

test('Startseite: Deutsch unter /, Englisch unter /en', async ({ request }) => {
  // Suchmaschinen schicken keine Sprache mit; /en bleibt auch bei deutschem Browser englisch
  for (const [path, language, lang, title] of [
    ['/', '', 'de', 'Discord-Bot für Moderation'],
    ['/en', 'de-DE', 'en', 'Discord bot for moderation'],
  ] as const) {
    const html = await (await request.get(path, { headers: { 'accept-language': language } })).text();
    expect(html).toContain(`<html lang="${lang}"`);
    expect(html.match(/<title>(.*?)<\/title>/)?.[1]).toContain(title);
    expect(html).toContain(`<link rel="canonical" href="${SITE}${path === '/' ? '' : path}"`);
    for (const code of ['de', 'en', 'x-default']) expect(html).toContain(`hrefLang="${code}"`);
    expect(html).toContain(`content="${SITE}/og-${lang}.png"`);
    expect(html).toMatch(/<meta name="robots" content="index, follow/);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]!);
    expect(data['@graph'].map((x: { '@type': string }) => x['@type'])).toEqual([
      'Organization',
      'WebSite',
      'SoftwareApplication',
    ]);
  }
});

test('Nur öffentliche Inhaltsseiten dürfen in den Suchindex', async ({ request }) => {
  const robots = async (path: string) =>
    (await (await request.get(path)).text()).match(/<meta name="robots" content="([^"]*)"/)?.[1];
  for (const path of ['/privacy', '/terms']) expect(await robots(path)).toMatch(/^index/);
  for (const path of ['/login', '/imprint', '/cancel', '/withdraw', '/servers', '/account', '/admin'])
    expect(await robots(path), path).toMatch(/^noindex/);
});

test('robots.txt, Sitemap und Bilder sind erreichbar', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /api/');
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(urls).toEqual([`${SITE}/`, `${SITE}/en`, `${SITE}/privacy`, `${SITE}/terms`]);
  for (const file of ['/og-de.png', '/og-en.png', '/apple-icon.png'])
    expect((await request.get(file)).headers()['content-type']).toBe('image/png');
});

test('Sprachumschalter wechselt zwischen / und /en', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /^EN/ }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Discord server');
  await page.getByRole('link', { name: /^DE/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('perfekt organisiert');
});
