/**
 * Übernahme von Einstellungen aus Carl-bot.
 *
 * Carl-bot bietet keinen Gesamtexport. Grundlage ist deshalb nur, was öffentlich dokumentiert ist
 * (https://docs.carl.gg) und was Benutzer selbst einfügen. Alles hier ist reine Umrechnung ohne
 * Netzwerkzugriff; gespeichert wird über die normalen, serverseitig geprüften Endpunkte.
 */
import type { LevelCurve } from '../levels.js';
import type { LogEvent } from '../schemas/modules.js';
import { TAGSCRIPT_BLOCKS } from '../tagscript/engine.js';

/* ---------------------------------------------------------------- TagScript ------------------- */

export interface CarlRefs {
  roles: { id: string; name: string }[];
  channels: { id: string; name: string }[];
}

export interface CarlConversion {
  output: string;
  /** Blöcke, die nicht oder nicht sicher übertragbar sind. Nicht leer = von Hand prüfen. */
  unsupported: string[];
  /** Rollen/Kanäle aus {require}/{blacklist}, die es auf dem Server nicht gibt. */
  unresolved: string[];
  allowedChannelIds: string[];
  deniedChannelIds: string[];
}

export interface CarlConvertOptions {
  refs?: CarlRefs;
  /** Zusätzliche Variablen des Einsatzorts, z. B. lvl → level bei Level-Up-Nachrichten. */
  vars?: Record<string, string>;
}

