import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const GUILD = '200000000000000001';
const TEXT = '300000000000000001';
const ROLE = '400000000000000001';
const MEMBER = '100000000000000005';
const STATIC = '500000000000000001';
const ANIMATED = '500000000000000002';

async function open(page: Page) {
  const meta = {
    guild: {
      id: GUILD,
      name: 'Testserver',
      iconUrl: null,
      botPresent: true,
      canManage: true,
      memberCount: 42,
      tier: 'PREMIUM',
      enabledModules: [],
      configuredModules: 0,
    },
    channels: [{ id: TEXT, name: 'plauderecke', type: 0, parentId: null, position: 0 }],
    roles: [{ id: ROLE, name: 'Gamer', color: 0xe91e63, position: 1, managed: false, assignable: true }],
    emojis: [
      { id: STATIC, name: 'fuchs', animated: false },
      { id: ANIMATED, name: 'party_fox', animated: true },
    ],
    entitlements: { tier: 'PREMIUM', limits: {}, features: {} },
    flags: [],
  };
  const member = { id: MEMBER, username: 'kim', displayName: 'Kim', avatarUrl: '/icon.svg' };
  const searches: string[] = [];
  await page.route('https://cdn.discordapp.com/**', (route) => route.fulfill({ path: 'public/icon.svg' }));
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, '');
    if (path === '/me')
      return route.fulfill({
        json: {
          id: '1',
          username: 't',
          globalName: 'T',
          avatar: null,
          isPlatformAdmin: false,
          csrfToken: 'x',
        },
      });
    if (path === `/guilds/${GUILD}/meta`) return route.fulfill({ json: meta });
    if (path === '/guilds') return route.fulfill({ json: [meta.guild] });
    if (path === `/guilds/${GUILD}/embeds`) return route.fulfill({ json: [] });
    if (path === `/guilds/${GUILD}/members/search`) {
      searches.push(url.searchParams.get('q')!);
      return route.fulfill({ json: [member] });
    }
    if (path === `/guilds/${GUILD}/members/${MEMBER}`) return route.fulfill({ json: member });
    return route.fulfill({ status: 404, json: { error: 'NOT_FOUND', message: 'nicht gemockt' } });
  });
  await page.goto(`/servers/${GUILD}/embeds`);
  return {
    searches,
    field: page.getByRole('textbox', { name: 'Nachricht', exact: true }),
    bar: page.getByRole('toolbar', { name: 'Formatierung: Nachricht' }),
    preview: page.locator('.discord-preview').first(),
  };
}

test('Formatierleiste: fett, kursiv, Listen und Rückgängig', async ({ page }) => {
  const { field, bar, preview } = await open(page);
  await field.fill('Hallo Welt');
  await field.selectText();
  await bar.getByRole('button', { name: 'Fett' }).click();
  await expect(field).toHaveValue('**Hallo Welt**');
  await expect(preview.locator('strong')).toHaveText('Hallo Welt');
  // Auswahl bleibt erhalten: kursiv kommt dazu, fett lässt sich wieder entfernen
  await bar.getByRole('button', { name: 'Kursiv' }).click();
  await expect(field).toHaveValue('***Hallo Welt***');
  await expect(preview.locator('strong em')).toHaveText('Hallo Welt');
  await bar.getByRole('button', { name: 'Fett' }).click();
  await expect(field).toHaveValue('*Hallo Welt*');
  await page.keyboard.press('Control+i');
  await expect(field).toHaveValue('Hallo Welt');
  await page.keyboard.press('Control+z');
  await expect(field).toHaveValue('*Hallo Welt*');

  await field.fill('eins\nzwei');
  await field.selectText();
  await bar.getByRole('button', { name: 'Liste' }).click();
  await expect(field).toHaveValue('- eins\n- zwei');
  await expect(preview.getByText('•')).toHaveCount(2);
});

test('Auswahl fügt Kanal, Rolle, Mitglied, Emojis und Variablen ein; die Vorschau zeigt echte Namen', async ({
  page,
}) => {
  const { field, bar, preview, searches } = await open(page);
  const pick = async (button: string, query: string, entry: string) => {
    await bar.getByRole('button', { name: button }).click();
    await page.getByRole('textbox', { name: 'Suchen…' }).fill(query);
    await page.getByRole('button', { name: entry }).click();
  };
  await pick('Kanal einfügen', 'plau', 'plauderecke');
  await pick('Rolle einfügen', 'gam', 'Gamer');
  await pick('Mitglied einfügen', 'ki', 'Kim');
  await pick('Server-Emoji einfügen', 'fuchs', 'fuchs');
  await pick('Server-Emoji einfügen', 'party', 'party_fox');
  await pick('Variable einfügen', 'server', 'Servername');
  await expect(field).toHaveValue(
    `<#${TEXT}><@&${ROLE}><@${MEMBER}><:fuchs:${STATIC}><a:party_fox:${ANIMATED}>{server(name)}`,
  );
  await expect(preview).toContainText('#plauderecke@Gamer@KimTestserver');
  await expect(preview.getByAltText(':fuchs:')).not.toHaveAttribute('src', /animated/);
  await expect(preview.getByAltText(':party_fox:')).toHaveAttribute('src', /animated=true/);
  expect(searches).toEqual(['ki']);
  // An der Cursorposition einfügen, nicht am Ende
  await field.fill('ab');
  await field.press('ArrowLeft');
  await pick('Kanal einfügen', '', 'plauderecke');
  await expect(field).toHaveValue(`a<#${TEXT}>b`);
});

test('Embed: Titel und Autor bieten nur an, was Discord dort darstellt', async ({ page }) => {
  const { preview } = await open(page);
  await page.getByRole('tab', { name: 'Embed' }).click();
  const title = page.getByRole('toolbar', { name: 'Formatierung: Titel' });
  await expect(title.getByRole('button', { name: 'Fett' })).toBeVisible();
  await expect(title.getByRole('button', { name: 'Kanal einfügen' })).toHaveCount(0);
  await expect(page.getByRole('toolbar', { name: 'Formatierung: Autor' }).getByRole('button')).toHaveCount(1);
  await page.getByLabel('Titel', { exact: true }).fill('**Neu** in {channel(name)}');
  await page
    .getByRole('textbox', { name: 'Beschreibung' })
    .fill('# Regeln\nLies {channel(mention)} und <#999999999999999999>');
  await expect(preview).toContainText('Neu in plauderecke');
  await expect(preview).toContainText('Lies #plauderecke und #unbekannt');
  await page.getByRole('button', { name: 'Feld', exact: true }).click();
  await page
    .getByRole('toolbar', { name: 'Formatierung: Wert von Feld 1' })
    .getByRole('button', { name: 'Server-Emoji einfügen' })
    .click();
  await expect(page.getByRole('button', { name: 'party_fox' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'party_fox' })).toHaveCount(0);
});
