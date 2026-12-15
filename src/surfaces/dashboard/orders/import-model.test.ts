import { describe, expect, it } from 'vitest';
import { allOrders } from '../../merchant/domain';
import { productFixtures, shipsWeighed, skusOf, typeFixtures } from '../../merchant/catalog';
import { initialLevels, withStateFixtures } from '../../merchant/inventory';
import { customerFixtures, zoneFixtures } from '../../merchant/workspace';
import { payView } from '../../merchant/ops';
import { listOrders, readQuery, skuOptions } from './model';
import { ORDER_TEMPLATE, applyOrderImport, guessMapping, missingFields, payOf, previewImport, readFile } from './import-model';

const products = [...productFixtures(), ...typeFixtures()];
const levels = withStateFixtures(initialLevels(products.filter((p) => shipsWeighed(p.type)).flatMap(skusOf)));
const options = skuOptions(products, levels);
const zones = zoneFixtures();
const who = { name: 'فيصل', role: 'owner' };
const NOW = Date.UTC(2026, 11, 15, 9);
const run = (text: string, fallback: 'paid' | 'cod' | 'link' = 'paid') => { const f = readFile(text); return { f, p: previewImport(f.rows, guessMapping(f.headers), options, zones, fallback) }; };

describe('column mapping', () => {
  it('recognises Arabic and English headers, any order, and reports missing required ones', () => {
    const m = guessMapping(['الكمية', 'Customer Name', 'الجوال', 'City', 'العنوان', 'SKU', 'رقم الطلب']);
    expect(m).toMatchObject({ qty: 0, name: 1, phone: 2, city: 3, address: 4, sku: 5, order: 6 });
    expect(missingFields(m)).toEqual([]);
    expect(missingFields(guessMapping(['name', 'sku']))).toEqual(['phone', 'city', 'address', 'qty']);
  });
  it('reads a BOM and semicolon files; rejects empty/no rows', () => {
    expect(readFile('﻿name;phone\nا;0551234567').headers).toEqual(['name', 'phone']);
    expect(readFile('').problem).toBe('empty');
    expect(readFile('name,phone\n').problem).toBe('noRows');
  });
  it('payment words in both languages, blank = the chosen default', () => {
    expect(payOf('مدفوع', 'cod')).toBe('paid');
    expect(payOf('COD', 'paid')).toBe('cod');
    expect(payOf('', 'link')).toBe('link');
    expect(payOf('maybe', 'paid')).toBeNull();
  });
});

describe('preview', () => {
  it('the template is all valid: 2 orders from 3 rows', () => {
    const { p } = run(ORDER_TEMPLATE);
    expect(p.rows.map((r) => r.errors)).toEqual([[], [], []]);
    expect(p.validOrders).toBe(2);
    expect(p.validRows).toBe(3);
  });
  it('flags unknown SKU, bad phone, missing city, bad qty per row, with Arabic digits accepted', () => {
    const { p } = run('name,phone,city,address,sku,qty\n'
      + 'أ,٠٥٥١٢٣٤٥٦٧,الرياض,ش 1,OUD-100,١\n'
      + 'ب,12345,الرياض,ش 1,OUD-100,1\n'
      + 'ج,0551234567,,ش 1,OUD-100,1\n'
      + 'د,0551234567,Riyadh,ش 1,NOPE-1,1\n'
      + 'هـ,0551234567,Riyadh,ش 1,OUD-100,0\n'
      + 'و,0551234567,Atlantis,ش 1,OUD-100,1\n');
    expect(p.rows.map((r) => r.errors)).toEqual([[], ['phone'], ['city'], ['sku'], ['qty'], ['city']]);
    expect(p.validOrders).toBe(1);
    expect(p.badRows).toBe(5);
  });
  it('stock counts across the file; a bad row holds its whole order back', () => {
    const avail = options.find((o) => o.sku === 'OUD-100')!.total;
    const { p } = run(`order,name,phone,city,address,sku,qty\nX,أ,0551234567,Riyadh,ش,OUD-100,${avail}\nY,ب,0551234568,Riyadh,ش,OUD-100,1\nZ,ج,0551234569,Riyadh,ش,SHL-SLK-01,1\nZ,ج,0551234569,Riyadh,ش,NOPE,1\n`);
    expect(p.rows[0].errors).toEqual([]);
    expect(p.rows[1].errors).toEqual(['stock']);
    expect(p.rows[2].heldBack).toBe(true);
    expect(p.validOrders).toBe(1);
  });
  it('rows of one order must share the customer', () => {
    const { p } = run('order,name,phone,city,address,sku,qty\nA,أ,0551234567,Riyadh,ش,OUD-100,1\nA,أ,0559999999,Riyadh,ش,SHL-SLK-01,1\n');
    expect(p.rows[1].errors).toEqual(['conflict']);
    expect(p.validOrders).toBe(0);
  });
});

describe('apply', () => {
  it('creates only valid orders, holds stock, matches customers, marks them imported and findable', () => {
    const { p } = run(ORDER_TEMPLATE + 'B-9,x,1,Riyadh,ش,OUD-100,1,,,paid,\n');
    const before = allOrders();
    const r = applyOrderImport(p, 'orders.csv', { orders: before, levels, customers: customerFixtures() }, zones, who, NOW);
    expect(r.created).toHaveLength(2);
    const a = r.created.find((o) => o.imported?.key === 'A-1')!;
    const b = r.created.find((o) => o.imported?.key === 'A-2')!;
    expect(a.items.map((i) => [i.sku, i.qty])).toEqual([['ABY-LIN-BLA-M', 1], ['SHL-SLK-01', 2]]);
    expect(a.imported).toMatchObject({ file: 'orders.csv', key: 'A-1' });
    expect(payView(a)).toBe('paid');
    expect(payView(b)).toBe('cod_due');
    expect(b.items[0].unit).toBe(12900);
    expect(a.fee).toBe(0); // Riyadh zone: free over SAR 300.
    expect(b.fee).toBe(2500);
    expect(a.items.every((i) => Object.values(i.reserved ?? {}).reduce<number>((s, n) => s + (n ?? 0), 0) === i.qty)).toBe(true);
    expect(r.customers.length).toBe(customerFixtures().length + 2);
    expect(Number(a.ref)).toBeGreaterThan(Math.max(...before.map((o) => Number(o.ref))));
    expect(listOrders(r.orders, readQuery(new URLSearchParams('src=import'))).rows.map((o) => o.ref).sort()).toEqual(r.created.map((o) => o.ref).sort());
    expect(a.activity?.some((x) => x.kind === 'imported' && x.text === 'orders.csv')).toBe(true);
  });
  it('a payment-link row creates an unpaid order', () => {
    const { p } = run('name,phone,city,address,sku,qty,payment\nأ,0551234567,Riyadh,ش,OUD-100,1,غير مدفوع\n');
    const r = applyOrderImport(p, 'f.csv', { orders: allOrders(), levels, customers: customerFixtures() }, zones, who, NOW);
    expect(payView(r.created[0])).toBe('link');
  });
});