/** Entfernt die Backslashes, mit denen `tag raw` Markdown-Zeichen ausgibt. */
export function unescapeCarlMarkdown(text: string): string {
  return text.replace(/\\([\\*_~`|>])/g, '$1');
}

const USER_ATTRS: Record<string, string> = {
  id: 'id',
  mention: 'mention',
  avatar: 'avatar',
  icon: 'avatar',
  name: 'name',
  proper: 'name',
  created_at: 'created_at',
  joined_at: 'joined_at',
  roleids: 'roleids',
};
const SERVER_ATTRS = new Set(['id', 'icon', 'members', 'owner', 'created_at']);
const CHANNEL_ATTRS = new Set(['id', 'topic', 'mention']);

const ALIASES: Record<string, string> = {
  del: 'delete',
  pm: 'dm',
  route: 'redirect',
  any: 'or',
  all: 'and',
  shortcircuit: 'break',
  short: 'break',
  '=': 'var',
  assign: 'var',
  let: 'var',
  message: 'args',
  rand: 'random',
  '#': 'random',
  calc: 'math',
  '+': 'math',
  m: 'math',
  '5050': '50',
  '?': '50',
  ureact: 'reactu',
  cmd: 'command',
  c: 'command',
  '!': 'command',
  silence: 'silent',
  mute: 'silent',
  hush: 'silent',
};

/** Dokumentierte Carl-bot-Blöcke ohne gleichwertiges Gegenstück in Yukora. */
const UNSUPPORTED = new Set([
  'command',
  'cmdadmin',
  'embed',
  'strf',
  'td',
  'rangef',
  'index',
  'uses',
  'nsfw',
  'restricted',
]);

/** Blöcke mit gleicher Schreibweise und Bedeutung. */
const SAME = new Set([
  'delete',
  'dm',
  'if',
  'and',
  'or',
  'break',
  'upper',
  'lower',
  'replace',
  'ord',
  'join',
  'list',
  'cycle',
  'in',
  'contains',
  'unix',
]);

function closing(s: string, start: number): number {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

interface Block {
  name: string;
  param: string | null;
  payload: string | null;
}

/** Zerlegt `name(param):payload`; null = kein Block (z. B. JSON oder dynamischer Name). */
function split(raw: string): Block | null {
  const name = /^[^({:}]*/.exec(raw)![0];
  let i = name.length;
  if (raw[i] === '{') return null;
  let param: string | null = null;
  if (raw[i] === '(') {
    let round = 0;
    let curly = 0;
    let j = i;
    for (; j < raw.length; j++) {
      if (raw[j] === '{') curly++;
      else if (raw[j] === '}') curly--;
      else if (curly === 0 && raw[j] === '(') round++;
      else if (curly === 0 && raw[j] === ')' && --round === 0) break;
    }
    if (j >= raw.length) return null;
    param = raw.slice(i + 1, j);
    i = j + 1;
  }
  if (i < raw.length && raw[i] !== ':') return null;
  return { name: name.trim().toLowerCase(), param, payload: i < raw.length ? raw.slice(i + 1) : null };
}

function hasTopLevelPipe(s: string): boolean {
  let depth = 0;
  for (const c of s) {
    if (c === '{') depth++;
    else if (c === '}') depth--;
    else if (c === '|' && depth === 0) return true;
  }
  return false;
}

const show = (b: Block) =>
  `{${b.name}${b.param === null ? '' : `(${b.param})`}${b.payload === null ? '' : ':'}${b.payload ?? ''}}`;

/** Übersetzt Carl-bots TagScript in die Yukora-Schreibweise. */
export function convertCarlTagScript(input: string, options: CarlConvertOptions = {}): CarlConversion {
  const roles = options.refs?.roles ?? [];
  const channels = options.refs?.channels ?? [];
  const vars = options.vars ?? {};
  const unsupported = new Set<string>();
  const unresolved = new Set<string>();
  const allowed: string[] = [];
  const denied: string[] = [];
  const names = new Map<string, string>();

  const flag = (text: string): string => {
    unsupported.add(text.length > 60 ? `${text.slice(0, 57)}…` : text);
    return text;
  };

  const byName = <T extends { id: string; name: string }>(list: T[], name: string) => {
    const hits = list.filter((x) => x.name.toLowerCase() === name.toLowerCase());
    return hits.length === 1 ? hits[0] : undefined;
  };

  /** Variablennamen, die Yukora nicht kennt oder selbst belegt, werden umbenannt. */
  const variable = (name: string): string => {
    let safe = names.get(name);
    if (!safe) {
      safe = name.replace(/\W/g, '_').slice(0, 28);
      if (!/^[a-z_]/.test(safe) || TAGSCRIPT_BLOCKS.has(safe)) safe = `v_${safe}`;
      while ([...names.values()].includes(safe)) safe = `${safe.slice(0, 29)}_x`;
      names.set(name, safe);
    }
    return safe;
  };

  const restriction = (b: Block, depth: number): string => {
    const entries = (b.payload ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    // Verschachtelt oder dynamisch: Carl-bot wertet den Block immer aus, Yukora nur im aktiven Zweig
    if (depth > 0 || entries.length === 0 || (b.payload ?? '').includes('{')) return flag(show(b));
    const roleIds: string[] = [];
    const channelIds: string[] = [];
    for (const e of entries) {
      const roleRef = /^<@&(\d+)>$/.exec(e)?.[1];
      const channelRef = /^<#(\d+)>$/.exec(e)?.[1];
      const role = channelRef ? undefined : (roles.find((r) => r.id === (roleRef ?? e)) ?? byName(roles, e));
      const channel = roleRef
        ? undefined
        : (channels.find((c) => c.id === (channelRef ?? e)) ?? byName(channels, e.replace(/^#/, '')));
      if (role && !channel) roleIds.push(role.id);
      else if (channel && !role) channelIds.push(channel.id);
      else unresolved.add(e);
    }
    if (b.name === 'require') {
      // Zwei Kanal-Bedingungen müssten beide gelten; das lässt sich nicht als eine Liste ausdrücken
      if (channelIds.length && allowed.length) return flag(show(b));
      allowed.push(...channelIds);
    } else denied.push(...channelIds);
    if (roleIds.length === 0) return '';
    const message = b.param ? `:${walk(b.param, depth + 1)}` : '';
    return `{${b.name}(${roleIds.join(',')})${message}}`;
  };

  const object = (b: Block, attrs: (a: string) => string | null, bare: string): string => {
    if (b.payload !== null) return flag(show(b));
    if (b.param === null) return bare;
    const attr = attrs(b.param.trim().toLowerCase());
    return attr ? `{${b.name}(${attr})}` : flag(show(b));
  };

  const block = (raw: string, depth: number): string => {
    const b = split(raw);
    if (!b) {
      // `{{if(..):cmd:…}}` oder `{msg{1}}`: Blockname entsteht erst beim Ausführen
      const inner = walk(raw, depth + 1);
      return raw.includes('{') && !/^\s*["\n]/.test(raw) ? flag(`{${inner}}`) : `{${inner}}`;
    }
    const own = names.get(b.name);
    if (own !== undefined && !Object.hasOwn(ALIASES, b.name))
      return b.param === null && b.payload === null ? `{${own}}` : flag(show(b));
    if (Object.hasOwn(vars, b.name) && b.param === null && b.payload === null) return vars[b.name]!;
    b.name = Object.hasOwn(ALIASES, b.name) ? ALIASES[b.name]! : b.name;
    const conv = (s: string | null) => (s === null ? null : walk(s, depth + 1));

    switch (b.name) {
      case 'mention':
        return '{user(mention)}';
      case 'avatar':
        return '{user(avatar)}';
      case 'members':
        return '{server(members)}';
      case 'user':
      case 'target':
        return object(b, (a) => (Object.hasOwn(USER_ATTRS, a) ? USER_ATTRS[a]! : null), `{${b.name}(nick)}`);
      case 'server':
        return object(b, (a) => (SERVER_ATTRS.has(a) ? a : null), '{server}');
      case 'channel':
        return object(b, (a) => (CHANNEL_ATTRS.has(a) ? a : null), '{channel}');
      case 'args': {
        if (b.payload !== null) return flag(show(b));
        if (b.param === null) return '{args}';
        // 0 und negative Werte zählen bei Carl-bot vom Ende
        return /^[1-9]\d*\+?$/.test(b.param.trim()) ? `{args(${b.param.trim()})}` : flag(show(b));
      }
      case 'var': {
        const name = (b.param ?? '').trim().toLowerCase();
        if (!name) return '';
        if (name.includes('{')) return flag(show(b));
        const value = conv(b.payload) ?? '';
        return `{var(${variable(name)}):${value}}`;
      }
      case 'require':
      case 'blacklist':
        return restriction(b, depth);
      case 'redirect': {
        const target = (b.payload ?? '').trim();
        const id = /^<#(\d+)>$/.exec(target)?.[1] ?? target;
        const ch = channels.find((c) => c.id === id) ?? byName(channels, target.replace(/^#/, ''));
        if (ch) return `{redirect(${ch.id})}`;
        unresolved.add(target);
        return '';
      }
      // Carl-bots {react} gilt der Antwort, {reactu} dem Aufruf; Yukora reagiert immer auf den Aufruf
      case 'react':
      case 'reactu':
        return `{react(${(conv(b.payload ?? b.param) ?? '').trim()})}`;
      // Unterdrückt bei Carl-bot nur Befehlsausgaben; {silent} würde hier die ganze Antwort verschlucken
      case 'silent':
      case 'override':
        return '';
      case '50': {
        const payload = b.payload ?? '';
        return hasTopLevelPipe(payload) ? flag(show(b)) : `{if({range:1-2}==1):${walk(payload, depth + 1)}}`;
      }
      case 'random': {
        const list = b.payload ?? '';
        if (b.param !== null || /(^|[~,])\s*\d+\|/.test(list)) return flag(show(b));
        return `{random:${walk(list, depth + 1)}}`;
      }
      case 'range':
        return b.param === null ? `{range:${conv(b.payload) ?? ''}}` : flag(show(b));
      case 'math':
        // Funktionen (round, sin …) und Konstanten kennt der Yukora-Rechner nicht
        return /[a-z]/i.test((b.payload ?? '').replace(/\{.*\}/gs, ''))
          ? flag(show(b))
          : `{math:${conv(b.payload) ?? ''}}`;
      case 'urlencode':
        return b.param === null ? `{urlencode:${conv(b.payload) ?? ''}}` : flag(show(b));
    }
    if (UNSUPPORTED.has(b.name)) return flag(show(b));
    if (SAME.has(b.name)) return show({ name: b.name, param: conv(b.param), payload: conv(b.payload) });
    // Digit-Kurzform {1} = {args(1)}
    if (/^[1-9]\d*$/.test(b.name) && b.param === null && b.payload === null) return `{args(${b.name})}`;
    const text = `${raw.slice(0, raw.length - (b.payload?.length ?? 0))}${conv(b.payload) ?? ''}`;
    // Bei Carl-bot reiner Text, bei Yukora ein Block (z. B. {addrole(…)}): als Text schützen
    return TAGSCRIPT_BLOCKS.has(b.name) ? `\\{${text}\\}` : `{${text}}`;
  };

  const walk = (s: string, depth: number): string => {
    let out = '';
    for (let i = 0; i < s.length;) {
      if (s[i] !== '{') {
        out += s[i++];
        continue;
      }
      const end = closing(s, i);
      if (end === -1) return out + s.slice(i);
      out += block(s.slice(i + 1, end), depth);
      i = end + 1;
    }
    return out;
  };

  const output = walk(input, 0).trim();
  return {
    output,
    unsupported: [...unsupported],
    unresolved: [...unresolved],
    allowedChannelIds: [...new Set(allowed)],
    deniedChannelIds: [...new Set(denied)],
  };
}

/* ---------------------------------------------------------------- Logging --------------------- */

export const CARL_LOG_GROUPS = ['message', 'member', 'join', 'server', 'voice'] as const;
export type CarlLogGroup = (typeof CARL_LOG_GROUPS)[number];

/** Werte laut https://docs.carl.gg/#/logging?id=events-list */
const LOG_BITS: { bit: number; name: string; group: CarlLogGroup; event: LogEvent | null }[] = [
  { bit: 1, name: 'delete', group: 'message', event: 'messageDelete' },
  { bit: 2, name: 'edit', group: 'message', event: 'messageEdit' },
  { bit: 4, name: 'purge', group: 'message', event: 'messageBulkDelete' },
  { bit: 8, name: 'role', group: 'member', event: 'memberRoleUpdate' },
  { bit: 16, name: 'name', group: 'member', event: 'memberNicknameUpdate' },
  { bit: 32, name: 'avatar', group: 'member', event: 'memberAvatarUpdate' },
  { bit: 64, name: 'ban', group: 'member', event: 'memberBan' },
  { bit: 128, name: 'unban', group: 'member', event: 'memberUnban' },
  { bit: 256, name: 'join', group: 'join', event: 'memberJoin' },
  { bit: 512, name: 'leave', group: 'join', event: 'memberLeave' },
  { bit: 1024, name: 'channelcreate', group: 'server', event: 'channelCreate' },
  { bit: 2048, name: 'channelupdate', group: 'server', event: 'channelUpdate' },
  { bit: 4096, name: 'channeldelete', group: 'server', event: 'channelDelete' },
  { bit: 8192, name: 'voicejoin', group: 'voice', event: 'voiceJoin' },
  { bit: 16384, name: 'voicemove', group: 'voice', event: 'voiceMove' },
  { bit: 32768, name: 'voiceleave', group: 'voice', event: 'voiceLeave' },
  { bit: 65536, name: 'rolecreate', group: 'server', event: 'roleCreate' },
  { bit: 131072, name: 'roleupdate', group: 'server', event: 'roleUpdate' },
  { bit: 262144, name: 'roledelete', group: 'server', event: 'roleDelete' },
  { bit: 524288, name: 'serverupdate', group: 'server', event: 'guildUpdate' },
  { bit: 1048576, name: 'emoji', group: 'server', event: 'emojiUpdate' },
  { bit: 4194304, name: 'timeout', group: 'member', event: 'memberTimeout' },
  { bit: 8388608, name: 'removetimeout', group: 'member', event: 'memberTimeoutRemove' },
  { bit: 16777216, name: 'threadcreate', group: 'server', event: 'threadCreate' },
  { bit: 33554432, name: 'threadupdate', group: 'server', event: 'threadUpdate' },
  { bit: 67108864, name: 'threaddelete', group: 'server', event: 'threadDelete' },
];
const LOG_MAX = 134217727;

export interface CarlLogSettings {
  events: Record<CarlLogGroup, LogEvent[]>;
  /** Carl-bot-Namen der Ereignisse ohne Gegenstück. */
  unsupported: string[];
}

/** Liest den Zahlencode aus `/log export`; null = kein gültiger Code. */
export function decodeCarlLogCode(text: string): CarlLogSettings | null {
  const digits = text.trim();
  if (!/^\d{1,9}$/.test(digits) || Number(digits) > LOG_MAX) return null;
  const code = Number(digits);
  const events: CarlLogSettings['events'] = { message: [], member: [], join: [], server: [], voice: [] };
  const unsupported: string[] = [];
  for (const b of LOG_BITS) {
    if (!(code & b.bit)) continue;
    if (b.event) events[b.group].push(b.event);
    else unsupported.push(b.name);
  }
  return { events, unsupported };
}

/** Fügt Ereignisse zu bestehenden Log-Kanälen hinzu, ohne vorhandene Zuordnungen zu verlieren. */
export function mergeLogRoutes(
  current: { channelId: string; events: LogEvent[] }[],
  events: CarlLogSettings['events'],
  channels: Partial<Record<CarlLogGroup, string | null>>,
): { channelId: string; events: LogEvent[] }[] {
  const routes = current.map((r) => ({ ...r, events: [...r.events] }));
  for (const group of CARL_LOG_GROUPS) {
    const channelId = channels[group];
    if (!channelId || events[group].length === 0) continue;
    let route = routes.find((r) => r.channelId === channelId);
    if (!route) routes.push((route = { channelId, events: [] }));
    for (const e of events[group]) if (!route.events.includes(e)) route.events.push(e);
  }
  return routes;
}

/* ---------------------------------------------------------------- Level ----------------------- */

/** Carl-bot: 5·n² + 50·n + 100 XP von Level n auf n+1 – mit dieser Kurve exakt gleich. */
export const CARL_LEVEL_CURVE: LevelCurve = { base: 100, factor: 5 };

export interface CarlLevelLine {
  line: number;
  text: string;
  userId?: string;
  /** Benutzername, wenn die Zeile keine ID enthält (muss noch aufgelöst werden). */
  name?: string;
  xp?: number;
  level?: number;
}

const toNumber = (s: string) => Number(s.replace(/[.,'\s]/g, ''));

/**
 * Liest je Zeile „ID oder @Erwähnung oder Name; XP“ bzw. „…; Level 12“.
 * Zeilen ohne eindeutigen Wert kommen ohne xp/level zurück und werden als Fehler angezeigt.
 */
export function parseLevelLines(text: string): CarlLevelLine[] {
  return text.split(/\r?\n/).flatMap((raw, i): CarlLevelLine[] => {
    const line = raw.trim();
    if (!line) return [];
    const res: CarlLevelLine = { line: i + 1, text: line };
    let rest: string;
    const id = /<@!?(\d{17,20})>|(?<!\d)(\d{17,20})(?!\d)/.exec(line);
    if (id) {
      res.userId = id[1] ?? id[2];
      rest = line.replace(id[0], ' ');
    } else {
      const m = /^@?(.+?)\s*[;\t]\s*(.+)$/.exec(line);
      if (!m) return [res];
      res.name = m[1]!.trim();
      rest = m[2]!;
    }
    const num = String.raw`\d{1,3}(?:[.,']\d{3})+|\d+`;
    const xp =
      new RegExp(`(${num})(?![\\d.,]*[kKmM])\\s*(?:XP|EP)\\b`, 'i').exec(rest) ??
      new RegExp(`\\b(?:XP|EP)\\s*:?\\s*(${num})(?![\\d.,]*[kKmM\\d])`, 'i').exec(rest);
    const level = /\b(?:level|lvl|lv)\.?\s*:?\s*(\d{1,4})\b/i.exec(rest);
    const bare = new RegExp(`^[\\s;:|,\\-–]*(${num})\\s*$`).exec(rest);
    if (xp) res.xp = toNumber(xp[1]!);
    else if (level) res.level = Number(level[1]);
    else if (bare) res.xp = toNumber(bare[1]!);
    return [res];
  });
}

/* ---------------------------------------------------------------- Reaction Roles -------------- */

/** Ordnet Emojis Rollen zu, wenn beide in derselben Textzeile stehen. Kein Treffer = null. */
export function guessReactionRoles(
  text: string,
  emojis: string[],
  roles: { id: string; name: string }[],
): Record<string, string | null> {
  const lines = text.split('\n').map((l) => l.replace(/\uFE0F/g, ''));
  const plain = (s: string) =>
    s
      .toLowerCase()
      .replace(/[*_~`|>]/g, '')
      .replace(/^[\s:\-–—=•.]+|[\s:\-–—=•.]+$/g, '');
  return Object.fromEntries(
    emojis.map((emoji) => {
      const needle = emoji.replace(/\uFE0F/g, '');
      const hits = new Set<string>();
      for (const line of lines) {
        if (!line.includes(needle)) continue;
        // Mehrere Emojis in einer Zeile: Zuordnung wäre geraten
        if (emojis.some((e) => e !== emoji && line.includes(e.replace(/\uFE0F/g, '')))) continue;
        const mentions = [...line.matchAll(/<@&(\d+)>/g)].map((m) => m[1]!);
        if (mentions.length) mentions.forEach((id) => hits.add(id));
        else {
          const name = plain(line.replace(needle, ''));
          const same = roles.filter((r) => plain(r.name) === name);
          if (name && same.length === 1) hits.add(same[0]!.id);
        }
      }
      const [only] = hits;
      return [emoji, hits.size === 1 && roles.some((r) => r.id === only) ? only! : null];
    }),
  );
}

export interface CarlOverviewEntry {
  messageId: string;
  /** Nur bekannt, wenn die Ausgabe einen Nachrichtenlink enthält. */
  channelId?: string;
  options: { emoji: string; roleId: string }[];
}

/** Vergleichsschlüssel: Server-Emojis über die ID, Unicode ohne Darstellungszeichen. */
export const emojiKey = (emoji: string) =>
  /^<a?:\w+:(\d+)>$/.exec(emoji)?.[1] ?? emoji.replace(/\uFE0F/g, '');

/** Liest `/reactionrole show`: je Nachricht eine Zeile mit der ID, darunter „Emoji @Rolle“. */
export function parseReactionRoleOverview(text: string): CarlOverviewEntry[] {
  const entries: CarlOverviewEntry[] = [];
  for (const line of text.split(/\r?\n/)) {
    const role = /<@&(\d{17,20})>/.exec(line);
    if (role) {
      const before = line.slice(0, role.index).trim();
      const emoji = /<a?:\w+:\d+>/.exec(before)?.[0] ?? before.split(/\s/).find((w) => EMOJI.test(w));
      const options = entries.at(-1)?.options;
      if (emoji && options && !options.some((o) => emojiKey(o.emoji) === emojiKey(emoji)))
        options.push({ emoji, roleId: role[1]! });
      continue;
    }
    const link = /\/channels\/\d+\/(\d{17,20})\/(\d{17,20})/.exec(line);
    const id = link?.[2] ?? /^\W*(\d{17,20})\W*$/.exec(line)?.[1];
    if (id) entries.push({ messageId: id, channelId: link?.[1], options: [] });
  }
  return entries.filter((e) => e.options.length > 0);
}

const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

export interface CarlReactionMessage {
  channelId: string;
  messageId: string;
  /** Text nur bei Bot-Nachrichten (Mitgliedernachrichten werden nicht im Dashboard angezeigt). */
  text: string | null;
  fromBot: boolean;
  reactions: { emoji: string; count: number; suggestedRoleId: string | null }[];
  /** Rollen stammen aus /reactionrole show und sind nicht geraten. */
  fromOverview: boolean;
  /** Bereits mit Yukora verknüpft. */
  linked: boolean;
}

export interface CarlReactionResult {
  messages: CarlReactionMessage[];
  /** IDs aus der Übersicht, die in keinem lesbaren Kanal gefunden wurden. */
  missing: string[];
}

export interface CarlLeaderboardEntry {
  userId: string;
  xp?: number;
  level?: number;
}
