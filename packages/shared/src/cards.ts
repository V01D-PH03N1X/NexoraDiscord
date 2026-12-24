import { t } from './i18n/index.js';

/**
 * Rang- und Willkommenskarten. Gezeichnet wird nur mit der Canvas-2D-Schnittstelle: Der Bot erzeugt damit
 * das Bild, das Dashboard mit demselben Code die Vorschau.
 */

export const CARD_PRESETS = {
  aurora: { label: 'Polarlicht', from: '#312e81', to: '#0f766e', accent: '#5eead4' },
  midnight: { label: 'Mitternacht', from: '#0f172a', to: '#312e81', accent: '#a5b4fc' },
  sunset: { label: 'Abendrot', from: '#7c2d12', to: '#831843', accent: '#fdba74' },
  forest: { label: 'Wald', from: '#14532d', to: '#1e293b', accent: '#86efac' },
  graphite: { label: 'Graphit', from: '#27272a', to: '#18181b', accent: '#e4e4e7' },
} as const;
export type CardPreset = keyof typeof CARD_PRESETS;
export const CARD_BACKGROUNDS = ['aurora', 'midnight', 'sunset', 'forest', 'graphite', 'image'] as const;
export type CardBackground = (typeof CARD_BACKGROUNDS)[number];

export const CARD_KINDS = ['rank', 'welcome'] as const;
export type CardKind = (typeof CARD_KINDS)[number];
/** Größe der Karten und damit auch der hochgeladenen Hintergründe. */
export const CARD_SIZE: Record<CardKind, { width: number; height: number }> = {
  rank: { width: 1000, height: 300 },
  welcome: { width: 1000, height: 360 },
};
export const CARD_IMAGE_MAX_BYTES = 1_000_000;

interface Gradient {
  addColorStop(offset: number, color: string): void;
}
/** Der Teil von CanvasRenderingContext2D, den die Karten brauchen (Browser und Bot erfüllen ihn). */
export interface CardContext {
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  font: string;
  textAlign: string;
  textBaseline: string;
  save(): void;
  restore(): void;
  beginPath(): void;
  clip(): void;
  fill(): void;
  stroke(): void;
  arc(x: number, y: number, r: number, from: number, to: number): void;
  roundRect(x: number, y: number, w: number, h: number, r: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): Gradient;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): Gradient;
  drawImage(image: never, x: number, y: number, w: number, h: number): void;
}

export interface CardImage {
  width: number;
  height: number;
}

export type CardWeight = 400 | 700;

export interface CardLook {
  background: CardBackground;
  /** Eigene Akzentfarbe; null = Farbe der Vorlage. */
  accent: string | null;
  /** Eigener Hintergrund, falls vorhanden und erlaubt; sonst greift die erste Vorlage. */
  image: CardImage | null;
  avatar: CardImage | null;
  /** Schriftfamilien für `ctx.font`, je nach Strichstärke. */
  font: (weight: CardWeight) => string;
}

export interface RankCardData {
  name: string;
  rank: number;
  level: number;
  current: number;
  needed: number;
  /** Zahlenformat, z. B. „de-DE“. */
  locale: string;
}

export interface WelcomeCardData {
  name: string;
  headline: string;
  subline: string;
}

const LETTER = /\p{L}/u;
const UNSUPPORTED =
  /[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\u0020-\u007e\u00a1-\u00bf€„“”‚‘’–—…•]/gu;

/**
 * Text, den die mitgelieferte Schrift darstellen kann: Zierschrift wird zu normalen Buchstaben, Emojis
 * fallen weg. Enthält ein Name Buchstaben anderer Schriften, gilt stattdessen `fallback` (der Benutzername).
 */
export function cardText(text: string, fallback?: string): string {
  const plain = text.normalize('NFKC');
  if (fallback !== undefined && (plain.match(UNSUPPORTED) ?? []).some((c) => LETTER.test(c)))
    return cardText(fallback);
  const clean = plain.replace(UNSUPPORTED, '').replace(/\s+/g, ' ').trim();
  return clean || (fallback === undefined ? '' : cardText(fallback));
}

function setFont(ctx: CardContext, look: CardLook, size: number, weight: CardWeight): void {
  ctx.font = `${weight} ${size}px ${look.font(weight)}`;
}

