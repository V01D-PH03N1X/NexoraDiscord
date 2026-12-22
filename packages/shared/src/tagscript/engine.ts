/**
 * Nexora TagScript – eine sichere, Turing-unvollständige Template-Sprache.
 *
 * Syntax: Blöcke in geschweiften Klammern `{name}`, `{name(param)}`, `{name(param):payload}`.
 * Blöcke können verschachtelt werden; innere Blöcke werden zuerst ausgewertet.
 *
 * Sicherheit:
 *  - Kein Zugriff auf JavaScript-Objekte oder eval; nur explizit registrierte Blöcke.
 *  - Harte Limits für Auswertungsschritte, Rekursionstiefe und Ausgabelänge.
 *  - Mathematik über einen eigenen Parser ohne Funktionsaufrufe.
 *  - @everyone/@here werden standardmäßig neutralisiert, Rollen-Pings nur über explizite Erlaubnis.
 */

import { t } from '@nexora/shared';
export interface TagUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  createdAt: Date;
  joinedAt?: Date | null;
  roleIds?: string[];
  bot?: boolean;
}

export interface TagContext {
  user: TagUser;
  /** Zielbenutzer (z. B. bei Befehlen mit Argument), sonst = user. */
  target?: TagUser;
  guild: {
    id: string;
    name: string;
    memberCount: number;
    iconUrl: string | null;
    ownerId: string;
    createdAt: Date;
  };
  channel?: { id: string; name: string; topic?: string | null };
  /** Argumente des Aufrufs (bei Custom Commands). */
  args?: string[];
  /** Zusätzliche einfache Variablen (z. B. level, rule, position). */
  vars?: Record<string, string | number>;
  /** Deterministischer Zufall für Tests. */
  rng?: () => number;
  now?: Date;
}

export interface TagOptions {
  maxSteps?: number;
  maxOutput?: number;
  maxDepth?: number;
  allowEveryone?: boolean;
}

export interface TagResult {
  output: string;
  /** Aktionen, die ein Aufrufer ausführen kann (z. B. Antwort per DM, Nachricht löschen). */
  actions: {
    dm: boolean;
    deleteTrigger: boolean;
    silent: boolean;
    redirectChannelId?: string;
    addRoleIds: string[];
    removeRoleIds: string[];
    requireRoleIds: string[];
    blacklistRoleIds: string[];
    reactions: string[];
  };
  /** Bedingungen wie {require} nicht erfüllt -> Ausgabe nicht senden. */
  blocked: boolean;
  blockedMessage?: string;
  steps: number;
}

class TagLimitError extends Error {}

type BlockFn = (call: BlockCall, st: State, depth: number) => string | null;

interface BlockCall {
  name: string;
  param: string | null;
  payload: string | null;
}

interface State {
  ctx: TagContext;
  opts: Required<TagOptions>;
  steps: number;
  variables: Map<string, string>;
  result: TagResult;
  rng: () => number;
  /** Gesetzt durch {break}: ersetzt die gesamte Ausgabe. */
  override: string | null;
}

/* ---------------------------------------------------------------- Parser ---------------------- */

/**
 * Wertet einen Template-String aus. Unbekannte Blöcke bleiben unverändert stehen,
 * damit normale geschweifte Klammern in Texten möglich sind.
 */
function interpret(input: string, st: State, depth: number): string {
  if (depth > st.opts.maxDepth) throw new TagLimitError(t('Maximale Verschachtelungstiefe erreicht'));
  let out = '';
  let i = 0;
  while (i < input.length) {
    const ch = input[i]!;
    if (ch === '\\' && (input[i + 1] === '{' || input[i + 1] === '}')) {
      out += input[i + 1];
      i += 2;
      continue;
    }
    if (ch !== '{') {
      out += ch;
      i++;
      continue;
    }
    const end = findClosing(input, i);
    if (end === -1) {
      out += input.slice(i);
      break;
    }
    const raw = input.slice(i + 1, end);
    const replaced = evaluateBlock(raw, st, depth);
    out += replaced ?? `{${raw}}`;
    if (out.length > st.opts.maxOutput) throw new TagLimitError(t('Maximale Ausgabelänge erreicht'));
    i = end + 1;
  }
  return out;
}

