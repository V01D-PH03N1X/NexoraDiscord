import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { defaultModuleConfig } from '@nexora/shared';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';

async function mock(page: Page, tier: 'FREE' | 'PREMIUM' = 'FREE') {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const guild = {
    id: GUILD,
    name: 'Testserver',
    iconUrl: null,
    botPresent: true,
    canManage: true,
    memberCount: 42,
    tier,
    enabledModules: [],
    configuredModules: 0,
  };
  const meta = {
    guild,
    channels: [
      { id: TEXT, name: 'chat', type: 0, parentId: null, position: 0 },
      { id: '300000000000000003', name: 'Statistik', type: 4, parentId: null, position: 1 },
    ],
    roles: [
      { id: '400000000000000001', name: 'Gamer', color: 0, position: 1, managed: false, assignable: true },
    ],
    emojis: [],
    entitlements: {
      tier,
      limits: { 'statChannels.count': 2, 'giveaways.active': 2, 'quiz.questions': 25, 'backups.count': 3 },
      features: { 'backups.auto': tier === 'PREMIUM' },
    },
    flags: [],
  };
  const keys = ['giveaways', 'counting', 'quiz', 'statChannels', 'backups'] as const;
  const modules = {
    guildId: GUILD,
    enabled: Object.fromEntries(keys.map((k) => [k, true])),
    platformDisabled: [],
    configs: Object.fromEntries(keys.map((k) => [k, defaultModuleConfig(k)])) as Record<string, object>,
  };
  const giveaway = {
    id: 'g1',
    channelId: TEXT,
    messageId: '700000000000000001',
    prize: 'Ein Spiel',
    winnerCount: 1,
    status: 'RUNNING',
    winnerIds: [] as string[],
    endsAt: '2027-01-01T10:00:00Z',
    endedAt: null as string | null,
    entries: 17,
  };
  const ended = { status: 'ENDED', winnerIds: ['100000000000000005'], endedAt: '2026-12-20T10:00:00Z' };
  const backup = {
    id: 'b1',
    name: 'Vor dem Umbau',
    createdBy: '100000000000000005',
    automatic: false,
    roleCount: 12,
    channelCount: 30,
    restore: null as object | null,
    createdAt: '2026-12-20T10:00:00Z',
  };
  const gets: Record<string, () => unknown> = {
    '/meta': () => meta,
    '/modules': () => modules,
    '/giveaways': () => [giveaway, { ...giveaway, ...ended, id: 'g2', prize: 'Tasse' }],
    '/counting': () => ({ current: 41, record: 1280, channelId: TEXT }),
    '/quiz/scores': () => [{ userId: '100000000000000005', points: 9, correct: 6 }],
    '/backups': () => [backup],
    '/backups/b1/preview': () => ({ roles: ['Team'], channels: ['regeln', 'chat'], reducedRoles: ['Team'] }),
  };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace(/^\/api/, '');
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
      if (gets[sub]) return route.fulfill({ json: gets[sub]() });
      if (/^\/members\/\d+$/.test(sub))
        return route.fulfill({ json: { id: sub.slice(9), username: 'kim', displayName: 'Kim' } });
      return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
    }
    calls.push({ method: req.method(), path: sub, body: req.postDataJSON() });
    if (sub === '/giveaways/g1/end') Object.assign(giveaway, ended);
    if (sub === '/backups/b1/restore')
      backup.restore = {
        state: 'done',
        done: 3,
        total: 3,
        startedAt: '',
        roles: 1,
        channels: 2,
        notes: ['Neue Rollen stehen ganz unten.'],
      };
    const module = /^\/modules\/(\w+)$/.exec(sub)?.[1];
    if (module) {
      modules.configs[module] = (req.postDataJSON() as { config: object }).config;
      return route.fulfill({ json: modules });
    }
    return route.fulfill({
      status: req.method() === 'DELETE' ? 204 : 201,
      ...(req.method() !== 'DELETE' && { json: {} }),
    });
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

/** Beide Farbschemata prüfen, Bildschirmfoto ablegen, schmale Ansicht ohne Querscrollen. */
async function inspect(page: Page, name: string) {
  await expectAccessible(page);
  await page.screenshot({ path: `test-results/${name}.png`, fullPage: true });
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await expectAccessible(page);
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), name).toBe(
    true,
  );
  await page.setViewportSize(size);
}

