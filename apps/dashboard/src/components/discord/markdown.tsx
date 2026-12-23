'use client';
import { t, type GuildMemberDTO } from '@nexora/shared';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useContext, type ReactNode } from 'react';
import { GuildContext } from '@/hooks/use-guild';
import { api } from '@/lib/api';
import { SAMPLE_USER_ID } from './variables';

interface Options {
  /** Titel und Feldnamen zeigen Formatierung und Emojis, aber keine Erwähnungen (wie in Discord). */
  mentions?: boolean;
}

export const memberKey = (guildId: string | undefined, userId: string) => [
  'guild',
  guildId,
  'member',
  userId,
];

/** Animierte Emojis bewegen sich nur mit `animated=true`. */
export const emojiUrl = (id: string, animated: boolean) =>
  `https://cdn.discordapp.com/emojis/${id}.webp?size=48${animated ? '&animated=true' : ''}`;

function Pill({ children, color }: { children: ReactNode; color?: number }) {
  const hex = color ? `#${color.toString(16).padStart(6, '0')}` : null;
  return (
    <span
      className={`rounded px-0.5 font-medium ${hex ? '' : 'bg-indigo-500/30 text-indigo-200'}`}
      style={hex ? { color: hex, background: `${hex}1a` } : undefined}
    >
      {children}
    </span>
  );
}

function UserMention({ id }: { id: string }) {
  const guildId = useContext(GuildContext)?.guildId;
  const sample = id === SAMPLE_USER_ID;
  const { data } = useQuery({
    queryKey: memberKey(guildId, id),
    queryFn: () => api<GuildMemberDTO>(`/guilds/${guildId}/members/${id}`),
    enabled: Boolean(guildId) && !sample,
    staleTime: Infinity,
    retry: false,
  });
  return <Pill>{sample ? '@Alex' : data ? `@${data.displayName}` : t('@Benutzer')}</Pill>;
}

function Mention({ kind, id }: { kind: string; id: string }) {
  const meta = useContext(GuildContext)?.meta;
  if (kind === '#') {
    const channel = meta?.channels.find((c) => c.id === id);
    return <Pill>{channel ? `#${channel.name}` : t('#unbekannt')}</Pill>;
  }
  if (kind === '@&') {
    const role = meta?.roles.find((r) => r.id === id);
    return <Pill color={role?.color}>{role ? `@${role.name}` : t('@unbekannte-rolle')}</Pill>;
  }
  return <UserMention id={id} />;
}

/**
 * Sehr kleiner, sicherer Markdown-Renderer für die Vorschau (Teilmenge von Discord-Markdown).
 * Erzeugt ausschließlich React-Knoten – kein HTML-Parsing, daher XSS-sicher.
 */
