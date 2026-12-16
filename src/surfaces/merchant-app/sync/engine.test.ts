import { describe, expect, it } from 'vitest';
import { changedKeys, ordersFromMap } from './engine';
import type { Order } from '../../merchant/domain';

const o = (ref: string, extra: Record<string, unknown> = {}) => ({ ref, ...extra }) as unknown as Order;

describe('sync engine', () => {
  it('keeps the local order of the book and puts orders new to this device first', () => {
    const prev = [o('3'), o('2'), o('1')];
    const m = { '1': { ref: '1' }, '3': { ref: '3', ful: 'fulfilled' }, '4': { ref: '4' } };
    expect(ordersFromMap(m, prev).map((x) => x.ref)).toEqual(['4', '3', '1']);
    expect(ordersFromMap(m, prev)[1]).toMatchObject({ ful: 'fulfilled' });
  });
  it('sends only what differs from the copy agreed with the server', () => {
    const shadow = new Map([['1', { v: 2, json: JSON.stringify({ ref: '1' }) }], ['2', { v: 1, json: JSON.stringify({ ref: '2' }) }]]);
    expect(changedKeys({ '1': { ref: '1' }, '2': { ref: '2', ful: 'x' }, '3': { ref: '3' } }, shadow)).toEqual(['2', '3']);
  });
});
