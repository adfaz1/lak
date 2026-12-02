import { describe, expect, it } from 'vitest';
import { COMPARE_DEFAULTS, compareProblems, compareTable, liveIds, toggleCompare, type CompareProduct } from './compare-model';

const p = (id: string, price: number, extra: Partial<CompareProduct> = {}): CompareProduct => ({ id, name: { ar: id, en: id }, colors: [], sizes: [], variants: [{ price, stock: 5 }], returnable: true, ...extra });
describe('compare', () => {
  it('validates', () => {
    expect(compareProblems(COMPARE_DEFAULTS)).toEqual([]);
    expect(compareProblems({ ...COMPARE_DEFAULTS, max: 5 })).toContain('max');
    expect(compareProblems({ ...COMPARE_DEFAULTS, rows: [] })).toContain('rows');
  });
  it('adds up to the maximum and removes', () => {
    expect(toggleCompare(['a'], 'b', 2)).toEqual({ list: ['a', 'b'], full: false });
    expect(toggleCompare(['a', 'b'], 'c', 2)).toEqual({ list: ['a', 'b'], full: true });
    expect(toggleCompare(['a', 'b'], 'a', 2)).toEqual({ list: ['b'], full: false });
    expect(liveIds(['a', 'gone'], new Set(['a']))).toEqual(['a']);
  });
  it('builds rows from real fields and can hide identical ones', () => {
    const a = p('a', 100, { sizes: ['S', 'M'], x: { attrs: [{ id: 'f', label: { ar: 'الخامة', en: 'Fabric' }, value: { ar: 'كتان', en: 'Linen' } }] } });
    const b = p('b', 200, { variants: [{ price: 200, stock: 2 }], x: { attrs: [] } });
    const rows = compareTable([a, b], COMPARE_DEFAULTS);
    expect(rows.map((r) => r.id)).toEqual(['price', 'stock', 'sizes', 'attr:f', 'returns']);
    expect(rows.find((r) => r.id === 'stock')!.cells).toEqual([{ kind: 'stock', state: 'in' }, { kind: 'stock', state: 'low' }]);
    expect(rows.find((r) => r.id === 'returns')!.same).toBe(true);
    expect(compareTable([a, b], { ...COMPARE_DEFAULTS, onlyDiff: true }).map((r) => r.id)).not.toContain('returns');
  });
});
