import AxeBuilder from '@axe-core/playwright';
import { defaultModuleConfig, MODULE_CONFIG_SCHEMAS, MODULES, type ConfigurableModule } from '@nexora/shared';
import { expect, test, type Page } from '@playwright/test';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';
const TEAM = '300000000000000004';
const VOICE = '300000000000000002';
const NEW_ROLE = '400000000000000009';
const ROLE = '400000000000000001';

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

interface Options {
  enabled?: Record<string, boolean>;
  configs?: Record<string, unknown>;
  collections?: Record<string, unknown[]>;
  /** Diese Anfragen („PATCH /modules/…“) schlagen beim ersten Mal fehl. */
  failOnce?: string[];
  limits?: Record<string, number>;
  /** Nach der ersten Änderung schlägt jede Anfrage fehl (API nicht erreichbar). */
  goesDown?: boolean;
}

/** API-Attrappe mit Gedächtnis: Gespeichertes kommt beim nächsten Laden zurück. */
async function mock(page: Page, o: Options = {}) {
  const calls: Call[] = [];
  const fail = new Set(o.failOnce);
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
      { id: TEXT, name: 'chat', type: 0, parentId: null, position: 0 },
      { id: TEAM, name: 'team', type: 0, parentId: null, position: 1 },
      { id: VOICE, name: 'lobby', type: 2, parentId: null, position: 2 },
    ],
    roles: [
      { id: '400000000000000002', name: 'Admin', color: 0, position: 9, managed: false, assignable: false },
      { id: ROLE, name: 'Gamer', color: 0, position: 1, managed: false, assignable: true },
    ],
    emojis: [{ id: '500000000000000001', name: 'fuchs', animated: true }],
    entitlements: {
      tier: 'FREE',
      limits: {
        'autoPurge.channels': 0,
        'automod.rules': 10,
        'reactionRoles.messages': 10,
        'reactionRoles.rolesPerMessage': 10,
        'customCommands.count': 25,
        'triggers.count': 10,
        'sticky.count': 3,
        'feeds.count': 3,
        'scheduled.count': 5,
        'levels.roleRewards': 5,
        'logging.channels': 3,
        'tickets.categories': 3,
        'tickets.transcriptMessages': 500,
        'statChannels.count': 2,
        'giveaways.active': 2,
        'quiz.questions': 25,
        'backups.count': 1,
        ...o.limits,
      },
      features: {},
    },
    flags: [],
  };
  const modules = {
    guildId: GUILD,
    enabled: { ...Object.fromEntries(MODULES.map((m) => [m.key, m.defaultEnabled])), ...o.enabled },
    platformDisabled: [],
    configs: {
      ...Object.fromEntries(
        Object.keys(MODULE_CONFIG_SCHEMAS).map((k) => [k, defaultModuleConfig(k as ConfigurableModule)]),
      ),
      ...o.configs,
    } as Record<string, unknown>,
  };
  const collections: Record<string, unknown[]> = { ...o.collections };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api/, '');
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
    const sub = path.replace(`/guilds/${GUILD}`, '');
    if (o.goesDown && (calls.length || req.method() !== 'GET')) {
      if (req.method() !== 'GET') calls.push({ method: req.method(), path: sub, body: {} });
      return route.fulfill({ status: 500, json: { error: 'INTERNAL', message: 'API nicht erreichbar' } });
    }
    if (req.method() === 'GET') {
      if (sub === '/meta') {
        if (url.searchParams.get('fresh') === 'true') {
          meta.channels.push({
            id: '300000000000000009',
            name: 'brandneu',
            type: 0,
            parentId: null,
            position: 9,
          });
          meta.roles.push({
            id: NEW_ROLE,
            name: 'Künstler',
            color: 0,
            position: 2,
            managed: false,
            assignable: true,
          });
        }
        return route.fulfill({ json: meta });
      }
      if (sub === '/modules') return route.fulfill({ json: modules });
      if (sub === '/overview')
        return route.fulfill({
          json: {
            botOnline: true,
            tier: 'FREE',
            memberCount: 42,
            daily: [],
            totals: { cases: 0, activePunishments: 0, automodRules: 0, customCommands: 0, reactionRoles: 0 },
            enabledModules: [],
            recentCases: [],
          },
        });
      return route.fulfill({ json: collections[sub] ?? [] });
    }
    const body = (req.postDataJSON() ?? {}) as Record<string, unknown>;
    calls.push({ method: req.method(), path: sub, body });
    if (fail.delete(`${req.method()} ${sub}`))
      return route.fulfill({ status: 500, json: { error: 'INTERNAL', message: 'Absichtlicher Fehler' } });
    const toggle = /^\/modules\/(\w+)\/enabled$/.exec(sub);
    if (toggle) modules.enabled[toggle[1]!] = Boolean(body.enabled);
    else if (sub.startsWith('/modules/')) modules.configs[sub.slice(9)] = body.config;
    else if (req.method() === 'POST' && !sub.endsWith('/publish')) {
      const row = { id: `neu${calls.length}`, ...body };
      collections[sub] = [...(collections[sub] ?? []), row];
      return route.fulfill({ json: row });
    }
    return route.fulfill({ json: { ok: true } });
  });
  return calls;
}

