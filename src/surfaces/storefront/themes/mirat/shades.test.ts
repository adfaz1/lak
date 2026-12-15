import { describe, expect, it } from 'vitest';
import { familyOf, hashQuery, hsl, inkOn, lookProducts, lookTotal, pickedShade, shadeFamilies, shadesOf, zoneOf, type ShadeProduct } from './shades';

const L = (ar: string, en = ar) => ({ ar, en });
const shaded = (id: string, name: string, shades: [string, string, string, number?][], rank = 1, en = name): ShadeProduct => ({
  id, name: L(name, en), catName: L('تجميل', 'Beauty'), rank, colors: [],
  options: [{ display: 'swatch', values: shades.map(([v, label, hex]) => ({ v, label: L(label), hex })) }],
  variants: shades.map(([v, , , stock = 5], i) => ({ id: `${id}~${i}`, price: 7900 + i * 100, stock, opts: [v] })),
});
const noColors = () => [];

describe('familyOf (from the real demo shades)', () => {
  const cases: [string, string][] = [
    ['#a11a2c', 'red'], ['#7a2944', 'berry'], ['#6a1f2e', 'berry'], ['#ad5068', 'berry'],
    ['#b4646c', 'pink'], ['#d98a98', 'pink'], ['#d47783', 'pink'], ['#b52a63', 'pink'],
    ['#b47e6b', 'nude'], ['#cf5a4c', 'coral'], ['#dd8467', 'coral'], ['#de8c6c', 'coral'],
    ['#7b3c2f', 'brown'], ['#94503f', 'brown'], ['#8a5636', 'brown'], ['#5b3a23', 'brown'],
    ['#b38d55', 'gold'], ['#a57a42', 'gold'], ['#b8975b', 'gold'], ['#6a4469', 'plum'],
    ['#4d7fae', 'blue'], ['#24304a', 'blue'], ['#5c8a5b', 'green'],
    ['#474344', 'neutral'], ['#8b959b', 'neutral'], ['#1c1a19', 'neutral'], ['#ffffff', 'neutral'],
  ];
  for (const [hex, f] of cases) it(`${hex} → ${f}`, () => expect(familyOf(hex)).toBe(f));
  it('rejects what is not a colour', () => { expect(familyOf('red')).toBeNull(); expect(familyOf('#abc')).toBeNull(); expect(hsl('')).toBeNull(); });
  it('picks a readable ink on a swatch', () => { expect(inkOn('#a11a2c')).toBe('#ffffff'); expect(inkOn('#f3d7d9')).toBe('#1b1517'); });
});

describe('shadesOf', () => {
  const lip = shaded('p24', 'أحمر شفاه', [['أحمر', 'أحمر كلاسيكي', '#A11A2C'], ['نود', 'نود دافئ', '#b47e6b', 0], ['بلا', 'بلا لون', 'oops']]);
  it('reads swatch values with their hex, variant, price, stock and query', () => {
    const s = shadesOf(lip, 'ar', noColors);
    expect(s.map((x) => x.key)).toEqual(['أحمر', 'نود']);
    expect(s[0]).toMatchObject({ name: 'أحمر كلاسيكي', hex: '#a11a2c', variantId: 'p24~0', price: 7900, soldOut: false, query: { o0: 'أحمر' } });
    expect(s[1].soldOut).toBe(true);
  });
  it('falls back to product colours (two or more), never to invented ones', () => {
    const shirt: ShadeProduct = { id: 'p1', name: L('ثوب'), catName: L('أزياء'), rank: 1, colors: ['black', 'white'], variants: [{ id: 'p1~a', color: 'black', price: 100, stock: 1 }, { id: 'p1~b', color: 'white', price: 100, stock: 0 }] };
    const colors = () => [{ id: 'black', name: 'أسود', hex: '#111111' }, { id: 'white', name: 'أبيض', hex: '#fafafa' }];
    expect(shadesOf(shirt, 'ar', colors).map((x) => [x.key, x.soldOut, x.query.color])).toEqual([['black', false, 'black'], ['white', true, 'white']]);
    expect(shadesOf({ ...shirt, colors: ['black'] }, 'ar', () => colors().slice(0, 1))).toEqual([]);
  });
  it('finds the shade in a product-page address', () => {
    const s = shadesOf(lip, 'ar', noColors);
    expect(pickedShade(s, hashQuery('#/store/p/p24?o0=%D9%86%D9%88%D8%AF'))?.key).toBe('نود');
    expect(pickedShade(s, hashQuery('#/store/p/p24'))).toBeUndefined();
  });
});

