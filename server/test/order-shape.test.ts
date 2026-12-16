// The server refuses order copies a phone could not show (they broke the book on every device of the store).
// Every order the app itself makes must pass: the demo book and the shapes made by checkout, POS and the app.
import { describe, expect, it } from 'vitest';
import { allOrders } from '../../src/surfaces/merchant/domain';
import { orderShapeErrors } from '../src/rules';

const ok = () => structuredClone(allOrders()[0]) as unknown as Record<string, unknown>;

describe('order shape', () => {
  it('accepts every order in the app’s book', () => {
    const book = allOrders();
    expect(book.length).toBeGreaterThan(100);
    const bad = book.map((o) => [o.ref, orderShapeErrors(o as unknown as Record<string, unknown>, o.ref)] as const).filter(([, f]) => f.length);
    expect(bad).toEqual([]);
  });
  it('names what is missing or broken', () => {
    const o = ok(); delete o.hoursAgo; o.items = [{ qty: 1 }]; o.placedAt = 'yesterday';
    expect(orderShapeErrors(o, String(o.ref))).toEqual(['hoursAgo', 'items', 'placedAt']);
    expect(orderShapeErrors(ok(), 'other')).toEqual(['ref']);
    const p = ok(); p.customer = 'Ali'; p.fee = Number.NaN; p.log = null;
    expect(orderShapeErrors(p, String(p.ref))).toEqual(['customer', 'fee', 'log']);
  });
});
