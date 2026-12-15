// Free options (wave 1): generation, migration round-trip of every colour × size product, validation, filling columns,
// and the storefront picking the right variant, price and stock.
import { describe, expect, it } from 'vitest';
import { productFixtures, skusOf, typeFixtures, type Product } from '../../merchant/catalog';
import { initialLevels } from '../../merchant/inventory';
import {
  MAX_VARIANTS, TEMPLATES, axisOption, comboCount, isDefaultOptions, optionFromSet, optionSetFixtures, optionSku, optionsOf, setUsage, skuPart, suggestTemplate,
  validateOptionSet, validateOptions, variantName, type ProductOption,
} from '../../merchant/variant-options';
import { posSkus } from '../../merchant/pos';
import { labelRows } from '../apps/free/barcodes-model';
import { skuInfo } from '../inventory/model';
import { findByOpts, findVariant, missingOpts, pickedOpts, valueSoldOut } from '../../storefront/domain';
import { reserve, sellable, toStoreProducts, vidForSku } from '../../storefront/bridge';
import {
  addOption, addOptionValue, applyOptions, draftOptions, exportRows, fillColumn, fromEditDraft, levelsForNew, moveOptionValue, removeCombo, removeOption,
  removeOptionValue, restoreCombo, rowMargin, setValueMeta, takenBarcodes, toEditDraft, updateOption, validateEdit, variantWarnings, type EditDraft,
} from './model';

const all = [...productFixtures(), ...typeFixtures()];
const levels = initialLevels(all.filter((p) => p.type === 'physical' || p.type === 'food').flatMap(skusOf));
const known = new Set(levels.map((l) => l.sku));
const taken = (except?: string) => new Set(all.filter((p) => p.id !== except).flatMap((p) => [p.sku, ...p.variants.map((v) => v.sku)]).map((s) => s.toUpperCase()));
const ok = <T,>(r: { patch?: T; error?: unknown }): T => { expect(r.error).toBeUndefined(); return r.patch!; };

/** A new coffee product drafted with the coffee template: الوزن 250غ/500غ × الطحن ناعم/خشن. */
function coffee(): EditDraft {
  let d: EditDraft = { ...toEditDraft(undefined), nameAr: 'قهوة عربية', nameEn: 'Arabic coffee', sku: 'COF-ARB', price: '45', cost: '20', weight: '500', type: 'food' };
  for (const o of TEMPLATES.coffee.options) d = { ...d, ...ok(addOption(d, o)) };
  return d;
}

