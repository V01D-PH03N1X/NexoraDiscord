import { Fragment, type ReactNode } from 'react';
import { t } from '@nexora/shared';

/**
 * Sehr kleiner, sicherer Markdown-Renderer für die Vorschau (Teilmenge von Discord-Markdown).
 * Erzeugt ausschließlich React-Knoten – kein HTML-Parsing, daher XSS-sicher.
 */
const RULES: { re: RegExp; render: (m: RegExpExecArray, key: number) => ReactNode }[] = [
  {
    re: /```(?:\w+\n)?([\s\S]+?)```/,
    render: (m, k) => (
      <pre key={k} className="my-1 whitespace-pre-wrap rounded bg-black/30 p-2 font-mono text-xs">
        {m[1]}
      </pre>
    ),
  },
  {
    re: /`([^`]+)`/,
    render: (m, k) => (
      <code key={k} className="rounded bg-black/30 px-1 font-mono text-[0.85em]">
        {m[1]}
      </code>
    ),
  },
  { re: /\*\*([\s\S]+?)\*\*/, render: (m, k) => <strong key={k}>{renderMarkdown(m[1]!)}</strong> },
  { re: /__([\s\S]+?)__/, render: (m, k) => <u key={k}>{renderMarkdown(m[1]!)}</u> },
  { re: /\*([^*\n]+)\*/, render: (m, k) => <em key={k}>{renderMarkdown(m[1]!)}</em> },
  { re: /~~([\s\S]+?)~~/, render: (m, k) => <s key={k}>{renderMarkdown(m[1]!)}</s> },
  {
    re: /\|\|([\s\S]+?)\|\|/,
    render: (m, k) => (
      <span key={k} className="rounded bg-black/40 px-0.5">
        {renderMarkdown(m[1]!)}
      </span>
    ),
  },
  {
    re: /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/,
    render: (m, k) => (
      <a key={k} href={m[2]} target="_blank" rel="noopener noreferrer nofollow">
        {m[1]}
      </a>
    ),
  },
  {
    re: /<(@[!&]?|#)(\d{17,20})>|(@everyone|@here)/,
    render: (m, k) => (
      <span key={k} className="rounded bg-indigo-500/30 px-0.5 text-indigo-200">
        {m[3] ?? (m[1] === '#' ? t('#kanal') : m[1] === '@&' ? t('@Rolle') : t('@Benutzer'))}
      </span>
    ),
  },
  {
    re: /https?:\/\/[^\s<]+/,
    render: (m, k) => (
      <a key={k} href={m[0]} target="_blank" rel="noopener noreferrer nofollow">
        {m[0]}
      </a>
    ),
  },
];

export function renderMarkdown(text: string): ReactNode {
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length > 0) {
    let best: { idx: number; m: RegExpExecArray; rule: (typeof RULES)[number] } | null = null;
    for (const rule of RULES) {
      const m = rule.re.exec(rest);
      if (m && (best === null || m.index < best.idx)) best = { idx: m.index, m, rule };
    }
    if (!best) {
      out.push(<Fragment key={key}>{rest}</Fragment>);
      break;
    }
    if (best.idx > 0) out.push(<Fragment key={key++}>{rest.slice(0, best.idx)}</Fragment>);
    out.push(best.rule.render(best.m, key++));
    rest = rest.slice(best.idx + best.m[0].length);
  }
  return out;
}

/** Ersetzt gängige TagScript-Variablen durch Beispielwerte für die Vorschau. */
export function previewVariables(text: string, guildName = t('Mein Server')): string {
  return text
    .replace(/\{user\(mention\)\}|\{user\}/g, '@Alex')
    .replace(/\{user\(name\)\}|\{user\(username\)\}/g, 'Alex')
    .replace(/\{user\(id\)\}/g, '123456789012345678')
    .replace(/\{server\(name\)\}|\{server\}/g, guildName)
    .replace(/\{membercount\}|\{server\(membercount\)\}/g, '1.337')
    .replace(/\{channel\(mention\)\}|\{channel\}/g, '#allgemein')
    .replace(/\{level\}/g, '5')
    .replace(/\{rule\}/g, 'Spam');
}