describe('shadeFamilies', () => {
  it('groups every real shade by family in a fixed order, in stock first', () => {
    const a = shaded('a', 'أحمر شفاه', [['r', 'أحمر', '#a11a2c', 0], ['b', 'توتي', '#7a2944'], ['p', 'وردي', '#d98a98']], 2);
    const b = shaded('b', 'ملمع', [['r2', 'أحمر 2', '#a8172d'], ['c', 'مرجاني', '#cf5a4c']], 1);
    const g = shadeFamilies([a, b], 'ar', noColors);
    expect(g.map((x) => x.family)).toEqual(['red', 'pink', 'coral', 'berry']);
    expect(g[0].shades.map((s) => [s.productId, s.key, s.soldOut])).toEqual([['b', 'r2', false], ['a', 'r', true]]);
    expect(g[0].shades[0].productName).toBe('ملمع');
  });
  it('is empty for a store without shades', () => expect(shadeFamilies([], 'en', noColors)).toEqual([]));
});

describe('complete look', () => {
  const lip = shaded('l', 'أحمر شفاه', [['r', 'أحمر', '#a11a2c']], 3, 'Lipstick');
  const eye = shaded('e', 'ظلال عيون', [['b', 'برونزي', '#8a5636']], 2, 'Eyeshadow');
  const cheek = shaded('c', 'بلشر بودرة', [['p', 'وردي', '#d47783']], 1, 'Powder blush');
  const glasses = shaded('g', 'نظارة', [['k', 'أسود', '#1c1a19']], 0, 'Frame');
  const none = () => null;
  it('places products on the face by try-on kind first, then words', () => {
    expect(zoneOf(lip)).toBe('lips');
    expect(zoneOf(cheek)).toBe('cheeks');
    expect(zoneOf(eye)).toBe('eyes');
    expect(zoneOf(glasses)).toBeNull();
    expect(zoneOf(glasses, 'lenses')).toBe('eyes');
    expect(zoneOf(lip, 'glasses')).toBeNull();
  });
  it('picks lips, eyes and cheeks in that order, skipping sold out', () => {
    expect(lookProducts([glasses, cheek, eye, lip], none, () => false).map((p) => p.id)).toEqual(['l', 'e', 'c']);
    expect(lookProducts([glasses, cheek, eye, lip], none, (p) => p.id === 'e').map((p) => p.id)).toEqual(['l', 'c']);
    expect(lookProducts([glasses, lip], none, () => false)).toEqual([]);
  });
  it('keeps the merchant’s own pick in order (up to 4)', () => {
    expect(lookProducts([glasses, lip, eye, cheek, lip], none, () => false, true).map((p) => p.id)).toEqual(['g', 'l', 'e', 'c']);
    expect(lookProducts([lip], none, () => false, true)).toEqual([]);
  });
  it('totals only what can be bought', () => expect(lookTotal([{ price: 7900, stock: 2 }, { price: 6500, stock: 0 }, { price: 6900, stock: 1 }])).toBe(14800));
});

describe('exact shades', () => {
  it('only when the shade is the last choice', async () => {
    const { exactShades, onlyVariant } = await import('./shades');
    expect(exactShades({ options: [{ display: 'swatch', values: [] }], sizes: [] })).toBe(true);
    expect(exactShades({ options: [{ display: 'swatch', values: [] }, { display: 'text', values: [] }], sizes: [] })).toBe(false);
    expect(exactShades({ sizes: ['S', 'M'] })).toBe(false);
    expect(exactShades({ sizes: ['M'] })).toBe(true);
    const p = shaded('x', 'روج', [['a', 'أ', '#a11a2c'], ['b', 'ب', '#7a2944']]);
    expect(onlyVariant(p, 'x~1').variants.map((v) => v.id)).toEqual(['x~1']);
    expect(p.variants).toHaveLength(2);
  });
});
