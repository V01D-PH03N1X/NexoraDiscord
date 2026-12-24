import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { CARD_SIZE, defaultModuleConfig, jpegSize } from '@nexora/shared';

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
      limits: {
        'statChannels.count': 2,
        'giveaways.active': 2,
        'quiz.questions': 25,
        'backups.count': 3,
        'lfg.active': 5,
        'qotd.questions': 30,
      },
      features: { 'backups.auto': tier === 'PREMIUM', 'cards.image': tier === 'PREMIUM' },
    },
    flags: [],
  };
  const keys = [
    'giveaways',
    'counting',
    'quiz',
    'statChannels',
    'backups',
    'general',
    'levels',
    'welcome',
    'lfg',
    'qotd',
  ] as const;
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
  const insights = {
    days: 7,
    maxDays: tier === 'PREMIUM' ? 90 : 7,
    timezone: 'Europe/Berlin',
    daily: [310, 420, 280, 510, 640, 720, 390].map((messages, i) => ({
      day: `2026-12-${14 + i}`,
      messages,
      voiceMinutes: messages * 2,
      joins: (i % 3) + 2,
      leaves: i % 2,
      memberCount: i ? 400 + i * 3 : null,
    })),
    channels: [
      { channelId: TEXT, messages: 2100, voiceMinutes: 0 },
      { channelId: '', messages: 400, voiceMinutes: 1890 },
    ],
    hours: Array.from({ length: 7 }, (_, d) =>
      Array.from({ length: 24 }, (_, h) => (h < 8 ? 0 : Math.round(40 * Math.sin((h - 8) / 5) ** 2 + d * 3))),
    ),
  };
  const gets: Record<string, () => unknown> = {
    '/meta': () => meta,
    '/modules': () => modules,
    '/giveaways': () => [giveaway, { ...giveaway, ...ended, id: 'g2', prize: 'Tasse' }],
    '/counting': () => ({ current: 41, record: 1280, channelId: TEXT }),
    '/levels/leaderboard': () => ({ items: [], total: 0, pageSize: 25 }),
    '/lfg': () => [
      {
        id: 'l1',
        channelId: TEXT,
        messageId: '700000000000000002',
        game: 'Minecraft',
        slots: 4,
        playerIds: ['1', '2'],
        expiresAt: '2027-01-01T10:00:00Z',
      },
    ],
    '/qotd': () => ({ lastQuestion: 'Berge oder Meer?', lastPostedAt: '2026-12-20T11:00:00Z' }),
    '/insights': () => insights,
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
  // Diagramme passen ihre Breite erst im nächsten Bild an
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), {
      message: name,
    })
    .toBe(true);
  await page.screenshot({ path: `test-results/${name}-mobil.png`, fullPage: true });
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

/** 1×1 Pixel großes PNG; das Dashboard schneidet es auf die Kartengröße zu. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

test('Server-Statistiken: Diagramme, Tarifgrenze und Tabelle', async ({ page }) => {
  await mock(page);
  await page.goto(`/servers/${GUILD}/insights`);
  await expect(page.getByRole('heading', { name: 'Server-Statistiken' })).toBeVisible();
  await expect(page.getByText('Gelöschte Kanäle').first()).toBeVisible();
  await expect(page.getByRole('button', { name: '30 Tage' })).toBeDisabled();
  await expect(page.locator('.recharts-surface').first()).toBeVisible();
  await page.waitForTimeout(1600); // Einblenden der Diagramme
  await page.getByText('Alle Zahlen als Tabelle').click();
  await expect(page.getByRole('cell', { name: '310' })).toBeVisible();
  await inspect(page, 'insights');
});

test('Mitspielersuche: offene Suchen beenden und einstellen', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/lfg`);
  await page.getByRole('button', { name: 'Minecraft beenden' }).click();
  await expect.poll(() => calls.map((c) => c.path)).toContain('/lfg/l1/close');
  const games = page.getByLabel('Spiele als Vorschläge');
  await games.fill('Minecraft\n\n  Valorant ');
  await expect(games).toHaveValue('Minecraft\n\n  Valorant ');
  await inspect(page, 'lfg');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === '/modules/lfg')?.body)
    .toMatchObject({ config: { games: ['Minecraft', 'Valorant'] } });
});

test('Frage des Tages: eigene Fragen speichern und sofort stellen', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/qotd`);
  await expect(page.getByText('Berge oder Meer?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jetzt eine Frage stellen' })).toBeDisabled();
  await page.getByLabel('Kanal', { exact: true }).click();
  await page.getByRole('option', { name: /chat/ }).click();
  await page.getByLabel('Eigene Fragen').fill('Was isst du heute?');
  await inspect(page, 'qotd');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === '/modules/qotd')?.body)
    .toMatchObject({ config: { channelId: TEXT, questions: ['Was isst du heute?'] } });
  await page.getByRole('button', { name: 'Jetzt eine Frage stellen' }).click();
  await expect.poll(() => calls.map((c) => c.path)).toContain('/qotd/post');
});

test('Rangkarte: Vorlagen für alle, eigenes Bild nur mit Premium', async ({ page }) => {
  const calls = await mock(page);
  await page.goto(`/servers/${GUILD}/levels`);
  await expect(page.getByRole('img', { name: 'Vorschau der Rangkarte' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Eigenes Bild (Premium)' })).toBeDisabled();
  await page.getByText('Abendrot').click();
  await inspect(page, 'rank-card');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect
    .poll(() => calls.find((c) => c.path === '/modules/levels')?.body)
    .toMatchObject({ config: { card: { background: 'sunset', accent: null } } });
});

test('Willkommenskarte: eigenes Bild wird zugeschnitten hochgeladen', async ({ page }) => {
  const calls = await mock(page, 'PREMIUM');
  await page.goto(`/servers/${GUILD}/welcome`);
  await page.getByRole('button', { name: 'Begrüßung' }).click();
  await page.getByRole('switch', { name: 'Willkommenskarte anhängen' }).click();
  await page.getByText('Eigenes Bild (Premium)').click();
  await page
    .locator('input[type=file][accept*=jpeg]')
    .setInputFiles({ name: 'bild.png', mimeType: 'image/png', buffer: PNG });
  await expect.poll(() => calls.find((c) => c.method === 'PUT')?.path).toBe('/cards/welcome/image');
  const { image } = calls.find((c) => c.method === 'PUT')!.body as { image: string };
  expect(jpegSize(Buffer.from(image.split(',')[1]!, 'base64'))).toEqual(CARD_SIZE.welcome);
  await inspect(page, 'welcome-card');
});
