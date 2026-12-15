import { describe, expect, it } from 'vitest';
import { parseShardList } from './env.js';

describe('SHARD_LIST', () => {
  it('liest Bereiche und Listen', () => {
    expect(parseShardList('0-3')).toEqual([0, 1, 2, 3]);
    expect(parseShardList('4, 6,5')).toEqual([4, 5, 6]);
    expect(parseShardList('0-1,3')).toEqual([0, 1, 3]);
  });
  it('leer/auto = alle Shards', () => {
    expect(parseShardList(undefined)).toBeNull();
    expect(parseShardList('auto')).toBeNull();
  });
  it('lehnt Unsinn ab', () => {
    expect(() => parseShardList('3-1')).toThrow();
    expect(() => parseShardList('a')).toThrow();
  });
});
