import { describe, expect, it } from 'vitest';
import { cancel, draftFrom, onOrder, poErrors, receive, salesRate, send, suggestions, supplierErrors, type PurchaseOrder, type Supplier } from './purchase-model';
import type { Order } from '../../../merchant/domain';
import type { Level } from '../../../merchant/inventory';

const now = Date.parse('2026-12-01T12:00:00Z');
const ord = (hoursAgo: number, sku: string, qty: number, cancelled = false) => ({ ref: `R${hoursAgo}${sku}`, hoursAgo, items: [{ sku, qty, unit: 100, name: { ar: '', en: '' } }], ...(cancelled ? { cancelled: { at: 0, by: '', role: '', reason: '' } } : {}) }) as unknown as Order;
const lvl = (sku: string, loc: string, onHand: number, reserved = 0): Level => ({ sku, loc, onHand, reserved, incoming: 0, version: 1, threshold: 3 });
const sup: Supplier = { id: 'SUP-1', name: 'Nuwa Textiles', contact: '', email: 'a@b.co', phone: '', leadDays: 10 };
const row = { sku: 'A', productId: 'p1', name: { ar: 'أ', en: 'A' }, variant: '', cost: 1500 };

describe('purchase orders', () => {
  it('measures sales per day in the window, ignoring cancelled and old orders', () => {
    const r = salesRate([ord(24, 'A', 30), ord(48, 'A', 30, true), ord(24 * 40, 'A', 99)], now, 30);
    expect(r.A).toBe(1);
  });
  it('suggests enough to cover lead time plus the cover period, minus stock and what is on order', () => {
    const levels = [lvl('A', 'ryd', 12, 2), lvl('A', 'jed', 5)];
    const s = suggestions([row], levels, { A: 1 }, [], { suppliers: [sup], assign: { p1: 'SUP-1' }, coverDays: 30 });
    // need = 1 × (10 + 30) = 40; available = 10 + 5 = 15 → 25
    expect(s[0]).toMatchObject({ avail: 15, need: 40, suggest: 25, daysLeft: 15, supplier: 'SUP-1', lead: 10 });
    const sent: PurchaseOrder = { ...draftFrom('PO-1', 'SUP-1', 'ryd', s, 'x', 'y'), status: 'sent' };
    expect(onOrder([sent]).A).toBe(25);
    expect(suggestions([row], levels, { A: 1 }, [sent], { suppliers: [sup], assign: { p1: 'SUP-1' }, coverDays: 30 })).toEqual([]);
    expect(suggestions([row], levels, {}, [], { suppliers: [sup], assign: {}, coverDays: 30 })).toEqual([]);
  });
  it('validates suppliers and drafts', () => {
    expect(supplierErrors({ ...sup, name: '', email: 'bad', leadDays: 0 }, [])).toEqual(['name', 'email', 'lead']);
    expect(supplierErrors({ ...sup, id: 'SUP-2' }, [sup])).toContain('taken');
    expect(supplierErrors({ ...sup, email: '', phone: '+966 50 123 4567' }, [])).toEqual([]);
    const po = draftFrom('PO-1', 'SUP-1', 'ryd', [], 'x', 'y');
    expect(poErrors(po, [sup], ['ryd'])).toEqual(['empty']);
  });
  it('sends, receives partly then fully into stock with a log, and refuses over-receiving', () => {
    const levels = [lvl('A', 'ryd', 2), lvl('B', 'ryd', 0)];
    let po: PurchaseOrder = { id: 'PO-1001', supplier: 'SUP-1', loc: 'ryd', status: 'draft', createdAt: 'x', by: 'y', note: '', log: [], lines: [{ ...row, qty: 5, received: 0 }, { sku: 'B', name: row.name, variant: '', qty: 3, received: 0, cost: 100 }] };
    expect(receive(po, [1, 0], levels, 't', 'me', 300).error).toBe('state');
    po = send(po, 't', 'me', 'email')!;
    expect(po.status).toBe('sent');
    expect(receive(po, [6, 0], levels, 't', 'me', 300).error).toBe('qty');
    expect(receive(po, [0, 0], levels, 't', 'me', 300).error).toBe('none');
    const r1 = receive(po, [3, 0], levels, 't', 'me', 300);
    expect(r1.po.status).toBe('partial');
    expect(r1.levels.find((x) => x.sku === 'A')!.onHand).toBe(5);
    expect(r1.logs[0]).toMatchObject({ id: 'ADJ-300', sku: 'A', delta: 3, reason: 'received', ref: 'PO-1001' });
    const r2 = receive(r1.po, [2, 3], r1.levels, 't', 'me', 301);
    expect(r2.po.status).toBe('received');
    expect(r2.levels.find((x) => x.sku === 'B')!.onHand).toBe(3);
    expect(cancel(r2.po, 't', 'me', 'x')).toBeNull();
    expect(receive({ ...po, loc: 'jed' }, [1, 0], levels, 't', 'me', 1).error).toBe('notFound');
  });
});