const open = (page: Page, step?: string) =>
  page.goto(`/servers/${GUILD}/setup${step ? `?step=${step}` : ''}`);
const main = (page: Page) => page.getByRole('main');
const click = (page: Page, name: string) => main(page).getByRole('button', { name, exact: true }).click();
const heading = (page: Page, name: string) =>
  main(page).getByRole('heading', { level: 2, name, exact: true });
async function choose(page: Page, label: string, option: string) {
  await main(page).getByLabel(label, { exact: true }).click();
  await page.getByRole('option', { name: option }).click();
}
const short = (calls: Call[]) => calls.map((c) => `${c.method} ${c.path}`);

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

test('Start, Allgemein und der Fokus auf der neuen Überschrift', async ({ page }) => {
  const calls = await mock(page);
  await open(page);
  await expect(heading(page, 'Willkommen bei Yukora')).toBeVisible();
  await expectAccessible(page);
  await click(page, 'Los geht’s');
  await expect(heading(page, 'Allgemein')).toBeFocused();
  await click(page, 'Einrichten');
  await expect(heading(page, 'Sprache und Zeitzone')).toBeFocused();
  await expectAccessible(page);
  for (let i = 0; i < 3; i++) await click(page, 'Weiter');
  await main(page).getByLabel('Aufbewahrung (Tage)').fill('90');
  await click(page, 'Speichern');
  await expect(heading(page, 'Moderation')).toBeFocused();
  expect(short(calls)).toEqual(['PUT /modules/general']);
  expect(calls[0]!.body).toMatchObject({ config: { dataRetentionDays: 90 } });
});

test('Ja: prüft Pflichtangaben, speichert zuerst und schaltet dann ein', async ({ page }) => {
  const calls = await mock(page);
  await open(page, 'starboard');
  await click(page, 'Ja, nutzen');
  await click(page, 'Weiter');
  await expect(main(page).getByRole('alert')).toContainText('Wähle einen Kanal aus');
  await choose(page, 'Starboard-Kanal', 'team');
  await click(page, 'Weiter');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Sticky Messages')).toBeVisible();
  expect(short(calls)).toEqual(['PUT /modules/starboard', 'PATCH /modules/starboard/enabled']);
  expect(calls[0]!.body).toMatchObject({ config: { channelId: TEAM } });
  expect(calls[1]!.body).toEqual({ enabled: true });
});

test('Nein schaltet nur aus, Später ändert nichts', async ({ page }) => {
  const calls = await mock(page, { enabled: { levels: true, camOnly: false } });
  await open(page, 'levels');
  await click(page, 'Nein, ausschalten');
  await expect(heading(page, 'Temp Voice')).toBeVisible();
  await click(page, 'Später entscheiden');
  await expect(heading(page, 'CamOnly-Kanäle')).toBeVisible();
  await click(page, 'Nein, nicht nutzen');
  await expect(heading(page, 'Geburtstage')).toBeVisible();
  expect(calls).toEqual([{ method: 'PATCH', path: '/modules/levels/enabled', body: { enabled: false } }]);
});

test('Fehler beim Speichern: bleibt auf dem Schritt und schaltet nichts ein', async ({ page }) => {
  const calls = await mock(page, { failOnce: ['PUT /modules/suggestions'] });
  await open(page, 'suggestions');
  await click(page, 'Ja, nutzen');
  await choose(page, 'Vorschlagskanal', 'chat');
  await click(page, 'Weiter');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(main(page).getByRole('alert')).toContainText('Das hat noch nicht geklappt');
  await expect(heading(page, 'Feinheiten')).toBeVisible();
  expect(short(calls)).toEqual(['PUT /modules/suggestions']);
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Tickets')).toBeVisible();
  expect(short(calls).at(-1)).toBe('PATCH /modules/suggestions/enabled');
});

