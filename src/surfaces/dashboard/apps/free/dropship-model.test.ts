import { describe, expect, it } from 'vitest';
import { productFixtures } from '../../../merchant/catalog';
import type { Order } from '../../../merchant/domain';
import {
  RULE_DEFAULTS, checkRows, draftProduct, dropSupplierErrors, forwardOrder, guessMapping, linkedMargin, mappingProblems, marginAt, parseDecimal, parseTable,
  pendingSuppliers, planImport, priceFor, roundPrice, ruleErrors, type DropSupplier, type Link, type PricingRule,
} from './dropship-model';

const sup = (p: Partial<DropSupplier> = {}): DropSupplier => ({ id: 'SUP-1', name: 'مورد', contact: '', email: 'a@b.co', phone: '', leadDays: 10, currency: 'USD', rate: 3.75, ...p });
const rule = (p: Partial<PricingRule> = {}): PricingRule => ({ ...RULE_DEFAULTS, ...p });

describe('reading the sheet', () => {
  it('CSV with quotes and BOM', () => {
    expect(parseTable('﻿name,sku,cost\n"Bag, large",B-1,"12.50"\r\n\nWallet,W-1,4')).toEqual([['name', 'sku', 'cost'], ['Bag, large', 'B-1', '12.50'], ['Wallet', 'W-1', '4']]);
  });
  it('cells pasted from a spreadsheet (tabs) and semicolons', () => {
    expect(parseTable('الاسم\tالرمز\tالتكلفة\nحقيبة\tB-1\t12,5')).toEqual([['الاسم', 'الرمز', 'التكلفة'], ['حقيبة', 'B-1', '12,5']]);
    expect(parseTable('name;sku;cost\nBag;B-1;12.5')[1]).toEqual(['Bag', 'B-1', '12.5']);
  });
  it('guesses the mapping from Arabic and English headers', () => {
    expect(guessMapping(['Product Name', 'SKU', 'Unit Price', 'Qty', 'Image URL', 'Colour', 'Size', 'Notes'])).toEqual(['name', 'sku', 'cost', 'stock', 'image', 'color', 'size', 'ignore']);
    expect(guessMapping(['اسم المنتج', 'الرمز', 'التكلفة', 'العملة', 'الوزن'])).toEqual(['name', 'sku', 'cost', 'currency', 'weight']);
    expect(mappingProblems(['name', 'name', 'ignore'])).toEqual({ missing: ['sku', 'cost'], repeated: ['name'] });
  });
  it('decimals with Arabic digits and currency signs', () => {
    expect(parseDecimal('١٢٫٥')).toBe(12.5);
    expect(parseDecimal('$3.4567')).toBe(3.4567);
    expect(parseDecimal('abc')).toBeNull();
  });
});

describe('pricing', () => {
  it('multiplier, VAT on top, rounded to whole riyals', () => {
    // cost 37.50 SAR ×2 = 75.00 + 15% = 86.25 → 87.00
    expect(priceFor(3750, rule()).price).toBe(8700);
  });
  it('fixed markup without adding VAT, .95 and .99 endings', () => {
    expect(priceFor(5000, rule({ mode: 'markup', markup: 2000, addVat: false, rounding: '95' })).price).toBe(7095);
    expect(roundPrice(7099, '95')).toBe(7195);
    expect(roundPrice(7000, '99')).toBe(7099);
    expect(roundPrice(7000, '00')).toBe(7000);
    expect(roundPrice(7001, 'none')).toBe(7001);
  });
  it('margin is after VAT', () => {
    expect(marginAt(11500, 5000)).toEqual({ price: 11500, net: 10000, margin: 5000, marginPct: 50 });
  });
  it('validates the rule', () => {
    expect(ruleErrors(rule({ multiplier: 0.5 }))).toEqual(['multiplier']);
    expect(ruleErrors(rule({ mode: 'markup', markup: -1 }))).toEqual(['markup']);
    expect(ruleErrors(rule({ minMarginPct: 95 }))).toEqual(['min']);
    expect(dropSupplierErrors(sup({ rate: 0 }), [])).toContain('rate');
    expect(dropSupplierErrors(sup({ currency: 'SAR', rate: 0 }), [])).toEqual([]);
  });
});