describe('migration: colour × size products load and save identically', () => {
  it('every fixture round-trips with the same colours, sizes, variants and SKUs, and no new fields', () => {
    for (const p of all) {
      const saved = fromEditDraft(toEditDraft(p), p.id, p.version);
      expect(saved.colors, p.id).toEqual(p.colors);
      expect(saved.sizes, p.id).toEqual(p.sizes);
      expect(saved.variants, p.id).toEqual(p.variants);
      expect('options' in saved, p.id).toBe(false);
      expect(skusOf(saved)).toEqual(skusOf(p));
    }
  });
  it('the store keeps the same variant ids (order history keys like p1~ABY-LIN-BLA-S), prices and stock', () => {
    const before = toStoreProducts(all, levels);
    const after = toStoreProducts(all.map((p) => fromEditDraft(toEditDraft(p), p.id, p.version)), levels);
    expect(after.map((p) => p.variants.map((v) => [v.id, v.price, v.stock]))).toEqual(before.map((p) => p.variants.map((v) => [v.id, v.price, v.stock])));
    expect(after.find((p) => p.id === 'p1')!.variants[0].id).toBe('p1~ABY-LIN-BLA-S');
    expect(after.every((p) => !p.options)).toBe(true);
    expect(vidForSku(all, 'ABY-LIN-BLA-S')).toEqual({ vid: 'p1~ABY-LIN-BLA-S', productId: 'p1' });
  });
  it('reads colour × size as two default options, and a session draft from before free options still works', () => {
    const p1 = all.find((p) => p.id === 'p1')!;
    const o = optionsOf(p1);
    expect(o.map((x) => [x.axis, x.display, x.values.map((v) => v.v)])).toEqual([['color', 'swatch', ['Black', 'Navy']], ['size', 'text', ['S', 'M', 'L']]]);
    expect(isDefaultOptions(o)).toBe(true);
    const old = toEditDraft(p1) as EditDraft;
    delete old.options;
    old.variants = old.variants.map(({ opts, compareAt, cost, weight, barcode, ...v }) => v); // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(fromEditDraft(old, 'p1', 2).variants).toEqual(p1.variants);
    expect(draftOptions(old).map((x) => x.axis)).toEqual(['color', 'size']);
  });
  it('a colour-only product gains a size without losing its SKUs (rows take the first new value)', () => {
    const bag = all.find((p) => p.id === 'p17')!;
    const d = toEditDraft(bag);
    const r = ok(addOption(d, axisOption('size')));
    const withM = ok(addOptionValue({ ...d, ...r }, 1, { v: 'M' }));
    expect(withM.variants.map((v) => [v.sku, v.color, v.size])).toEqual([['BAG-BPK-BLA', 'Black', 'M'], ['BAG-BPK-TAN', 'Tan', 'M']]);
  });
  it('a renamed colour option is stored, but the colour/size shape and SKUs stay', () => {
    const p1 = all.find((p) => p.id === 'p1')!;
    const d = toEditDraft(p1);
    const saved = fromEditDraft({ ...d, ...setValueMeta(d, 0, 0, { en: 'Jet black' }) }, 'p1', 2);
    expect(saved.options?.[0].values[0]).toEqual({ v: 'Black', en: 'Jet black' });
    expect(saved.variants).toEqual(p1.variants);
    expect(variantName(saved, saved.variants[0])).toEqual({ ar: 'أسود / S', en: 'Jet black / S' });
  });
});