function findClosing(s: string, start: number): number {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Zerlegt `name(param):payload` – Klammern/Doppelpunkte innerhalb verschachtelter Blöcke werden ignoriert. */
function splitBlock(raw: string): { name: string; param: string | null; payload: string | null } | null {
  const m = /^\s*([a-zA-Z_][\w.]*)/.exec(raw);
  if (!m) return null;
  const name = m[1]!.toLowerCase();
  let i = m[0].length;
  let param: string | null = null;
  if (raw[i] === '(') {
    let depth = 0;
    let j = i;
    for (; j < raw.length; j++) {
      const c = raw[j];
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '(' && depth >= 0) depth++;
      else if (c === ')') {
        depth--;
        if (depth === 0) break;
      }
    }
    if (j >= raw.length) return null;
    param = raw.slice(i + 1, j);
    i = j + 1;
  }
  let payload: string | null = null;
  if (raw[i] === ':') payload = raw.slice(i + 1);
  else if (raw.slice(i).trim() !== '') return null;
  return { name, param, payload };
}

function evaluateBlock(raw: string, st: State, depth: number): string | null {
  const parts = splitBlock(raw);
  if (!parts) return null;
  const fn = BLOCKS[parts.name];
  const isVariable = st.variables.has(parts.name);
  if (!fn && !isVariable) return null;
  st.steps++;
  if (st.steps > st.opts.maxSteps) throw new TagLimitError(t('Maximale Auswertungsschritte erreicht'));
  const bare = parts.param === null && parts.payload === null;
  if (!fn || (isVariable && bare && YIELDS_TO_VARIABLE.has(parts.name))) return st.variables.get(parts.name)!;
  // Lazy-Blöcke werten Parameter/Payload selbst aus (Bedingungen).
  if (LAZY.has(parts.name)) return fn({ ...parts }, st, depth);
  const call: BlockCall = {
    name: parts.name,
    param: parts.param === null ? null : interpret(parts.param, st, depth + 1),
    payload: parts.payload === null ? null : interpret(parts.payload, st, depth + 1),
  };
  return fn(call, st, depth);
}

/* ---------------------------------------------------------------- Mathe ----------------------- */

/** Sicherer Rechenparser: + - * / % ^, Klammern, Dezimalzahlen. */
export function safeMath(expr: string): number {
  const tokens = expr.match(/\d+(?:\.\d+)?|[-+*/%^()]/g);
  if (!tokens || tokens.join('') !== expr.replace(/\s+/g, '')) throw new Error(t('Ungültiger Ausdruck'));
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const parsePrimary = (): number => {
    const item = next();
    if (item === '(') {
      const v = parseAdd();
      if (next() !== ')') throw new Error(t('Fehlende Klammer'));
      return v;
    }
    if (item === '-') return -parsePrimary();
    if (item === '+') return parsePrimary();
    if (item === undefined || Number.isNaN(Number(item))) throw new Error(t('Zahl erwartet'));
    return Number(item);
  };
  const parsePow = (): number => {
    const base = parsePrimary();
    if (peek() === '^') {
      next();
      return base ** parsePow();
    }
    return base;
  };
  const parseMul = (): number => {
    let v = parsePow();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const r = parsePow();
      v = op === '*' ? v * r : op === '/' ? v / r : v % r;
    }
    return v;
  };
  const parseAdd = (): number => {
    let v = parseMul();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const r = parseMul();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  };
  const value = parseAdd();
  if (pos !== tokens.length) throw new Error(t('Unerwartetes Zeichen'));
  if (!Number.isFinite(value)) throw new Error(t('Ergebnis ungültig'));
  return value;
}

