import { describe, expect, it } from 'vitest';
import { mockCase, reverseText, rpsWinner, stablePercent, tttResult, tttTurn } from './fun-games.js';

describe('Spiellogik', () => {
  it('Schere, Stein, Papier', () => {
    expect(rpsWinner('rock', 'scissors')).toBe(1);
    expect(rpsWinner('rock', 'paper')).toBe(2);
    expect(rpsWinner('scissors', 'paper')).toBe(1);
    expect(rpsWinner('paper', 'paper')).toBe(0);
  });
  it('Tic-Tac-Toe: Sieg, Unentschieden, laufend, Zugfolge', () => {
    expect(tttResult('xxx-oo---')).toBe('x');
    expect(tttResult('x-ox-o--o')).toBe('o');
    expect(tttResult('xoxxoooxx')).toBe('draw');
    expect(tttResult('---------')).toBeNull();
    expect(tttTurn('---------')).toBe('x');
    expect(tttTurn('x--------')).toBe('o');
  });
  it('Werte sind stabil und liegen in 0–100', () => {
    expect(stablePercent('Pizza')).toBe(stablePercent(' pizza '));
    const values = Array.from({ length: 2000 }, (_, i) => stablePercent(`u${i}`));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThanOrEqual(100);
    expect(new Set(values).size).toBeGreaterThan(90);
  });
  it('Textspielereien', () => {
    expect(mockCase('Hallo Welt')).toBe('hAlLo WeLt');
    expect(reverseText('ab👨‍👩‍👧c')).toBe('c👨‍👩‍👧ba');
  });
});
