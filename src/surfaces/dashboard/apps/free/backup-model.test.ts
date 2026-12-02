import { describe, expect, it } from 'vitest';
import { buildFiles, cell, customerRows, orderRows, productRows, reminderDue, toCsv } from './backup-model';
import { productFixtures } from '../../../merchant/catalog';
import { customerFixtures } from '../../../merchant/workspace';
import { allOrders } from '../../../merchant/domain';

const now = Date.parse('2026-12-02T06:00:00Z');
const data = () => ({ products: productFixtures(), customers: customerFixtures(), orders: allOrders().slice(0, 5) });

describe('store backup', () => {
  it('escapes cells and blocks spreadsheet formulas', () => {
    expect(cell('a,b')).toBe('"a,b"');
    expect(cell('say "hi"')).toBe('"say ""hi"""');
    expect(cell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(cell('-12.5')).toBe('-12.5');
    expect(cell(null)).toBe('');
    expect(toCsv([['a'], ['b']]).startsWith('﻿a\r\nb')).toBe(true);
  });
  it('writes one row per SKU, customer and order line', () => {
    const ps = productFixtures();
    expect(productRows(ps).length - 1).toBe(ps.reduce((n, p) => n + Math.max(1, p.variants.length), 0));
    expect(customerRows(customerFixtures()).length - 1).toBe(customerFixtures().length);
    const os = allOrders().slice(0, 5);
    expect(orderRows(os, now).length - 1).toBe(os.reduce((n, o) => n + o.items.length, 0));
    expect(productRows(ps)[1][7]).toBe('290.00');
  });
  it('builds a CSV per set or one JSON with only the chosen sets', () => {
    const csv = buildFiles(data(), ['orders', 'products'], 'csv', 'dar-nuwa', now);
    expect(csv.map((f) => f.name)).toEqual(['dar-nuwa-products-20261202-0900.csv', 'dar-nuwa-orders-20261202-0900.csv']);
    const [json] = buildFiles(data(), ['customers'], 'json', 'dar-nuwa', now);
    const body = JSON.parse(json.text);
    expect(body.customers).toHaveLength(customerFixtures().length);
    expect(body.products).toBeUndefined();
  });
  it('reminds when the last backup is older than the interval', () => {
    expect(reminderDue('off', [], now)).toBe(false);
    expect(reminderDue('weekly', [], now)).toBe(true);
    const rec = (days: number) => [{ id: 'BK-1', at: new Date(now - days * 86_400_000).toISOString(), by: '', sets: [], format: 'csv' as const, files: [], counts: {}, bytes: 0 }];
    expect(reminderDue('weekly', rec(3), now)).toBe(false);
    expect(reminderDue('weekly', rec(8), now)).toBe(true);
    expect(reminderDue('monthly', rec(8), now)).toBe(false);
  });
});
