import { describe, expect, it } from 'vitest';
import { POPUP_DEFAULTS, effectiveTrigger, mayShow, pageKind, popupProblems, popupStats, signUp, signupProblems, welcomeCode } from './popup-model';
import type { Customer } from '../../../merchant/workspace';
import type { Order } from '../../../merchant/domain';

const cust = (id: string, email: string, phone: string): Customer => ({ id, name: { ar: id, en: id }, city: { ar: '', en: '' }, email, phone, consent: { email: false, sms: false }, since: '2025-01-01' });
const D = 86_400_000;

describe('popup rules', () => {
  it('validates settings', () => {
    expect(popupProblems(POPUP_DEFAULTS)).toEqual([]);
    expect(popupProblems({ ...POPUP_DEFAULTS, pct: 0, pages: [], delaySec: Number.NaN })).toEqual(['delay', 'pages', 'pct']);
  });
  it('maps pages and never shows on checkout or account', () => {
    expect(pageKind(undefined)).toBe('home');
    expect(pageKind('p')).toBe('product');
    expect(pageKind('checkout')).toBeNull();
    expect(pageKind('account')).toBeNull();
  });
  it('exit intent falls back to scroll on phones', () => {
    expect(effectiveTrigger({ trigger: 'exit', scrollPct: 80 }, false)).toEqual({ trigger: 'scroll', scrollPct: 50 });
    expect(effectiveTrigger({ trigger: 'exit', scrollPct: 80 }, true).trigger).toBe('exit');
  });
  it('respects the frequency cap, pages and earlier sign-ups', () => {
    const s = { pages: POPUP_DEFAULTS.pages, capDays: 7 };
    expect(mayShow(s, { page: 'home' }, 0)).toBe(true);
    expect(mayShow(s, { page: 'cart' }, 0)).toBe(false);
    expect(mayShow(s, { page: 'home', lastShownAt: 0 }, 3 * D)).toBe(false);
    expect(mayShow(s, { page: 'home', lastShownAt: 0 }, 8 * D)).toBe(true);
    expect(mayShow(s, { page: 'home', signedUp: true }, 0)).toBe(false);
    expect(mayShow({ ...s, capDays: 0 }, { page: 'home', lastShownAt: 0 }, 99 * D)).toBe(false);
  });
  it('needs a valid contact and an explicit consent tick', () => {
    expect(signupProblems('email', 'bad', false)).toEqual(['contact', 'consent']);
    expect(signupProblems('mobile', '0551234567', true)).toEqual([]);
  });
});

describe('popup sign-ups', () => {
  const base = { customers: [cust('C-1001', 'a@x.sa', '+966 55 123 4567')], coupons: [], signups: [] };
  it('adds a new customer with only that consent and a single-use code', () => {
    const r = signUp(base, { channel: 'email', pct: 10, validDays: 14, minSpend: 0 }, 'New@X.sa', 1, '2026-11-26');
    expect(r.signup.created).toBe(true);
    const c = r.customers.find((x) => x.id === r.signup.customerId)!;
    expect(c).toMatchObject({ id: 'C-1002', email: 'new@x.sa', consent: { email: true, sms: false } });
    expect(r.coupons[0]).toMatchObject({ code: r.signup.code, value: 10, limitTotal: 1, limitPerCustomer: 1, ends: '2026-12-10', origin: 'popup', status: 'active' });
  });
  it('turns on consent for an existing customer and never gives a second code', () => {
    const r = signUp(base, { channel: 'mobile', pct: 10, validDays: 14, minSpend: 0 }, '٠٥٥١٢٣٤٥٦٧', 1, '2026-11-26');
    expect(r.signup).toMatchObject({ customerId: 'C-1001', created: false });
    expect(r.customers[0].consent).toEqual({ email: false, sms: true });
    const again = signUp({ customers: r.customers, coupons: r.coupons, signups: [r.signup] }, { channel: 'mobile', pct: 10, validDays: 14, minSpend: 0 }, '0551234567', 2, '2026-11-26');
    expect(again.repeat).toBe(true);
    expect(again.coupons).toHaveLength(1);
  });
  it('codes are unique and stable', () => {
    expect(welcomeCode('s', [])).toMatch(/^HI[A-HJ-NP-Z2-9]{6}$/);
    expect(welcomeCode('s', [welcomeCode('s', [])])).not.toBe(welcomeCode('s', []));
  });
  it('counts codes used and revenue of paid orders with them', () => {
    const r = signUp(base, { channel: 'email', pct: 10, validDays: 14, minSpend: 0 }, 'n@x.sa', 1, '2026-11-26');
    const coupons = r.coupons.map((c) => ({ ...c, used: 1 }));
    const order = { ref: '1', coupon: r.signup.code, pay: 'paid', items: [{ qty: 1, unit: 20000 }], fee: 0, discount: 2000 } as unknown as Order;
    const failed = { ...order, ref: '2', pay: 'failed' } as Order;
    expect(popupStats([r.signup], coupons, [order, failed])).toEqual({ signups: 1, newCustomers: 1, used: 1, revenue: 18000, orders: 1 });
  });
});