/** Verkleinert die Schrift, bis der Text passt, und kürzt ihn erst danach. */
function fitText(
  ctx: CardContext,
  look: CardLook,
  text: string,
  max: number,
  size: number,
  weight: CardWeight,
): string {
  const min = Math.round(size * 0.6);
  for (let s = size; s >= min; s -= 2) {
    setFont(ctx, look, s, weight);
    if (ctx.measureText(text).width <= max) return text;
  }
  let cut = [...text];
  while (cut.length > 1 && ctx.measureText(`${cut.join('')}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.join('').trimEnd()}…`;
}

const presetOf = (look: CardLook) => CARD_PRESETS[look.background === 'image' ? 'aurora' : look.background];
const accentOf = (look: CardLook) => look.accent ?? presetOf(look).accent;

function drawBackground(ctx: CardContext, look: CardLook, width: number, height: number): void {
  const { image } = look;
  const useImage = look.background === 'image' && image !== null && image.width > 0 && image.height > 0;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 28);
  ctx.clip();
  if (useImage) {
    // Füllt die Karte wie „background-size: cover“
    const scale = Math.max(width / image.width, height / image.height);
    const [w, h] = [image.width * scale, image.height * scale];
    ctx.drawImage(image as never, (width - w) / 2, (height - h) / 2, w, h);
  } else {
    const preset = presetOf(look);
    const base = ctx.createLinearGradient(0, 0, width, height);
    base.addColorStop(0, preset.from);
    base.addColorStop(1, preset.to);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width * 0.85, 0, 0, width * 0.85, 0, width * 0.45);
    glow.addColorStop(0, `${preset.accent}55`);
    glow.addColorStop(1, `${preset.accent}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
  // Dunkle Fläche, damit weiße Schrift auf jedem Bild lesbar bleibt
  ctx.fillStyle = useImage ? 'rgba(9, 9, 11, 0.62)' : 'rgba(9, 9, 11, 0.38)';
  ctx.beginPath();
  ctx.roundRect(20, 20, width - 40, height - 40, 20);
  ctx.fill();
}

function drawAvatar(ctx: CardContext, look: CardLook, name: string, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (look.avatar) ctx.drawImage(look.avatar as never, cx - r, cy - r, r * 2, r * 2);
  else {
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setFont(ctx, look, r, 700);
    ctx.fillText(([...name][0] ?? '?').toUpperCase(), cx, cy);
  }
  ctx.restore();
  ctx.strokeStyle = accentOf(look);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawRankCard(ctx: CardContext, look: CardLook, data: RankCardData): void {
  const { width, height } = CARD_SIZE.rank;
  const num = (n: number) => n.toLocaleString(data.locale);
  const [left, right] = [290, width - 60];
  ctx.save();
  drawBackground(ctx, look, width, height);
  drawAvatar(ctx, look, data.name, 160, height / 2, 88);
  ctx.textBaseline = 'alphabetic';

  // Rang und Level stehen rechts, der Name bekommt den Rest der Zeile
  ctx.textAlign = 'right';
  let x = right;
  for (const [label, value] of [
    [t('LEVEL'), num(data.level)],
    [t('RANG'), `#${num(data.rank)}`],
  ] as const) {
    setFont(ctx, look, 50, 700);
    ctx.fillStyle = accentOf(look);
    ctx.fillText(value, x, 112);
    x -= ctx.measureText(value).width + 10;
    setFont(ctx, look, 20, 700);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillText(label, x, 112);
    x -= ctx.measureText(label).width + 28;
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(fitText(ctx, look, data.name, right - left, 42, 700), left, 172);

  const bar = { x: left, y: 196, w: right - left, h: 26 };
  const part = data.needed > 0 ? Math.min(1, Math.max(0, data.current / data.needed)) : 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.beginPath();
  ctx.roundRect(bar.x, bar.y, bar.w, bar.h, bar.h / 2);
  ctx.fill();
  if (part > 0) {
    ctx.fillStyle = accentOf(look);
    ctx.beginPath();
    ctx.roundRect(bar.x, bar.y, Math.max(bar.h, bar.w * part), bar.h, bar.h / 2);
    ctx.fill();
  }
  setFont(ctx, look, 20, 400);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillText(
    t('{current} / {needed} XP', { current: num(data.current), needed: num(data.needed) }),
    left,
    254,
  );
  ctx.textAlign = 'right';
  ctx.fillText(
    t('Noch {n} XP bis Level {level}', {
      n: num(Math.max(0, data.needed - data.current)),
      level: num(data.level + 1),
    }),
    right,
    254,
  );
  ctx.restore();
}

export function drawWelcomeCard(ctx: CardContext, look: CardLook, data: WelcomeCardData): void {
  const { width, height } = CARD_SIZE.welcome;
  const max = width - 140;
  ctx.save();
  drawBackground(ctx, look, width, height);
  drawAvatar(ctx, look, data.name, width / 2, 120, 70);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accentOf(look);
  ctx.fillText(fitText(ctx, look, data.headline, max, 28, 700), width / 2, 236);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(fitText(ctx, look, data.name, max, 46, 700), width / 2, 284);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillText(fitText(ctx, look, data.subline, max, 22, 400), width / 2, 320);
  ctx.restore();
}

/** Breite und Höhe aus dem Kopf einer JPEG-Datei; null, wenn es keine gültige JPEG-Datei ist. */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i++; // Füllbyte
      continue;
    }
    const length = (b[i + 2]! << 8) | b[i + 3]!;
    // SOF0 bis SOF15 enthalten die Größe, ausgenommen DHT, JPG und DAC
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}
