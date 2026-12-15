import { describe, expect, it } from 'vitest';
import { allOrders } from '../../merchant/domain';
import { productFixtures } from '../../merchant/catalog';
import { customerFixtures } from '../../merchant/workspace';
import { describePlace, placeKey, recentPlaces } from './recent';

const orders = allOrders();
const products = productFixtures();
const customers = customerFixtures();
const d = { orders, products, customers, role: 'owner' as const };
const qs = (s = '') => new URLSearchParams(s);

describe('recent places', () => {
  it('remembers pages with their filters and records without query', () => {
    expect(placeKey(['orders'], qs('view=late&sort=old'))).toBe('orders?sort=old&view=late');
    expect(placeKey(['orders', orders[0].ref], qs('act=refund'))).toBe(`orders/${orders[0].ref}`);
    expect(placeKey(['settings', 'payments'], qs('focus=cod'))).toBe('settings/payments');
  });
  it('skips home, the tool directory and creation or print steps', () => {
    expect(placeKey([], qs())).toBeNull();
    expect(placeKey(['tools'], qs())).toBeNull();
    expect(placeKey(['orders', 'new'], qs())).toBeNull();
    expect(placeKey(['marketing', 'coupons', 'new'], qs())).toBeNull();
    expect(placeKey(['orders', 'print'], qs('doc=invoice'))).toBeNull();
  });
  it('titles records from today’s data', () => {
    const o = orders[0];
    const p = describePlace(`orders/${o.ref}`, d)!;
    expect(p.kind).toBe('order');
    expect(p.title.ar).toContain(o.ref);
    expect(p.sub.en).toContain(o.customer.en);
    expect(describePlace(`products/${products[0].id}`, d)!.title).toEqual(products[0].name);
    expect(describePlace(`customers/${customers[0].id}`, d)!.title).toEqual(customers[0].name);
  });
  it('names pages by the tool registry and marks unnamed filters', () => {
    expect(describePlace('orders?view=late', d)!.title.en).toBe('Late orders');
    expect(describePlace('orders', d)!.title.en).toBe('All orders');
    const f = describePlace('orders?q=reem', d)!;
    expect(f.title.en).toBe('All orders');
    expect(f.sub.en).toContain('filtered');
    expect(f.query).toEqual({ q: 'reem' });
  });
  it('drops what no longer exists or the role cannot open', () => {
    expect(describePlace('orders/999999', d)).toBeNull();
    expect(describePlace('products/nope', d)).toBeNull();
    expect(describePlace('finance', { ...d, role: 'fulfilment' })).toBeNull();
    expect(describePlace(`customers/${customers[0].id}`, { ...d, role: 'fulfilment' })).toBeNull();
  });
  it('lists newest first, without the current page, up to the limit', () => {
    const keys = ['orders?view=late', `orders/${orders[0].ref}`, 'orders/999999', 'products', 'customers', 'finance', 'inventory', 'analytics'];
    const r = recentPlaces(keys, d, 'orders?view=late', 4);
    expect(r.map((x) => x.key)).toEqual([`orders/${orders[0].ref}`, 'products', 'customers', 'finance']);
  });
});
