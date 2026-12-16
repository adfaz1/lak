import { describe, expect, it } from 'vitest';
import { allOrders, fixtures, P, type Order } from '../../merchant/domain';
import { customerFixtures } from '../../merchant/workspace';
import {
  codMessage, codRisk, codState, codesFor, confirmCod, customerHistory, inMView, matchOrder, mNext, normCode, orderRefFromCode,
  phoneDigits, refundedInParcels, scanInto, searchOrders, tapLine, type PackLine,
} from './model';

const who = { name: 'فيصل', role: 'owner' };
const cod = (o: Order): Order => ({ ...o, manual: { pay: 'cod' }, payment: { method: 'cod', state: 'cod_due' }, confirmed: true });

describe('cash on delivery state', () => {
  const base = cod(fixtures()[0]);
  it('reads COD orders only', () => {
    expect(codState(fixtures()[0])).toBeNull();
    expect(codState(base)).toBe('pending');
    expect(codState(base, { state: 'pending', held: true })).toBe('held');
    expect(codState(base, { state: 'confirmed' })).toBe('confirmed');
    expect(codState(base, { state: 'declined' })).toBe('done');
    expect(codState({ ...base, ful: 'done', ship: 'label' })).toBe('done');
  });
  it('confirming writes the domain log line and a note, once', () => {
    const o = { ...base, tags: ['بانتظار تأكيد العميل'] };
    const c = confirmCod(o, who, 1000, 'بانتظار تأكيد العميل', 'اتصال');
    expect(codState(c)).toBe('confirmed');
    expect(c.log.at(-1)).toMatchObject({ kind: 'confirmed', actor: 'فيصل', at: 1000 });
    expect(c.tags).toEqual([]);
    expect(c.notes?.at(-1)?.text).toContain('اتصال');
    expect(confirmCod(c, who, 2000, 'x')).toBe(c);
  });
  it('the COD view lists open confirmations only', () => {
    const f = (o: Order) => codState(o);
    expect(inMView('cod', base, f)).toBe(true);
    expect(inMView('cod', confirmCod(base, who, 1, 't'), f)).toBe(false);
    expect(inMView('needs', base, f)).toBe(true);
  });
});

describe('customer history and risk', () => {
  const all = allOrders();
  const customers = customerFixtures();
  it('counts the same customer’s other orders', () => {
    const o = all[0];
    const h = customerHistory(all, o, customers);
    const same = all.filter((x) => x.ref !== o.ref && x.customer.en === o.customer.en);
    expect(h.orders).toBe(same.length);
    expect(h.refs).not.toContain(o.ref);
    expect(h.spent).toBeGreaterThan(0);
  });
  it('a refused COD order is high risk; a first order is new', () => {
    const o = cod({ ...fixtures()[1], customer: { ar: 'جديد', en: 'Brand new' } });
    expect(codRisk(customerHistory([o], o, customers), 100).risk).toBe('new');
    const refused: Order = { ...cod({ ...fixtures()[2], customer: o.customer }), cancelled: { at: 1, by: 'x', role: 'owner', reason: 'r' } };
    const h = customerHistory([o, refused], o, customers);
    expect(h.refused).toBe(1);
    expect(codRisk(h, 100)).toMatchObject({ risk: 'high' });
  });
});

describe('search by any detail', () => {
  const all = allOrders();
  const customers = customerFixtures();
  const byId = new Map(customers.map((c) => [c.id, c]));
  const byName = new Map(customers.map((c) => [c.name.en, c]));
  it('normalises Saudi mobiles', () => {
    expect(phoneDigits('050 000 1001')).toBe('966500001001');
    expect(phoneDigits('+966 50 000 1001')).toBe('966500001001');
    expect(phoneDigits('٠٥٠٠٠٠١٠٠١')).toBe('966500001001');
  });
  it('finds by phone in any format', () => {
    const sarah = customers.find((c) => c.name.en === 'Sarah Alotaibi')!;
    const local = `0${sarah.phone.replace(/\D/g, '').slice(3)}`;
    const r = searchOrders(all, local, customers);
    expect(r.orders.length).toBeGreaterThan(0);
    expect(r.orders.every((o) => o.customer.en === 'Sarah Alotaibi')).toBe(true);
    expect(r.why.get(r.orders[0].ref)).toContain('phone');
  });
  it('finds by ref, name (folded), city, product and SKU', () => {
    expect(matchOrder(fixtures()[0], '#10482', byId, byName)).toContain('ref');
    expect(matchOrder(fixtures()[0], 'ساره', byId, byName)).toContain('customer');
    expect(matchOrder(fixtures()[0], 'الملقا', byId, byName)).toContain('city');
    expect(matchOrder(fixtures()[0], 'عباية', byId, byName)).toContain('product');
    expect(matchOrder(fixtures()[0], 'shl-slk', byId, byName)).toContain('sku');
    expect(matchOrder(fixtures()[0], 'سارة شال', byId, byName)).toEqual(expect.arrayContaining(['customer', 'product']));
    expect(matchOrder(fixtures()[0], 'محفظة', byId, byName)).toBeNull();
  });
});

