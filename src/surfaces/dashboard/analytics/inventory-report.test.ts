import { describe, expect, it } from 'vitest';
import { allOrders } from '../../merchant/domain';
import { productFixtures, skusOf } from '../../merchant/catalog';
import { initialLevels } from '../../merchant/inventory';
import { financeFixtures } from '../../merchant/finance';
import { history } from './model';
import { compareRange, presetRange } from './range';
import { buildReport, type Inputs } from './reports';
import { LOW_COVER_DAYS, offerHref, parseDead, reorderHref, stockRows } from './inventory-report';

const products = productFixtures();
const levels = initialLevels(products.flatMap(skusOf));
const x: Inputs = { orders: allOrders(), series: history(), products, carts: [], coupons: [], txs: financeFixtures().txs, names: true, levels };
const r = presetRange('30');
const m = (rep: ReturnType<typeof buildReport>, id: string) => rep.metrics.find((k) => k.id === id)!;

describe('stock value & turnover report', () => {
  const rep = buildReport('inventory', x, r, compareRange(r, 'prev'));
  const rows = stockRows(x, r, 30);
  it('value at cost = Σ units on hand × unit cost, products without a cost left out', () => {
    const want = products.filter((p) => p.cost != null && p.status !== 'archived' && (p.type === 'physical' || p.type === 'food'))
      .reduce((s, p) => s + levels.filter((v) => skusOf(p).includes(v.sku)).reduce((n, v) => n + v.onHand, 0) * p.cost!, 0);
    expect(m(rep, 'value').value).toBe(want);
    expect(rows.filter((z) => z.cost === null).every((z) => z.value === null)).toBe(true);
  });
  it('units sold per product equal the products report; cost of units sold = Σ sold × cost', () => {
    const prod = buildReport('products', x, r, null).tables[0].rows;
    for (const z of rows) { const p = prod.find((q) => q._pid === z.productId); expect([z.productId, z.sold]).toEqual([z.productId, p ? p.units : 0]); }
    expect(m(rep, 'cogs').value).toBe(rows.reduce((s, z) => s + (z.cost === null ? 0 : z.sold * z.cost), 0));
  });
  it('turnover = cost of units sold ÷ stock value; days of cover = available ÷ daily sales', () => {
    const v = m(rep, 'value').value!, c = m(rep, 'cogs').value!;
    expect(m(rep, 'turnover').value).toBe(Math.round((c * 100) / v) / 100);
    for (const z of rows) if (z.sold > 0) expect(z.cover).toBe(Math.floor(z.avail / (z.sold / r.days)));
    for (const z of rows) if (z.sold === 0) expect(z.cover).toBeNull();
  });
  it('dead = stock on hand with no sale in N days; short history is never called dead; actions link to the right tool', () => {
    for (const z of rows) {
      if (z.status === 'dead') { expect(z.onHand).toBeGreaterThan(0); expect(z.lastSale === null || z.lastSale < '2026-10-25').toBe(true); }
      if (z.status === 'low') expect(z.cover!).toBeLessThanOrEqual(LOW_COVER_DAYS);
    }
    const t = rep.tables[0].rows;
    for (const row of t) {
      const st = (row.status as { en: string }).en;
      if (st === 'Dead stock') expect(row['_href:action']).toBe(offerHref(row._pid as string));
      if (st === 'Runs out soon' || st === 'Sold out') expect(row['_href:action']).toBe(reorderHref());
      if (st === 'Healthy') expect(row['_href:action']).toBeUndefined();
    }
    expect(offerHref('p4')).toContain('scope=product');
    expect(offerHref('p4')).toContain('ids=p4');
    // A window longer than the order book: no product is called dead.
    const long = stockRows({ ...x, orders: x.orders.filter((o) => o.hoursAgo < 24 * 20) }, r, 90);
    expect(long.some((z) => z.status === 'dead')).toBe(false);
  });
  it('dead window from the URL; no stock data = no data, not zero', () => {
    expect(parseDead('60')).toBe(60);
    expect(parseDead('7')).toBe(30);
    const none = buildReport('inventory', { ...x, levels: undefined }, r, null);
    expect(m(none, 'value').value).toBeNull();
    expect(none.tables[0].rows).toHaveLength(0);
  });
});