describe('generating variants from free options', () => {
  it('makes every combination in value order with unique Latin SKUs', () => {
    const d = coffee();
    expect(draftOptions(d).map((o) => o.name.ar)).toEqual(['الوزن', 'الطحن']);
    expect(d.variants.map((v) => v.opts)).toEqual([['250غ', 'ناعم'], ['250غ', 'خشن'], ['500غ', 'ناعم'], ['500غ', 'خشن']]);
    expect(d.variants.map((v) => v.sku)).toEqual(['COF-ARB-250-FIN', 'COF-ARB-250-COA', 'COF-ARB-500-FIN', 'COF-ARB-500-COA']);
    expect(d.variants.every((v) => v.isNew && v.price === '45')).toBe(true);
    expect(d.colors).toEqual([]);
    expect(d.sizes).toEqual([]);
  });
  it('transliterates Arabic values when no English label is given, and keeps SKUs unique', () => {
    expect(skuPart('1كغ')).toBe('1KG');
    expect(skuPart('ناعم')).toBe('NAA');
    expect(skuPart('٥٠٠غ')).toBe('500');
    const o: ProductOption[] = [{ id: 'g', name: { ar: 'الطحن', en: '' }, display: 'text', values: [{ v: 'ناعم' }, { v: 'ناعمة' }] }];
    let d: EditDraft = { ...toEditDraft(undefined), sku: 'TST' };
    d = { ...d, ...ok(addOption(d, o[0])) };
    expect(d.variants.map((v) => v.sku)).toEqual(['TST-NAA', 'TST-NAA-2']);
    expect(optionSku('B', [axisOption('color', ['Black']), axisOption('size', ['M'])], ['Black', 'M'])).toBe('B-BLA-M');
  });
  it('refuses a value that would pass the cap and changes nothing, with the count', () => {
    let d: EditDraft = { ...toEditDraft(undefined), sku: 'CAP' };
    const big = (id: string, n: number): ProductOption => ({ id, name: { ar: id, en: id }, display: 'text', values: Array.from({ length: n }, (_, i) => ({ v: `${id}${i}` })) });
    d = { ...d, ...ok(addOption(d, big('a', 5))) };
    d = { ...d, ...ok(addOption(d, big('b', 5))) };
    d = { ...d, ...ok(addOption(d, big('c', 4))) };
    expect(d.variants).toHaveLength(100);
    const r = addOptionValue(d, 2, { v: 'c9' });
    expect(r).toEqual({ error: 'tooMany', count: 125 });
    expect(MAX_VARIANTS).toBe(100);
    expect(addOption(d, big('d', 1)).error).toBe('tooManyOptions');
    expect(validateOptions([...draftOptions(d), big('d', 2)]).opts).toBe('tooMany');
  });
  it('adding an option to a product with stock keeps every existing SKU', () => {
    const p1 = all.find((p) => p.id === 'p1')!;
    const d = toEditDraft(p1);
    const material: ProductOption = { id: 'material', name: { ar: 'الخامة', en: 'Material' }, display: 'text', values: [{ v: 'كريب', en: 'Crepe' }, { v: 'حرير', en: 'Silk' }] };
    const r = ok(addOption(d, material));
    expect(r.variants).toHaveLength(12);
    const kept = r.variants.filter((v) => !v.isNew);
    expect(kept.map((v) => v.sku)).toEqual(p1.variants.map((v) => v.sku));
    expect(kept.every((v) => v.opts![2] === 'كريب')).toBe(true);
    expect(r.variants.find((v) => v.isNew)!.sku).toBe('ABY-LIN-BLA-S-SIL');
    // Saved: options stored, colour kept on each variant, size = the other values joined.
    const saved = fromEditDraft({ ...d, ...r }, 'p1', 2);
    expect(saved.colors).toEqual(['Black', 'Navy']);
    expect(saved.variants[0]).toMatchObject({ color: 'Black', size: 'S / كريب', sku: 'ABY-LIN-BLA-S', opts: ['Black', 'S', 'كريب'] });
    expect(saved.options!.map((o) => o.id)).toEqual(['color', 'size', 'material']);
    // …and opens again exactly as saved.
    expect(fromEditDraft(toEditDraft(saved), 'p1', 3).variants).toEqual(saved.variants);
  });
  it('removing an option collapses rows into the first one, keeping its SKU', () => {
    const d = coffee();
    const r = ok(removeOption(d, 1));
    expect(r.variants.map((v) => [v.sku, v.opts])).toEqual([['COF-ARB-250-FIN', ['250غ']], ['COF-ARB-500-FIN', ['500غ']]]);
  });
  it('reordering values reorders variants; removing a value drops only its rows', () => {
    const d = coffee();
    const m = ok(moveOptionValue(d, 0, 1, -1));
    expect(m.variants.map((v) => v.opts![0])).toEqual(['500غ', '500غ', '250غ', '250غ']);
    expect(m.variants.map((v) => v.sku).sort()).toEqual(d.variants.map((v) => v.sku).sort());
    const r = ok(removeOptionValue(d, 1, 1));
    expect(r.variants.map((v) => v.sku)).toEqual(['COF-ARB-250-FIN', 'COF-ARB-500-FIN']);
    expect(addOptionValue(d, 1, { v: ' ناعم ' })).toEqual({ error: 'repeated' });
    expect(addOptionValue(d, 1, { v: '  ' })).toEqual({ error: 'empty' });
  });
  it('removed combinations stay out on rebuild and come back in place', () => {
    const d = coffee();
    const r = removeCombo(d, 1);
    const more = ok(addOptionValue({ ...d, ...r }, 0, { v: '1كغ', en: '1 kg' }));
    expect(more.variants).toHaveLength(5);
    expect(more.variants.some((v) => v.opts!.join() === '250غ,خشن')).toBe(false);
    const back = restoreCombo({ ...d, ...r }, d.variants[1]);
    expect(back.variants.map((v) => v.sku)).toEqual(d.variants.map((v) => v.sku));
  });
  it('options rename and display change keep variants', () => {
    const d = coffee();
    const r = ok(updateOption(d, 1, { name: { ar: 'درجة الطحن', en: 'Grind' }, display: 'swatch' }));
    expect(r.variants.map((v) => v.sku)).toEqual(d.variants.map((v) => v.sku));
    expect(validateOptions(draftOptions({ ...d, ...r }))['opt.1.hex.0']).toBe('hex');
    const fixed = { ...d, ...r, ...setValueMeta({ ...d, ...r }, 1, 0, { hex: '#6b4f3a' }), };
    expect(validateOptions(draftOptions({ ...fixed, ...setValueMeta(fixed, 1, 1, { hex: '#3b2a1e' }) }))).toEqual({});
  });
  it('suggests a template per product kind', () => {
    expect(suggestTemplate('food', 'Food')?.options[0].name.ar).toBe('الوزن');
    expect(suggestTemplate('physical', 'Fragrance')?.options[0].name.ar).toBe('الحجم');
    expect(suggestTemplate('physical', 'Fashion')?.options.map((o) => o.axis)).toEqual(['color', 'size']);
    expect(suggestTemplate('physical', 'Home')).toBeNull();
    expect(comboCount(TEMPLATES.coffee.options)).toBe(4);
  });
});