describe('row checks', () => {
  const map = guessMapping(['name', 'sku', 'cost', 'currency', 'stock', 'image', 'weight', 'color', 'size']);
  const rows = (...r: string[][]) => checkRows(r, map, sup(), rule(), new Set(['ABY-LIN']), {});
  it('converts the supplier currency at the merchant’s rate', () => {
    const [r] = rows(['Bag', 'b-1', '10', '', '5', '', '', '', '']);
    expect(r).toMatchObject({ sku: 'B-1', costSar: 3750, currency: 'USD', stock: 5, errors: [] });
    expect(r.priced!.price).toBe(8700);
  });
  it('flags each problem on its row', () => {
    const r = rows(
      ['', 'X1', '10', '', '', '', '', '', ''],
      ['A', 'D1', 'abc', '', '', '', '', '', ''],
      ['B', 'D2', '10', '', '', '', '', '', ''], ['C', 'D2', '10', '', '', '', '', '', ''],
      ['D', 'E1', '10', 'CNY', '', '', '', '', ''],
      ['E', 'E2', '10', '', '-3', 'ftp://x', '0', '', ''],
      ['F', 'ABY-LIN', '10', '', '', '', '', '', ''],
    );
    expect(r.map((x) => x.errors)).toEqual([['name'], ['cost'], ['dupSku'], ['dupSku'], ['currency'], ['stock', 'weight', 'image'], ['skuTaken']]);
  });
  it('minimum margin guard', () => {
    const [r] = checkRows([['Bag', 'B1', '10']], ['name', 'sku', 'cost'], sup(), rule({ multiplier: 1.1, minMarginPct: 20 }), new Set(), {});
    expect(r.errors).toEqual(['margin']);
  });
});

describe('import plan and re-import diff', () => {
  const base = productFixtures()[1];
  const map = guessMapping(['name', 'sku', 'cost', 'stock', 'color', 'size']);
  it('groups colour/size rows into one product with variants', () => {
    const r = checkRows([['Tee', 'TEE-BLK-S', '4', '3', 'Black', 'S'], ['Tee', 'TEE-BLK-M', '4', '2', 'Black', 'M'], ['Mug', 'MUG-1', '2', '9', '', '']], map, sup(), rule(), new Set(), {});
    const plan = planImport(r, sup(), {}, [], () => null, rule(), false);
    expect(plan.create.map((g) => [g.sku, g.rows.length])).toEqual([['TEE-BLK', 2], ['MUG-1', 1]]);
    const p = draftProduct(plan.create[0], 'p99');
    expect(p).toMatchObject({ status: 'draft', sku: 'TEE-BLK', colors: ['Black'], sizes: ['S', 'M'], cost: 1500 });
    // Web QA 17 Dec: no weight in the file = no weight (it used to take the shawl fixture's 150 g), no borrowed description.
    expect(p.weight).toBeNull();
    expect(p.desc).toEqual({ ar: '', en: '' });
    expect(p.weight).not.toBe(base.weight);
    expect(p.variants.map((v) => v.sku)).toEqual(['TEE-BLK-S', 'TEE-BLK-M']);
  });
  it('shows cost/stock changes of linked products and what is missing from the file', () => {
    const links: Record<string, Link> = {
      'MUG-1': { sku: 'MUG-1', productId: 'p50', supplier: 'SUP-1', supplierSku: 'MUG-1', cost: 2, currency: 'USD', costSar: 750, stock: 9, image: '', at: '' },
      'PEN-1': { sku: 'PEN-1', productId: 'p51', supplier: 'SUP-1', supplierSku: 'PEN-1', cost: 1, currency: 'USD', costSar: 375, stock: 1, image: '', at: '' },
    };
    const products = [{ id: 'p50', price: 1800, variants: [], sku: 'MUG-1' }, { id: 'p51', price: 900, variants: [], sku: 'PEN-1' }];
    const r = checkRows([['Mug', 'MUG-1', '2.4', '4', '', '']], map, sup(), rule(), new Set(['MUG-1', 'PEN-1']), links);
    expect(r[0]).toMatchObject({ linked: true, errors: [] });
    const plan = planImport(r, sup(), links, products, () => 9, rule(), false);
    expect(plan.update).toEqual([expect.objectContaining({ sku: 'MUG-1', costBefore: 750, costAfter: 900, stockBefore: 9, stockAfter: 4, newPrice: null })]);
    expect(plan.missing.map((l) => l.sku)).toEqual(['PEN-1']);
    const re = planImport(r, sup(), links, products, () => 9, rule(), true);
    expect(re.update[0].newPrice).toBe(priceFor(900, rule()).price);
    const unchanged = checkRows([['Mug', 'MUG-1', '2', '9', '', '']], map, sup(), rule(), new Set(['MUG-1']), links);
    expect(planImport(unchanged, sup(), links, products, () => 9, rule(), false)).toMatchObject({ update: [], same: 1 });
  });
  it('a SKU linked to another supplier is refused', () => {
    const links: Record<string, Link> = { 'MUG-1': { sku: 'MUG-1', productId: 'p50', supplier: 'SUP-2', supplierSku: 'MUG-1', cost: 2, currency: 'USD', costSar: 750, stock: 9, image: '', at: '' } };
    expect(checkRows([['Mug', 'MUG-1', '2', '', '', '']], map, sup(), rule(), new Set(['MUG-1']), links)[0].errors).toContain('skuTaken');
  });
});

