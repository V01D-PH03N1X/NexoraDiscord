const UNITS: Record<string, number> = {
  s: 1,
  sec: 1,
  m: 60,
  min: 60,
  h: 3600,
  d: 86400,
  w: 604800,
  mo: 2592000,
  y: 31536000,
};

/** Parst Zeitangaben wie "10m", "1h30m", "2d", "1w 2d". Liefert Sekunden oder null. */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  const re = /(\d+)\s*(mo|min|sec|[smhdwy])/g;
  let total = 0;
  let consumed = '';
  for (const match of s.matchAll(re)) {
    total += Number(match[1]) * UNITS[match[2]!]!;
    consumed += match[0];
  }
  if (consumed.replace(/\s/g, '') !== s.replace(/\s/g, '')) return null;
  return total > 0 ? total : null;
}

export function formatDuration(seconds: number): string {
  const parts: string[] = [];
  const table: [number, string][] = [
    [86400, 'd'],
    [3600, 'h'],
    [60, 'm'],
    [1, 's'],
  ];
  let rest = Math.max(0, Math.floor(seconds));
  for (const [size, unit] of table) {
    if (rest >= size) {
      parts.push(`${Math.floor(rest / size)}${unit}`);
      rest %= size;
    }
  }
  return parts.join(' ') || '0s';
}

/** Discord erlaubt Timeouts bis maximal 28 Tage. */
export const MAX_TIMEOUT_SECONDS = 28 * 86400;