test('Erneuter Durchlauf behält alles, was der Assistent nicht zeigt', async ({ page }) => {
  const second = { channelId: TEXT, events: ['memberJoin'] };
  const thresholds = [{ count: 2, action: 'kick' }];
  const calls = await mock(page, {
    enabled: { logging: true },
    configs: {
      logging: {
        ...defaultModuleConfig('logging'),
        routes: [{ channelId: TEAM, events: ['messageDelete'] }, second],
      },
      moderation: { ...defaultModuleConfig('moderation'), warnThresholds: thresholds },
    },
  });
  await open(page, 'logging');
  await click(page, 'Ja, nutzen');
  await choose(page, 'Log-Kanal', 'chat');
  await click(page, 'Weiter');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Autorollen')).toBeVisible();
  expect(short(calls)).toEqual(['PUT /modules/logging']);
  expect(calls[0]!.body).toMatchObject({
    config: { routes: [{ channelId: TEXT, events: ['messageDelete'] }, second] },
  });

  await open(page, 'moderation');
  await click(page, 'Ja, nutzen');
  await main(page).getByRole('switch', { name: 'Grund erforderlich' }).waitFor({ state: 'detached' });
  await click(page, 'Weiter');
  await main(page).getByRole('switch', { name: 'Grund erforderlich' }).click();
  await click(page, 'Weiter');
  await click(page, 'Weiter');
  await expect(main(page).getByRole('radio', { name: /Bisherige Stufen behalten/ })).toBeChecked();
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Automod')).toBeVisible();
  expect(calls[1]!.body).toMatchObject({ config: { requireReason: true, warnThresholds: thresholds } });
});

test('Automod legt empfohlene Regeln an, ein zweiter Versuch nichts doppelt', async ({ page }) => {
  const calls = await mock(page, { failOnce: ['PATCH /modules/automod/enabled'] });
  await open(page, 'automod');
  await click(page, 'Ja, nutzen');
  await expectAccessible(page);
  await main(page).getByLabel('Verbotene Wörter (optional)').fill('blödmann');
  await page.keyboard.press('Enter');
  for (let i = 0; i < 3; i++) await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(main(page).getByRole('alert')).toBeVisible();
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'AutoPurge')).toBeVisible();
  const rules = calls.filter((c) => c.path === '/automod/rules');
  expect(rules.map((c) => (c.body.conditions as { type: string }).type)).toEqual([
    'spam',
    'invites',
    'mentionSpam',
    'massMention',
    'badWords',
  ]);
  expect(calls.filter((c) => c.path.endsWith('/enabled'))).toHaveLength(2);
});

test('Automod schlägt vorhandene Regeln nicht noch einmal vor', async ({ page }) => {
  const calls = await mock(page, {
    collections: { '/automod/rules': [{ id: 'a', name: 'Spam', conditions: { type: 'spam' } }] },
  });
  await open(page, 'automod');
  await click(page, 'Ja, nutzen');
  await expect(main(page).getByText('Schon eingerichtet')).toBeVisible();
  await expect(main(page).getByRole('checkbox', { checked: true })).toHaveCount(0);
  await click(page, 'Weiter');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'AutoPurge')).toBeVisible();
  expect(short(calls)).toEqual(['PATCH /modules/automod/enabled']);
});

test('AutoPurge ist ohne Premium gesperrt', async ({ page }) => {
  await mock(page);
  await open(page, 'autoPurge');
  await expect(main(page).getByText('In deinem Tarif nicht enthalten')).toBeVisible();
  await expect(main(page).getByRole('button', { name: 'Ja, nutzen' })).toBeDisabled();
});

test('Reaction Roles: Nachricht anlegen und veröffentlichen', async ({ page }) => {
  const calls = await mock(page);
  await open(page, 'reactionRoles');
  await click(page, 'Ja, nutzen');
  await click(page, 'Weiter');
  await choose(page, 'Kanal', 'chat');
  await click(page, 'Weiter');
  await expect(main(page).getByText('Manche Rollen sind ausgegraut?')).toBeVisible();
  await choose(page, 'Rolle', 'Gamer');
  await expectAccessible(page);
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Welcome & Farewell')).toBeVisible();
  expect(short(calls)).toEqual(['POST /reaction-roles', 'POST /reaction-roles/neu1/publish']);
  // Ohne eigenen Text steht der Rollenname auf dem Button
  expect(calls[0]!.body).toMatchObject({
    channelId: TEXT,
    type: 'button',
    options: [{ roleId: ROLE, label: 'Gamer' }],
  });
});

