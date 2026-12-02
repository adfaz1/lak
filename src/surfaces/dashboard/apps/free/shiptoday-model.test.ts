import { describe, expect, it } from 'vitest';
import { SHIPTODAY_DEFAULTS, cutoffAt, isWorkingDay, nextWindow, shipTodayProblems, shipTodayState } from './shiptoday-model';

const on = { ...SHIPTODAY_DEFAULTS, confirmed: true };
const item = { ships: true, inStock: true };
// 2026-12-02 is a Wednesday; 2026-12-04 a Friday.
const wed = (h: number, m = 0) => Date.parse(`2026-12-02T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+03:00`);
describe('ships today', () => {
  it('needs the merchant to confirm', () => {
    expect(shipTodayProblems(SHIPTODAY_DEFAULTS)).toContain('confirm');
    expect(shipTodayProblems(on)).toEqual([]);
    expect(shipTodayState(wed(9), 14, SHIPTODAY_DEFAULTS, item)).toEqual({ kind: 'hidden', why: 'off' });
  });
  it('counts down to the cut-off on a working day', () => {
    expect(cutoffAt(wed(9), 14)).toBe(wed(14));
    expect(shipTodayState(wed(11, 46), 14, on, item)).toEqual({ kind: 'show', ends: wed(14), left: { h: 2, m: 14 } });
  });
  it('hides after the cut-off, on the weekend, early, and for items that do not ship now', () => {
    expect(shipTodayState(wed(14), 14, on, item)).toMatchObject({ kind: 'hidden', why: 'after' });
    expect(isWorkingDay(Date.parse('2026-12-04T10:00:00+03:00'))).toBe(false);
    expect(shipTodayState(Date.parse('2026-12-05T10:00:00+03:00'), 14, on, item)).toMatchObject({ why: 'weekend' });
    expect(shipTodayState(wed(9), 14, { ...on, fromHours: 3 }, item)).toMatchObject({ why: 'early' });
    expect(shipTodayState(wed(12), 14, { ...on, fromHours: 3 }, item).kind).toBe('show');
    expect(shipTodayState(wed(9), 14, on, { ships: true, inStock: false })).toMatchObject({ why: 'item' });
  });
  it('finds the next window across the weekend', () => {
    expect(nextWindow(Date.parse('2026-12-03T15:00:00+03:00'), 14)).toBe(Date.parse('2026-12-06T14:00:00+03:00'));
  });
});
