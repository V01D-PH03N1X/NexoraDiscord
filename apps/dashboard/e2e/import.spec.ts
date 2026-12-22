import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';
const ROLE = '600000000000000001';
const MSG = '700000000000000001';

async function mock(page: Page) {
  const saved: { method: string; path: string; body: Record<string, unknown> }[] = [];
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
    channels: [{ id: TEXT, name: 'allgemein', type: 0, parentId: null, position: 0 }],
    roles: [{ id: ROLE, name: 'Gamer', color: 0, position: 1, managed: false, assignable: true }],
    emojis: [],
    entitlements: { tier: 'FREE', limits: {}, features: {} },
    flags: [],
  };
  const modules = {
    guildId: GUILD,
    enabled: {},
    platformDisabled: [],
    configs: { logging: { routes: [{ channelId: TEXT, events: ['guildUpdate'] }], ignoreBots: true } },
  };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
    const g = `/guilds/${GUILD}`;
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
    if (path === `${g}/meta`) return route.fulfill({ json: meta });
    if (path === '/guilds') return route.fulfill({ json: [guild] });
    if (req.method() === 'GET' && path === `${g}/modules`) return route.fulfill({ json: modules });
    if (path === `${g}/import/reaction-messages`)
      return route.fulfill({
        json: {
          missing: ['700000000000000009'],
          messages: [
            {
              channelId: TEXT,
              messageId: MSG,
              text: 'Wähle deine Rolle',
              fromBot: true,
              linked: false,
              fromOverview: true,
              reactions: [{ emoji: '🎮', count: 3, suggestedRoleId: ROLE }],
            },
          ],
        },
      });
    if (path === `${g}/import/leaderboard`)
      return route.fulfill({ json: [{ userId: '123456789012345678', xp: 1234 }] });
    if (req.method() !== 'GET') {
      saved.push({ method: req.method(), path: path.slice(g.length), body: req.postDataJSON() });
      return route.fulfill({ json: { id: 'x', imported: 1, kept: 0 } });
    }
    return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
  });
  await page.goto(`/servers/${GUILD}/import`);
  await expect(page.getByRole('heading', { name: 'Umzug von Carl-bot', level: 1 })).toBeVisible();
  return saved;
}

test('Import: Reaction Role und Tags übernehmen', async ({ page }) => {
  const saved = await mock(page);
  await page.getByLabel('Nachrichtenlink').fill(`https://discord.com/channels/${GUILD}/${TEXT}/${MSG}`);
  await page.getByRole('button', { name: 'Nachricht laden' }).click();
  await expect(page.getByText('700000000000000009')).toBeVisible();
  await page.getByRole('button', { name: 'Nachricht übernehmen' }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({
    path: '/reaction-roles/adopt',
    body: { messageId: MSG, type: 'reaction', options: [{ emoji: '🎮', roleId: ROLE }] },
  });

  await page.getByLabel('Name des Tags').fill('Hallo');
  await page.getByLabel('Quelltext').fill('\\*\\*Hi\\*\\* {mention}');
  await page.getByRole('button', { name: 'Tag übernehmen' }).click();
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1]!.body).toMatchObject({
    name: 'hallo',
    kind: 'tag',
    enabled: true,
    responses: ['**Hi** {user(mention)}'],
  });

  // Nicht übertragbares wird gemeldet und bleibt ausgeschaltet
  await page.getByLabel('Name des Tags').fill('rolle');
  await page.getByLabel('Quelltext').fill('{cmd:role add {user(id)} Staff}');
  await expect(page.getByText('Bitte von Hand prüfen')).toBeVisible();
  await page.getByRole('button', { name: 'Tag übernehmen' }).click();
  await expect.poll(() => saved.length).toBe(3);
  expect(saved[2]!.body).toMatchObject({ name: 'rolle', enabled: false });
});

test('Import: Logging ergänzt, Level und Barrierefreiheit', async ({ page }) => {
  const saved = await mock(page);
  await page.getByLabel('Code aus /log export').fill('3');
  await page.getByLabel('Nachrichten', { exact: true }).click();
  await page.getByRole('option', { name: 'allgemein' }).click();
  // Auswahl lässt sich per Tastatur leeren und neu setzen
  await page.getByRole('button', { name: 'Auswahl entfernen' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Logging übernehmen' })).toBeDisabled();
  await page.getByLabel('Nachrichten', { exact: true }).click();
  await page.getByRole('option', { name: 'allgemein' }).click();
  await page.getByLabel('Rangliste', { exact: true }).fill('kaputt');
  await page.getByLabel('Link zur Rangliste').fill('https://discord.com/channels/1/2/3');
  // Zweimal einlesen darf nichts verdoppeln
  await page.getByRole('button', { name: 'Seite einlesen' }).click();
  await expect(page.getByText('1 neue Zeilen eingelesen')).toBeVisible();
  await page.getByRole('button', { name: 'Seite einlesen' }).click();
  await expect(page.getByText('0 neue Zeilen eingelesen')).toBeVisible();
  await expect(page.getByText('1 von 2 Zeilen bereit')).toBeVisible();

  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`),
  ).toEqual([]);

  await page.getByRole('button', { name: 'Logging übernehmen' }).click();
  await expect.poll(() => saved.length).toBe(1);
  expect(saved[0]).toMatchObject({
    path: '/modules/logging',
    body: {
      config: { routes: [{ channelId: TEXT, events: ['guildUpdate', 'messageDelete', 'messageEdit'] }] },
    },
  });
  await page.getByRole('button', { name: 'Level übernehmen' }).click();
  await expect.poll(() => saved.length).toBe(2);
  expect(saved[1]!.body).toEqual({
    entries: [{ userId: '123456789012345678', xp: 1234 }],
    adoptCurve: true,
    overwrite: false,
  });
});
