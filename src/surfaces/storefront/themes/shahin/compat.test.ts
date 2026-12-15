import { describe, expect, it } from 'vitest';
import { bundleOf, compatIndex, deviceKey, devicesOf, fits, splitDevices, type Product } from './compat';

const l = (ar: string, en = ar) => ({ ar, en });
const prod = (id: string, over: Partial<Product> = {}): Product => ({
  id, cat: 'c', catName: l('c'), kind: 'c', name: l(id), blurb: l(''), details: [], rank: 1, added: 0,
  colors: [], sizes: [], variants: [{ id: `${id}~1`, price: 1000, stock: 2 }], ...over,
} as Product);
const field = (label: ReturnType<typeof l>, value: ReturnType<typeof l>) => ({ type: 'physical', ships: true, attrs: [{ id: 'f', label, value, kind: 'text' }], attrValues: {} }) as never;

describe('shahin compatibility', () => {
  it('normalises device names', () => {
    expect(deviceKey('iPhone15')).toBe(deviceKey('iphone 15'));
    expect(deviceKey('Galaxy S٢٤')).toBe('galaxy s 24');
    expect(splitDevices('iPhone 15, Galaxy S24 / Pixel 8')).toEqual(['iPhone 15', 'Galaxy S24', 'Pixel 8']);
    expect(splitDevices('آيفون 15 و جالكسي')).toEqual(['آيفون 15', 'جالكسي']);
  });
  it('reads a compatibility field, a device-named option and device-like sizes only', () => {
    const a = prod('a', { x: field(l('متوافق مع', 'Compatible with'), l('آيفون 15، جالكسي S24', 'iPhone 15, Galaxy S24')) });
    expect(devicesOf(a).map((d) => d.label)).toEqual([l('آيفون 15', 'iPhone 15'), l('جالكسي S24', 'Galaxy S24')]);
    const b = prod('b', { options: [{ id: 'o', name: l('الجهاز', 'Device'), display: 'text', values: [{ v: '1', label: l('Pixel 8') }] }, { id: 'c', name: l('اللون', 'Colour'), display: 'text', values: [{ v: 'r', label: l('أحمر', 'Red') }] }] });
    expect(devicesOf(b).map((d) => d.key)).toEqual(['pixel 8']);
    expect(devicesOf(prod('c', { sizes: ['S', 'iPhone 15'] })).map((d) => d.key)).toEqual(['iphone 15']);
    expect(devicesOf(prod('d', { sizes: ['S', 'M'], x: field(l('الخامة', 'Material'), l('قطن', 'Cotton')) }))).toEqual([]);
  });
  it('indexes devices by product count and filters', () => {
    const ps = [
      prod('a', { x: field(l('توافق'), l('iPhone 15, Galaxy S24')) }),
      prod('b', { sizes: ['iPhone15'] }),
      prod('c'),
    ];
    const idx = compatIndex(ps);
    expect(idx[0]).toMatchObject({ key: 'iphone 15', ids: ['a', 'b'] });
    expect(idx.map((d) => d.key)).toEqual(['iphone 15', 'galaxy s 24']);
    expect(fits(ps[2], 'iphone 15')).toBe(false);
    expect(fits(ps[2], null)).toBe(true);
    expect(compatIndex([prod('z')])).toEqual([]);
  });
  it('bundle: only addable picks count, total at real prices', () => {
    const ps = [prod('a'), prod('b'), prod('c')];
    const r = bundleOf(ps, ['a', 'c', 'x'], (p) => p.id !== 'c', () => 500);
    expect(r.items.map((p) => p.id)).toEqual(['a']);
    expect(r.total).toBe(500);
  });
});