describe('variant rows: columns, validation and filling', () => {
  const priced = () => {
    const d = coffee();
    d.variants = d.variants.map((v, i) => ({ ...v, price: ['45', '45', '80', '80'][i], cost: i >= 2 ? '38' : '' }));
    return d;
  };
  it('margin per row uses the row cost or the product cost', () => {
    const d = priced();
    expect(rowMargin(d, d.variants[0])).toEqual({ amount: 2500, pct: 55.6 });
    expect(rowMargin(d, d.variants[2])).toEqual({ amount: 4200, pct: 52.5 });
    expect(rowMargin({ cost: '' }, { price: '10', cost: '' })).toBeNull();
  });
  it('compare-at must be above the price; a price under cost is a warning, not an error', () => {
    const d = priced();
    d.variants[0] = { ...d.variants[0], compareAt: '40' };
    d.variants[1] = { ...d.variants[1], cost: '50' };
    const e = validateEdit(d, taken(), known);
    expect(e['v.0.compareAt']).toBe('compareAt');
    expect(e['v.1.price']).toBeUndefined();
    expect(variantWarnings(d)).toEqual({ 'v.1.belowCost': 'belowCost' });
    d.variants[0] = { ...d.variants[0], compareAt: '٥٥' };
    expect(validateEdit(d, taken(), known)['v.0.compareAt']).toBeUndefined();
  });
  it('rejects repeated SKUs and barcodes, barcodes of other products, bad barcodes and weights', () => {
    const d = priced();
    d.variants[1] = { ...d.variants[1], sku: d.variants[0].sku, barcode: '6281000000017' };
    d.variants[2] = { ...d.variants[2], barcode: '6281000000017', weight: '0' };
    d.variants[3] = { ...d.variants[3], barcode: '12ab' };
    const e = validateEdit(d, taken(), known, new Set(['6281000000024']));
    expect(e['v.1.sku']).toBe('skuRepeated');
    expect(e['v.2.barcode']).toBe('barcodeRepeated');
    expect(e['v.3.barcode']).toBe('barcode');
    expect(e['v.2.weight']).toBe('weight');
    d.variants[1] = { ...d.variants[1], sku: 'COF-ARB-X', barcode: '6281000000024' };
    expect(validateEdit(d, taken(), known, new Set(['6281000000024']))['v.1.barcode']).toBe('barcodeTaken');
    const withBc: Product = { ...all[1], barcode: '6281000000031' };
    expect(takenBarcodes([withBc], 'p999').has('6281000000031')).toBe(true);
  });
  it('an option without a name or values blocks saving', () => {
    let d = coffee();
    d = { ...d, ...ok(addOption(d, { id: 'opt', name: { ar: '', en: '' }, display: 'text', values: [] })) };
    const e = validateEdit(d, taken(), known);
    expect(e['opt.2.name']).toBe('name');
    expect(e['opt.2.values']).toBe('values');
  });
  it('fills compare-at, cost and weight for one option value, and clears them with an empty value', () => {
    const d = priced();
    const r = fillColumn(d, 'weight', '١٠٠٠', { opt: 0, value: '500غ' }, known);
    expect(r.changed).toBe(2);
    expect(r.variants.map((v) => v.weight)).toEqual(['', '', '1000', '1000']);
    const c = fillColumn(d, 'compareAt', '60', { opt: 0, value: '250غ' }, known);
    expect(c.variants.map((v) => v.compareAt)).toEqual(['60', '60', '', '']);
    expect(fillColumn(d, 'compareAt', '60', {}, known).error).toBe('compareAt'); // 80 is not below 60
    expect(fillColumn(d, 'cost', 'x', {}, known).error).toBe('money');
    expect(fillColumn({ ...d, variants: r.variants }, 'weight', '', {}, known).variants.every((v) => v.weight === '')).toBe(true);
    expect(fillColumn(d, 'price', '50', { opt: 1, value: 'خشن' }, known).variants.map((v) => v.price)).toEqual(['45', '50', '80', '50']);
  });
});

