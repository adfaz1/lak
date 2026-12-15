// Every path that saves a product keeps free options and per-variant columns; shipping uses the chosen variant's
// weight; editors that only know colour/size refuse free-option products.
import { describe, expect, it } from 'vitest';
import { applyBulkEdit, categoryFixtures, fromDraft, moveToCategory, productFixtures, renameCategory, skusOf, toDraft, typeFixtures, type Product } from '../../merchant/catalog';
import { reassignBrand } from '../../merchant/catalog-extras';
import { initialLevels } from '../../merchant/inventory';
import { TEMPLATES, hasFreeOptions, keepRichFields } from '../../merchant/variant-options';
import { addToCart, pricedLines } from '../../storefront/domain';
import { cartWeight, toStoreProducts } from '../../storefront/bridge';
import { skuOptions } from '../orders/model';
import { addOption, applyBulk, fromEditDraft, levelsForNew, toEditDraft, type EditDraft } from './model';

const all = [...productFixtures(), ...typeFixtures()];
const levels = initialLevels(all.filter((p) => p.type === 'physical' || p.type === 'food').flatMap(skusOf));
const known = new Set(levels.map((l) => l.sku));

/** الوزن 250غ/500غ × الطحن ناعم/خشن with its own weights, prices, a barcode and a compare-at. */
function coffee(): { p: Product; lv: typeof levels } {
  let d: EditDraft = { ...toEditDraft(undefined), nameAr: 'قهوة عربية', nameEn: 'Arabic coffee', sku: 'COF-ARB', price: '45', cost: '20', weight: '500', type: 'food', status: 'active' };
  for (const o of TEMPLATES.coffee.options) d = { ...d, ...addOption(d, o).patch! };
  d.variants = d.variants.map((v, i) => ({ ...v, price: ['45', '45', '80', '80'][i], weight: ['250', '250', '1000', '1000'][i], barcode: i === 0 ? '6281000000017' : '', compareAt: i === 3 ? '95' : '', stockBy: { ...v.stockBy, ryd: '5' } }));
  return { p: fromEditDraft(d, 'p90', 1), lv: [...levels, ...levelsForNew(d, known)] };
}
/** The colour × size abaya with per-variant compare-at, weight and barcode set in the new editor. */
function richAbaya(): Product {
  const p1 = all.find((p) => p.id === 'p1')!;
  return { ...p1, variants: p1.variants.map((v, i) => (i === 0 ? { ...v, compareAt: 39000, weight: 900, barcode: '6281000000024' } : v)) };
}
/** What merchant/product-editor.tsx and v2/product-model.ts do on save. */
const olderEditorSave = (p: Product, edit: (d: ReturnType<typeof toDraft>) => void = () => {}) => {
  const d = toDraft(p);
  edit(d);
  return keepRichFields(fromDraft(d, p.id, p.version + 1, d.media), p);
};

