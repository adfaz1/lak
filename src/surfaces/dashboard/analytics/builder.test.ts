import { describe, expect, it } from 'vitest';
import { allOrders } from '../../merchant/domain';
import { productFixtures } from '../../merchant/catalog';
import { cartFixtures, couponFixtures } from '../../merchant/growth';
import { financeFixtures } from '../../merchant/finance';
import { history } from './model';
import { compareRange, presetRange, range } from './range';
import { buildReport, type Inputs, type ReportId } from './reports';
import { B_METRICS, GROUPS, builderTable, readSpec, runBuilder, specQuery, timeBuckets, type BMetric, type BuilderSpec, type GroupBy } from './builder';
import { checkViewName, viewQuery } from './views';

const x: Inputs = { orders: allOrders(), series: history(), products: productFixtures(), carts: cartFixtures(), coupons: couponFixtures(), txs: financeFixtures().txs, names: true };
const spec = (metrics: BMetric[], groupBy: GroupBy = 'day', filters: Partial<BuilderSpec['filters']> = {}): BuilderSpec =>
  ({ metrics, groupBy, chart: 'line', chartMetric: metrics[0], filters: { channel: [], city: [], carrier: [], category: [], ...filters } });
const reportValue = (id: ReportId, metric: string, r = presetRange('30'), c = compareRange(r, 'prev')) => {
  const m = buildReport(id, x, r, c).metrics.find((k) => k.id === metric)!;
  return { value: m.value, prev: m.prev };
};

describe('report builder matches the existing reports', () => {
  const ALL = B_METRICS.map((m) => m.id);
  for (const preset of ['7', '30', 'mtd', 'lastmonth'] as const) {
    for (const g of ['day', 'week', 'month'] as GroupBy[]) {
      it(`${preset} by ${g}: every total equals its source report (value and comparison)`, () => {
        const r = presetRange(preset), c = compareRange(r, 'prev');
        const res = runBuilder(x, spec(ALL, g), r, c);
        for (const d of B_METRICS) {
          if (d.id === 'aov') continue;
          const want = reportValue(d.report, d.id, r, c);
          expect([d.id, res.total[d.id]]).toEqual([d.id, want.value]);
          expect([d.id, res.prevTotal ? res.prevTotal[d.id] : null]).toEqual([d.id, want.prev]);
        }
      });
    }
  }
  it('average order = (gross − discounts) ÷ orders', () => {
    const t = runBuilder(x, spec(['aov']), presetRange('30'), null).total;
    expect(t.aov).toBe(Math.round((t.gross! - t.discounts!) / t.orders!));
  });
  it('additive metrics: the rows add up to the total, for every grouping', () => {
    const r = presetRange('30');
    for (const g of GROUPS) {
      const res = runBuilder(x, spec(['gross', 'units', 'orders', 'shipping', 'revenue', 'discounts', 'visits'], g), r, null);
      for (const m of ['gross', 'units'] as const) expect(res.rows.reduce((s, b) => s + (b.values[m] ?? 0), 0)).toBe(res.total[m]);
      if (g !== 'product' && g !== 'category') for (const m of ['orders', 'shipping', 'revenue', 'discounts'] as const) expect(res.rows.reduce((s, b) => s + (b.values[m] ?? 0), 0)).toBe(res.total[m]);
    }
  });
  it('by channel equals the channels report rows; by day equals the sales report day by day', () => {
    const r = presetRange('30');
    const ch = runBuilder(x, spec(['revenue', 'orders'], 'channel'), r, null);
    const rep = buildReport('channels', x, r, null).tables[0].rows;
    for (const b of ch.rows) {
      const row = rep.find((q) => (q.channel as { en: string }).en === b.label!.en)!;
      expect([b.key, b.values.revenue, b.values.orders]).toEqual([b.key, row.revenue, row.orders]);
    }
    const days = runBuilder(x, spec(['gross', 'discounts', 'orders', 'shipping']), r, null);
    const sales = buildReport('sales', x, r, null).tables[0].rows;
    for (const b of days.rows) {
      const row = sales.find((q) => q.day === b.key)!;
      expect([b.key, b.values.gross, b.values.discounts, b.values.orders, b.values.shipping]).toEqual([b.key, row.gross, row.discounts, row.orders, row.shipping]);
    }
  });
  it('by product equals the products report (units and sales)', () => {
    const r = presetRange('30');
    const res = runBuilder(x, spec(['units', 'gross'], 'product'), r, null);
    const rows = buildReport('products', x, r, null).tables[0].rows;
    for (const b of res.rows) {
      const row = rows.find((q) => q._pid === b.key)!;
      expect([b.key, b.values.units, b.values.gross]).toEqual([b.key, row.units, row.revenue]);
    }
  });
  it('filters narrow the orders; order-level money and ledger figures are withheld where they cannot be split', () => {
    const r = presetRange('30');
    const all = runBuilder(x, spec(['orders', 'refunds', 'discounts']), r, null).total;
    const online = runBuilder(x, spec(['orders', 'refunds', 'discounts'], 'day', { channel: ['online'] }), r, null);
    expect(online.total.orders!).toBeLessThan(all.orders!);
    expect(online.total.refunds).toBeNull();
    expect(online.notes.length).toBeGreaterThan(0);
    const byProduct = runBuilder(x, spec(['discounts', 'gross'], 'product'), r, null);
    expect(byProduct.rows.every((b) => b.values.discounts === null)).toBe(true);
  });
  it('withholds the comparison when the order book does not cover it, like the reports', () => {
    const r = range('2026-11-01', '2026-11-23');
    const res = runBuilder(x, spec(['gross']), r, range('2020-01-01', '2020-01-23'));
    expect(res.prevTotal).toBeNull();
  });
  it('time buckets: weeks of 7 days from the first day, months clipped to the period', () => {
    expect(timeBuckets(range('2026-10-25', '2026-11-23'), 'month')).toEqual([{ key: '2026-10', from: '2026-10-25', to: '2026-10-31' }, { key: '2026-11', from: '2026-11-01', to: '2026-11-23' }]);
    const w = timeBuckets(range('2026-11-01', '2026-11-16'), 'week');
    expect(w.map((b) => [b.from, b.to])).toEqual([['2026-11-01', '2026-11-07'], ['2026-11-08', '2026-11-14'], ['2026-11-15', '2026-11-16']]);
  });
  it('the table starts with the period total and has comparison columns when comparing', () => {
    const r = presetRange('7');
    const res = runBuilder(x, spec(['gross', 'orders']), r, compareRange(r, 'prev'));
    const t = builderTable(res, spec(['gross', 'orders']), (b) => ({ ar: b.key, en: b.key }));
    expect(t.rows[0].gross).toBe(res.total.gross);
    expect(t.cols.map((c) => c.key)).toEqual(['group', 'gross', 'gross:prev', 'gross:delta', 'orders', 'orders:prev', 'orders:delta']);
    expect(t.rows).toHaveLength(8);
  });
});

