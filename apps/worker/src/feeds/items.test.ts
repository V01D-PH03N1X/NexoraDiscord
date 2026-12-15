import { describe, expect, it } from 'vitest';
import { diffItems } from './items.js';

const items = (...ids: string[]) => ids.map((id) => ({ id, title: id, url: `https://x/${id}` }));

describe('Feed-Diff', () => {
  it('postet beim ersten Abruf nichts', () => {
    const r = diffItems(items('3', '2', '1'), {});
    expect(r.fresh).toEqual([]);
    expect(r.state.seen).toEqual(['3', '2', '1']);
  });
  it('liefert nur neue Elemente in chronologischer Reihenfolge', () => {
    const r = diffItems(items('5', '4', '3', '2'), { initialized: true, seen: ['3', '2', '1'] });
    expect(r.fresh.map((i) => i.id)).toEqual(['4', '5']);
    expect(r.state.seen?.slice(0, 3)).toEqual(['5', '4', '3']);
  });
  it('begrenzt die Anzahl pro Durchlauf', () => {
    const r = diffItems(items('9', '8', '7', '6', '5', '4', '3'), { initialized: true, seen: [] }, 2);
    expect(r.fresh).toHaveLength(2);
  });
});
