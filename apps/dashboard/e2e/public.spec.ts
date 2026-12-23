import { expect, test } from '@playwright/test';

test('Startseite zeigt Funktionen, Preise und Login', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('perfekt organisiert');
  await expect(page.locator('#features')).toContainText('Automod');
  await expect(page.locator('#updates')).toContainText('Aus Nexora wird Yukora');
  await expect(page.locator('#pricing')).toContainText('Premium Plus');
  const login = page.getByRole('link', { name: 'Mit Discord anmelden' });
  await expect(login).toHaveAttribute('href', /\/api\/auth\/login\?next=%2Fservers/);
});

test('Login-Seite zeigt Fehlermeldung und übernimmt nur relative Ziele', async ({ page }) => {
  await page.goto('/login?error=blocked&next=//evil.example');
  await expect(page.getByText('Dieses Konto wurde gesperrt')).toBeVisible();
  const href = await page.getByRole('link', { name: 'Mit Discord anmelden' }).getAttribute('href');
  expect(href).not.toContain('evil');
});

test('Datenschutz und Nutzungsbedingungen sind erreichbar', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Datenschutzerklärung' })).toBeVisible();
  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'Nutzungsbedingungen' })).toBeVisible();
});

test('Sicherheits-Header werden gesetzt', async ({ request }) => {
  const res = await request.get('/');
  expect(res.headers()['x-frame-options']).toBe('DENY');
  expect(res.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
});

test('Startseite ist auf Englisch vollständig übersetzt', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'nexora_lang', value: 'en', url: baseURL! }]);
  await page.goto('/');
  await expect(page.locator('#updates')).toContainText('Nexora is now Yukora');
  // Texte aus lib/landing.ts werden dynamisch übersetzt und vom Katalogtest nicht erfasst
  const german = await page.locator('main').evaluate((el) => {
    const words = /\b(und|oder|mit|für|von|der|die|das|nach|neue|neuer)\b|[äöüß]/i;
    return (el as HTMLElement).innerText.split('\n').filter((line) => words.test(line));
  });
  expect(german).toEqual([]);
});