describe('builder settings in the URL and saved views', () => {
  it('round-trips through the URL, drops unknown values and caps the metrics', () => {
    const s = spec(['units', 'gross'], 'city', { channel: ['online', 'app'] });
    const q = new URLSearchParams(Object.entries(specQuery({ ...s, chart: 'bar' })).filter(([, v]) => v) as [string, string][]);
    expect(readSpec(q)).toEqual({ ...s, chart: 'bar' });
    const bad = readSpec(new URLSearchParams('m=nope,gross,gross,orders,units,refunds,net,visits,customers&g=planet&chart=pie&cm=zzz'));
    expect(bad.metrics).toEqual(['gross', 'orders', 'units', 'refunds', 'net', 'visits']);
    expect(bad.groupBy).toBe('day');
    expect(bad.chart).toBe('line');
    expect(bad.chartMetric).toBe('gross');
  });
  it('a saved view keeps the builder settings (metrics, grouping, filters, chart) and the period', () => {
    const q = new URLSearchParams('report=custom&m=units,gross&g=product&fch=online&chart=bar&period=14&review=1');
    expect(viewQuery(q)).toBe('report=custom&period=14&m=units%2Cgross&g=product&chart=bar&fch=online');
    expect(checkViewName('  ', [])).toBe('empty');
  });
});

describe('saved custom views', () => {
  it('a custom view stores its metrics, grouping, filters and chart; a plain report view does not', async () => {
    const { addView } = await import('./views');
    const [v] = addView([], ' مبيعات الرياض ', 'report=custom&m=units,gross&g=product&fcity=Riyadh&chart=bar', 'owner', '2026-11-24T10:00:00Z');
    expect(v).toMatchObject({ name: 'مبيعات الرياض', kind: 'custom', metrics: ['units', 'gross'], groupBy: 'product', filters: { city: ['Riyadh'] }, chart: 'bar' });
    const [p] = addView([], 'x', 'report=sales', 'owner', '2026-11-24T10:00:00Z');
    expect(p.kind).toBeUndefined();
  });
});
