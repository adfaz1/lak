import { describe, expect, it } from 'vitest';
import { allOrders, type Order } from '../../merchant/domain';
import { productFixtures, shipsWeighed, skusOf } from '../../merchant/catalog';
import { initialLevels } from '../../merchant/inventory';
import { pickCsv, pickList, pickSkip } from './pick-model';

const levels = initialLevels(productFixtures().filter((p) => shipsWeighed(p.type)).flatMap(skusOf));
const all = allOrders();
const base = all.find((o) => o.ref === '10482')!;
const mk = (ref: string, over: Partial<Order>): Order => ({ ...base, ref, ...over });

describe('pickList', () => {
  it('groups the same SKU across orders by location; held units at their location, the rest suggested', () => {
    const a = mk('1', { items: [{ ...base.items[1], qty: 2, reserved: { jed: 2 } }] });
    const b = mk('2', { items: [{ ...base.items[1], qty: 3, reserved: { jed: 1 } }, { ...base.items[0], qty: 1 }] });
    const p = pickList([a, b], levels);
    const jed = p.rows.find((r) => r.sku === 'SHL-SLK-01' && r.source === 'held')!;
    expect(jed).toMatchObject({ loc: 'jed', qty: 3, orders: [{ ref: '1', qty: 2 }, { ref: '2', qty: 1 }] });
    const sug = p.rows.find((r) => r.sku === 'SHL-SLK-01' && r.source === 'suggested')!;
    expect(sug.qty).toBe(2);
    expect(p.units).toBe(6);
    expect(p.orders).toEqual(['1', '2']);
    // Sorted by location so one walk covers each warehouse.
    const locs = p.rows.map((r) => r.loc ?? '~');
    expect([...locs].sort()).toEqual(locs);
  });
  it('picks only what is left: fulfilled units, downloads and gift wrap are not picked', () => {
    const o = mk('3', {
      items: [{ ...base.items[0], qty: 3 }, { name: { ar: 'تغليف', en: 'Wrap' }, qty: 1, unit: 1500, sku: 'GIFT-WRAP' }, { name: { ar: 'كتاب', en: 'eBook' }, qty: 1, unit: 100, sku: 'EB-1', noShip: 'digital' }],
      fulfilments: [{ ref: 'SIM-3-1', loc: 'ryd', qty: [2, 0, 0] }], ful: 'partial',
    });
    const p = pickList([o], levels);
    expect(p.units).toBe(1);
    expect(p.rows.map((r) => r.sku)).toEqual(['ABY-LIN-BLA-M']);
  });
  it('skips cancelled, unpaid and fully fulfilled orders with a reason; cash on delivery is picked', () => {
    const cancelled = mk('4', { cancelled: { at: 0, by: 'x', role: 'owner', reason: 'r' } });
    const unpaid = mk('5', { pay: 'failed' });
    const done = mk('6', { ful: 'done', fulfilments: [{ ref: 'S', loc: 'ryd', qty: base.items.map((i) => i.qty) }] });
    const cod = mk('7', { payment: { method: 'cod', state: 'cod_due' } });
    expect(pickSkip(cod)).toBeNull();
    const p = pickList([cancelled, unpaid, done, cod], levels);
    expect(p.skipped).toEqual([{ ref: '4', why: 'cancelled' }, { ref: '5', why: 'unpaid' }, { ref: '6', why: 'nothing' }]);
    expect(p.orders).toEqual(['7']);
  });
  it('a SKU with no stock record anywhere has no location', () => {
    const p = pickList([mk('8', { items: [{ name: { ar: 'س', en: 'X' }, qty: 1, unit: 1, sku: 'NOPE' }] })], levels);
    expect(p.rows[0]).toMatchObject({ loc: null, source: 'none' });
  });
  it('CSV has a BOM, one row per pick line and the orders', () => {
    const p = pickList([mk('9', { items: [{ ...base.items[1], qty: 2, reserved: { ryd: 2 } }] })], levels);
    const csv = pickCsv(p, (l) => (l === 'ryd' ? 'Riyadh' : l), 'en');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.split('\n')[1]).toBe('Riyadh,SHL-SLK-01,Muga silk stole,,2,#9×2');
  });
});