test('Reaction Roles: gerade erst in Discord angelegte Rolle bekommt ihren Namen', async ({ page }) => {
  const calls = await mock(page);
  await open(page, 'reactionRoles');
  await click(page, 'Ja, nutzen');
  await click(page, 'Weiter');
  await choose(page, 'Kanal', 'chat');
  await click(page, 'Weiter');
  await main(page).getByText('Kanal oder Rolle fehlt in der Auswahl?').click();
  await click(page, 'Kanäle & Rollen neu laden');
  await expect(page.getByText('Kanäle und Rollen neu geladen')).toBeVisible();
  await choose(page, 'Rolle', 'Künstler');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Welcome & Farewell')).toBeVisible();
  expect(calls[0]!.body).toMatchObject({ options: [{ roleId: NEW_ROLE, label: 'Künstler' }] });
});

test('Fällt die API ganz aus, bleiben Schritt und Eingaben stehen', async ({ page }) => {
  test.setTimeout(45_000);
  await mock(page, { goesDown: true });
  await open(page, 'moderation');
  await click(page, 'Ja, nutzen');
  for (let i = 0; i < 3; i++) await click(page, 'Weiter');
  await main(page).getByLabel('Warnungen verfallen nach (Tagen)').fill('45');
  await click(page, 'Speichern und aktivieren');
  await expect(main(page).getByRole('alert')).toContainText('API nicht erreichbar');
  // Auch die Wiederholungen des Neuladens abwarten
  await page.waitForTimeout(5000);
  await expect(main(page).getByLabel('Warnungen verfallen nach (Tagen)')).toHaveValue('45');
});

test('Welcome: nur Abschied möglich, alles aus dagegen nicht; Texte sind vorbelegt', async ({ page }) => {
  const calls = await mock(page, {
    configs: {
      welcome: {
        ...defaultModuleConfig('welcome'),
        farewell: { enabled: false, channelId: null, message: { content: '' } },
      },
    },
  });
  await open(page, 'welcome');
  await click(page, 'Ja, nutzen');
  await main(page).getByRole('switch', { name: 'Neue Mitglieder im Kanal begrüßen' }).click();
  for (let i = 0; i < 3; i++) await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(main(page).getByRole('alert')).toContainText('Alle Nachrichten sind ausgeschaltet');
  await click(page, 'Zurück');
  await main(page).getByRole('switch', { name: 'Abschiedsnachricht' }).click();
  await choose(page, 'Kanal', 'chat');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Suggestions')).toBeVisible();
  expect(calls[0]!.body).toMatchObject({
    config: {
      messages: [],
      farewell: {
        enabled: true,
        channelId: TEXT,
        message: { content: '**{user(name)}** hat den Server verlassen.' },
      },
    },
  });
});

test('Leere Pflichtfelder: verständliche Meldung statt technischem Englisch', async ({ page }) => {
  await mock(page);
  await open(page, 'general');
  await click(page, 'Einrichten');
  await click(page, 'Weiter');
  await main(page).getByLabel('Präfix').fill('');
  await click(page, 'Weiter');
  await expect(main(page).getByRole('alert')).toContainText('Ein Textfeld ist noch leer');
  await expect(heading(page, 'Farbe und Präfix')).toBeVisible();
});

test('Emoji-Auswahl: Server-Emoji, Suche, eingefügtes Emoji und Entfernen', async ({ page }) => {
  const calls = await mock(page);
  await open(page, 'reactionRoles');
  await click(page, 'Ja, nutzen');
  await click(page, 'Weiter');
  await choose(page, 'Kanal', 'chat');
  // Formatierhilfen wie auf der Modulseite
  await main(page).getByRole('textbox', { name: 'Beschreibung' }).fill('Los');
  await main(page)
    .getByRole('toolbar', { name: 'Formatierung: Beschreibung' })
    .getByRole('button', { name: 'Emoji einfügen' })
    .click();
  await page.getByRole('button', { name: 'Rakete', exact: true }).click();
  await click(page, 'Weiter');
  await choose(page, 'Rolle', 'Gamer');
  const emoji = main(page).getByLabel('Emoji (optional)', { exact: true });
  await emoji.click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'fuchs', exact: true }).click();
  await expect(emoji).toBeFocused();
  await expect(main(page).getByAltText(':fuchs:').first()).toBeVisible();
  await click(page, 'Emoji entfernen');
  await emoji.click();
  await page.getByRole('textbox', { name: 'Suchen…' }).fill('🦥');
  await page.keyboard.press('Enter');
  await emoji.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('textbox', { name: 'Suchen…' })).toHaveCount(0);
  await click(page, 'Emoji entfernen');
  await emoji.click();
  await page.getByRole('textbox', { name: 'Suchen…' }).fill('fuchs');
  await page.keyboard.press('Enter');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Welcome & Farewell')).toBeVisible();
  expect(calls[0]!.body).toMatchObject({
    message: { embed: { description: 'Los🚀' } },
    options: [{ roleId: ROLE, emoji: '<a:fuchs:500000000000000001>' }],
  });
});