function compare(expr: string): boolean {
  const m = /^(.*?)(==|!=|>=|<=|>|<)(.*)$/s.exec(expr);
  if (!m) {
    const v = expr.trim().toLowerCase();
    return v !== '' && v !== 'false' && v !== '0';
  }
  const [, a = '', op, b = ''] = m;
  const left = a.trim();
  const right = b.trim();
  const ln = Number(left);
  const rn = Number(right);
  const numeric = left !== '' && right !== '' && !Number.isNaN(ln) && !Number.isNaN(rn);
  switch (op) {
    case '==':
      return numeric ? ln === rn : left === right;
    case '!=':
      return numeric ? ln !== rn : left !== right;
    case '>':
      return numeric && ln > rn;
    case '<':
      return numeric && ln < rn;
    case '>=':
      return numeric && ln >= rn;
    case '<=':
      return numeric && ln <= rn;
    default:
      return false;
  }
}

/* ---------------------------------------------------------------- Blöcke ---------------------- */

function userAttr(u: TagUser, attr: string | null): string {
  switch ((attr ?? 'name').trim().toLowerCase()) {
    case 'id':
      return u.id;
    case 'mention':
      return `<@${u.id}>`;
    case 'name':
    case 'username':
      return u.username;
    case 'nick':
    case 'displayname':
      return u.displayName;
    case 'avatar':
      return u.avatarUrl;
    case 'created_at':
    case 'createdat':
      return `<t:${Math.floor(u.createdAt.getTime() / 1000)}:F>`;
    case 'joined_at':
    case 'joinedat':
      return u.joinedAt ? `<t:${Math.floor(u.joinedAt.getTime() / 1000)}:F>` : '';
    case 'roleids':
      return (u.roleIds ?? []).join(',');
    case 'bot':
      return String(Boolean(u.bot));
    default:
      return u.username;
  }
}

const roleList = (s: string | null) => (s ?? '').split(/[,\s]+/).filter((x) => /^\d{17,20}$/.test(x));

/** Listen werden an ~ getrennt; nur ohne ~ gilt das Komma als Trenner. */
const splitList = (s: string) => s.split(s.includes('~') ? '~' : ',');

const LAZY = new Set(['if', 'and', 'or', 'break']);

/** Später ergänzte Blöcke: Bestehende Vorlagen können gleichnamige Variablen nutzen, die gehen dann vor. */
const YIELDS_TO_VARIABLE = new Set(['break', 'join', 'ord', 'list', 'cycle', 'in', 'contains', 'unix']);