describe('a free-option product in the store, orders, inventory, POS and exports', () => {
  function savedCoffee() {
    const d = coffee();
    d.variants = d.variants.map((v, i) => ({ ...v, price: ['45', '45', '80', '80'][i], cost: ['', '', '38', '38'][i], barcode: i === 0 ? '6281000000017' : '', compareAt: i === 3 ? '95' : '', stockBy: { ...v.stockBy, ryd: String(i + 2) } }));
    const p = fromEditDraft({ ...d, status: 'active' }, 'p90', 1);
    const lv = [...levels, ...levelsForNew(d, known)];
    return { p, lv, products: [...all, p] };
  }
  it('saves options, values per variant and per-variant columns; reopens identically', () => {
    const { p } = savedCoffee();
    expect(p.options!.map((o) => o.name.ar)).toEqual(['الوزن', 'الطحن']);
    expect(p.variants[0]).toEqual({ color: '', size: '250غ / ناعم', sku: 'COF-ARB-250-FIN', price: 4500, opts: ['250غ', 'ناعم'], barcode: '6281000000017' });
    expect(p.variants[2]).toMatchObject({ price: 8000, cost: 3800 });
    expect(p.variants[3].compareAt).toBe(9500);
    expect(fromEditDraft(toEditDraft(p), 'p90', 2)).toMatchObject({ variants: p.variants, options: p.options });
  });
  it('the store renders the options and picks the right variant, price, compare-at and stock', () => {
    const { lv, products } = savedCoffee();
    const sp = toStoreProducts(products, lv).find((x) => x.id === 'p90')!;
    expect(sp.options!.map((o) => [o.name.ar, o.display, o.values.map((x) => x.label.en)])).toEqual([['الوزن', 'text', ['250 g', '500 g']], ['الطحن', 'text', ['Fine', 'Coarse']]]);
    expect(sp.colors).toEqual([]);
    expect(sp.sizes).toEqual([]);
    const sel = pickedOpts(sp, (i) => ['500غ', 'خشن'][i]);
    const v = findByOpts(sp, sel)!;
    expect([v.id, v.price, v.compareAt, v.stock, v.label!.en]).toEqual(['p90~COF-ARB-500-COA', 8000, 9500, 5, '500 g / Coarse']);
    expect(missingOpts(sp, pickedOpts(sp, (i) => (i === 0 ? '250غ' : null)))).toEqual([1]);
    expect(findByOpts(sp, [undefined, 'ناعم'])).toBeUndefined();
    expect(findVariant(sp, undefined, v.size)).toBe(v);
    // A value is crossed out only when every variant with it (and the other picks) is sold out.
    const out = toStoreProducts(products, lv.map((l) => (l.sku === 'COF-ARB-500-COA' ? { ...l, onHand: 0 } : l))).find((x) => x.id === 'p90')!;
    expect(valueSoldOut(out, ['500غ', undefined], 1, 'خشن')).toBe(true);
    expect(valueSoldOut(out, [undefined, undefined], 1, 'خشن')).toBe(false);
  });
  it('buying one moves the stock of that SKU only', () => {
    const { lv } = savedCoffee();
    const r = reserve(lv, 'COF-ARB-500-FIN', 1);
    expect(r.short).toBe(0);
    expect(sellable(r.levels, 'COF-ARB-500-FIN')).toBe(sellable(lv, 'COF-ARB-500-FIN') - 1);
    expect(sellable(r.levels, 'COF-ARB-500-COA')).toBe(sellable(lv, 'COF-ARB-500-COA'));
  });
  it('inventory, POS, barcode labels and exports name the variant by its options and use its own values', () => {
    const { p, lv } = savedCoffee();
    expect(skuInfo([p]).get('COF-ARB-500-COA')!.variant).toEqual({ ar: '500غ / خشن', en: '500 g / Coarse' });
    expect(posSkus(p)[0]).toMatchObject({ sku: 'COF-ARB-250-FIN', variant: { ar: '250غ / ناعم', en: '250 g / Fine' }, barcode: '6281000000017', unit: 4500 });
    expect(labelRows([p]).map((r) => [r.sku, r.code, r.variant])[0]).toEqual(['COF-ARB-250-FIN', '6281000000017', '250غ / ناعم']);
    const rows = exportRows([p], lv, ['sku', 'variant', 'price', 'compareAt', 'cost', 'margin'], true);
    expect(rows[3]).toEqual(['COF-ARB-500-FIN', '500غ / ناعم', '80.00', '', '38.00', 52.5]);
    expect(rows[1]).toEqual(['COF-ARB-250-FIN', '250غ / ناعم', '45.00', '', '20.00', 55.6]);
  });
});