import { campaignProblems, campaignState, dueCampaigns, migratePopup, newCampaign, popupAppProblems, rulesOf, WELCOME_ID, campaignOrders } from './popup-model';
import { RULES_DEFAULTS } from './overlay-model';
import type { Coupon } from '../../../merchant/growth';

const coupon = (code: string, p: Partial<Coupon> = {}): Coupon => ({ code, type: 'percent', value: 10, minSpend: 0, limitTotal: null, limitPerCustomer: null, used: 0, starts: '2026-01-01', ends: null, status: 'active', ...p });
const T = '2026-12-15';
const ctx = (p: Record<string, unknown> = {}) => ({ page: 'home' as const, desktop: true, returning: false, pagesThisVisit: 1, cartValue: 0, now: 10 * D, today: T, shownAt: {}, shownVisit: [] as string[], done: {} as Record<string, string>, ...p });

describe('popup campaigns: migration', () => {
  it('turns the single welcome pop-up into the first campaign, keeping its settings', () => {
    const legacy = { trigger: 'scroll', scrollPct: 70, delaySec: 8, capDays: 3, pages: ['product'], pct: 15, validDays: 30, minSpend: 5000, channel: 'mobile', headline: { ar: 'أهلًا', en: 'Hi' } };
    const a = migratePopup(legacy);
    expect(a.campaigns).toHaveLength(1);
    expect(a.campaigns[0]).toMatchObject({ id: WELCOME_ID, type: 'signup', active: true, priority: 1, pct: 15, validDays: 30, minSpend: 5000, channel: 'mobile', headline: { ar: 'أهلًا', en: 'Hi' } });
    expect(a.campaigns[0].rules).toMatchObject({ trigger: 'scroll', scrollPct: 70, capDays: 3, pages: ['product'] });
  });
  it('nothing saved yet = the default welcome campaign; migrated settings pass through', () => {
    expect(migratePopup(undefined).campaigns[0]).toMatchObject({ id: WELCOME_ID, pct: POPUP_DEFAULTS.pct });
    const done = { campaigns: [newCampaign('announce', 'x', 2)] };
    expect(migratePopup(done as never).campaigns).toEqual(done.campaigns);
  });
  it('old sign-ups (no campaign) count for the welcome campaign', () => {
    const order = { ref: '1', coupon: 'HIAAAAAA', pay: 'paid', items: [{ qty: 1, unit: 10000 }], fee: 0, discount: 0 } as unknown as Order;
    const w = migratePopup(undefined).campaigns[0];
    expect(campaignOrders(w, [{ code: 'HIAAAAAA', customerId: 'C-1', channel: 'email', at: 0, created: true }], [order])).toEqual({ orders: 1, revenue: 10000 });
  });
});

