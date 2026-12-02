import { describe, expect, it } from 'vitest';
import { stickyVisible } from './stickybuy-model';

describe('sticky buy bar', () => {
  it('shows only on phones, when the real button is out of view and the item can be bought', () => {
    const base = { on: true, width: 390, buttonInView: false, buyable: true };
    expect(stickyVisible(base)).toBe(true);
    expect(stickyVisible({ ...base, width: 1440 })).toBe(false);
    expect(stickyVisible({ ...base, buttonInView: true })).toBe(false);
    expect(stickyVisible({ ...base, buyable: false })).toBe(false);
    expect(stickyVisible({ ...base, on: false })).toBe(false);
  });
});
