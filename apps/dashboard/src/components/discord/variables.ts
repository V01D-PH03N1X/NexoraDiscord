import { t } from '@nexora/shared';

/** Beispielmitglied der Vorschau; `{user(mention)}` wird als echte Erwähnung dargestellt. */
export const SAMPLE_USER_ID = '123456789012345678';

export interface TemplateVariable {
  token: string;
  label: string;
  /** Beispielwert für die Vorschau. */
  sample: string;
}

const v = (token: string, label: string, sample: string): TemplateVariable => ({ token, label, sample });

const GROUPS = {
  user: () => [
    v('{user(mention)}', t('Mitglied erwähnen'), `<@${SAMPLE_USER_ID}>`),
    v('{user(nick)}', t('Anzeigename'), 'Alex'),
    v('{user(name)}', t('Benutzername'), 'alex'),
    v('{user(id)}', t('Benutzer-ID'), SAMPLE_USER_ID),
  ],
  server: () => [
    v('{server(name)}', t('Servername'), t('Mein Server')),
    v('{membercount}', t('Mitgliederzahl'), '1337'),
  ],
  channel: () => [
    v('{channel(mention)}', t('Kanal verlinken'), '#allgemein'),
    v('{channel(name)}', t('Kanalname'), 'allgemein'),
  ],
  position: () => [v('{position}', t('Beitrittsnummer'), '1337')],
  reason: () => [v('{reason}', t('Grund'), 'Spam')],
  level: () => [v('{level}', t('Level'), '5'), v('{xp}', t('XP'), '1250')],
  rule: () => [v('{rule}', t('Name der Regel'), 'Spam')],
  age: () => [v('{age}', t('Alter (leer ohne Jahr)'), '25')],
  feed: () => [
    v('{title}', t('Titel des Beitrags'), t('Neues Video')),
    v('{url}', t('Link zum Beitrag'), 'https://example.com/video'),
    v('{author}', t('Autor'), 'Alex'),
  ],
  args: () => [
    v('{args}', t('Alle Argumente'), 'hallo welt'),
    v('{args(1)}', t('Erstes Argument'), 'hallo'),
    v('{target(mention)}', t('Erwähntes Mitglied'), `<@${SAMPLE_USER_ID}>`),
  ],
} satisfies Record<string, () => TemplateVariable[]>;

/** Der Bot setzt nicht an jeder Stelle dieselben Variablen ein; jede Stelle nennt ihre Gruppen. */
export type VariableGroup = keyof typeof GROUPS;

export const variablesOf = (groups: readonly VariableGroup[]): TemplateVariable[] =>
  groups.flatMap((g) => GROUPS[g]());

const ALIASES: Record<string, string> = {
  '{user}': '{user(name)}',
  '{user(username)}': '{user(name)}',
  '{user(displayname)}': '{user(nick)}',
  '{server}': '{server(name)}',
  '{server(membercount)}': '{membercount}',
  '{server(members)}': '{membercount}',
  '{channel}': '{channel(name)}',
};

/** Ersetzt gängige TagScript-Variablen durch Beispielwerte für die Vorschau. */
export function previewVariables(
  text: string,
  real: { guildName?: string; memberCount?: number | null; channel?: { id: string; name: string } } = {},
): string {
  const samples = new Map(
    variablesOf(Object.keys(GROUPS) as VariableGroup[]).map((x) => [x.token, x.sample]),
  );
  if (real.guildName) samples.set('{server(name)}', real.guildName);
  if (real.memberCount) samples.set('{membercount}', String(real.memberCount));
  if (real.channel) {
    samples.set('{channel(mention)}', `<#${real.channel.id}>`);
    samples.set('{channel(name)}', real.channel.name);
  }
  return text.replace(/\{[a-z]+(?:\([a-z0-9]+\))?\}/gi, (raw) => {
    const token = raw.toLowerCase();
    return samples.get(ALIASES[token] ?? token) ?? raw;
  });
}