describe('popup campaigns: validation', () => {
  it('each type checks what it needs', () => {
    expect(campaignProblems(migratePopup(undefined).campaigns[0], [], T)).toEqual([]);
    expect(campaignProblems(newCampaign('coupon', 'c', 2), [], T)).toContain('coupon');
    expect(campaignProblems({ ...newCampaign('coupon', 'c', 2), coupon: 'SAVE' }, [coupon('SAVE')], T)).toEqual([]);
    expect(campaignProblems({ ...newCampaign('exit', 'e', 2), coupon: 'SAVE' }, [coupon('SAVE', { status: 'paused' })], T)).toContain('coupon');
    expect(campaignProblems({ ...newCampaign('exit', 'e', 2), coupon: 'ONE' }, [coupon('ONE', { origin: 'popup' })], T)).toContain('coupon');
    expect(campaignProblems({ ...newCampaign('announce', 'a', 2), link: 'https://evil.example' }, [], T)).toContain('link');
    expect(campaignProblems({ ...newCampaign('announce', 'a', 2), cta: { ar: '', en: '' } }, [], T)).toContain('cta');
    expect(campaignProblems({ ...newCampaign('announce', 'a', 2), start: '2026-12-20', end: '2026-12-10' }, [], T)).toContain('dates');
    expect(campaignProblems({ ...newCampaign('signup', 's', 2), pct: 60 }, [], T)).toContain('pct');
  });
  it('an exit offer always runs on exit intent', () => {
    expect(rulesOf({ ...newCampaign('exit', 'e', 2), rules: { ...RULES_DEFAULTS, trigger: 'delay' } }).trigger).toBe('exit');
  });
  it('app problems are prefixed with the campaign id; at most 10 campaigns', () => {
    const many = { campaigns: Array.from({ length: 11 }, (_, i) => newCampaign('announce', `a${i}`, 2)) };
    expect(popupAppProblems(many, [], T)).toContain('*:count');
    expect(popupAppProblems({ campaigns: [{ ...newCampaign('signup', 's', 2), name: '' }] }, [], T)).toEqual(['s:name']);
  });
});

describe('popup campaigns: targeting and priority', () => {
  const welcome = migratePopup(undefined).campaigns[0];
  const ann = { ...newCampaign('announce', 'ann', 2), rules: { ...RULES_DEFAULTS, pages: ['home' as const] } };
  const big = { ...newCampaign('coupon', 'big', 3), coupon: 'SAVE', rules: { ...RULES_DEFAULTS, minCart: 30000, audience: 'returning' as const } };
  const app = { campaigns: [ann, big, welcome] };
  it('best priority first, paused and out-of-schedule left out', () => {
    expect(dueCampaigns(app, ctx()).map((c) => c.id)).toEqual([WELCOME_ID, 'ann']);
    expect(dueCampaigns({ campaigns: [{ ...welcome, active: false }, ann] }, ctx()).map((c) => c.id)).toEqual(['ann']);
    expect(dueCampaigns({ campaigns: [{ ...ann, start: '2026-12-20' }] }, ctx())).toEqual([]);
    expect(campaignState({ ...ann, end: '2026-12-01' }, T)).toBe('ended');
    expect(campaignState({ ...ann, start: '2026-12-20' }, T)).toBe('scheduled');
  });
  it('targets returning visitors with a big bag', () => {
    expect(dueCampaigns(app, ctx({ returning: true, cartValue: 30000 })).map((c) => c.id)).toEqual([WELCOME_ID, 'ann', 'big']);
    expect(dueCampaigns(app, ctx({ returning: true, cartValue: 100 })).map((c) => c.id)).not.toContain('big');
  });
  it('a visitor who signed up through any sign-up campaign is not asked again', () => {
    const other = { ...newCampaign('signup', 'other', 4) };
    expect(dueCampaigns({ campaigns: [welcome, other] }, ctx({ done: { [WELCOME_ID]: 'signup' } }))).toEqual([]);
  });
  it('shown this visit or within the cap is skipped', () => {
    expect(dueCampaigns(app, ctx({ shownVisit: [WELCOME_ID] })).map((c) => c.id)).toEqual(['ann']);
    expect(dueCampaigns(app, ctx({ shownAt: { ann: 9 * D } })).map((c) => c.id)).toEqual([WELCOME_ID]);
  });
});
