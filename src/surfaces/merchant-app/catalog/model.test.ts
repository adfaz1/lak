import { describe, expect, it } from 'vitest';
import { allOrders } from '../../merchant/domain';
import { beautyFixtures, productFixtures, skusOf, typeFixtures, type Product } from '../../merchant/catalog';
import { initialLevels, levelOf, lowStock, type StockLog } from '../../merchant/inventory';
import {
  applyCount, bumpCount, countDiffs, driftSince, describeAr, emptyCount, filterCounts, filterList, lowRows, matchesQuery, normaliseCode, orderRefIn, quickAdjust,
  resolveCode, setCount, suggestSku, type CountSession,
} from './model';

const products: Product[] = [...productFixtures(), ...typeFixtures(), ...beautyFixtures()].map((p) => (p.id === 'p3' ? { ...p, barcode: '6281000000123' } : p));
const withVarBarcode = products.map((p) => (p.id === 'p1' ? { ...p, variants: p.variants.map((v, i) => (i === 1 ? { ...v, barcode: '6281000000999' } : v)) } : p));
const levels = initialLevels(products.filter((p) => p.type === 'physical' || p.type === 'food').flatMap(skusOf));
const orders = allOrders();

describe('resolveCode', () => {
  it('finds a product by barcode, SKU, variant SKU and variant barcode', () => {
    expect(resolveCode('6281000000123', products, orders)).toMatchObject({ kind: 'product', via: 'barcode', sku: 'OUD-100' });
    expect(resolveCode('٦٢٨١٠٠٠٠٠٠١٢٣', products, orders)).toMatchObject({ kind: 'product', via: 'barcode' });
    expect(resolveCode('oud-100', products, orders)).toMatchObject({ kind: 'product', via: 'sku', sku: 'OUD-100' });
    const v = resolveCode('ABY-LIN-BLA-M', products, orders);
    expect(v).toMatchObject({ kind: 'product', sku: 'ABY-LIN-BLA-M' });
    expect(resolveCode('ABY-LIN', products, orders)).toMatchObject({ kind: 'product', sku: null });
    const vb = resolveCode('6281000000999', withVarBarcode, orders);
    expect(vb.kind === 'product' && vb.variant?.sku).toBe(withVarBarcode[0].variants[1].sku);
  });
  it('finds an order by ref, link, prefixed or JSON payload and shipment label', () => {
    const ref = orders[0].ref;
    expect(resolveCode(ref, products, orders)).toEqual({ kind: 'order', ref, via: 'ref' });
    expect(resolveCode(`https://x.example/#/m/orders/${ref}`, products, orders)).toMatchObject({ kind: 'order', ref, via: 'link' });
    expect(resolveCode(`#/dashboard/orders/${ref}?tab=x`, products, orders)).toMatchObject({ kind: 'order', ref });
    expect(resolveCode(`LAK-ORDER:${ref}`, products, orders)).toMatchObject({ kind: 'order', ref });
    expect(resolveCode(`{"ref":"${ref}"}`, products, orders)).toMatchObject({ kind: 'order', ref });
    expect(resolveCode(`SIM-${ref}-1`, products, orders)).toMatchObject({ kind: 'order', ref, via: 'shipment' });
    const withTracking = [{ ref: '777', fulfilments: [{ ref: 'SIM-777-1', loc: 'ryd', qty: [1], tracking: 'TRK123' }] }];
    expect(resolveCode('TRK123', products, withTracking)).toMatchObject({ kind: 'order', ref: '777', via: 'shipment' });
  });
  it('unknown codes stay unknown (and an unknown prefixed ref is not invented)', () => {
    expect(resolveCode('9999999999999', products, orders)).toEqual({ kind: 'unknown', code: '9999999999999' });
    expect(resolveCode('ORDER:1', products, orders).kind).toBe('unknown');
    expect(orderRefIn('#/m/orders/55')).toEqual({ ref: '55', via: 'link' });
    expect(normaliseCode(' ٦٢ ٨١ ')).toBe('6281');
  });
});

describe('product list', () => {
  it('searches by name, SKU and barcode', () => {
    const p3 = products.find((p) => p.id === 'p3')!;
    expect(matchesQuery(p3, 'كوبالت')).toBe(true);
    expect(matchesQuery(p3, 'cobalt')).toBe(true);
    expect(matchesQuery(p3, 'oud-1')).toBe(true);
    expect(matchesQuery(p3, '000000123')).toBe(true);
    expect(matchesQuery(p3, 'abaya')).toBe(false);
  });
  it('filters: archived hidden from "all"; out and low are exclusive; counts add up', () => {
    const empty = levels.map((l) => (l.sku === 'OUD-100' ? { ...l, onHand: 0, reserved: 0 } : l));
    const c = filterCounts(products, empty, '');
    expect(filterList(products, empty, '', 'all').some((p) => p.status === 'archived')).toBe(false);
    expect(filterList(products, empty, '', 'out').map((p) => p.id)).toContain('p3');
    expect(filterList(products, empty, '', 'low').map((p) => p.id)).not.toContain('p3');
    expect(c.active + c.draft).toBe(c.all);
  });
  it('low rows use the dashboard rule (available ≤ threshold) and skip non-warehouse products', () => {
    const rows = lowRows(levels, products);
    expect(rows.length).toBe(lowStock(levels).filter((l) => products.some((p) => skusOf(p).includes(l.sku))).length);
    expect(rows.every((r) => r.available <= r.threshold)).toBe(true);
    expect(rows.map((r) => r.available)).toEqual([...rows.map((r) => r.available)].sort((a, b) => a - b));
  });
});

