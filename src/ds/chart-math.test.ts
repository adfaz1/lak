import { describe, expect, it } from 'vitest';
import { changePct, compactNumber, controlYs, monotonePath, niceTicks } from './chart-math';

describe('chart axis', () => {
  it('ticks start at 0, cover the max, and use round steps', () => {
    expect(niceTicks(9200)).toEqual([0, 2500, 5000, 7500, 10000]);
    expect(niceTicks(37)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(0)).toEqual([0, 1]);
    for (const m of [1, 7, 99, 1234, 15550, 876543]) {
      const t = niceTicks(m);
      expect(t[0]).toBe(0);
      expect(t[t.length - 1]).toBeGreaterThanOrEqual(m);
      expect(t.length).toBeLessThanOrEqual(5);
    }
  });
  it('short labels: 5k / 10k in English, «5 آلاف» / «15 ألف» / «1.2 مليون» in Arabic', () => {
    expect(compactNumber(5000, 'en')).toBe('5k');
    expect(compactNumber(10000, 'en')).toBe('10k');
    expect(compactNumber(2500, 'en')).toBe('2.5k');
    expect(compactNumber(1_200_000, 'en')).toBe('1.2M');
    expect(compactNumber(750, 'en')).toBe('750');
    expect(compactNumber(5000, 'ar')).toBe('5 آلاف');
    expect(compactNumber(10000, 'ar')).toBe('10 آلاف');
    expect(compactNumber(15000, 'ar')).toBe('15 ألف');
    expect(compactNumber(1000, 'ar')).toBe('ألف');
    expect(compactNumber(2000, 'ar')).toBe('ألفان');
    expect(compactNumber(2500, 'ar')).toBe('2.5 ألف');
    expect(compactNumber(1_200_000, 'ar')).toBe('1.2 مليون');
    expect(compactNumber(3_000_000, 'ar')).toBe('3 ملايين');
    expect(compactNumber(0, 'ar')).toBe('0');
  });
});

describe('monotone line', () => {
  it('never leaves the range of the two real values around it (no dip below a low)', () => {
    const vals = [120, 40, 300, 310, 5, 220, 220, 90];
    const pts = vals.map((v, i) => [i * 10, v] as const);
    const cs = controlYs(monotonePath(pts));
    expect(cs).toHaveLength(vals.length - 1);
    cs.forEach(([a, b], i) => {
      const lo = Math.min(vals[i], vals[i + 1]), hi = Math.max(vals[i], vals[i + 1]);
      for (const c of [a, b]) { expect(c).toBeGreaterThanOrEqual(lo - 1e-9); expect(c).toBeLessThanOrEqual(hi + 1e-9); }
    });
  });
  it('flat runs stay flat and a single point is just a move', () => {
    const cs = controlYs(monotonePath([[0, 50], [10, 50], [20, 50]]));
    expect(cs.flat().every((c) => c === 50)).toBe(true);
    expect(monotonePath([[3, 4]])).toBe('M3,4');
  });
  it('change in percent is withheld without a fair base', () => {
    expect(changePct(110, 100)).toBe(10);
    expect(changePct(5, 0)).toBeNull();
    expect(changePct(5, null)).toBeNull();
  });
});
