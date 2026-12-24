import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOG_EVENTS } from '../schemas/modules.js';
import { EN_API } from './en/api.js';
import { EN_BOT } from './en/bot.js';
import { EN_COMMON } from './en/common.js';
import { EN_DASHBOARD } from './en/dashboard.js';
import { SAME_IN_EN } from './en/same.js';

const ROOT = resolve(__dirname, '../../../..');
/** Was die Programme laden. Gemeinsame Pakete dürfen nur den gemeinsamen Katalog voraussetzen. */
const DIRS: Record<string, Record<string, string>> = {
  'apps/bot/src': EN_BOT,
  'apps/worker/src': EN_BOT,
  'apps/api/src': EN_API,
  'apps/dashboard/src': EN_DASHBOARD,
  'packages/ui/src': EN_DASHBOARD,
  'packages/shared/src': {},
  'packages/discord/src': {},
};

function* files(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) yield p;
  }
}

/** Wörtliche Schlüssel aus t('…') und tl(locale, '…'), die im Katalog ihres Programms fehlen. */
function missingKeys(same: Set<string>): string[] {
  const found = new Set<string>();
  const re = /(?:\bt\(\s*|\btl\(\s*[\w.]+\s*,\s*)'((?:[^'\\]|\\.)*)'/g;
  for (const [dir, own] of Object.entries(DIRS))
    for (const file of files(join(ROOT, dir))) {
      if (file.includes(`${join('i18n', 'en')}`)) continue;
      for (const m of readFileSync(file, 'utf8').matchAll(re)) {
        const key = m[1]!.replace(/\\n/g, '\n').replace(/\\(.)/g, '$1');
        if (!(key in own) && !(key in EN_COMMON) && !same.has(key))
          found.add(`${file.slice(ROOT.length + 1)}: ${key}`);
      }
    }
  return [...found];
}

describe('englische Kataloge', () => {
  const all = { ...EN_COMMON, ...EN_BOT, ...EN_API, ...EN_DASHBOARD };
  const same = new Set(SAME_IN_EN);

  it('haben für jeden verwendeten Text eine Übersetzung', () => {
    expect(missingKeys(same)).toEqual([]);
  });

  it('behalten alle Platzhalter bei', () => {
    const vars = (s: string) =>
      [...s.matchAll(/\{(\w+)\}/g)]
        .map((m) => m[1])
        .sort()
        .join(',');
    const broken = Object.entries(all)
      .filter(([k, v]) => vars(k) !== vars(v))
      .map(([k]) => k);
    expect(broken).toEqual([]);
  });

  it('kennen jedes Log-Ereignis, und das Dashboard bietet jedes genau einmal an', () => {
    const src = readFileSync(join(ROOT, 'apps/dashboard/src/components/modules/logging.tsx'), 'utf8');
    const groups = src.slice(src.indexOf('LOG_EVENT_GROUPS:'), src.indexOf('export function LoggingPage'));
    for (const e of LOG_EVENTS) {
      expect(groups.split(`'${e}'`), e).toHaveLength(2);
      const label = src.match(new RegExp(`\\b${e}: '([^']+)'`))?.[1] ?? '';
      expect(label in all || same.has(label), `${e}: ${label}`).toBe(true);
    }
  });
});
