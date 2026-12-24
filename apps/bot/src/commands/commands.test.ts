import { FEATURES, FUN_COMMANDS, MODULES, moduleOfCommand } from '@nexora/shared';
import { EN_BOT } from '@nexora/shared/i18n/en/bot';
import { EN_COMMON } from '@nexora/shared/i18n/en/common';
import { SAME_IN_EN } from '@nexora/shared/i18n/en/same';
import { describe, expect, it } from 'vitest';
import '../lib/i18n.js';
import { DILEMMAS, FUN_TEXTS } from './fun-texts.js';
import { COMMANDS } from './index.js';
import { commandTexts, localizeCommands } from './localize.js';

const same = new Set(SAME_IN_EN);
const missing = (texts: Iterable<string>, catalog: Record<string, string>) =>
  [...texts].filter((x) => !(x in catalog) && !same.has(x));

describe('Slash Commands', () => {
  const body = COMMANDS.map((c) => c.data.toJSON());

  it('sind eindeutig und bleiben unter Discords Limit von 100', () => {
    const names = body.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.length).toBeLessThanOrEqual(100);
  });

  it('des Fun-Moduls stimmen mit der gemeinsamen Liste überein', () => {
    const fun = COMMANDS.filter((c) => c.module === 'fun').map((c) => c.data.name);
    expect(fun.sort()).toEqual([...FUN_COMMANDS].sort());
  });

  it('sind im Dashboard dem richtigen Modul zugeordnet', () => {
    for (const c of COMMANDS)
      expect([c.data.name, moduleOfCommand(c.data.name)]).toEqual([c.data.name, c.module]);
  });

  it('haben gültige englische Namen ohne Dopplungen', () => {
    type N = { name: string; options?: N[]; name_localizations?: Record<string, string> | null };
    const check = (nodes: N[]) => {
      const en = nodes.map((n) => n.name_localizations?.['en-US'] ?? n.name);
      expect(new Set(en).size).toBe(en.length);
      for (const n of en) expect(n).toMatch(/^[\p{Ll}\p{N}_-]{1,32}$/u);
      for (const n of nodes) if (n.options) check(n.options);
    };
    check(localizeCommands(structuredClone(body)) as unknown as N[]);
  });
});

describe("Englische Übersetzungen, die nicht als t('…') im Code stehen", () => {
  const bot = { ...EN_COMMON, ...EN_BOT };
  it('Befehle, Spaß-Texte, Module und Premium-Funktionen sind vollständig', () => {
    expect(missing(commandTexts(COMMANDS.map((c) => c.data.toJSON())).texts, bot)).toEqual([]);
    expect(missing(FUN_TEXTS, bot)).toEqual([]);
    const meta = [...MODULES, ...Object.values(FEATURES)].flatMap((m) => [
      'name' in m ? m.name : m.label,
      m.description,
    ]);
    expect(missing(meta, EN_COMMON)).toEqual([]);
  });
  it('Umfrage-Antworten passen in Discords 55 Zeichen', () => {
    for (const a of DILEMMAS.flat()) {
      expect(a.length).toBeLessThanOrEqual(55);
      expect((bot[a] ?? a).length).toBeLessThanOrEqual(55);
    }
  });
});
