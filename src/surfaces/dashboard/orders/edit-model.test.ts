import { describe, expect, it } from 'vitest';
import { allOrders, requestRefund, settleRefund, total, type Order } from '../../merchant/domain';
import { collected, refundableNow } from '../../merchant/ops';
import { productFixtures, shipsWeighed, skusOf, typeFixtures } from '../../merchant/catalog';
import { initialLevels, withStateFixtures, type Level } from '../../merchant/inventory';
import { customerFixtures, zoneFixtures } from '../../merchant/workspace';
import { manualQuote, moneyBreakdown, nextAction, opsBulkReason, skuOptions, createManual } from './model';
import {
  applyEdit, awaitingDiff, balanceOf, draftFrom, editBlock, editQuote, lockedLine, markDiffPaid, owedBack, repeatDraft, requestEditRefund, type EditDraft,
} from './edit-model';

const who = { name: 'فيصل', role: 'owner' };
const NOW = Date.UTC(2026, 11, 15, 9);
const products = [...productFixtures(), ...typeFixtures()];
const levels0 = (): Level[] => withStateFixtures(initialLevels(products.filter((p) => shipsWeighed(p.type)).flatMap(skusOf)));
const zones = zoneFixtures();
const all = allOrders();
const byRef = (r: string) => all.find((o) => o.ref === r)!;
const opts = (lv: Level[]) => skuOptions(products, lv, undefined, true);
const lvl = (lv: Level[], sku: string, loc = 'ryd') => lv.find((l) => l.sku === sku && l.loc === loc)!;

/** A paid, unfulfilled online order with no refunds (10482: abaya M ×1 + stole ×2, fee 25). */
const paid = () => byRef('10482');
const edit = (o: Order, f: (d: EditDraft) => EditDraft) => f(draftFrom(o));

describe('editBlock: honest reasons', () => {
  it('allows a paid, unfulfilled order', () => { expect(editBlock(paid())).toBeNull(); });
  it('blocks cancelled, labelled, shipped, returns, refunds, POS', () => {
    const o = paid();
    expect(editBlock({ ...o, cancelled: { at: 0, by: 'x', role: 'owner', reason: 'r' } })).toBe('cancelled');
    expect(editBlock({ ...o, ship: 'label', ful: 'done', fulfilments: [{ ref: 'SIM', loc: 'ryd', qty: [1, 2] }] })).toBe('labelled');
    expect(editBlock({ ...o, ship: 'transit' })).toBe('shipped');
    expect(editBlock({ ...o, ship: 'delivered' })).toBe('shipped');
    expect(editBlock({ ...o, returns: [{} as never] })).toBe('returns');
    expect(editBlock(requestRefund(o, [1, 0], false, [0, 0], 'ryd', 'x'))).toBe('refunds');
    expect(editBlock({ ...o, channel: 'pos' })).toBe('pos');
    expect(editBlock({ ...o, payment: { method: 'card', state: 'verifying' }, pay: 'failed' })).toBe('verifying');
    expect(editBlock({ ...o, cancelRequest: { at: 0, reason: 'x', state: 'open' } })).toBe('cancelRequest');
  });
  it('locks gift wrap and digital lines', () => {
    const o = { ...paid(), items: [...paid().items, { name: { ar: 'تغليف', en: 'Wrap' }, qty: 1, unit: 1500, sku: 'GIFT-WRAP' }] };
    expect(lockedLine(o, 0)).toBe(false);
    expect(lockedLine(o, 2)).toBe(true);
  });
});

