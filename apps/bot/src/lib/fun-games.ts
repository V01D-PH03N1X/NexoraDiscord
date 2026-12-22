/** Reine Spiellogik ohne Discord – dadurch leicht testbar. */
export const RPS = ['rock', 'paper', 'scissors'] as const;
export type RpsChoice = (typeof RPS)[number];
export const isRps = (v: string): v is RpsChoice => (RPS as readonly string[]).includes(v);

/** 0 = unentschieden, 1 = a gewinnt, 2 = b gewinnt */
export const rpsWinner = (a: RpsChoice, b: RpsChoice): 0 | 1 | 2 =>
  ((RPS.indexOf(a) - RPS.indexOf(b) + 3) % 3) as 0 | 1 | 2;

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
/** Feld als 9 Zeichen: `x`, `o` oder `-`. */
export function tttResult(board: string): 'x' | 'o' | 'draw' | null {
  for (const [a, b, c] of LINES as [number, number, number][])
    if (board[a] !== '-' && board[a] === board[b] && board[a] === board[c]) return board[a] as 'x' | 'o';
  return board.includes('-') ? null : 'draw';
}
/** Wer am Zug ist, ergibt sich aus der Anzahl der Züge (x beginnt). */
export const tttTurn = (board: string): 'x' | 'o' =>
  [...board].filter((c) => c !== '-').length % 2 === 0 ? 'x' : 'o';

/** Stabiler Wert 0–100 für einen Text (FNV-1a): dieselbe Eingabe ergibt immer dasselbe Ergebnis. */
export function stablePercent(input: string): number {
  let h = 0x811c9dc5;
  for (const ch of input.trim().toLowerCase()) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  return ((h ^ (h >>> 13)) >>> 0) % 101;
}

export function mockCase(s: string): string {
  let i = 0;
  return [...s].map((c) => (/\p{L}/u.test(c) ? (i++ % 2 ? c.toUpperCase() : c.toLowerCase()) : c)).join('');
}
export const reverseText = (s: string): string =>
  [...new Intl.Segmenter().segment(s)]
    .map((x) => x.segment)
    .reverse()
    .join('');