test('Gewinnspiele: starten und auslosen', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/giveaways`);
  await expect(page.getByText('Teilnahmen: 17').first()).toBeVisible();
  await expect(page.getByText('Kim')).toBeVisible();
  await inspect(page, 'gewinnspiele');

  await page.getByRole('button', { name: 'Neues Gewinnspiel' }).click();
  const dialog = page.getByRole('dialog');
  const start = dialog.getByRole('button', { name: 'Starten' });
  await expect(start).toBeDisabled();
  await dialog.getByLabel('Was gibt es zu gewinnen?').fill('Nitro');
  await dialog.getByLabel('Kanal', { exact: true }).click();
  await page.getByRole('option', { name: 'chat' }).click();
  await expectAccessible(page);
  await start.click();
  await expect(dialog).toBeHidden();
  expect(calls[0]).toMatchObject({
    path: '/giveaways',
    body: { channelId: TEXT, prize: 'Nitro', winnerCount: 1, durationSeconds: 86400, minLevel: 0 },
  });

  await page.getByRole('button', { name: 'Ein Spiel jetzt auslosen' }).click();
  await page.getByRole('button', { name: 'Auslosen', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ein Spiel: neu auslosen' })).toBeVisible();
});

test('Zählkanal und Quiz: Stand sehen, eigene Frage anlegen', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/counting`);
  await expect(page.getByText('1280')).toBeVisible();
  await inspect(page, 'zaehlkanal');

  await page.goto(`/servers/${GUILD}/quiz`);
  await expect(page.getByText('9 Punkte · 6 richtig')).toBeVisible();
  await page.getByRole('button', { name: 'Frage hinzufügen' }).click();
  await page.getByLabel('Fragetext').fill('Wie viele Beine hat eine Spinne?');
  await page.getByLabel('Antwort 1 von Frage 1', { exact: true }).fill('Sechs');
  await page.getByLabel('Antwort 2 von Frage 1', { exact: true }).fill('Acht');
  await page.getByLabel('Antwort 2 von Frage 1 ist richtig').check();
  await page.getByRole('button', { name: 'Antwort hinzufügen' }).click();
  await page.getByRole('button', { name: 'Antwort 1 von Frage 1 entfernen' }).click();
  await page.getByLabel('Antwort 2 von Frage 1', { exact: true }).fill('Zehn');
  await inspect(page, 'quiz');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]!.body).toMatchObject({
    config: {
      questions: [{ question: 'Wie viele Beine hat eine Spinne?', answers: ['Acht', 'Zehn'], correct: 0 }],
    },
  });
});

test('Statistik-Kanäle: Zähler mit Vorschau bis zum Limit', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/stat-channels`);
  const add = page.getByRole('button', { name: 'Zähler hinzufügen' });
  await add.click();
  await expect(page.getByText('👥 Mitglieder: 1.234')).toBeVisible();
  await page.getByLabel('Was wird gezählt?').selectOption('boosts');
  await expect(page.getByLabel('Kanalname')).toHaveValue('💎 Boosts: {count}');
  await add.click();
  await expect(add).toBeDisabled();
  await inspect(page, 'statistik');
  await page.getByRole('button', { name: 'Zähler 2 entfernen' }).click();
  await expect(page.getByRole('button', { name: 'Jetzt aktualisieren' })).toBeDisabled();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]!.body).toMatchObject({ config: { counters: [{ type: 'boosts' }] } });
  await page.getByRole('button', { name: 'Jetzt aktualisieren' }).click();
  await expect.poll(() => calls[1]?.path).toBe('/stat-channels/sync');
});

test('Server-Backup: Vorschau zeigen, dann wiederherstellen', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/backups`);
  await expect(page.getByText('Ab Premium verfügbar.')).toBeVisible();
  await expect(page.getByLabel('Wie oft?')).toBeDisabled();
  await page.getByRole('button', { name: 'Vor dem Umbau wiederherstellen' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('regeln, chat')).toBeVisible();
  await expect(dialog.getByText('Einige Rechte musst du selbst vergeben')).toBeVisible();
  await expectAccessible(page);
  await page.screenshot({ path: 'test-results/backup-dialog.png' });
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Wiederherstellen' }).click();
  await expect(page.getByText('Wiederhergestellt – Rollen: 1, Kanäle: 2')).toBeVisible();
  expect(calls).toEqual([{ method: 'POST', path: '/backups/b1/restore', body: { settings: true } }]);
  await expect(dialog).toBeHidden();
  await inspect(page, 'backups');
});

test('Server-Backup: Automatik mit Premium', async ({ page }) => {
  const calls = await mock(page, 'PREMIUM');
  await page.goto(`/servers/${GUILD}/backups`);
  await page.getByLabel('Wie oft?').selectOption('weekly');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => calls[0]?.body).toMatchObject({ config: { interval: 'weekly' } });
});
