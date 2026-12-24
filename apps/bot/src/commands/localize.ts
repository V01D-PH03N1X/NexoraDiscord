import { tl } from '@nexora/shared';
import type { RESTPostAPIApplicationCommandsJSONBody } from 'discord.js';

/**
 * Discord zeigt Befehle in der Sprache des Discord-Clients. Die Befehle sind auf Deutsch definiert;
 * hier kommen die englischen Namen und Beschreibungen (en-US/en-GB) aus dem Bot-Katalog dazu.
 * Interne Namen ändern sich nicht – die Handler lesen Optionen weiter über den deutschen Namen.
 */
const EN_LOCALES = ['en-US', 'en-GB'] as const;

/** Englische Namen für Befehle, Unterbefehle und Optionen (nur wo sie sich vom deutschen Namen unterscheiden). */
export const COMMAND_NAMES_EN: Record<string, string> = {
  mitglied: 'member',
  grund: 'reason',
  nachrichten_loeschen: 'delete_messages',
  dauer: 'duration',
  benutzer_id: 'user_id',
  fall: 'case',
  anzahl: 'amount',
  enthaelt: 'contains',
  nur_bots: 'bots_only',
  kanal: 'channel',
  benutzer: 'user',
  frage: 'question',
  wurf: 'dice',
  optionen: 'options',
  antworten: 'answers',
  stunden: 'hours',
  mehrfach: 'multiple',
  vorschlag: 'suggestion',
  anonym: 'anonymous',
  nummer: 'number',
  neu: 'new',
  wiederholen: 'repeat',
  per_dm: 'via_dm',
  liste: 'list',
  loeschen: 'delete',
  zeigen: 'show',
  argumente: 'arguments',
  erstellen: 'create',
  veroeffentlichen: 'publish',
  vorlage: 'template',
  aktiv: 'active',
  monat: 'month',
  jahr: 'year',
  zeitzone: 'timezone',
  wahl: 'choice',
  gegner: 'opponent',
  person1: 'person1',
  person2: 'person2',
  was: 'what',
  art: 'type',
  stand: 'count',
  preis: 'prize',
  gewinner: 'winners',
  gewinnspiel: 'giveaway',
  rolle: 'role',
  beschreibung: 'description',
  spiel: 'game',
  plaetze: 'slots',
  sprachkanal: 'voice_channel',
};

type Node = {
  name: string;
  description?: string;
  type?: number;
  options?: Node[];
  choices?: { name: string; value: string | number; name_localizations?: Record<string, string> }[];
  name_localizations?: Record<string, string> | null;
  description_localizations?: Record<string, string> | null;
};

const both = (value: string) => Object.fromEntries(EN_LOCALES.map((l) => [l, value]));

function localizeNode(n: Node): void {
  const enName = COMMAND_NAMES_EN[n.name];
  if (enName && enName !== n.name) n.name_localizations = { ...n.name_localizations, ...both(enName) };
  if (n.description) {
    const en = tl('en', n.description);
    if (en !== n.description)
      n.description_localizations = { ...n.description_localizations, ...both(en.slice(0, 100)) };
  }
  for (const c of n.choices ?? []) {
    const en = tl('en', c.name);
    if (en !== c.name) c.name_localizations = { ...c.name_localizations, ...both(en.slice(0, 100)) };
  }
  for (const o of n.options ?? []) localizeNode(o);
}

export function localizeCommands(
  body: RESTPostAPIApplicationCommandsJSONBody[],
): RESTPostAPIApplicationCommandsJSONBody[] {
  for (const cmd of body) localizeNode(cmd as unknown as Node);
  return body;
}

/** Alle übersetzbaren Texte der Befehle (für Tests und das Katalog-Prüfskript). */
export function commandTexts(body: RESTPostAPIApplicationCommandsJSONBody[]): {
  names: Set<string>;
  texts: Set<string>;
} {
  const names = new Set<string>();
  const texts = new Set<string>();
  const walk = (n: Node, top: boolean) => {
    if (!top || n.type === undefined || n.type === 1) names.add(n.name);
    if (n.description) texts.add(n.description);
    for (const c of n.choices ?? []) texts.add(c.name);
    for (const o of n.options ?? []) walk(o, false);
  };
  for (const cmd of body) walk(cmd as unknown as Node, true);
  return { names, texts };
}