test('Starboard: Emoji per Suche wählen, auch auf dem Handy im Bild', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const calls = await mock(page);
  await open(page, 'starboard');
  await click(page, 'Ja, nutzen');
  await choose(page, 'Starboard-Kanal', 'team');
  await click(page, 'Weiter');
  await main(page).getByLabel('Emoji', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Suchen…' }).fill('🦥');
  const box = (await page.getByRole('button', { name: '🦥', exact: true }).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press('Enter');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Sticky Messages')).toBeVisible();
  expect(calls[0]!.body).toMatchObject({ config: { emoji: '🦥' } });
});

test('Geplante Nachricht: aus Wochentag und Uhrzeit wird der Zeitplan', async ({ page }) => {
  const calls = await mock(page);
  await open(page, 'scheduled');
  await click(page, 'Ja, nutzen');
  await click(page, 'Weiter');
  await choose(page, 'Kanal', 'chat');
  await main(page).getByLabel('Wochentag').selectOption('Sonntag');
  await main(page).getByLabel('Uhrzeit').fill('09:05');
  await click(page, 'Weiter');
  await click(page, 'Speichern und aktivieren');
  await expect(main(page).getByRole('alert')).toContainText('Text oder Embed erforderlich');
  await main(page).getByRole('textbox', { name: 'Nachricht' }).first().fill('Guten Morgen');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Feeds')).toBeVisible();
  expect(calls[0]).toMatchObject({
    path: '/scheduled',
    body: { cron: '5 9 * * 0', channelId: TEXT, message: { content: 'Guten Morgen' } },
  });
});

test('Tickets: Art anlegen, Kanal und Team wählen', async ({ page }) => {
  const calls = await mock(page);
  await open(page, 'tickets');
  await click(page, 'Ja, nutzen');
  await expect(main(page).getByLabel('Name', { exact: true })).toHaveValue('Allgemeine Frage');
  await click(page, 'Ticket-Art hinzufügen');
  await click(page, 'Weiter');
  await expect(main(page).getByRole('alert')).toContainText('Jede Ticket-Art braucht einen Namen');
  await main(page).getByLabel('Name', { exact: true }).nth(1).fill('Beschwerde');
  await expectAccessible(page);
  await click(page, 'Weiter');
  await choose(page, 'Ticket-Kanal', 'chat');
  await expect(main(page).getByText('Beschwerde').last()).toBeVisible();
  await expectAccessible(page);
  await click(page, 'Weiter');
  await choose(page, 'Teamrollen', 'Gamer');
  await page.keyboard.press('Escape');
  await click(page, 'Weiter');
  await choose(page, 'Protokollkanal', 'team');
  await click(page, 'Speichern und aktivieren');
  await expect(heading(page, 'Starboard')).toBeVisible();
  const config = calls.find((c) => c.path === '/modules/tickets')!.body.config as Record<string, unknown>;
  expect(config).toMatchObject({
    panelChannelId: TEXT,
    logChannelId: TEAM,
    supportRoleIds: [ROLE],
    categories: [{ name: 'Allgemeine Frage' }, { name: 'Beschwerde' }],
  });
  expect(MODULE_CONFIG_SCHEMAS.tickets.safeParse(config).success).toBe(true);
});

test('Alle übrigen Module lassen sich mit den Vorgaben durchlaufen', async ({ page }) => {
  test.setTimeout(90_000);
  const calls = await mock(page, { limits: { 'autoPurge.channels': 5 } });
  const need: Record<string, [string, string][]> = {
    autoPurge: [['Kanal', 'chat']],
    logging: [['Log-Kanal', 'team']],
    autoroles: [['Rollen für neue Mitglieder', 'Gamer']],
    welcome: [['Kanal', 'chat']],
    levels: [],
    tempChannels: [['Lobby-Sprachkanal', 'lobby']],
    camOnly: [['CamOnly-Sprachkanäle', 'lobby']],
    birthdays: [['Kanal', 'chat']],
    giveaways: [],
    counting: [['Kanal zum Zählen', 'chat']],
    quiz: [],
    lfg: [],
    qotd: [['Kanal', 'chat']],
    statChannels: [],
    backups: [],
    reminders: [],
    fun: [],
  };
  const order = [...new Set(MODULES.map((m) => m.category))].flatMap((c) =>
    MODULES.filter((m) => m.category === c),
  );
  for (const [module, fields] of Object.entries(need)) {
    const next = order[order.findIndex((m) => m.key === module) + 1]?.name ?? 'Alles eingerichtet';
    await open(page, module);
    await click(page, 'Ja, nutzen');
    for (const [label, option] of fields) {
      await choose(page, label, option);
      await page.keyboard.press('Escape');
    }
    if (module !== 'reminders')
      while (!(await main(page).getByRole('button', { name: 'Speichern und aktivieren' }).count()))
        await click(page, 'Weiter');
    if (module !== 'reminders') await click(page, 'Speichern und aktivieren');
    await expect(heading(page, next), module).toBeVisible();
  }
  const saved = calls.filter((c) => c.method === 'PUT');
  expect(saved.map((c) => c.path.slice(9))).toEqual(
    expect.arrayContaining([
      'autoPurge',
      'logging',
      'autoroles',
      'welcome',
      'tempChannels',
      'camOnly',
      'birthdays',
    ]),
  );
  for (const c of saved)
    expect(
      MODULE_CONFIG_SCHEMAS[c.path.slice(9) as ConfigurableModule].safeParse(c.body.config).success,
    ).toBe(true);
});

test('Schritt übersteht Neuladen, neue Kanäle erscheinen, Eingaben gehen nicht still verloren', async ({
  page,
}) => {
  await mock(page);
  await open(page, 'suggestions');
  await page.reload();
  await expect(heading(page, 'Suggestions')).toBeVisible();
  await click(page, 'Ja, nutzen');
  await main(page).getByText('Kanal oder Rolle fehlt in der Auswahl?').click();
  await click(page, 'Kanäle & Rollen neu laden');
  await expect(page.getByText('Kanäle und Rollen neu geladen')).toBeVisible();
  await choose(page, 'Vorschlagskanal', 'brandneu');
  await main(page).getByRole('navigation').getByRole('button', { name: 'Fun' }).click();
  await expect(page.getByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeVisible();
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(heading(page, 'Wo erscheinen Vorschläge?')).toBeVisible();
  await main(page).getByRole('navigation').getByRole('button', { name: 'Fun' }).click();
  await page.getByRole('button', { name: 'Verwerfen' }).click();
  await expect(heading(page, 'Fun')).toBeVisible();
});

test('Einstieg über Übersicht und Menü, auch auf dem Handy bedienbar', async ({ page }) => {
  await mock(page);
  await page.goto(`/servers/${GUILD}`);
  await expect(page.getByRole('link', { name: 'Einrichtungsassistent' })).toBeVisible();
  await page.getByRole('link', { name: 'Einrichtung starten' }).click();
  await expect(heading(page, 'Willkommen bei Yukora')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 });
  await main(page).getByText('Alle Schritte anzeigen').click();
  await main(page).getByRole('navigation').getByRole('button', { name: 'Fertig' }).click();
  await expect(heading(page, 'Alles eingerichtet')).toBeVisible();
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Englisch: keine deutschen Reste', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'nexora_lang', value: 'en', url: baseURL! }]);
  await mock(page, { limits: { 'autoPurge.channels': 5 } });
  for (const step of ['', ...MODULES.map((m) => m.key), 'done']) {
    await open(page, step || undefined);
    await expect(main(page).getByRole('heading', { level: 2 })).toBeVisible();
    const yes = main(page).getByRole('button', { name: /^(Yes, use it|Set up)$/ });
    if ((await yes.count()) && step !== 'reminders') await yes.click();
    const text = await main(page).innerText();
    expect(text.match(/[äöüß]|\b(und|oder|nicht|eine?|der|die|das|für)\b/gi) ?? [], step).toEqual([]);
  }
});