const RULES: {
  re: RegExp;
  mention?: boolean;
  render: (m: RegExpExecArray, key: number, o: Options) => ReactNode;
}[] = [
  {
    re: /```(?:\w+\n)?([\s\S]+?)```/,
    render: (m, k) => (
      <pre key={k} className="my-1 whitespace-pre-wrap rounded bg-black/30 p-2 font-mono text-xs">
        {m[1]!.replace(/^\n|\n$/g, '')}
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
  {
    re: /\*\*\*([\s\S]+?)\*\*\*/,
    render: (m, k, o) => (
      <strong key={k}>
        <em>{renderInline(m[1]!, o)}</em>
      </strong>
    ),
  },
  { re: /\*\*([\s\S]+?)\*\*/, render: (m, k, o) => <strong key={k}>{renderInline(m[1]!, o)}</strong> },
  { re: /__([\s\S]+?)__/, render: (m, k, o) => <u key={k}>{renderInline(m[1]!, o)}</u> },
  { re: /\*([^*\n]+)\*/, render: (m, k, o) => <em key={k}>{renderInline(m[1]!, o)}</em> },
  { re: /(?<!\w)_([^_\n]+)_(?!\w)/, render: (m, k, o) => <em key={k}>{renderInline(m[1]!, o)}</em> },
  { re: /~~([\s\S]+?)~~/, render: (m, k, o) => <s key={k}>{renderInline(m[1]!, o)}</s> },
  {
    re: /\|\|([\s\S]+?)\|\|/,
    render: (m, k, o) => (
      <span key={k} className="rounded bg-black/40 px-0.5">
        {renderInline(m[1]!, o)}
      </span>
    ),
  },
  {
    re: /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/,
    render: (m, k, o) => (
      <a key={k} href={m[2]} target="_blank" rel="noopener noreferrer nofollow">
        {renderInline(m[1]!, { ...o, mentions: false })}
      </a>
    ),
  },
  {
    re: /<(a?):(\w{2,32}):(\d{17,20})>/,
    render: (m, k) => (
      <img
        key={k}
        src={emojiUrl(m[3]!, m[1] === 'a')}
        alt={`:${m[2]}:`}
        title={`:${m[2]}:`}
        className="inline-block size-[1.375em] object-contain align-bottom"
      />
    ),
  },
  {
    re: /<(@[!&]?|#)(\d{17,20})>/,
    mention: true,
    render: (m, k) => <Mention key={k} kind={m[1]!} id={m[2]!} />,
  },
  { re: /@everyone|@here/, mention: true, render: (m, k) => <Pill key={k}>{m[0]}</Pill> },
  {
    re: /https?:\/\/[^\s<]+/,
    render: (m, k) => (
      <a key={k} href={m[0]} target="_blank" rel="noopener noreferrer nofollow">
        {m[0]}
      </a>
    ),
  },
];

/** Formatierung innerhalb einer Zeile; Überschriften, Zitate und Listen übernimmt `renderMarkdown`. */
export function renderInline(text: string, options: Options = {}): ReactNode {
  const rules = options.mentions === false ? RULES.filter((r) => !r.mention) : RULES;
  const out: ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length > 0) {
    let best: { idx: number; m: RegExpExecArray; rule: (typeof RULES)[number] } | null = null;
    for (const rule of rules) {
      const m = rule.re.exec(rest);
      if (m && (best === null || m.index < best.idx)) best = { idx: m.index, m, rule };
    }
    if (!best) {
      out.push(<Fragment key={key}>{rest}</Fragment>);
      break;
    }
    if (best.idx > 0) out.push(<Fragment key={key++}>{rest.slice(0, best.idx)}</Fragment>);
    out.push(best.rule.render(best.m, key++, options));
    rest = rest.slice(best.idx + best.m[0].length);
  }
  return out;
}

const HEADING = ['text-xl font-bold', 'text-lg font-bold', 'text-base font-bold'];

function renderBlock(line: string, key: number): ReactNode | null {
  let m = /^(#{1,3}) +(\S.*)$/.exec(line);
  if (m)
    return (
      <div key={key} className={`text-white ${HEADING[m[1]!.length - 1]}`}>
        {renderInline(m[2]!)}
      </div>
    );
  m = /^-# +(\S.*)$/.exec(line);
  if (m)
    return (
      <div key={key} className="text-xs" style={{ color: 'var(--dp-muted)' }}>
        {renderInline(m[1]!)}
      </div>
    );
  m = /^> (.*)$/.exec(line);
  if (m)
    return (
      <div key={key} className="min-h-[1.4em] border-l-4 border-white/25 pl-3">
        {renderInline(m[1]!)}
      </div>
    );
  m = /^( *)[-*] +(\S.*)$/.exec(line);
  if (m)
    return (
      <div key={key} className="flex gap-2" style={{ paddingLeft: `${m[1]!.length * 0.5 + 0.5}em` }}>
        <span aria-hidden>•</span>
        <span className="min-w-0">{renderInline(m[2]!)}</span>
      </div>
    );
  return null;
}

/** Vollständige Darstellung für Nachrichtentext, Embed-Beschreibung und Feldwerte. */
export function renderMarkdown(text: string): ReactNode {
  const out: ReactNode[] = [];
  let key = 0;
  let plain: string[] = [];
  const flush = () => {
    if (plain.length) out.push(<Fragment key={key++}>{renderInline(plain.join('\n'))}</Fragment>);
    plain = [];
  };
  let inCode = false;
  for (const line of text.split('\n')) {
    const block = inCode ? null : renderBlock(line, key);
    if (block) {
      flush();
      out.push(block);
      key++;
    } else plain.push(line);
    if ((line.split('```').length - 1) % 2) inCode = !inCode;
  }
  flush();
  return out;
}
