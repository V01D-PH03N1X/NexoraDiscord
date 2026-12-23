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

test('Rechtsseiten zeigen die Betreiberangaben ohne Hinweis', async ({ page }) => {
  for (const [path, title] of [
    ['/imprint', 'Impressum'],
    ['/privacy', 'Datenschutzerklärung'],
    ['/terms', 'Allgemeine Geschäftsbedingungen'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page.locator('address')).toContainText('Erika Muster');
    await expect(page.locator('address')).toContainText('12345 Musterstadt');
    await expect(page.locator('main')).toContainText('kontakt@example.com');
    await expect(page.getByText('Hinweis für Betreiber')).toHaveCount(0);
  }
});

test('Rechtsseiten nennen fehlende Betreiberangaben', async ({ page }) => {
  // Zweiter Server ohne LEGAL_OPERATOR_ADDRESS (siehe playwright.config.ts)
  await page.goto('http://localhost:3101/imprint');
  const hint = page.getByText('Hinweis für Betreiber');
  await expect(hint).toContainText('LEGAL_OPERATOR_ADDRESS');
  await expect(hint).not.toContainText('LEGAL_OPERATOR_NAME');
});

test('Impressum ist von Startseite und Anmeldung erreichbar', async ({ page }) => {
  for (const path of ['/', '/login']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: 'Impressum' })).toHaveAttribute('href', '/imprint');
  }
});

test('Kündigung und Widerruf gehen ohne Anmeldung', async ({ page }) => {
  for (const [entry, button, kind] of [
    ['Verträge hier kündigen', 'jetzt kündigen', 'cancel'],
    ['Vertrag widerrufen', 'Widerruf bestätigen', 'withdraw'],
  ] as const) {
    let sent: unknown;
    await page.route('**/api/me', (r) => r.fulfill({ status: 401, json: { error: 'UNAUTHORIZED' } }));
    await page.route(`**/api/contracts/${kind}`, (r) => {
      sent = r.request().postDataJSON();
      return r.fulfill({
        status: 201,
        json: { receivedAt: '2026-12-23T10:00:00Z', receipt: 'Meine Erklärung', mail: true },
      });
    });
    await page.goto('/');
    await page.getByRole('link', { name: entry, exact: true }).click();
    await page.getByLabel('Vertrag', { exact: true }).selectOption('premium-year');
    await page.getByLabel('Discord-Benutzername oder Discord-ID').fill('kunde');
    await page.getByLabel('Dein Name').fill('Kim Kunde');
    await page.getByLabel(/E-Mail für die Bestätigung/).fill('kunde@example.com');
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByText('Meine Erklärung')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Erklärung speichern' }).click();
    expect((await download).suggestedFilename()).toBe(`yukora-${kind}-2026-12-23.txt`);
    expect(sent).toMatchObject({ plan: 'premium-year', discord: 'kunde', email: 'kunde@example.com' });
  }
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
