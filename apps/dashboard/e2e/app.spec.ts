import { expect, test, type Page } from '@playwright/test';

const ME = {
  id: '100000000000000001',
  username: 'tester',
  globalName: 'Test Person',
  avatarUrl: '/icon.svg',
  isPlatformAdmin: false,
  csrfToken: 'csrf-test',
  announcement: null,
};
const GUILD = '200000000000000001';

async function mockApi(
  page: Page,
  overrides: Record<string, (body: unknown) => { status?: number; json: unknown }> = {},
) {
  const calls: { method: string; path: string; headers: Record<string, string>; body: unknown }[] = [];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const body = req.postDataJSON?.() ?? null;
    calls.push({ method: req.method(), path, headers: req.headers(), body });
    const key = `${req.method()} ${path}`;
    if (overrides[key]) {
      const r = overrides[key](body);
      return route.fulfill({ status: r.status ?? 200, json: r.json });
    }
    if (key === 'GET /me') return route.fulfill({ json: ME });
    return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
  });
  return calls;
}

test('Ohne Sitzung leitet die App zum Login um', async ({ page }) => {
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED', message: 'Nicht angemeldet' } }),
  );
  await page.goto('/servers');
  await expect(page).toHaveURL(/\/login\?next=%2Fservers/);
});

test('Serverliste zeigt verwaltbare Server und Einladungslinks', async ({ page }) => {
  await mockApi(page, {
    'GET /guilds': () => ({
      json: [
        {
          id: GUILD,
          name: 'Testserver',
          iconUrl: null,
          botPresent: true,
          canManage: true,
          memberCount: 42,
          tier: 'PREMIUM',
          enabledModules: ['moderation'],
          configuredModules: 1,
        },
        {
          id: '200000000000000002',
          name: 'Ohne Bot',
          iconUrl: null,
          botPresent: false,
          canManage: true,
          memberCount: null,
          tier: 'FREE',
          enabledModules: [],
          configuredModules: 0,
        },
      ],
    }),
  });
  await page.goto('/servers');
  await expect(page.getByText('Testserver')).toBeVisible();
  await expect(page.getByRole('link', { name: /Verwalten/ })).toHaveAttribute('href', `/servers/${GUILD}`);
  await expect(page.getByRole('link', { name: /Einladen/ })).toHaveAttribute(
    'href',
    /guildId=200000000000000002/,
  );
});

test('Admin-Bereich verweigert Nicht-Administratoren', async ({ page }) => {
  await mockApi(page);
  await page.goto('/admin');
  await expect(page.getByText('ausschließlich für Plattform-Administratoren')).toBeVisible();
});

test('Schreibende Requests senden das CSRF-Token', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /billing': () => ({ json: { stripeEnabled: false, plans: [], subscriptions: [], invoices: [] } }),
    'POST /me/sessions/revoke-all': () => ({ json: { ok: true } }),
  });
  await page.goto('/account');
  await page.getByRole('tab', { name: 'Sicherheit & Datenschutz' }).click();
  await page.getByRole('button', { name: 'Überall abmelden' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === '/me/sessions/revoke-all')?.headers['x-csrf-token'])
    .toBe('csrf-test');
});

test('Kauf ist erst nach Zustimmung zum sofortigen Beginn möglich', async ({ page }) => {
  const calls = await mockApi(page, {
    'GET /billing': () => ({
      json: {
        stripeEnabled: true,
        plans: [{ tier: 'PREMIUM', name: 'Premium', monthlyEur: 4.99, yearlyEur: 49.99, guildSlots: 1 }],
        subscriptions: [],
        invoices: [],
      },
    }),
    'POST /billing/checkout': () => ({ json: { url: '/terms' } }),
  });
  await page.goto('/account');
  await page.getByRole('button', { name: 'Abonnieren' }).click();
  const pay = page.getByRole('button', { name: 'Weiter zur Zahlung' });
  await expect(page.getByRole('dialog')).toContainText('4,99');
  await expect(pay).toBeDisabled();
  await page.screenshot({});
  await page.getByRole('checkbox', { name: /Ich verlange ausdrücklich/ }).check();
  await pay.click();
  await page.waitForURL('**/terms');
  expect(calls.find((c) => c.path === '/billing/checkout')).toBeTruthy();
});
