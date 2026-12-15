import { describe, expect, it } from 'vitest';
import type { ProductCardProps } from '../contract';
import { byDay, durationText, menuGroups, monthCells, monthsOf, nextOpen, slotsOf, upcoming, weekOrder, whereText } from './logic';

type P = ProductCardProps['product'];
const l = (ar: string, en = ar) => ({ ar, en });
const x = (type: string) => ({ type, ships: false, attrs: [], attrValues: {}, minutes: 60 }) as unknown as P['x'];
const prod = (id: string, over: Partial<P> = {}): P => ({
  id, cat: 'c', kind: 'c', catName: l('ق', 'C'), name: l(id), blurb: l(''), details: [], rank: 1, added: 1, colors: [], sizes: [],
  variants: [{ id: `${id}~A`, price: 1000, stock: 5 }], ...over,
} as P);
const booking = (id: string, slots: [string, number][]) => prod(id, { x: x('booking'), variants: slots.map(([size, stock], i) => ({ id: `${id}~S~${i}`, size, price: 5000, stock })) });

describe('hajz durations and places', () => {
  it('writes service length in both languages', () => {
    expect(durationText(90, 'ar')).toBe('ساعة و30 دقيقة');
    expect(durationText(120, 'ar')).toBe('ساعتان');
    expect(durationText(45, 'ar')).toBe('45 دقيقة');
    expect(durationText(180, 'ar')).toBe('3 ساعات');
    expect(durationText(90, 'en')).toBe('1 h 30 min');
    expect(durationText(undefined, 'en')).toBe('');
    expect(whereText('online', 'en')).toBe('Online');
    expect(whereText(undefined, 'ar')).toBe('');
  });
});

describe('hajz slots', () => {
  const p = booking('b', [['2026-12-20 19:30', 0], ['2026-12-18 17:00', 3], ['2026-12-18 19:30', 1], ['bad', 2]]);
  it('reads slots from variants in time order, full ones kept', () => {
    expect(slotsOf(p).map((s) => s.size)).toEqual(['2026-12-18 17:00', '2026-12-18 19:30', '2026-12-20 19:30']);
    expect(nextOpen(p)?.time).toBe('17:00');
    expect(slotsOf(prod('plain'))).toEqual([]);
    expect([...byDay(slotsOf(p)).keys()]).toEqual(['2026-12-18', '2026-12-20']);
    expect(monthsOf(slotsOf(p))).toEqual(['2026-12']);
  });
  it('a fully booked product has no next opening', () => expect(nextOpen(booking('f', [['2026-12-18 17:00', 0]]))).toBeUndefined());
  it('collects the earliest open slots across products', () => {
    const q = booking('q', [['2026-12-17 10:00', 2]]);
    expect(upcoming([p, q, prod('z')], 2).map((u) => `${u.p.id} ${u.s.time}`)).toEqual(['q 10:00', 'b 17:00']);
  });
  it('groups services by category', () => {
    const s = prod('s', { x: x('service'), cat: 'd', catName: l('د') });
    expect(menuGroups([p, prod('z'), s]).map((g) => [g.cat, g.items.map((i) => i.id)])).toEqual([['c', ['b']], ['d', ['s']]]);
  });
});

describe('hajz calendar', () => {
  it('lays a month out in whole weeks from Sunday', () => {
    const c = monthCells('2026-12'); // 1 Dec 2026 is a Tuesday
    expect(c.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(c.length % 7).toBe(0);
    expect(c.filter(Boolean)).toHaveLength(31);
    expect(monthCells('2026-12', 6).slice(0, 4)).toEqual([null, null, null, '2026-12-01']);
    expect(monthCells('2026-02')).toHaveLength(28); // Feb 2026 starts on Sunday
    expect(weekOrder(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
  });
});

describe('hajz selection from the route', () => {
  it('reads the chosen slot from the hash query', async () => {
    const { sizeFromHash } = await import('./logic');
    expect(sizeFromHash('#/store/p/p19?size=2026-12-18%2017%3A00&pv=1')).toBe('2026-12-18 17:00');
    expect(sizeFromHash('#/store/p/p19')).toBeUndefined();
  });
});
