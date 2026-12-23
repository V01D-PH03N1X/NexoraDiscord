import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Barrierefreiheit: automatische Prüfung (axe-core, WCAG 2.1 A/AA) der öffentlichen Seiten und
 * einer Modulseite mit offenem Dialog, plus Tastatur-Bedienung von Dialogen.
 * Automatische Prüfungen finden nur einen Teil der Probleme – sie ersetzen keinen manuellen Test.
 */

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

const META = {
  guild: {
    id: GUILD,
    name: 'Testserver',
    iconUrl: null,
    botPresent: true,
    canManage: true,
    memberCount: 42,
    tier: 'FREE',
    enabledModules: ['birthdays'],
    configuredModules: 1,
  },
  channels: [{ id: '300000000000000001', name: 'allgemein', type: 0, parentId: null, position: 0 }],
  roles: [
    {
      id: '400000000000000001',
      name: 'Geburtstagskind',
      color: 0,
      position: 1,
      managed: false,
      assignable: true,
    },
  ],
  emojis: [],
  entitlements: { tier: 'FREE', limits: {}, features: {} },
  flags: [],
};
const MODULES = {
  guildId: GUILD,
  enabled: { birthdays: true },
  platformDisabled: [],
  configs: {
    birthdays: {
      channelId: null,
      message: { content: 'Alles Gute, {user(mention)}!' },
      roleId: null,
      announceHour: 9,
      useMemberTimezone: true,
      allowYear: true,
      pingMember: true,
      allowedRoleIds: [],
      listEnabled: false,
    },
  },
};

async function mockGuild(page: Page) {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    if (path === '/me') return route.fulfill({ json: ME });
    if (path === `/guilds/${GUILD}/meta`) return route.fulfill({ json: META });
    if (path === `/guilds/${GUILD}/modules`) return route.fulfill({ json: MODULES });
    if (path === `/guilds/${GUILD}/birthdays`) return route.fulfill({ json: [] });
    if (path === '/guilds') return route.fulfill({ json: [META.guild] });
    return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
  });
}

const axe = (page: Page) => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
type Violation = {
  id: string;
  impact?: string | null;
  nodes: { target: unknown; failureSummary?: string }[];
};
const describeViolations = (v: Violation[]) =>
  v
    .map(
      (x) =>
        `${x.id} (${x.impact}):\n${x.nodes.map((n) => `  ${JSON.stringify(n.target)} – ${n.failureSummary?.replace(/\s+/g, ' ') ?? ''}`).join('\n')}`,
    )
    .join('\n');

for (const path of [
  '/',
  '/login',
  '/privacy',
  '/terms',
  '/imprint',
  '/cancel',
  '/withdraw',
  '/withdraw/confirm',
]) {
  test(`axe: ${path} ohne schwerwiegende Verstöße`, async ({ page }) => {
    await page.route('**/api/**', (route) =>
      route.fulfill({ status: 401, json: { error: 'UNAUTHORIZED', message: 'Nicht angemeldet' } }),
    );
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const { violations } = await axe(page).analyze();
    const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, describeViolations(serious)).toEqual([]);
  });
}

test('axe: Modulseite mit offenem Dialog', async ({ page }) => {
  await mockGuild(page);
  await page.goto(`/servers/${GUILD}/birthdays`);
  await page.getByRole('button', { name: 'Eintragen' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const { violations } = await axe(page).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious, describeViolations(serious)).toEqual([]);
});

test('Dialog: Tippen in späteren Feldern springt nicht ins erste Feld zurück', async ({ page }) => {
  await mockGuild(page);
  await page.goto(`/servers/${GUILD}/birthdays`);
  const opener = page.getByRole('button', { name: 'Eintragen' });
  await opener.click();
  const dialog = page.getByRole('dialog', { name: 'Geburtstag eintragen' });
  await expect(dialog).toBeFocused();

  const id = dialog.getByLabel('Benutzer-ID');
  const day = dialog.getByLabel('Tag (1–31)');
  const year = dialog.getByLabel('Jahr (optional)');
  await id.click();
  await page.keyboard.type('123456789012345678');
  await day.click();
  await page.keyboard.type('15');
  await year.click();
  await page.keyboard.type('1990');

  await expect(year).toBeFocused();
  await expect(id).toHaveValue('123456789012345678');
  await expect(day).toHaveValue('15');
  await expect(year).toHaveValue('1990');

  // Escape schließt, der Fokus kehrt zum auslösenden Button zurück
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('Dialog: Tab bleibt im Dialog (Fokusfalle)', async ({ page }) => {
  await mockGuild(page);
  await page.goto(`/servers/${GUILD}/birthdays`);
  await page.getByRole('button', { name: 'Eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Geburtstag eintragen' });
  await expect(dialog).toBeFocused();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const inside = await dialog.evaluate((el) => el.contains(document.activeElement));
    expect(inside).toBe(true);
  }
});

test('Geburtstagsliste: Schalter warnt ohne Kanal', async ({ page }) => {
  await mockGuild(page);
  await page.goto(`/servers/${GUILD}/birthdays`);
  await page.getByRole('switch', { name: 'Aktuelle Liste im Kanal anzeigen' }).click();
  await expect(page.getByText('Kanal fehlt')).toBeVisible();
  await expect(page.getByText('Ungespeicherte Änderungen')).toBeVisible();
});