describe('editQuote: before/after with VAT, stock re-check', () => {
  it('no change = not changed', () => {
    const lv = levels0();
    const q = editQuote(paid(), draftFrom(paid()), opts(lv), zones);
    expect(q.changed).toBe(false);
    expect(q.after.total).toBe(total(paid()));
    expect(q.errors).toEqual([]);
  });
  it('adding a unit: kept price, totals and VAT, customer owes the difference', () => {
    const o = paid();
    const lv = levels0();
    const d = edit(o, (x) => ({ ...x, lines: x.lines.map((l, i) => (i === 1 ? { ...l, qty: '٣' } : l)) }));
    const q = editQuote(o, d, opts(lv), zones);
    expect(q.after.subtotal).toBe(29000 + 3 * 9800);
    expect(q.after.total).toBe(q.after.subtotal + 2500);
    expect(q.after.vat).toBe(Math.round((q.after.total * 15) / 115));
    expect(q.money).toBe('collect');
    expect(q.balance).toBe(9800);
    expect(q.changedLines).toEqual([{ sku: 'SHL-SLK-01', name: o.items[1].name, from: 2, to: 3 }]);
  });
  it('more than available is a stock error (only the extra units count)', () => {
    const o = paid();
    const lv = levels0();
    const avail = opts(lv).find((x) => x.sku === 'SHL-SLK-01')!.total;
    const ok = editQuote(o, edit(o, (x) => ({ ...x, lines: x.lines.map((l, i) => (i === 1 ? { ...l, qty: String(2 + avail) } : l)) })), opts(lv), zones);
    expect(ok.errors).toEqual([]);
    const bad = editQuote(o, edit(o, (x) => ({ ...x, lines: x.lines.map((l, i) => (i === 1 ? { ...l, qty: String(3 + avail) } : l)) })), opts(lv), zones);
    expect(bad.errors).toContain('stock');
  });
  it('removing a line and a discount: store owes money back', () => {
    const o = paid();
    const q = editQuote(o, edit(o, (x) => ({ ...x, lines: x.lines.slice(0, 1), discount: '20' })), opts(levels0()), zones);
    expect(q.after.total).toBe(29000 - 2000 + 2500);
    expect(q.money).toBe('refund');
    expect(q.balance).toBe(q.after.total - total(o));
    expect(q.fields).toContain('discount');
  });
  it('validates discount, custom shipping, address, empty order and new SKU at today’s price', () => {
    const o = paid();
    const lv = levels0();
    expect(editQuote(o, edit(o, (x) => ({ ...x, discount: '9999' })), opts(lv), zones).errors).toContain('discount');
    expect(editQuote(o, edit(o, (x) => ({ ...x, ship: 'custom', shipFee: 'abc' })), opts(lv), zones).errors).toContain('shipFee');
    expect(editQuote(o, edit(o, (x) => ({ ...x, ship: 'custom', shipFee: '١٠' })), opts(lv), zones).after.shipping).toBe(1000);
    expect(editQuote(o, edit(o, (x) => ({ ...x, ship: 'free' })), opts(lv), zones).after.shipping).toBe(0);
    expect(editQuote(o, edit(o, (x) => ({ ...x, city: 'Jeddah', address: ' ' })), opts(lv), zones).errors).toContain('address');
    expect(editQuote(o, edit(o, (x) => ({ ...x, city: '', address: 'حي' })), opts(lv), zones).errors).toContain('city');
    expect(editQuote(o, edit(o, (x) => ({ ...x, lines: [] })), opts(lv), zones).errors).toContain('lines');
    const add = editQuote(o, edit(o, (x) => ({ ...x, lines: [...x.lines, { sku: 'BKH-MAM-01', qty: '2' }] })), opts(lv), zones);
    expect(add.lines[2].unit).toBe(6500);
    expect(add.after.subtotal).toBe(29000 + 2 * 9800 + 2 * 6500);
  });
  it('an unpaid order has no balance: the new total is what is asked', () => {
    const o = byRef(all.find((x) => x.pay === 'failed' && !x.cancelled && !x.refunds.length && editBlock(x) === null)!.ref);
    const q = editQuote(o, edit(o, (x) => ({ ...x, ship: 'free' })), opts(levels0()), zones);
    expect(q.money).toBe('unpaid');
    expect(q.balance).toBe(0);
  });
});

