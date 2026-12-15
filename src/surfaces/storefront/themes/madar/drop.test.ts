import { describe, expect, it } from 'vitest';
import { dropState, riyadhEnd, riyadhStart, stripWords, timeLeft } from './drop';

const at = (iso: string) => Date.parse(iso);

describe('madar drop countdown', () => {
  it('uses Riyadh days', () => {
    expect(riyadhStart('2026-12-20')).toBe(at('2026-12-19T21:00:00Z'));
    expect(riyadhEnd('2026-12-20')).toBe(at('2026-12-20T20:59:59.999Z'));
    expect(Number.isNaN(riyadhStart('20/12/2026'))).toBe(true);
  });
  it('counts to the launch before the start date', () => {
    expect(dropState('2026-12-20', undefined, at('2026-12-18T10:00:00Z'))).toEqual({ phase: 'soon', at: riyadhStart('2026-12-20') });
  });
  it('counts to the end inside the window, inclusive of the last day', () => {
    expect(dropState('2026-12-01', '2026-12-20', at('2026-12-20T20:00:00Z'))).toEqual({ phase: 'live', at: riyadhEnd('2026-12-20') });
    expect(dropState(undefined, '2026-12-20', at('2026-12-10T00:00:00Z')).phase).toBe('live');
  });
  it('shows nothing without dates, after the end or with a reversed window', () => {
    expect(dropState(undefined, undefined, Date.now())).toEqual({ phase: 'none' });
    expect(dropState('2026-12-01', undefined, at('2026-12-05T00:00:00Z'))).toEqual({ phase: 'none' });
    expect(dropState(undefined, '2026-12-01', at('2026-12-05T00:00:00Z'))).toEqual({ phase: 'over' });
    expect(dropState('2026-12-20', '2026-12-10', at('2026-12-01T00:00:00Z'))).toEqual({ phase: 'none' });
    expect(dropState('bad', 'worse', 0)).toEqual({ phase: 'none' });
  });
  it('splits the time left and never goes negative', () => {
    expect(timeLeft(90_061_000, 0)).toEqual({ d: 1, h: 1, m: 1, s: 1 });
    expect(timeLeft(0, 5_000)).toEqual({ d: 0, h: 0, m: 0, s: 0 });
  });
  it('strip words: the merchant line first, else the fallback', () => {
    expect(stripWords('New drop · Free returns\nRiyadh', ['x'])).toEqual(['New drop', 'Free returns', 'Riyadh']);
    expect(stripWords('  ', ['Tees', ' ', 'Caps'])).toEqual(['Tees', 'Caps']);
  });
});
