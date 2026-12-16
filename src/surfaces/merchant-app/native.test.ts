import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backAction, haptic, hashForUrl, hrefForAction, isNative, notificationId, platform } from './native';

describe('native shell helpers', () => {
  // Tests run without a DOM: the module only needs `window` (the bridge global) and `navigator`.
  beforeEach(() => { (globalThis as unknown as { window: unknown }).window = globalThis; });
  afterAll(() => { delete (globalThis as unknown as { window?: unknown }).window; });
  afterEach(() => { delete (window as unknown as { Capacitor?: unknown }).Capacitor; vi.restoreAllMocks(); });

  it('is web unless the native bridge says otherwise', () => {
    expect(isNative()).toBe(false);
    expect(platform()).toBe('web');
    (window as unknown as { Capacitor: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    expect(isNative()).toBe(true);
    expect(platform()).toBe('android');
  });

  it('Android back closes a sheet first, leaves from the first screen, otherwise goes back', () => {
    expect(backAction('#/m/orders/10482?act=confirm', true)).toBe('close-sheet');
    expect(backAction('#/m', false)).toBe('minimize');
    expect(backAction('#/m/', false)).toBe('minimize');
    expect(backAction('#/m?x=1', false)).toBe('minimize');
    expect(backAction('#/m/home', false)).toBe('minimize');
    expect(backAction('#/m/orders', false)).toBe('back');
    expect(backAction('#/dashboard/orders/print', false)).toBe('back');
  });

  it('notification taps open the button link, else the notice link, and only inside the app', () => {
    const extra = { href: '#/m/orders/10482', actions: { confirm: '#/m/orders/10482?act=confirm' } };
    expect(hrefForAction('confirm', extra)).toBe('#/m/orders/10482?act=confirm');
    expect(hrefForAction('tap', extra)).toBe('#/m/orders/10482');
    expect(hrefForAction('tap', { href: 'https://evil.example/' })).toBeNull();
    expect(hrefForAction('tap', undefined)).toBeNull();
  });

  it('notification ids are stable positive Java ints', () => {
    const a = notificationId('n-abc123');
    expect(a).toBe(notificationId('n-abc123'));
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(2 ** 31);
    expect(notificationId('n-abc124')).not.toBe(a);
  });

  it('haptics fall back to vibrate in a browser, mapping each kind to a pattern', () => {
    const vib = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vib, configurable: true });
    haptic('ok'); haptic('warn'); haptic('bad'); haptic('tap');
    expect(vib.mock.calls.map((c) => (c as unknown[])[0])).toEqual([40, [120, 60, 120], [200, 80, 200], 30]);
  });

  it('deep links open app screens only', () => {
    expect(hashForUrl('sa.lak.merchant://m')).toBe('#/m');
    expect(hashForUrl('sa.lak.merchant://m/orders/10482?act=confirm')).toBe('#/m/orders/10482?act=confirm');
    expect(hashForUrl('sa.lak.merchant:///m/chat')).toBe('#/m/chat');
    expect(hashForUrl('sa.lak.merchant://dashboard/orders')).toBeNull();
    expect(hashForUrl('sa.lak.merchant://mx')).toBeNull();
    expect(hashForUrl('sa.lak.merchant://m/../dashboard')).toBeNull();
    expect(hashForUrl('https://lak.sa/#/m')).toBeNull();
  });
});