const BLOCKS: Record<string, BlockFn> = {
  user: (c, st) => userAttr(st.ctx.user, c.param),
  target: (c, st) => userAttr(st.ctx.target ?? st.ctx.user, c.param),
  member: (c, st) => userAttr(st.ctx.user, c.param),
  server: (c, st) => {
    const g = st.ctx.guild;
    switch ((c.param ?? 'name').trim().toLowerCase()) {
      case 'id':
        return g.id;
      case 'icon':
        return g.iconUrl ?? '';
      case 'members':
      case 'membercount':
        return String(g.memberCount);
      case 'owner':
        return `<@${g.ownerId}>`;
      case 'created_at':
        return `<t:${Math.floor(g.createdAt.getTime() / 1000)}:F>`;
      default:
        return g.name;
    }
  },
  membercount: (_c, st) => String(st.ctx.guild.memberCount),
  channel: (c, st) => {
    const ch = st.ctx.channel;
    if (!ch) return '';
    switch ((c.param ?? 'name').trim().toLowerCase()) {
      case 'id':
        return ch.id;
      case 'mention':
        return `<#${ch.id}>`;
      case 'topic':
        return ch.topic ?? '';
      default:
        return ch.name;
    }
  },
  args: (c, st) => {
    const args = st.ctx.args ?? [];
    if (c.param === null) return args.join(' ');
    const from = /^\s*([1-9]\d*)\+\s*$/.exec(c.param);
    if (from) return args.slice(Number(from[1]) - 1).join(' ');
    const n = Number(c.param);
    if (!Number.isInteger(n)) return '';
    return n === 0 ? args.join(' ') : (args[n - 1] ?? '');
  },
  argcount: (_c, st) => String((st.ctx.args ?? []).length),
  var: (c, st) => {
    if (!c.param) return '';
    const name = c.param.trim().toLowerCase();
    if (!/^[a-z_]\w{0,31}$/.test(name)) return '';
    if (st.variables.size >= 50 && !st.variables.has(name)) throw new TagLimitError(t('Zu viele Variablen'));
    st.variables.set(name, (c.payload ?? '').slice(0, 2000));
    return '';
  },
  math: (c) => {
    try {
      const v = safeMath(c.payload ?? c.param ?? '');
      return String(Math.round(v * 1e6) / 1e6);
    } catch {
      return '[Rechenfehler]';
    }
  },
  random: (c, st) => {
    const items = splitList(c.payload ?? c.param ?? '').filter((s) => s.length > 0);
    if (items.length === 0) return '';
    return items[Math.floor(st.rng() * items.length)]!.trim();
  },
  range: (c, st) => {
    const m = /^\s*(-?\d+)\s*-\s*(-?\d+)\s*$/.exec(c.payload ?? c.param ?? '');
    if (!m) return '';
    const lo = Math.min(Number(m[1]), Number(m[2]));
    const hi = Math.max(Number(m[1]), Number(m[2]));
    return String(lo + Math.floor(st.rng() * (hi - lo + 1)));
  },
  '50': (c, st) => (st.rng() < 0.5 ? (c.payload ?? '') : ''),
  upper: (c) => (c.payload ?? c.param ?? '').toUpperCase(),
  lower: (c) => (c.payload ?? c.param ?? '').toLowerCase(),
  length: (c) => String((c.payload ?? c.param ?? '').length),
  replace: (c) => {
    // {replace(alt,neu):text}
    const [from = '', to = ''] = (c.param ?? '').split(',');
    if (!from) return c.payload ?? '';
    return (c.payload ?? '').split(from).join(to);
  },
  join: (c) => (c.payload ?? '').split(' ').join(c.param ?? ''),
  ord: (c) => {
    const raw = (c.payload ?? c.param ?? '').trim();
    if (!/^\d+$/.test(raw)) return raw;
    const n = Number(raw);
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
    return `${raw}${suffix}`;
  },
  list: (c) => {
    const i = Number(c.param);
    return Number.isInteger(i) && i >= 0 ? (splitList(c.payload ?? '')[i]?.trim() ?? '') : '';
  },
  cycle: (c) => {
    const items = splitList(c.payload ?? '');
    const i = Number(c.param);
    if (!Number.isInteger(i)) return '';
    return items[((i % items.length) + items.length) % items.length]!.trim();
  },
  in: (c) => String((c.payload ?? '').includes(c.param ?? '')),
  contains: (c) => String((c.payload ?? '').split(/[\s,]+/).includes((c.param ?? '').trim())),
  unix: (_c, st) => String(Math.floor((st.ctx.now ?? new Date()).getTime() / 1000)),
  urlencode: (c) => encodeURIComponent(c.payload ?? c.param ?? ''),
  time: (c, st) => {
    const now = st.ctx.now ?? new Date();
    const style = (c.param ?? 'f').trim();
    return /^[tTdDfFR]$/.test(style) ? `<t:${Math.floor(now.getTime() / 1000)}:${style}>` : now.toISOString();
  },
  // Aktionsblöcke
  dm: (_c, st) => {
    st.result.actions.dm = true;
    return '';
  },
  delete: (_c, st) => {
    st.result.actions.deleteTrigger = true;
    return '';
  },
  silent: (_c, st) => {
    st.result.actions.silent = true;
    return '';
  },
  redirect: (c, st) => {
    const id = (c.param ?? '').replace(/[<#>]/g, '').trim();
    if (/^\d{17,20}$/.test(id)) st.result.actions.redirectChannelId = id;
    return '';
  },
  react: (c, st) => {
    const emojis = (c.param ?? c.payload ?? '').split(/\s+/).filter(Boolean).slice(0, 5);
    st.result.actions.reactions.push(...emojis);
    return '';
  },
  addrole: (c, st) => {
    st.result.actions.addRoleIds.push(...roleList(c.param ?? c.payload));
    return '';
  },
  removerole: (c, st) => {
    st.result.actions.removeRoleIds.push(...roleList(c.param ?? c.payload));
    return '';
  },
  require: (c, st) => {
    const ids = roleList(c.param);
    st.result.actions.requireRoleIds.push(...ids);
    const roles = new Set(st.ctx.user.roleIds ?? []);
    if (ids.length > 0 && !ids.some((id) => roles.has(id))) {
      st.result.blocked = true;
      st.result.blockedMessage = c.payload ?? undefined;
    }
    return '';
  },
  blacklist: (c, st) => {
    const ids = roleList(c.param);
    st.result.actions.blacklistRoleIds.push(...ids);
    const roles = new Set(st.ctx.user.roleIds ?? []);
    if (ids.some((id) => roles.has(id))) {
      st.result.blocked = true;
      st.result.blockedMessage = c.payload ?? undefined;
    }
    return '';
  },
  // Lazy: {if(bedingung):dann|sonst}
  if: (c, st, depth) => {
    const cond = interpret(c.param ?? '', st, depth + 1);
    const [thenPart = '', elsePart = ''] = splitTopLevel(c.payload ?? '', '|');
    return interpret(compare(cond) ? thenPart : elsePart, st, depth + 1);
  },
  break: (c, st, depth) => {
    if (compare(interpret(c.param ?? '', st, depth + 1)))
      st.override ??= interpret(c.payload ?? '', st, depth + 1);
    return '';
  },
  and: (c, st, depth) => {
    const conds = splitTopLevel(c.param ?? '', '|').map((p) => compare(interpret(p, st, depth + 1)));
    const [thenPart = '', elsePart = ''] = splitTopLevel(c.payload ?? '', '|');
    return interpret(conds.every(Boolean) ? thenPart : elsePart, st, depth + 1);
  },
  or: (c, st, depth) => {
    const conds = splitTopLevel(c.param ?? '', '|').map((p) => compare(interpret(p, st, depth + 1)));
    const [thenPart = '', elsePart = ''] = splitTopLevel(c.payload ?? '', '|');
    return interpret(conds.some(Boolean) ? thenPart : elsePart, st, depth + 1);
  },
};

function splitTopLevel(s: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '{') depth++;
    else if (c === '}') depth--;
    if (c === sep && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/** Neutralisiert Massen-Pings. */
export function sanitizeMentions(text: string): string {
  return text.replace(/@(everyone|here)/g, '@​$1');
}

export function renderTagScript(template: string, ctx: TagContext, options: TagOptions = {}): TagResult {
  const opts: Required<TagOptions> = {
    maxSteps: options.maxSteps ?? 2000,
    maxOutput: options.maxOutput ?? 4000,
    maxDepth: options.maxDepth ?? 20,
    allowEveryone: options.allowEveryone ?? false,
  };
  const result: TagResult = {
    output: '',
    actions: {
      dm: false,
      deleteTrigger: false,
      silent: false,
      addRoleIds: [],
      removeRoleIds: [],
      requireRoleIds: [],
      blacklistRoleIds: [],
      reactions: [],
    },
    blocked: false,
    steps: 0,
  };
  const variables = new Map<string, string>();
  for (const [k, v] of Object.entries(ctx.vars ?? {})) variables.set(k.toLowerCase(), String(v));
  const st: State = { ctx, opts, steps: 0, variables, result, rng: ctx.rng ?? Math.random, override: null };
  try {
    let out = interpret(template, st, 0);
    out = (st.override ?? out).trim();
    if (!opts.allowEveryone) out = sanitizeMentions(out);
    result.output = out.slice(0, opts.maxOutput);
  } catch (err) {
    if (err instanceof TagLimitError)
      result.output = t('⚠️ TagScript-Fehler: {message}', { message: err.message });
    else throw err;
  }
  result.steps = st.steps;
  return result;
}

/** Namen aller Blöcke, die die Engine auswertet. */
export const TAGSCRIPT_BLOCKS: ReadonlySet<string> = new Set(Object.keys(BLOCKS));

/** Liste dokumentierter Blöcke für die Dashboard-Hilfe. */
export const TAGSCRIPT_REFERENCE: { block: string; description: string }[] = [
  {
    block: '{user}',
    description:
      'Name des Benutzers; {user(mention)}, {user(id)}, {user(avatar)}, {user(nick)}, {user(created_at)}',
  },
  {
    block: '{target}',
    description: 'Zielbenutzer (erstes erwähntes Mitglied), gleiche Attribute wie {user}',
  },
  {
    block: '{server}',
    description: 'Servername; {server(id)}, {server(members)}, {server(icon)}, {server(owner)}',
  },
  { block: '{membercount}', description: 'Aktuelle Mitgliederzahl' },
  { block: '{channel}', description: 'Kanalname; {channel(mention)}, {channel(id)}, {channel(topic)}' },
  {
    block: '{args}',
    description: 'Alle Argumente; {args(1)} erstes Argument; {args(2+)} ab dem zweiten; {argcount}',
  },
  { block: '{var(name):wert}', description: 'Variable setzen, danach mit {name} verwenden' },
  { block: '{math:1+2*3}', description: 'Berechnung (+ - * / % ^ und Klammern)' },
  { block: '{random:a~b~c}', description: 'Zufällige Auswahl' },
  { block: '{range:1-100}', description: 'Zufallszahl im Bereich' },
  {
    block: '{if(a==b):dann|sonst}',
    description: 'Bedingung mit ==, !=, >, <, >=, <=; {and(..|..)}, {or(..|..)}',
  },
  { block: '{break(a==b):text}', description: 'Trifft die Bedingung zu, wird nur dieser Text gesendet' },
  {
    block: '{list(0):a~b~c} {cycle(4):a~b~c}',
    description: 'Eintrag an einer Position (ab 0); cycle beginnt am Ende wieder von vorn',
  },
  {
    block: '{in(wort):text} {contains(wort):text}',
    description: 'true/false: kommt als Teiltext bzw. als ganzes Wort vor',
  },
  { block: '{join(_):text} {ord:3}', description: 'Leerzeichen ersetzen / englische Ordnungszahl (3rd)' },
  { block: '{unix}', description: 'Aktuelle Unix-Zeit in Sekunden' },
  { block: '{upper:text} {lower:text}', description: 'Groß-/Kleinschreibung' },
  { block: '{replace(alt,neu):text}', description: 'Text ersetzen' },
  { block: '{time(R)}', description: 'Aktueller Zeitstempel im Discord-Format (t,T,d,D,f,F,R)' },
  { block: '{dm} {delete} {silent}', description: 'Antwort per DM / Aufruf löschen / keine Antwort' },
  { block: '{redirect(#kanal)}', description: 'Antwort in einen anderen Kanal senden' },
  { block: '{react(😀)}', description: 'Auf den Aufruf reagieren' },
  { block: '{require(rollenId):Meldung}', description: 'Nur mit einer der Rollen ausführbar' },
  { block: '{blacklist(rollenId):Meldung}', description: 'Mit diesen Rollen nicht ausführbar' },
  {
    block: '{addrole(rollenId)} {removerole(rollenId)}',
    description: 'Rollen beim Aufrufer ändern (Rolle muss unter der Bot-Rolle liegen)',
  },
];
