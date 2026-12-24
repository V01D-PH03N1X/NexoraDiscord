import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';
const VOICE = '300000000000000002';

const ME = {
  id: '100000000000000001',
  username: 'tester',
  globalName: 'Tester',
  avatar: null,
  isPlatformAdmin: false,
  csrfToken: 'x'.repeat(32),
};

/** Mockt die API und merkt sich gespeicherte Konfigurationen. */
async function mock(page: Page, limit: number, status: object = {}) {
  const saved: { module: string; body: { config?: Record<string, unknown> } }[] = [];
  const tier = limit === 0 ? 'FREE' : 'PREMIUM';
  const meta = {
    guild: {
      id: GUILD,
      name: 'Testserver',
      iconUrl: null,
      botPresent: true,
      canManage: true,
      memberCount: 42,
      tier,
      enabledModules: [],
      configuredModules: 0,
    },
    channels: [
      { id: TEXT, name: 'allgemein', type: 0, parentId: null, position: 0 },
      { id: VOICE, name: 'kamera', type: 2, parentId: null, position: 1 },
      { id: '300000000000000003', name: 'buehne', type: 13, parentId: null, position: 2 },
    ],
    roles: [],
    emojis: [],
    entitlements: { tier, limits: { 'autoPurge.channels': limit }, features: {} },
    flags: [],
  };
  const modules = {
    guildId: GUILD,
    enabled: { autoPurge: true, camOnly: true },
    platformDisabled: [],
    configs: {
      autoPurge: {
        rules: [
          { channelId: TEXT, enabled: true, maxAgeSeconds: 86400, authors: 'all', keepPinned: true },
        ].slice(0, limit),
      },
      camOnly: {
        channelIds: [VOICE],
        graceSeconds: 300,
        warn: true,
        dmOnDisconnect: true,
        exemptRoleIds: [],
      },
    },
  };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    if (path === '/me') return route.fulfill({ json: ME });
    if (path === `/guilds/${GUILD}/meta`) return route.fulfill({ json: meta });
    if (path === `/guilds/${GUILD}/modules`) return route.fulfill({ json: modules });
    if (path === `/guilds/${GUILD}/auto-purge/status`) return route.fulfill({ json: status });
    if (path === '/guilds') return route.fulfill({ json: [meta.guild] });
    if (req.method() === 'PUT' && path.startsWith(`/guilds/${GUILD}/modules/`)) {
      saved.push({ module: path.split('/').pop()!, body: req.postDataJSON() });
      return route.fulfill({ json: modules });
    }
    return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
  });
  return saved;
}

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => JSON.stringify(n.target)).join(', ')}`);
  expect(serious).toEqual([]);
}

test('AutoPurge: Premium-Server kann Regeln bearbeiten und sieht Fehler', async ({ page }) => {
  const saved = await mock(page, 10, { [TEXT]: { at: 1, deleted: 0, error: 'permissions' } });
  await page.goto(`/servers/${GUILD}/auto-purge`);
  await expect(page.getByText('Dem Bot fehlen hier Rechte', { exact: false })).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('Welche Nachrichten').selectOption('bots');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({
    module: 'autoPurge',
    body: { config: { rules: [{ channelId: TEXT, authors: 'bots', maxAgeSeconds: 86400 }] } },
  });
});

test('AutoPurge: ohne Premium gesperrt', async ({ page }) => {
  await mock(page, 0);
  await page.goto(`/servers/${GUILD}/auto-purge`);
  await expect(page.getByRole('heading', { name: 'AutoPurge', level: 1 })).toBeVisible();
  await expect(
    page
      .getByRole('main')
      .getByText(/Premium/)
      .first(),
  ).toBeVisible();
  // Darf nicht bedienbar sein: ein echter Klick kommt nicht durch
  const add = page.getByRole('button', { name: 'Kanal hinzufügen' });
  if (await add.count()) await expect(add.click({ timeout: 1500 })).rejects.toThrow();
});

test('CamOnly: Einstellungen lassen sich ändern und speichern', async ({ page }) => {
  const saved = await mock(page, 0);
  await page.goto(`/servers/${GUILD}/cam-only`);
  await expect(page.getByText('kamera').first()).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('switch', { name: 'Vorher erinnern' }).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({
    module: 'camOnly',
    body: { config: { channelIds: [VOICE], graceSeconds: 300, warn: false } },
  });
});

test('Ausgeschaltetes Modul: Hinweis, Befehlsliste und Einschalten', async ({ page }) => {
  await mock(page, 0);
  const enabled: Record<string, boolean> = { fun: false, moderation: true };
  const patched: unknown[] = [];
  await page.route(`**/api/guilds/${GUILD}/modules`, (r) =>
    r.fulfill({
      json: { guildId: GUILD, enabled, platformDisabled: [], configs: { fun: { disabledCommands: [] } } },
    }),
  );
  await page.route(`**/api/guilds/${GUILD}/modules/fun/enabled`, (r) => {
    patched.push(r.request().postDataJSON());
    enabled.fun = true;
    return r.fulfill({ json: { module: 'fun', enabled: true } });
  });
  await page.route(`**/api/guilds/${GUILD}/modules/fun`, (r) => r.fulfill({ json: {} }));
  await page.route(`**/api/guilds/${GUILD}/command-permissions`, (r) =>
    r.fulfill({
      json: ['ban', 'poll'].map((command) => ({
        command,
        enabled: true,
        allowedRoleIds: [],
        deniedRoleIds: [],
        allowedChannelIds: [],
        deniedChannelIds: [],
      })),
    }),
  );
  await page.goto(`/servers/${GUILD}/commands`);
  await expect(page.getByRole('row', { name: /\/ban/ })).not.toContainText('ist aus');
  await expectAccessible(page);
  await page
    .getByRole('row', { name: /\/poll/ })
    .getByRole('link', { name: 'Modul „Fun“ ist aus' })
    .click();
  const main = page.getByRole('main');
  await expect(main.getByText(/Diese Befehle antworten erst.*\/poll/)).toBeVisible();
  await expectAccessible(page);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  // Speichern allein schaltet nichts ein und behauptet das auch nicht
  await main.getByRole('switch').nth(1).click();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Das Modul ist noch ausgeschaltet.', { exact: false })).toBeVisible();
  await main.getByRole('button', { name: 'Jetzt einschalten' }).click();
  await expect(main.getByText('Dieses Modul ist ausgeschaltet')).toHaveCount(0);
  expect(patched).toEqual([{ enabled: true }]);
});
