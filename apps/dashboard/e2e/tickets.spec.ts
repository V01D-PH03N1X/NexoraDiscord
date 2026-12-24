import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { defaultModuleConfig } from '@nexora/shared';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';
const TEAM = '300000000000000002';
const CATEGORY = '300000000000000003';

async function mock(page: Page) {
  const calls: { path: string; body: unknown }[] = [];
  const guild = {
    id: GUILD,
    name: 'Testserver',
    iconUrl: null,
    botPresent: true,
    canManage: true,
    memberCount: 42,
    tier: 'FREE',
    enabledModules: [],
    configuredModules: 0,
  };
  const meta = {
    guild,
    channels: [
      { id: TEXT, name: 'support', type: 0, parentId: null, position: 0 },
      { id: TEAM, name: 'protokolle', type: 0, parentId: null, position: 1 },
      { id: CATEGORY, name: 'Hilfe', type: 4, parentId: null, position: 2 },
    ],
    roles: [
      { id: '400000000000000001', name: 'Team', color: 0, position: 1, managed: false, assignable: true },
    ],
    emojis: [],
    entitlements: {
      tier: 'FREE',
      limits: { 'tickets.categories': 3, 'tickets.transcriptMessages': 500 },
      features: {},
    },
    flags: [],
  };
  const category = { emoji: '', description: '', parentId: null, roleIds: [], question: '' };
  const modules = {
    guildId: GUILD,
    enabled: { tickets: true },
    platformDisabled: [],
    configs: {
      tickets: {
        ...defaultModuleConfig('tickets'),
        panelChannelId: TEXT,
        logChannelId: TEAM,
        categories: [
          { ...category, id: 'help', name: 'Allgemeine Frage', emoji: '💬' },
          { ...category, id: 'report', name: 'Beschwerde', emoji: '🚩', question: 'Worum geht es?' },
        ],
      } as object,
    },
  };
  const tickets = [
    {
      id: 't2',
      number: 2,
      openerId: '100000000000000005',
      categoryName: 'Beschwerde',
      answer: 'Jemand spammt im Chat',
      status: 'OPEN',
      claimedById: '100000000000000006',
      closedById: null,
      closeReason: null,
      createdAt: '2026-12-24T10:00:00Z',
      closedAt: null,
      channelId: '600000000000000002',
    },
  ];
  const closed = [
    {
      ...tickets[0],
      id: 't1',
      number: 1,
      status: 'CLOSED',
      openerId: '0',
      answer: null,
      closeReason: 'Erledigt',
    },
  ];
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, '');
    const sub = path.replace(`/guilds/${GUILD}`, '');
    if (path === '/me')
      return route.fulfill({
        json: {
          id: '100000000000000001',
          username: 'tester',
          globalName: 'Tester',
          avatar: null,
          isPlatformAdmin: false,
          csrfToken: 'x'.repeat(32),
        },
      });
    if (path === '/guilds') return route.fulfill({ json: [guild] });
    if (req.method() === 'GET') {
      if (sub === '/meta') return route.fulfill({ json: meta });
      if (sub === '/modules') return route.fulfill({ json: modules });
      if (sub === '/tickets')
        return route.fulfill({ json: url.searchParams.get('status') === 'CLOSED' ? closed : tickets });
      const user = /^\/members\/(\d+)$/.exec(sub);
      if (user)
        return route.fulfill({
          json: { id: user[1], username: 'kim', displayName: user[1]!.endsWith('5') ? 'Kim' : 'Alex' },
        });
      return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
    }
    calls.push({ path: sub, body: req.postDataJSON() });
    if (sub === '/tickets/panel')
      return route.fulfill({
        status: 400,
        json: { error: 'BOT', message: 'Mir fehlen im Ticket-Kanal Rechte' },
      });
    if (sub.endsWith('/close')) {
      tickets.length = 0;
      return route.fulfill({ status: 204 });
    }
    modules.configs.tickets = (req.postDataJSON() as { config: object }).config;
    return route.fulfill({ json: modules });
  });
  return calls;
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => JSON.stringify(n.target)).join(', ')}`),
  ).toEqual([]);
}

test('Tickets: Einstellungen ändern, Limit beachten, Fehler von Discord sehen', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/tickets`);
  await expect(page.getByRole('heading', { name: 'Tickets', level: 1 })).toBeVisible();
  await expect(page.getByText('Kim')).toBeVisible();
  await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/tickets-seite.png', fullPage: true });

  const send = page.getByRole('button', { name: 'Neu senden' });
  await send.click();
  await expect(page.getByText('Mir fehlen im Ticket-Kanal Rechte')).toBeVisible();

  await page.getByRole('button', { name: 'Ticket-Art hinzufügen' }).click();
  await expect(page.getByRole('button', { name: 'Ticket-Art hinzufügen' })).toBeDisabled();
  await expect(page.getByText('Dein Tarif erlaubt 3 Ticket-Arten.')).toBeVisible();
  // Erst speichern, dann senden
  await expect(send).toBeDisabled();
  await page.getByLabel('Name', { exact: true }).nth(2).fill('Bewerbung');
  await page.getByRole('button', { name: 'Ticket-Art 1 entfernen' }).click();
  await page.getByLabel('Darstellung').selectOption('menu');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1]).toMatchObject({
    path: '/modules/tickets',
    body: {
      config: { panelStyle: 'menu', categories: [{ id: 'report' }, { name: 'Bewerbung', parentId: null }] },
    },
  });
});

test('Tickets: Liste zeigt offene und geschlossene, Schließen mit Grund', async ({ page }) => {
  const calls = await mock(page);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto(`/servers/${GUILD}/tickets`);
  await page.getByRole('button', { name: 'Ticket #2 schließen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Grund (optional)').fill('Geklärt');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Schließen', exact: true }).last().click();
  await expect(page.getByText('Keine offenen Tickets')).toBeVisible();
  expect(calls).toEqual([{ path: '/tickets/t2/close', body: { reason: 'Geklärt' } }]);
  await page.getByLabel('Status filtern').selectOption('CLOSED');
  await expect(page.getByText('Grund: Erledigt')).toBeVisible();
  await expect(page.getByText('Gelöschtes Konto')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
