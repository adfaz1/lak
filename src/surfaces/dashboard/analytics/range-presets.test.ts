import { describe, expect, it } from 'vitest';
import { TODAY, YESTERDAY, compareRange, includesToday, presetRange, readPeriod } from './range';

describe('more period presets', () => {
  it('today runs to now; yesterday and 14 days end yesterday', () => {
    expect(presetRange('today')).toEqual({ from: TODAY, to: TODAY, days: 1 });
    expect(includesToday(presetRange('today'))).toBe(true);
    expect(presetRange('yesterday')).toEqual({ from: YESTERDAY, to: YESTERDAY, days: 1 });
    expect(presetRange('14')).toMatchObject({ to: YESTERDAY, days: 14 });
    for (const p of ['yesterday', '7', '14', '30', '90', 'mtd', 'lastmonth', 'qtd'] as const) expect(includesToday(presetRange(p))).toBe(false);
  });
  it('last month is the whole previous calendar month; this quarter starts on its first day', () => {
    expect(presetRange('lastmonth')).toEqual({ from: '2026-10-01', to: '2026-10-31', days: 31 });
    expect(presetRange('qtd')).toEqual({ from: '2026-10-01', to: YESTERDAY, days: 54 });
  });
  it('reads every preset from the URL and keeps 30 days as the fallback', () => {
    expect(readPeriod(new URLSearchParams('period=lastmonth')).preset).toBe('lastmonth');
    expect(readPeriod(new URLSearchParams('period=today')).range.to).toBe(TODAY);
    expect(readPeriod(new URLSearchParams('period=week')).preset).toBe('30');
    expect(compareRange(presetRange('yesterday'), 'prev')).toMatchObject({ days: 1 });
  });
});
