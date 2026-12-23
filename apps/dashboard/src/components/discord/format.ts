/** Eine Textänderung: ersetzt `from`–`to` durch `text` und markiert danach `selStart`–`selEnd`. */
export interface TextEdit {
  from: number;
  to: number;
  text: string;
  selStart: number;
  selEnd: number;
}

/** Zählt, wie oft `ch` ab `i` in Richtung `step` direkt aufeinander folgt. */
function run(value: string, i: number, step: 1 | -1, ch: string): number {
  let n = 0;
  while (value[i + n * step] === ch) n++;
  return n;
}

/** Umschließt die Auswahl mit einem Markdown-Zeichen oder entfernt es, wenn es schon da ist. */
export function wrap(value: string, start: number, end: number, mark: string): TextEdit {
  // Leerzeichen am Rand bleiben außerhalb, sonst erkennt Discord die Formatierung nicht zuverlässig
  while (start < end && /\s/.test(value[start]!)) start++;
  while (end > start && /\s/.test(value[end - 1]!)) end--;
  const n = mark.length;
  const inner = value.slice(start, end);
  const ch = mark[0]!;
  const around = Math.min(run(value, start - 1, -1, ch), run(value, end, 1, ch));
  // * und ** teilen sich ein Zeichen: 1 = kursiv, 2 = fett, 3 = beides
  const active = mark === '*' ? around % 2 === 1 : around >= n;
  if (active && (inner || around === n))
    return { from: start - n, to: end + n, text: inner, selStart: start - n, selEnd: end - n };
  return { from: start, to: end, text: mark + inner + mark, selStart: start + n, selEnd: end + n };
}

/** Setzt ein Zeichen vor jede markierte Zeile oder entfernt es überall. */
export function prefixLines(value: string, start: number, end: number, prefix: string): TextEdit {
  const from = value.lastIndexOf('\n', start - 1) + 1;
  const next = value.indexOf('\n', end);
  const to = next === -1 ? value.length : next;
  const lines = value.slice(from, to).split('\n');
  const text = (
    lines.every((l) => l.startsWith(prefix))
      ? lines.map((l) => l.slice(prefix.length))
      : lines.map((l) => prefix + l)
  ).join('\n');
  return { from, to, text, selStart: from + text.length, selEnd: from + text.length };
}

export function code(value: string, start: number, end: number): TextEdit {
  const inner = value.slice(start, end);
  if (!inner.includes('\n')) return wrap(value, start, end, '`');
  return {
    from: start,
    to: end,
    text: `\`\`\`\n${inner}\n\`\`\``,
    selStart: start + 4,
    selEnd: start + 4 + inner.length,
  };
}

/** Link mit markierter Adresse, damit sie direkt eingefügt werden kann. */
export function link(value: string, start: number, end: number, fallback: string): TextEdit {
  const inner = value.slice(start, end) || fallback;
  const url = start + inner.length + 3;
  return { from: start, to: end, text: `[${inner}](https://)`, selStart: url, selEnd: url + 8 };
}

export function insert(start: number, end: number, text: string): TextEdit {
  return { from: start, to: end, text, selStart: start + text.length, selEnd: start + text.length };
}
