const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'i',
};

/** Normalisiert Text gegen einfache Umgehungsversuche (Diakritika, Leetspeak, Zero-Width, Wiederholungen). */
export function normalizeText(input: string): string {
  return (
    input
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u200b-\u200f\u2060\ufeff]/g, '')
      .toLowerCase()
      // Ziffern nur neben Buchstaben ersetzen, Sonderzeichen nur innerhalb von Wörtern
      .replace(/(?<=\p{L})[0134578]|[0134578](?=\p{L})/gu, (c) => LEET[c] ?? c)
      .replace(/(?<=[\p{L}\p{N}])[@$!|](?=[\p{L}\p{N}])/gu, (c) => LEET[c] ?? c)
      .replace(/(.)\1{2,}/g, '$1$1')
  );
}

const URL_RE =
  /\bhttps?:\/\/[^\s<>()]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|de|io|gg|xyz|ru|co|me|tv|ly|app|dev|info|biz|link|site|online|shop|club)\b(?:\/[^\s<>]*)?/gi;

export function extractDomains(content: string): string[] {
  const out: string[] = [];
  for (const m of content.matchAll(URL_RE)) {
    const raw = m[0].replace(/^https?:\/\//i, '');
    const host = raw
      .split(/[/?#:]/)[0]!
      .toLowerCase()
      .replace(/^www\./, '');
    if (host) out.push(host);
  }
  return out;
}

export function domainMatches(host: string, pattern: string): boolean {
  const p = pattern
    .toLowerCase()
    .replace(/^\*\./, '')
    .replace(/^www\./, '');
  return host === p || host.endsWith(`.${p}`);
}

const INVITE_RE =
  /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg|discord\.me|discord\.io)\/([a-z0-9-]{2,32})/gi;

export function extractInviteCodes(content: string): string[] {
  return [...content.matchAll(INVITE_RE)].map((m) => m[1]!);
}

const CUSTOM_EMOJI_RE = /<a?:\w{2,32}:\d{17,20}>/g;
const UNICODE_EMOJI_RE = /\p{Extended_Pictographic}/gu;

export function countEmojis(content: string): number {
  const custom = content.match(CUSTOM_EMOJI_RE)?.length ?? 0;
  const unicode = content.replace(CUSTOM_EMOJI_RE, '').match(UNICODE_EMOJI_RE)?.length ?? 0;
  return custom + unicode;
}

/** Anteil der Großbuchstaben an allen Buchstaben (0–100). */
export function capsPercent(content: string): { letters: number; percent: number } {
  const stripped = content.replace(/<a?:\w+:\d+>|<[@#][!&]?\d+>|https?:\/\/\S+/g, '');
  const letters = stripped.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return { letters: 0, percent: 0 };
  const upper = letters.filter((c) => c !== c.toLowerCase() && c === c.toUpperCase()).length;
  return { letters: letters.length, percent: Math.round((upper / letters.length) * 100) };
}

/** Anteil kombinierender Zeichen (Zalgo). */
export function combiningRatio(content: string): number {
  if (!content) return 0;
  // Absichtlich einzelne Kombinationszeichen zählen (Zalgo-Erkennung), nicht zusammengesetzte Grapheme.
  const combining =
    // eslint-disable-next-line no-misleading-character-class
    content.match(/[\u0300-\u036f\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/g)?.length ?? 0;
  return combining / content.length;
}