describe('forwarding paid orders', () => {
  const links: Record<string, Link> = { 'MUG-1': { sku: 'MUG-1', productId: 'p50', supplier: 'SUP-1', supplierSku: 'mug-1', cost: 2, currency: 'USD', costSar: 750, stock: 9, image: '', at: '' } };
  const order = (p: Partial<Order> = {}): Order => ({ ref: '20001', customer: { ar: 'سارة', en: 'Sarah' }, city: { ar: 'الرياض', en: 'Riyadh' }, hoursAgo: 0, pay: 'paid', ful: 'none', ship: 'none', fee: 0,
    items: [{ name: { ar: 'كوب', en: 'Mug' }, qty: 2, unit: 1800, sku: 'MUG-1' }, { name: { ar: 'عباية', en: 'Abaya' }, qty: 1, unit: 29000, sku: 'ABY-LIN-BLA-M' }],
    log: [], confirmed: true, channel: 'online', fulfilments: [], refunds: [], slips: 0, settled: false, ...p } as Order);
  const s = { links, pos: [], suppliers: [sup()] };
  it('one PO per supplier with the supplier’s SKU and cost; sent when asked', () => {
    const [po] = forwardOrder(order(), s, 'ryd', '2026-12-15T10:00:00Z', 'فيصل', true, true);
    expect(po).toMatchObject({ supplier: 'SUP-1', orderRef: '20001', status: 'sent', auto: true });
    expect(po.lines).toEqual([expect.objectContaining({ sku: 'mug-1', qty: 2, cost: 750 })]);
    expect(po.log.at(-1)!.what.ar).toContain('محاكاة');
    expect(pendingSuppliers(order(), links, [po])).toEqual([]);
    expect(forwardOrder(order(), { ...s, pos: [po] }, 'ryd', '', '', true, false)).toEqual([]);
  });
  it('unpaid or cancelled orders are not forwarded; drafts stay drafts', () => {
    expect(forwardOrder(order({ pay: 'failed' }), s, 'ryd', '', '', true, false)).toEqual([]);
    expect(forwardOrder(order({ cancelled: { at: 0, by: '', role: '', reason: '' } }), s, 'ryd', '', '', true, false)).toEqual([]);
    expect(forwardOrder(order(), s, 'ryd', '', '', false, false)[0].status).toBe('draft');
  });
  it('linked margin from real prices', () => {
    expect(linkedMargin(links, [{ id: 'p50', price: 1725, variants: [] }])).toEqual({ count: 1, products: 1, avgPct: 50, below: 0 });
  });
});

describe('what counts as paid', () => {
  it('bank transfer being verified waits; COD due counts', async () => {
    const { forwardable } = await import('./dropship-model');
    const o = { pay: 'paid', payment: { method: 'bank', state: 'verifying' } } as unknown as Order;
    expect(forwardable(o)).toBe(false);
    expect(forwardable({ ...o, payment: { method: 'cod', state: 'cod_due' } } as Order)).toBe(true);
  });
});
