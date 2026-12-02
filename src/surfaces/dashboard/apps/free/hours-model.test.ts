import { describe, expect, it } from 'vitest';
import { HOURS_DEFAULTS, dispatchDay, holidayErrors, storeState, weekErrors, type Holiday, type HoursSettings } from './hours-model';

// Tuesday 2 Dec 2026. 10:00 and 18:00 Riyadh.
const tue10 = Date.parse('2026-12-02T07:00:00Z');
const tue18 = Date.parse('2026-12-02T15:00:00Z');
const thu18 = Date.parse('2026-12-03T15:00:00Z');
const hol = (p: Partial<Holiday>): Holiday => ({ id: 'H1', name: 'Eid', from: '2026-12-02', to: '2026-12-05', message: { ar: 'كل عام وأنتم بخير', en: '' }, mode: 'accept', ...p });
const S = (holidays: Holiday[] = []): HoursSettings => ({ ...HOURS_DEFAULTS, holidays });

describe('hours & holidays', () => {
  it('prepares today within hours, otherwise the next open day (Friday closed)', () => {
    expect(dispatchDay(S(), tue10)).toBe('2026-12-02');
    expect(dispatchDay(S(), tue18)).toBe('2026-12-03');
    // Thursday after closing → Friday closed → Saturday (open 10–14)
    expect(dispatchDay(S(), thu18)).toBe('2026-12-05');
    expect(dispatchDay({ ...S(), week: S().week.map((d) => ({ ...d, open: false })) }, tue10)).toBeNull();
  });
  it('accepting during a holiday prepares after it; pausing closes ordering until the day after', () => {
    const a = storeState(S([hol({})]), tue10);
    expect(a).toMatchObject({ paused: false, laterDay: '2026-12-06', reopens: null });
    expect(a.holiday?.id).toBe('H1');
    const p = storeState(S([hol({ mode: 'pause' })]), tue10);
    expect(p).toMatchObject({ paused: true, reopens: '2026-12-06' });
    expect(storeState(S([hol({ from: '2026-12-10', to: '2026-12-12' })]), tue10)).toMatchObject({ holiday: null, paused: false, laterDay: null });
  });
  it('validates holidays and hours', () => {
    const today = '2026-12-02';
    expect(holidayErrors(hol({ name: '', to: '2026-12-01' }), [], today)).toEqual(['name', 'order']);
    expect(holidayErrors(hol({ from: '2026-11-01', to: '2026-11-20' }), [], today)).toEqual(['past']);
    expect(holidayErrors(hol({ to: '2027-03-01' }), [], today)).toEqual(['long']);
    expect(holidayErrors(hol({ message: { ar: '', en: '' } }), [hol({ id: 'H2', from: '2026-12-04', to: '2026-12-08' })], today)).toEqual(['overlap', 'message']);
    expect(weekErrors(HOURS_DEFAULTS.week)).toEqual({ days: [], none: false });
    expect(weekErrors(HOURS_DEFAULTS.week.map((d, i) => (i === 1 ? { ...d, to: '08:00' } : d))).days).toEqual([1]);
  });
});