describe('applyEdit: stock, money and history', () => {
  it('holds only the extra units, opens a difference link, keeps what was collected', () => {
    const o = paid();
    const lv = levels0();
    const before = lvl(lv, 'SHL-SLK-01', 'jed').reserved + lvl(lv, 'SHL-SLK-01').reserved;
    const r = applyEdit(o, edit(o, (x) => ({ ...x, lines: x.lines.map((l, i) => (i === 1 ? { ...l, qty: '3' } : l)), reason: 'العميل طلب قطعة إضافية' })), opts(lv), zones, lv, who, NOW);
    expect(r.errors).toEqual([]);
    expect(lvl(r.levels, 'SHL-SLK-01', 'jed').reserved + lvl(r.levels, 'SHL-SLK-01').reserved).toBe(before + 1);
    expect(r.held).toBe(1);
    expect(r.order.paidAmount).toBe(total(o));
    expect(collected(r.order)).toBe(total(o));
    expect(balanceOf(r.order)).toBe(9800);
    expect(awaitingDiff(r.order)).toBe(true);
    expect(r.order.diffLink?.amount).toBe(9800);
    expect(nextAction(r.order).reason).toBe('diffDue');
    expect(opsBulkReason(r.order, 'labels')).toBe('diffDue');
    expect(r.order.edits?.[0]).toMatchObject({ id: 'ED-10482-1', by: 'فيصل', reason: 'العميل طلب قطعة إضافية', balance: 9800 });
    expect(r.order.activity?.map((a) => a.kind)).toEqual(expect.arrayContaining(['orderEdited', 'stockReserved', 'diffLinkCreated']));
    // Paying the link closes it: collected = new total, nothing owed, fulfilment is next again.
    const p = markDiffPaid(r.order, who, NOW + 1);
    expect(collected(p)).toBe(total(p));
    expect(balanceOf(p)).toBe(0);
    expect(p.diffLink).toBeUndefined();
    expect(nextAction(p).kind).toBe('fulfil');
  });
  it('releases holds of removed units and owes the difference back through a pending refund', () => {
    const o0 = paid();
    // Give the order recorded holds first (as a manual or store order would have).
    const lv0 = levels0();
    const o = { ...o0, items: o0.items.map((it) => ({ ...it, reserved: { ryd: it.qty } })) };
    const lv = lv0.map((l) => (l.loc === 'ryd' && (l.sku === 'ABY-LIN-BLA-M' || l.sku === 'SHL-SLK-01') ? { ...l, reserved: l.reserved + (l.sku === 'SHL-SLK-01' ? 2 : 1) } : l));
    const r = applyEdit(o, edit(o, (x) => ({ ...x, lines: x.lines.slice(0, 1) })), opts(lv), zones, lv, who, NOW);
    expect(r.errors).toEqual([]);
    expect(r.released).toBe(2);
    expect(lvl(r.levels, 'SHL-SLK-01').reserved).toBe(lvl(lv, 'SHL-SLK-01').reserved - 2);
    expect(owedBack(r.order)).toBe(2 * 9800);
    expect(refundableNow(r.order)).toBe(total(o));
    // The refund flow: money only, pending; the order stays «paid» when the provider confirms.
    const rf = requestEditRefund(r.order, 999999, 'فرق التعديل', who, NOW);
    expect(rf.refunds.at(-1)).toMatchObject({ amount: 2 * 9800, status: 'pending', edit: 'ED-10482-1', shipping: 0 });
    expect(owedBack(rf)).toBe(0);
    const ok = settleRefund(rf, rf.refunds.at(-1)!.id, true);
    expect(ok.pay).toBe('paid');
    expect(moneyBreakdown(ok).net).toBe(total(ok));
    expect(editBlock(ok)).toBeNull();
    // A declined refund puts the debt back.
    expect(owedBack(settleRefund(rf, rf.refunds.at(-1)!.id, false))).toBe(2 * 9800);
  });
  it('a later edit replaces an open difference link and may cancel the debt', () => {
    const o = paid();
    const lv = levels0();
    const a = applyEdit(o, edit(o, (x) => ({ ...x, lines: x.lines.map((l, i) => (i === 1 ? { ...l, qty: '3' } : l)) })), opts(lv), zones, lv, who, NOW);
    const b = applyEdit(a.order, edit(a.order, (x) => ({ ...x, lines: x.lines.map((l, i) => (i === 1 ? { ...l, qty: '2' } : l)) })), opts(a.levels), zones, a.levels, who, NOW + 5);
    expect(b.errors).toEqual([]);
    expect(b.order.diffLink).toBeUndefined();
    expect(balanceOf(b.order)).toBe(0);
    expect(b.order.activity?.some((x) => x.kind === 'diffLinkVoided' && x.ref === 'PL-10482-1')).toBe(true);
    expect(b.order.edits).toHaveLength(2);
  });
  it('refuses a stale draft, a blocked order and an edit with no change', () => {
    const o = paid();
    const lv = levels0();
    const d = draftFrom(o);
    expect(applyEdit({ ...o, fee: 0 }, d, opts(lv), zones, lv, who, NOW).errors).toEqual(['changed']);
    expect(applyEdit({ ...o, ship: 'transit' }, d, opts(lv), zones, lv, who, NOW).errors).toEqual(['blocked', 'shipped']);
    expect(applyEdit(o, d, opts(lv), zones, lv, who, NOW).errors).toEqual(['nothing']);
  });
  it('changing the address updates the order and the city', () => {
    const o = paid();
    const lv = levels0();
    const r = applyEdit(o, edit(o, (x) => ({ ...x, city: 'Jeddah', address: 'حي الروضة، شارع 4' })), opts(lv), zones, lv, who, NOW);
    expect(r.order.city.en).toBe('Jeddah');
    expect(r.order.address?.line).toBe('حي الروضة، شارع 4');
    expect(r.edit?.fields).toEqual(['address']);
  });
});