describe('adjustments and counts', () => {
  it('quickAdjust writes one log line and refuses stale versions, zero and missing reason', () => {
    const l = levelOf(levels, 'OUD-100', 'ryd')!;
    const r = quickAdjust(levels, [], 'OUD-100', 'ryd', 1, 'received', l.version, 'You');
    expect('levels' in r && levelOf(r.levels, 'OUD-100', 'ryd')!.onHand).toBe(l.onHand + 1);
    expect('log' in r && r.log).toMatchObject({ id: 'ADJ-202', delta: 1, before: l.onHand, after: l.onHand + 1, reason: 'received' });
    expect(quickAdjust(levels, [], 'OUD-100', 'ryd', 1, 'received', l.version - 1, 'You')).toMatchObject({ error: 'conflict' });
    expect(quickAdjust(levels, [], 'OUD-100', 'ryd', 0, 'received', l.version, 'You')).toMatchObject({ error: 'zero' });
    expect(quickAdjust(levels, [], 'OUD-100', 'ryd', 1, '', l.version, 'You')).toMatchObject({ error: 'reason' });
    expect(quickAdjust(levels, [], 'OUD-100', 'ryd', -999, 'damaged', l.version, 'You')).toMatchObject({ error: 'belowZero' });
  });
  it('a count session: scans add, exact sets, diffs vs system, apply writes only changed lines', () => {
    let s: CountSession = { ...emptyCount(), loc: 'ryd' };
    s = bumpCount(s, 'OUD-100', 1); s = bumpCount(s, 'OUD-100', 1); s = bumpCount(s, 'WLT-LTH-01', 1);
    s = setCount(s, 'WLT-LTH-01', 9);
    s = bumpCount(s, 'BAG-LTH-01', 1); s = setCount(s, 'BAG-LTH-01', levelOf(levels, 'BAG-LTH-01', 'ryd')!.onHand);
    expect(s.counts).toEqual([{ sku: 'OUD-100', n: 2 }, { sku: 'WLT-LTH-01', n: 9 }, { sku: 'BAG-LTH-01', n: 7 }]);
    const diffs = countDiffs(s, levels);
    expect(diffs.find((d) => d.sku === 'OUD-100')).toMatchObject({ before: 4, counted: 2, delta: -2 });
    expect(diffs.find((d) => d.sku === 'WLT-LTH-01')!.delta).toBe(0);
    const log: StockLog[] = [{ id: 'ADJ-210', sku: 'x', loc: 'ryd', delta: 1, before: 0, after: 1, reason: 'other', who: 'x' }];
    const r = applyCount(levels, log, 'ryd', diffs, 'count', 'You', 'phone');
    expect(r).toMatchObject({ lines: 1, units: 2, conflicts: [] });
    expect(r.log[0]).toMatchObject({ id: 'ADJ-211', sku: 'OUD-100', delta: -2, reason: 'count', note: 'phone' });
    expect(levelOf(r.levels, 'OUD-100', 'ryd')!.onHand).toBe(2);
    // A sale since the review: not overwritten.
    const moved = levels.map((l) => (l.sku === 'OUD-100' && l.loc === 'ryd' ? { ...l, onHand: 3, version: l.version + 1 } : l));
    expect(applyCount(moved, [], 'ryd', diffs, 'count', 'You', '').conflicts).toEqual(['OUD-100']);
    expect(bumpCount(s, 'OUD-100', -5).counts[0].n).toBe(0);
    // QA P33: stock moved while the review was open → shown as drift, not silently recomputed.
    const now = countDiffs(s, moved);
    expect(driftSince(diffs, now)).toEqual([{ sku: 'OUD-100', was: 4, now: 3 }]);
    expect(now.find((d) => d.sku === 'OUD-100')!.delta).toBe(-1);
    expect(driftSince(now, now)).toEqual([]);
  });
});

describe('new product helpers', () => {
  it('suggests a free SKU from the barcode or the name', () => {
    expect(suggestSku('6281000000123', '', new Set())).toBe('P-00000123');
    expect(suggestSku('', 'Rose water spray', new Set())).toBe('NEW-ROSE-WATE');
    expect(suggestSku('', 'Rose water', new Set(['NEW-ROSE-WATE']))).toBe('NEW-ROSE-WATE-2');
  });
  it('the description template uses only what was typed', () => {
    expect(describeAr({ nameAr: '', categoryAr: 'عطور', weightG: 100, price: 100, notes: '' })).toBe('');
    expect(describeAr({ nameAr: 'ماء ورد', categoryAr: 'عطور', weightG: null, price: null, notes: '' })).toBe('ماء ورد من قسم عطور.');
    expect(describeAr({ nameAr: 'ماء ورد', categoryAr: '', weightG: 1500, price: null, notes: 'من ورد الطائف' })).toBe('ماء ورد. من ورد الطائف. الوزن 1.5 كغ تقريبًا.');
  });
});