describe('pack by scanning', () => {
  const o: Order = { ...fixtures()[0], items: [P.abaya(1), P.shawl(2)] };
  const products = [{ sku: 'SHL-SLK-01', barcode: '6281234567890', variants: [] }, { sku: 'ABY-LIN', barcode: '', variants: [{ color: 'Black', size: 'M', sku: 'ABY-LIN-BLA-M', price: 1, barcode: '' }] }];
  const lines: PackLine[] = o.items.map((it, idx) => ({ idx, need: it.qty, packed: 0, codes: codesFor(it, products) }));
  it('knows each line by SKU and barcode', () => {
    expect(lines[1].codes).toEqual(['SHL-SLK-01', '6281234567890']);
    expect(lines[0].codes).toEqual(['ABY-LIN-BLA-M']);
    expect(normCode(' shl-slk-01 ')).toBe('SHL-SLK-01');
  });
  it('ticks, warns on a wrong item and blocks an extra unit', () => {
    let r = scanInto(lines, 'shl-slk-01');
    expect(r.out).toMatchObject({ kind: 'ok', idx: 1, packed: 1, need: 2, complete: false });
    r = scanInto(r.lines, '6281234567890');
    expect(r.out).toMatchObject({ kind: 'ok', packed: 2 });
    const over = scanInto(r.lines, 'SHL-SLK-01');
    expect(over.out).toMatchObject({ kind: 'over', idx: 1 });
    expect(over.lines).toBe(r.lines);
    expect(scanInto(r.lines, 'OUD-100').out).toMatchObject({ kind: 'wrong', code: 'OUD-100' });
    r = scanInto(r.lines, 'ABY-LIN-BLA-M');
    expect(r.out).toMatchObject({ kind: 'ok', complete: true });
  });
  it('tap to count stays within the line', () => {
    expect(tapLine(lines, 1, 1)[1].packed).toBe(1);
    expect(tapLine(lines, 1, -1)[1].packed).toBe(0);
    expect(tapLine(tapLine(tapLine(lines, 0, 1), 0, 1), 0, 1)[0].packed).toBe(1);
  });
});

describe('order code and next step', () => {
  const refs = new Set(['10482', '10481']);
  it('reads the printed and typed forms', () => {
    expect(orderRefFromCode('10482', refs)).toBe('10482');
    expect(orderRefFromCode('#10481', refs)).toBe('10481');
    expect(orderRefFromCode('SIM-10482-2', refs)).toBe('10482');
    expect(orderRefFromCode('https://x/#/m/orders/10482', refs)).toBe('10482');
    expect(orderRefFromCode('١٠٤٨٢', refs)).toBe('10482');
    expect(orderRefFromCode('99999', refs)).toBeNull();
    expect(orderRefFromCode('SHL-SLK-01', refs)).toBeNull();
  });
  it('confirming a COD order comes before packing', () => {
    const c = cod(fixtures()[0]);
    expect(mNext(c, codState(c), null)).toBe('codConfirm');
    expect(mNext(fixtures()[0], null, null)).toBe('pack');
    expect(mNext(fixtures()[0], null, 'fraud')).toBe('held');
    expect(mNext(fixtures()[4], null, null)).toBe('ship');
    expect(mNext(fixtures()[5], null, null)).toBe('deliver');
    expect(mNext(fixtures()[3], null, null)).toBe('contact');
  });
  it('the WhatsApp text summarises the order in the customer’s language', () => {
    const t = codMessage(cod(fixtures()[0]), 'ar', 'متجر', (h) => (h / 100).toFixed(2));
    expect(t).toContain('#10482');
    expect(t).toContain('عند الاستلام');
    expect(t).toContain('× 2');
    expect(codMessage(cod(fixtures()[0]), 'en', 'Shop', (h) => String(h))).toContain('Hello Sarah');
  });
});

describe('QA fixes: refunded units in a parcel, list views', () => {
  const base = fixtures()[0];
  const two: Order = { ...base, items: [base.items[0], base.items[0]].map((i, k) => ({ ...i, qty: k ? 1 : 2 })), fulfilments: [], refunds: [], cancelled: undefined };
  it('a unit refunded (pending or done) that sits in a parcel is reported; one not in it is not', () => {
    const o: Order = { ...two, fulfilments: [{ ref: 'L1', loc: two.fulfilments[0]?.loc ?? ('riyadh' as never), qty: [2, 0] }],
      refunds: [{ id: 'r1', amount: 100, qty: [1, 1], shipping: 0, restock: [0, 0], loc: 'riyadh' as never, reason: '', status: 'pending' }] };
    expect(refundedInParcels(o, 'all')).toEqual([{ idx: 0, units: 1 }]);
    expect(refundedInParcels(o, [])).toEqual([]);
    expect(refundedInParcels({ ...o, refunds: [] }, 'all')).toEqual([]);
  });
  it('«with the carrier» means a label not yet handed over; «on time» excludes late orders', () => {
    const c = (o: Order) => codState(o);
    const label = fixtures().find((o) => o.ship === 'label' && !o.cancelled);
    if (label) { expect(inMView('carrier', label, c)).toBe(true); expect(inMView('shipped', label, c)).toBe(false); }
    for (const o of allOrders()) if (inMView('ontime', o, c)) { expect(inMView('needs', o, c)).toBe(true); expect(inMView('late', o, c)).toBe(false); }
  });
});
