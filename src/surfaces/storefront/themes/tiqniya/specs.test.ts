import { describe, expect, it } from 'vitest';
import { cardSpecs, compareMatrix, specRows, togglePick, weightText, type Product } from './specs';

const l = (ar: string, en = ar) => ({ ar, en });
const prod = (over: Partial<Product> = {}): Product => ({
  id: 'a', cat: 'c', catName: l('شواحن', 'Chargers'), kind: 'c', name: l('شاحن', 'Charger'), blurb: l(''), details: [], rank: 1, added: 0,
  colors: [], sizes: [], variants: [{ id: 'a~1', price: 1000, stock: 2 }], ...over,
} as Product);
const x = (attrs: { id: string; label: ReturnType<typeof l>; value: ReturnType<typeof l>; kind: string }[], brand?: string) =>
  ({ type: 'physical', ships: true, attrs, attrValues: {}, ...(brand ? { brand: { id: 'b', name: l(brand), logo: '', tone: '' } } : {}) }) as never;

describe('tiqniya spec sheet', () => {
  it('builds rows only from real fields, skipping files and empty values', () => {
    const p = prod({ weight: 1250, x: x([
      { id: 'pw', label: l('القدرة', 'Power'), value: l('65W'), kind: 'text' },
      { id: 'pdf', label: l('دليل', 'Manual'), value: l('m.pdf'), kind: 'file' },
      { id: 'e', label: l('فارغ', 'Empty'), value: l(' '), kind: 'text' },
    ], 'Volt') });
    const rows = specRows(p, [l('أسود', 'Black')]);
    expect(rows.map((r) => r.id)).toEqual(['brand', 'cat', 'f:pw', 'colors', 'weight']);
    expect(rows.find((r) => r.id === 'weight')!.value.en).toBe('1.25 kg');
  });
  it('lists free options instead of colours and sizes', () => {
    const p = prod({ colors: ['black'], sizes: ['S'], options: [{ id: 'o', name: l('السعة', 'Capacity'), display: 'text', values: [{ v: '1', label: l('128GB') }, { v: '2', label: l('256GB') }] }] });
    const rows = specRows(p);
    expect(rows.some((r) => r.id === 'colors' || r.id === 'sizes')).toBe(false);
    expect(rows.find((r) => r.id === 'o:capacity')!.value.en).toBe('128GB, 256GB');
  });
  it('marks non-returnable and digital items, never invents weight for digital', () => {
    const rows = specRows(prod({ digital: true, weight: 10, returnable: false }));
    expect(rows.map((r) => r.id)).toEqual(['cat', 'digital', 'returns']);
  });
  it('weight text in grams under a kilo', () => expect(weightText(500)).toEqual({ ar: '500 غ', en: '500 g' }));
  it('card specs: short custom values only', () => {
    const p = prod({ x: x([{ id: '1', label: l('a'), value: l('USB-C'), kind: 'text' }, { id: '2', label: l('b'), value: l('a very long value that would not fit'), kind: 'text' }, { id: '3', label: l('c'), value: l('20W'), kind: 'text' }]) });
    expect(cardSpecs(p).map((v) => v.en)).toEqual(['USB-C', '20W']);
  });
  it('compare matrix: union of rows, nulls for missing, same flags', () => {
    const a = [{ id: 'brand', label: l('b'), value: l('Volt') }, { id: 'cat', label: l('c'), value: l('X') }];
    const b = [{ id: 'cat', label: l('c'), value: l('X') }, { id: 'w', label: l('w'), value: l('1 g') }];
    const m = compareMatrix([a, b]);
    expect(m.map((r) => r.id)).toEqual(['brand', 'cat', 'w']);
    expect(m[0].values[1]).toBeNull();
    expect(m.find((r) => r.id === 'cat')!.same).toBe(true);
    expect(m.find((r) => r.id === 'brand')!.same).toBe(false);
    expect(compareMatrix([a])[0].same).toBe(false);
  });
  it('toggles picks up to the max', () => {
    expect(togglePick(['a'], 'a')).toEqual({ list: [], full: false });
    expect(togglePick(['a', 'b'], 'c', 2)).toEqual({ list: ['a', 'b'], full: true });
    expect(togglePick(['a'], 'b').list).toEqual(['a', 'b']);
  });
});