describe('repeatDraft', () => {
  it('same customer and items at today’s prices, unavailable lines listed, unpaid by default', () => {
    const lv = levels0();
    const o = { ...paid(), items: [...paid().items, { name: { ar: 'قديم', en: 'Old' }, qty: 1, unit: 100, sku: 'GONE-1' }, { name: { ar: 'تغليف', en: 'Wrap' }, qty: 1, unit: 1500, sku: 'GIFT-WRAP' }] };
    const r = repeatDraft(o, skuOptions(products, lv), customerFixtures());
    expect(r.draft.lines).toEqual([{ sku: 'ABY-LIN-BLA-M', qty: '1' }, { sku: 'SHL-SLK-01', qty: '2' }]);
    expect(r.skipped).toEqual([{ sku: 'GONE-1', name: { ar: 'قديم', en: 'Old' }, why: 'unavailable' }]);
    expect(r.draft.pay).toBe('link');
    expect(r.draft.repeatOf).toBe('10482');
    expect(r.draft.customerId || r.draft.newName).toBeTruthy();
    // Stock is re-checked by the manual-order quote, at today's price.
    const q = manualQuote(r.draft, skuOptions(products, lv), zones, customerFixtures());
    expect(q.subtotal).toBe(29000 + 2 * 9800);
  });
  it('creating the repeated order links it to the original', () => {
    const lv = levels0();
    const r = repeatDraft(paid(), skuOptions(products, lv), customerFixtures());
    const d = { ...r.draft, address: r.draft.address || 'حي النرجس', city: r.draft.city || 'Riyadh', ...(r.draft.customerId ? {} : { newName: 'سارة', newPhone: '0551234567' }) };
    const c = createManual(d, { orders: all, levels: lv, customers: customerFixtures(), products }, skuOptions(products, lv), zones, who, NOW);
    expect(c.errors).toEqual([]);
    expect(c.order?.repeatOf).toBe('10482');
    expect(c.order?.activity?.some((a) => a.kind === 'repeatedFrom' && a.ref === '10482')).toBe(true);
  });
});
