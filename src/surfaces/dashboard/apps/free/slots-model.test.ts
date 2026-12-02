import { describe, expect, it } from 'vitest';
import { SLOT_DEFAULTS, bookedCounts, choiceState, fillStats, openDays, slotKey, slotProblems, weekday } from './slots-model';

// Wednesday 26 Nov 2026, 10:00 in Riyadh.
const now = Date.parse('2026-11-26T10:00:00+03:00');

describe('delivery slots', () => {
  it('validates windows and days', () => {
    expect(slotProblems(SLOT_DEFAULTS).errs).toEqual([]);
    const bad = slotProblems({ ...SLOT_DEFAULTS, days: 0, windows: [{ id: 'a', from: '13:00', to: '12:00', cap: 2 }, { id: 'b', from: '09:00', to: '12:00', cap: 0 }, { id: 'c', from: '10:00', to: '11:30', cap: 1 }] });
    expect(bad.errs).toEqual(['days', 'order', 'cap']);
    expect(bad.win).toEqual({ a: 'order', b: 'cap' });
    const over = slotProblems({ ...SLOT_DEFAULTS, windows: [{ id: 'a', from: '09:00', to: '12:00', cap: 2 }, { id: 'b', from: '11:30', to: '14:00', cap: 2 }] });
    expect(over.win).toEqual({ b: 'overlap' });
    expect(slotProblems({ ...SLOT_DEFAULTS, closed: [0, 1, 2, 3, 4, 5, 6] }).errs).toContain('allClosed');
  });
  it('offers the coming days, skips closed weekdays and windows inside the lead time', () => {
    expect(weekday('2026-11-27')).toBe(5);
    const days = openDays(SLOT_DEFAULTS, now, {});
    expect(days.map((d) => d.date)).toEqual(['2026-11-26', '2026-11-28', '2026-11-29', '2026-11-30']);
    // 10:00 + 4 h lead: today's 09:00 and 13:00 windows are gone, 17:00 stays.
    expect(days[0].windows.map((w) => w.id)).toEqual(['w3']);
  });
  it('starts at the delivery method’s earliest day', () => {
    expect(openDays(SLOT_DEFAULTS, now, {}, Date.parse('2026-11-29T08:00:00+03:00'))[0].date).toBe('2026-11-29');
    expect(choiceState(SLOT_DEFAULTS, slotKey('2026-11-28', 'w1'), now, {}, Date.parse('2026-11-29T08:00:00+03:00'))).toBe('gone');
  });
  it('disables full windows and rejects a choice that filled up or passed', () => {
    const k = slotKey('2026-11-28', 'w1');
    const booked = { [k]: 10 };
    const w = openDays(SLOT_DEFAULTS, now, booked).find((d) => d.date === '2026-11-28')!.windows[0];
    expect(w).toMatchObject({ full: true, left: 0 });
    expect(choiceState(SLOT_DEFAULTS, k, now, booked)).toBe('full');
    expect(choiceState(SLOT_DEFAULTS, slotKey('2026-11-26', 'w1'), now, {})).toBe('gone');
    expect(choiceState(SLOT_DEFAULTS, undefined, now, {})).toBe('none');
    expect(choiceState(SLOT_DEFAULTS, slotKey('2026-11-28', 'w2'), now, booked)).toBe('ok');
    expect(fillStats(openDays(SLOT_DEFAULTS, now, booked)).fullWindows).toBe(1);
  });
  it('counts only standing orders', () => {
    const k = slotKey('2026-11-28', 'w1');
    expect(bookedCounts([{ ref: 'A', slot: { key: k } }, { ref: 'B', slot: { key: k } }, { ref: 'C' }], (r) => r !== 'B')).toEqual({ [k]: 1 });
  });
});
