export interface LevelCurve {
  /** XP für Level 1. */
  base: number;
  /** Wachstumsfaktor pro Level (quadratischer Anteil). */
  factor: number;
}

export const DEFAULT_CURVE: LevelCurve = { base: 100, factor: 50 };

/** XP, die für den Aufstieg von Level `level` auf `level + 1` nötig sind. */
export function xpForNextLevel(level: number, curve: LevelCurve = DEFAULT_CURVE): number {
  return Math.round(curve.base + curve.factor * level * level + curve.base * 0.5 * level);
}

/** Gesamt-XP, die erforderlich sind, um `level` zu erreichen. */
export function totalXpForLevel(level: number, curve: LevelCurve = DEFAULT_CURVE): number {
  let total = 0;
  for (let l = 0; l < level; l++) total += xpForNextLevel(l, curve);
  return total;
}

export function levelFromXp(
  xp: number,
  curve: LevelCurve = DEFAULT_CURVE,
): { level: number; current: number; needed: number } {
  let level = 0;
  let remaining = Math.max(0, xp);
  for (;;) {
    const need = xpForNextLevel(level, curve);
    if (remaining < need || level >= 1000) return { level, current: remaining, needed: need };
    remaining -= need;
    level++;
  }
}

export function randomXp(min: number, max: number, rng: () => number = Math.random): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.floor(rng() * (hi - lo + 1)) + lo;
}
