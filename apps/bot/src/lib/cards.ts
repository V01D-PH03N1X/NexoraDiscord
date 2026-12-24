import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import {
  CARD_SIZE,
  cardText,
  drawRankCard,
  drawWelcomeCard,
  hasFeature,
  type CardBackground,
  type CardContext,
  type CardKind,
  type CardLook,
  type CardWeight,
  type RankCardData,
  type WelcomeCardData,
} from '@nexora/shared';
import { AttachmentBuilder, type GuildMember, type User } from 'discord.js';
import type * as CanvasLibrary from '@napi-rs/canvas';
import type { BotContext } from './context.js';
import type { GuildRuntime } from './settings-cache.js';

type Canvas = typeof CanvasLibrary;

/** Mehr Karten gleichzeitig hielten den Shard auf, etwa bei einer Beitrittswelle. */
const MAX_WAITING = 8;
const AVATAR_TIMEOUT_MS = 3_000;
/** Reihenfolge = Ersatzreihenfolge für fehlende Zeichen. */
const SUBSETS = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'greek', 'vietnamese'];
// Eigener Name je Strichstärke: Unter einem gemeinsamen wählt Skia immer die fette Schrift
const family = (subset: string, weight: CardWeight) => `Inter ${subset} ${weight}`;
const font = (weight: CardWeight) => SUBSETS.map((s) => `"${family(s, weight)}"`).join(', ');

let library: Promise<Canvas> | undefined;
/**
 * Erst bei Bedarf geladen: Fehlt das Grafikpaket auf einem System, läuft der Bot trotzdem und
 * antwortet ohne Bild. Die Schrift kommt aus einem Paket, denn das Docker-Image enthält keine.
 */
export function loadCanvas(): Promise<Canvas> {
  return (library ??= import('@napi-rs/canvas').then((canvas) => {
    const files = join(
      dirname(createRequire(import.meta.url).resolve('@fontsource/inter/package.json')),
      'files',
    );
    for (const subset of SUBSETS)
      for (const weight of [400, 700] as const)
        if (
          !canvas.GlobalFonts.registerFromPath(
            join(files, `inter-${subset}-${weight}-normal.woff2`),
            family(subset, weight),
          )
        )
          throw new Error(`Schrift nicht ladbar: ${subset} ${weight}`);
    return canvas;
  }));
}

async function loadAvatar(canvas: Canvas, url: string) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(AVATAR_TIMEOUT_MS) });
    if (!res.ok) return null;
    return await canvas.loadImage(Buffer.from(await res.arrayBuffer()));
  } catch {
    return null; // die Karte zeigt dann den Anfangsbuchstaben
  }
}

export async function renderCard(
  kind: CardKind,
  design: { background: CardBackground; accent: string | null },
  data: RankCardData | WelcomeCardData,
  sources: { avatarUrl: string | null; image: Uint8Array | null },
): Promise<Buffer> {
  const canvas = await loadCanvas();
  const { width, height } = CARD_SIZE[kind];
  const [avatar, image] = await Promise.all([
    sources.avatarUrl ? loadAvatar(canvas, sources.avatarUrl) : null,
    sources.image ? canvas.loadImage(Buffer.from(sources.image)).catch(() => null) : null,
  ]);
  const surface = canvas.createCanvas(width, height);
  const ctx = surface.getContext('2d') as unknown as CardContext;
  const look: CardLook = { ...design, avatar, image, font };
  if (kind === 'rank') drawRankCard(ctx, look, data as RankCardData);
  else drawWelcomeCard(ctx, look, data as WelcomeCardData);
  return surface.encode('png');
}

/** Name für die Karte; nicht darstellbare Schriften weichen dem Benutzernamen. */
export const cardName = (user: User, member?: GuildMember | null): string =>
  cardText(member?.displayName ?? user.globalName ?? user.username, user.username);

let waiting = 0;
/** Zeichnet eine Karte als Anhang. `null`, wenn das gerade nicht geht; dann antwortet der Bot ohne Bild. */
export async function createCard(
  ctx: BotContext,
  rt: GuildRuntime,
  kind: CardKind,
  data: RankCardData | WelcomeCardData,
  user: User,
  member?: GuildMember | null,
): Promise<AttachmentBuilder | null> {
  if (waiting >= MAX_WAITING) return null;
  waiting++;
  try {
    const { configs, guildId } = rt.settings;
    const design = kind === 'rank' ? configs.levels.card : configs.welcome.card;
    // Eigene Bilder sind ein Premium-Vorteil; nach dem Ablauf gilt wieder eine Vorlage
    const own =
      design.background === 'image' && hasFeature(rt.entitlements, 'cards.image')
        ? await ctx.prisma.cardImage.findUnique({ where: { guildId_kind: { guildId, kind } } })
        : null;
    const png = await renderCard(kind, design, data, {
      avatarUrl: (member ?? user).displayAvatarURL({ extension: 'png', forceStatic: true, size: 256 }),
      image: own?.data ?? null,
    });
    return new AttachmentBuilder(png, { name: `${kind}.png` });
  } catch (err) {
    ctx.logger.warn({ err, kind }, 'Karte konnte nicht gezeichnet werden');
    return null;
  } finally {
    waiting--;
  }
}
