import { describe, expect, it } from 'vitest';
import { CREATE, GO, createFor, goFor, goKeysFor, letter, resolveKey, type KeyLike } from './create';
import { toolById } from './tools';

const k = (code: string, key = code.replace(/^Key/, '').toLowerCase(), extra: Partial<KeyLike> = {}): KeyLike => ({ code, key, ...extra });
const ctx = { role: 'owner' as const, typing: false, dialogOpen: false };

describe('create menu', () => {
  it('binds every entry to a real registry tool and route', () => {
    for (const e of createFor('owner')) {
      expect(toolById(e.tool.id)).toBeDefined();
      expect(e.tool.path.length).toBeGreaterThan(0);
    }
    expect(createFor('owner').map((e) => e.tool.path)).toEqual(expect.arrayContaining(['orders/new', 'products/new', 'marketing/coupons/new', 'storefront/pages']));
  });
  it('has unique letters for entries and for go-to targets', () => {
    expect(new Set(CREATE.map((x) => x.key)).size).toBe(CREATE.length);
    expect(new Set(GO.map((x) => x.key)).size).toBe(GO.length);
  });
  it('follows roles: fulfilment can create orders and transfers, not coupons; finance creates nothing it cannot do', () => {
    const f = createFor('fulfilment').map((e) => e.id);
    expect(f).toContain('order');
    expect(f).toContain('transfer');
    expect(f).not.toContain('coupon');
    expect(f).not.toContain('product');
    const fin = createFor('finance').map((e) => e.id);
    expect(fin).not.toContain('order');
    expect(fin).not.toContain('coupon');
    const m = createFor('marketing').map((e) => e.id);
    expect(m).toEqual(expect.arrayContaining(['coupon', 'product', 'segment']));
    expect(m).not.toContain('order');
  });
  it('uses the customer import while no single-customer form exists', () => {
    const c = createFor('owner').find((e) => e.id === 'customer')!;
    expect(c.tool.id).toBe(toolById('customer-new') ? 'customer-new' : 'customers-import');
  });
});

describe('keyboard shortcuts', () => {
  it('reads the physical key, so an Arabic layout works', () => {
    expect(letter('KeyO')).toBe('O');
    expect(letter('Digit1')).toBeNull();
    expect(resolveKey(null, k('KeyG', 'ل'), ctx)).toEqual({ kind: 'pending', pending: 'g' });
    expect(resolveKey('g', k('KeyO', 'خ'), ctx)).toEqual({ kind: 'go', section: 'orders' });
  });
  it('G then a letter goes to a section the role can open, and G N opens notifications', () => {
    expect(resolveKey('g', k('KeyP'), ctx)).toEqual({ kind: 'go', section: 'products' });
    expect(resolveKey('g', k('KeyH'), ctx)).toEqual({ kind: 'go', section: '' });
    expect(resolveKey('g', k('KeyN'), ctx)).toEqual({ kind: 'notifications' });
    expect(resolveKey('g', k('KeyF'), { ...ctx, role: 'fulfilment' })).toEqual({ kind: 'cancel' });
    expect(resolveKey('g', k('KeyZ'), ctx)).toEqual({ kind: 'cancel' });
  });
  it('N then a letter creates', () => {
    expect(resolveKey(null, k('KeyN'), ctx)).toEqual({ kind: 'pending', pending: 'n' });
    const r = resolveKey('n', k('KeyO'), ctx);
    expect(r.kind === 'create' && r.entry.tool.path).toBe('orders/new');
    expect(resolveKey('n', k('KeyD'), { ...ctx, role: 'fulfilment' })).toEqual({ kind: 'cancel' });
  });
  it('never fires while typing in a field or with a dialog open, except Ctrl/Cmd+K', () => {
    expect(resolveKey(null, k('KeyG'), { ...ctx, typing: true })).toEqual({ kind: 'none' });
    expect(resolveKey('g', k('KeyO'), { ...ctx, typing: true })).toEqual({ kind: 'none' });
    expect(resolveKey(null, k('KeyN'), { ...ctx, dialogOpen: true })).toEqual({ kind: 'none' });
    expect(resolveKey(null, k('KeyK', 'k', { ctrlKey: true }), { ...ctx, typing: true })).toEqual({ kind: 'search' });
    expect(resolveKey(null, k('KeyK', 'ن', { metaKey: true }), ctx)).toEqual({ kind: 'search' });
  });
  it('leaves browser chords alone and opens help and search', () => {
    expect(resolveKey(null, k('KeyG', 'g', { ctrlKey: true }), ctx)).toEqual({ kind: 'none' });
    expect(resolveKey(null, k('KeyN', 'n', { altKey: true }), ctx)).toEqual({ kind: 'none' });
    expect(resolveKey(null, k('Slash', '?', { shiftKey: true }), ctx)).toEqual({ kind: 'help' });
    expect(resolveKey(null, k('Slash', '؟', { shiftKey: true }), ctx)).toEqual({ kind: 'help' });
    expect(resolveKey(null, k('Slash', '/'), ctx)).toEqual({ kind: 'search' });
    expect(resolveKey('g', k('Escape', 'Escape'), ctx)).toEqual({ kind: 'cancel' });
  });
  it('shows go keys only for plain sections the role can open', () => {
    expect(goKeysFor('orders', 'owner')).toBe('G O');
    expect(goKeysFor('finance', 'fulfilment')).toBeNull();
    expect(goFor('marketing').map((g) => g.section)).not.toContain('orders');
  });
});