describe('saving through every path keeps options', () => {
  it('older editors are refused for free-option products, allowed for colour/size ones', () => {
    expect(hasFreeOptions(coffee().p)).toBe(true);
    expect(all.some(hasFreeOptions)).toBe(false);
    expect(hasFreeOptions({ options: [{ id: 'color', axis: 'color', name: { ar: 'اللون الأساسي', en: 'Main colour' }, display: 'swatch', values: [] }] })).toBe(false);
  });
  it('the older editors’ save (fromDraft) keeps options, values per variant and per-variant columns', () => {
    const { p } = coffee();
    const s = olderEditorSave(p, (d) => { d.nameEn = 'Arabic coffee, fresh'; });
    expect(s.options).toEqual(p.options);
    expect(s.variants).toEqual(p.variants);
    expect(s.name.en).toBe('Arabic coffee, fresh');
  });
  it('older editors keep per-variant compare-at, weight and barcode on a colour × size product, and a typed value wins', () => {
    const p = richAbaya();
    expect(olderEditorSave(p).variants).toEqual(p.variants);
    const priced = olderEditorSave(p, (d) => { d.variants[0].price = '310'; });
    expect(priced.variants[0]).toMatchObject({ price: 31000, compareAt: 39000, weight: 900, barcode: '6281000000024' });
    expect('options' in olderEditorSave(p)).toBe(false);
  });
  it('older editors keep renamed colour/size metadata, drop an emptied axis and add a new one', () => {
    const p1 = all.find((p) => p.id === 'p1')!;
    const named: Product = { ...p1, options: [{ id: 'color', axis: 'color', name: { ar: 'اللون', en: 'Shade' }, display: 'swatch', values: [{ v: 'Black', hex: '#111111' }] }, { id: 'size', axis: 'size', name: { ar: 'المقاس', en: 'Size' }, display: 'text', values: [] }] };
    expect(olderEditorSave(named).options![0].name.en).toBe('Shade');
    const colourOnly: Product = { ...named, sizes: [], variants: named.variants.filter((v) => v.size === 'S').map((v) => ({ ...v, size: '' })) };
    const s = olderEditorSave(colourOnly, (d) => { d.sizes = []; });
    expect(s.options!.map((o) => o.axis)).toEqual(['color']);
    const back = keepRichFields({ ...s, sizes: ['S', 'M'] }, colourOnly);
    expect(back.options!.map((o) => o.axis)).toEqual(['color', 'size']);
  });
  it('the new editor, bulk edits, categories and brands keep options and per-variant columns', () => {
    const { p, lv } = coffee();
    const products = [...all, p];
    const keep = (x: Product | undefined) => { expect(x!.options).toEqual(p.options); expect(x!.variants.map((v) => [v.sku, v.opts, v.weight, v.barcode, v.compareAt])).toEqual(p.variants.map((v) => [v.sku, v.opts, v.weight, v.barcode, v.compareAt])); };
    keep(fromEditDraft(toEditDraft(p), 'p90', 2));
    keep(applyBulkEdit(products, [{ id: 'p90', price: '50', compareAt: '', status: 'active' }])!.find((x) => x.id === 'p90'));
    keep(applyBulk(products, lv, ['p90'], { field: 'cost', mode: 'set', value: '30' }, categoryFixtures(), 'B1', 'You').products.find((x) => x.id === 'p90'));
    keep(renameCategory(products, p.category, { ar: 'بن', en: 'Coffee' }).find((x) => x.id === 'p90'));
    keep(moveToCategory(products, new Set(['p90']), { ar: 'هدايا', en: 'Gifts' }).products.find((x) => x.id === 'p90'));
    keep(reassignBrand(products, 'none', null).find((x) => x.id === 'p90'));
  });
});

describe('shipping weight per variant', () => {
  it('the bag and checkout weigh the chosen variant, falling back to the product weight', () => {
    const { p, lv } = coffee();
    const store = toStoreProducts([...all, p], lv);
    const sp = store.find((x) => x.id === 'p90')!;
    const big = sp.variants.find((v) => v.sku === 'COF-ARB-500-COA')!;
    expect(big.weight).toBe(1000);
    const cart = addToCart(addToCart({ lines: [] } as never, big.id, 2, 9), sp.variants[0].id, 1, 9);
    const lines = pricedLines(cart, store);
    expect(lines.map((l) => [l.sku, l.weight])).toEqual([['COF-ARB-500-COA', 1000], ['COF-ARB-250-FIN', 250]]);
    expect(cartWeight(lines)).toBe(2250);
    // A colour × size product without its own variant weights still weighs the product.
    const abaya = store.find((x) => x.id === 'p1')!;
    expect(abaya.variants.every((v) => v.weight === undefined)).toBe(true);
    expect(pricedLines(addToCart({ lines: [] } as never, abaya.variants[0].id, 1, 9), store)[0].weight).toBe(all[0].weight ?? undefined);
  });
  it('the product page hides one product weight when variants weigh differently', () => {
    const { p, lv } = coffee();
    const sp = toStoreProducts([...all, p], lv).find((x) => x.id === 'p90')!;
    expect(sp.details.some((d) => d.en.startsWith('Weight'))).toBe(false);
    const p1 = toStoreProducts(all, levels).find((x) => x.id === 'p1')!;
    expect(p1.details.some((d) => d.en.startsWith('Weight'))).toBe(!!all[0].weight);
    // Only one variant weighed: the others show and ship the product weight.
    const one = { ...p, weight: 500, variants: p.variants.map((v, i) => ({ ...v, weight: i === 3 ? 1000 : undefined })) };
    expect(toStoreProducts([one], lv)[0].variants.map((v) => v.weight)).toEqual([500, 500, 500, 1000]);
  });
  it('a dashboard order weighs each variant by its own weight', () => {
    const { p, lv } = coffee();
    const o = skuOptions([p], lv);
    expect(o.map((x) => [x.sku, x.weight])).toEqual([['COF-ARB-250-FIN', 250], ['COF-ARB-250-COA', 250], ['COF-ARB-500-FIN', 1000], ['COF-ARB-500-COA', 1000]]);
  });
});