describe('options library', () => {
  const sets = optionSetFixtures();
  it('validates names, values and swatch colours', () => {
    expect(validateOptionSet({ id: '', name: { ar: '', en: '' }, display: 'text', values: [] }, sets)).toMatchObject({ name: 'name', values: 'values' });
    expect(validateOptionSet({ id: '', name: { ar: 'الوزن', en: 'Mass' }, display: 'text', values: [{ v: 'a' }] }, sets).name).toBe('nameTaken');
    expect(validateOptionSet({ id: '', name: { ar: 'اللمعة', en: 'Finish' }, display: 'swatch', values: [{ v: 'مطفي', hex: 'red' }, { v: 'مطفي ' }] }, sets)).toMatchObject({ values: 'valueRepeated', 'hex.0': 'hex' });
    expect(validateOptionSet(sets[0], sets)).toEqual({});
  });
  it('adds a copy of a set to a product, with a unique id, and counts products using it', () => {
    const grind = sets.find((s) => s.id === 'os-grind')!;
    const o = optionFromSet(grind, ['grind']);
    expect(o.id).toBe('grind-2');
    o.values[0].v = 'changed';
    expect(grind.values[0].v).toBe('ناعم');
    const d = coffee();
    const p = fromEditDraft(d, 'p91', 1);
    expect(setUsage(grind, [...all, p])).toBe(1);
    const fresh = applyOptions({ ...toEditDraft(undefined), sku: 'LIB' }, [optionFromSet(sets[0], [])]);
    expect(fresh.patch!.variants.map((v) => v.sku)).toEqual(['LIB-250', 'LIB-500', 'LIB-1KG']);
  });
});
