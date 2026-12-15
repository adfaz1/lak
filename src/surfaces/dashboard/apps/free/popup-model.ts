// Welcome pop-up (free app): rules only. When it shows (delay, exit intent on desktop, scroll depth), how often, on
// which pages; a sign-up needs an email or a Saudi mobile AND an explicit consent tick. Each sign-up gets its own
// single-use coupon (merchant/growth.ts Coupon, origin 'popup') and is added to customers with the consent flag.
import type { L, Order } from '../../../merchant/domain';
import { total } from '../../../merchant/domain';
import { hashOf, type Coupon } from '../../../merchant/growth';
import type { Customer } from '../../../merchant/workspace';
import { mobileKey, validEmail } from './livechat-model';

import { OVERLAY_PAGES, RULES_DEFAULTS, eligible as eligibleRules, inSchedule, pageKind as overlayPageKind, rulesProblems, validDate, type DisplayRules, type OverlayPage, type RulesError, type VisitorCtx } from './overlay-model';

export type PopupTrigger = 'delay' | 'exit' | 'scroll';
export type PopupPage = OverlayPage;
export const POPUP_PAGES: PopupPage[] = OVERLAY_PAGES;

export interface PopupSettings {
  trigger: PopupTrigger;
  delaySec: number;
  scrollPct: number;
  /** Show again to the same visitor only after this many days (0 = once per visit). */
  capDays: number;
  pages: PopupPage[];
  /** Welcome discount, percent. */
  pct: number;
  validDays: number;
  /** Minimum bag value for the welcome code, halalas (0 = none). */
  minSpend: number;
  channel: 'email' | 'mobile';
  headline: L;
}
export const POPUP_DEFAULTS: PopupSettings = {
  trigger: 'delay', delaySec: 8, scrollPct: 50, capDays: 7, pages: ['home', 'listing', 'product'], pct: 10, validDays: 14, minSpend: 0, channel: 'email',
  headline: { ar: 'خصم ترحيبي لأول طلب', en: 'A welcome discount on your first order' },
};

export type PopupError = 'delay' | 'scroll' | 'cap' | 'pages' | 'pct' | 'valid' | 'headline';
export function popupProblems(s: PopupSettings): PopupError[] {
  const out: PopupError[] = [];
  const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  if (s.trigger === 'delay' && !int(s.delaySec, 0, 300)) out.push('delay');
  if (s.trigger === 'scroll' && !int(s.scrollPct, 10, 100)) out.push('scroll');
  if (!int(s.capDays, 0, 365)) out.push('cap');
  if (!s.pages.length) out.push('pages');
  if (!int(s.pct, 1, 50)) out.push('pct');
  if (!int(s.validDays, 1, 90)) out.push('valid');
  if (!s.headline.ar.trim() || !s.headline.en.trim() || s.headline.ar.length > 80 || s.headline.en.length > 80) out.push('headline');
  return out;
}

/** Page kind from the storefront path's first segment. Checkout, order, account and returns never show it. */
export const pageKind = overlayPageKind;

/** On phones there is no exit intent: the pop-up falls back to the scroll trigger at 50%. */
export const effectiveTrigger = (s: Pick<PopupSettings, 'trigger' | 'scrollPct'>, desktop: boolean): { trigger: PopupTrigger; scrollPct: number } =>
  s.trigger === 'exit' && !desktop ? { trigger: 'scroll', scrollPct: 50 } : { trigger: s.trigger, scrollPct: s.scrollPct };

/** May the pop-up arm on this page for this visitor now (frequency cap, signed up already, page list)? */
export function mayShow(s: Pick<PopupSettings, 'pages' | 'capDays'>, v: { page: PopupPage | null; lastShownAt?: number; signedUp?: boolean; shownThisVisit?: boolean }, now: number): boolean {
  if (!v.page || !s.pages.includes(v.page) || v.signedUp || v.shownThisVisit) return false;
  if (v.lastShownAt === undefined) return true;
  return s.capDays > 0 && now - v.lastShownAt >= s.capDays * 86_400_000;
}

export type SignupError = 'contact' | 'consent';
export function signupProblems(channel: PopupSettings['channel'], contact: string, consent: boolean): SignupError[] {
  const out: SignupError[] = [];
  if (channel === 'email' ? !validEmail(contact) : !mobileKey(contact)) out.push('contact');
  if (!consent) out.push('consent');
  return out;
}

export const plusDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** Single-use code: "HI" + 6 letters/digits (no 0/O/1/I), stable for a seed. */
export function welcomeCode(seed: string, taken: string[]): string {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let n = 0; ; n++) {
    let h = hashOf(`${seed}#${n}`), out = 'HI';
    for (let i = 0; i < 6; i++) { out += A[h % A.length]; h = Math.floor(h / A.length) || hashOf(out); }
    if (!taken.includes(out)) return out;
  }
}

export interface Signup { code: string; customerId: string; channel: 'email' | 'mobile'; at: number; created: boolean; /** Campaign it came from (absent on sign-ups made before campaigns = the welcome campaign). */ campaign?: string }
export interface SignupResult { customers: Customer[]; coupons: Coupon[]; signup: Signup; repeat: boolean }

/**
 * A visitor signs up. An existing customer (same email or mobile) gets the consent flag turned on; a new one is added
 * with only that consent. A visitor who already has a welcome code gets the same one back (no second discount).
 */
export function signUp(state: { customers: Customer[]; coupons: Coupon[]; signups: Signup[] }, s: Pick<PopupSettings, 'channel' | 'pct' | 'validDays' | 'minSpend'>, contact: string, now: number, today: string, campaign?: string): SignupResult {
  const hit = findByContact(state.customers, s.channel, contact);
  const prior = hit && state.signups.find((x) => x.customerId === hit.id);
  if (hit && prior) return { customers: state.customers, coupons: state.coupons, signup: prior, repeat: true };
  const u = upsertConsent(state.customers, s.channel, contact, today);
  const code = welcomeCode(`${u.customer.id}:${now}`, state.coupons.map((c) => c.code));
  const coupon: Coupon = { code, type: 'percent', value: s.pct, minSpend: s.minSpend, limitTotal: 1, limitPerCustomer: 1, used: 0, starts: today, ends: plusDays(today, s.validDays), status: 'active', origin: 'popup' };
  return { customers: u.customers, coupons: [...state.coupons, coupon], signup: { code, customerId: u.customer.id, channel: s.channel, at: now, created: u.created, ...(campaign ? { campaign } : {}) }, repeat: false };
}

/** The customer with this email (case-insensitive) or Saudi mobile (last nine digits), if any. */
export function findByContact(customers: Customer[], channel: 'email' | 'mobile', contact: string): Customer | undefined {
  const email = channel === 'email' ? contact.trim().toLowerCase() : '';
  const key = channel === 'mobile' ? mobileKey(contact) ?? '' : '';
  return customers.find((c) => (email && c.email.toLowerCase() === email) || (key && c.phone.replace(/\D/g, '').slice(-9) === key));
}

/**
 * The store's subscriber list is the customer list with its consent flags (shared by the pop-up and the prize wheel).
 * An existing customer (same email or mobile) gets that consent turned on; a new one is added with only that consent.
 */
export function upsertConsent(customers: Customer[], channel: 'email' | 'mobile', contact: string, today: string): { customers: Customer[]; customer: Customer; created: boolean } {
  const hit = findByContact(customers, channel, contact);
  if (hit) {
    const c = { ...hit, consent: { ...hit.consent, [channel === 'email' ? 'email' : 'sms']: true } };
    return { customers: customers.map((x) => (x.id === c.id ? c : x)), customer: c, created: false };
  }
  const email = channel === 'email' ? contact.trim().toLowerCase() : '';
  const key = channel === 'mobile' ? mobileKey(contact) ?? '' : '';
  const n = customers.reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, '')) || 0), 1000) + 1;
  const label = channel === 'email' ? email.split('@')[0] : `05${key.slice(1, 3)}••••${key.slice(-2)}`;
  const customer: Customer = {
    id: `C-${n}`, name: { ar: label, en: label }, city: { ar: '', en: '' }, email, phone: key ? `+966 ${key.slice(0, 2)} ${key.slice(2, 5)} ${key.slice(5)}` : '',
    consent: { email: channel === 'email', sms: channel === 'mobile' }, since: today,
  };
  return { customers: [...customers, customer], customer, created: true };
}

export interface PopupStats { signups: number; newCustomers: number; used: number; revenue: number; orders: number }
/** Sign-ups, codes used and revenue of the orders that used a welcome code (after refunds are not deducted here). */
export function popupStats(signups: Signup[], coupons: Coupon[], orders: Order[]): PopupStats {
  const codes = new Set(signups.map((x) => x.code));
  const used = coupons.filter((c) => codes.has(c.code) && c.used > 0).length;
  const paid = orders.filter((o) => o.coupon && codes.has(o.coupon) && (o.pay === 'paid' || o.pay === 'partially_refunded') && !o.cancelled);
  return { signups: signups.length, newCustomers: signups.filter((x) => x.created).length, used, revenue: paid.reduce((s, o) => s + total(o), 0), orders: paid.length };
}

/* ───────────── Pop-up campaigns ───────────── */
// The app runs several pop-ups, each with its own type, content, display rules, schedule and priority. Only one shows
// at a time (shared guard with the prize wheel, overlay-model.ts). The single welcome pop-up configured before
// campaigns existed becomes the first campaign (`migratePopup`), keeping its settings and its sign-ups.

export type CampaignType = 'signup' | 'announce' | 'coupon' | 'exit';
export const CAMPAIGN_TYPES: CampaignType[] = ['signup', 'announce', 'coupon', 'exit'];

export interface PopupCampaign {
  id: string;
  name: string;
  type: CampaignType;
  active: boolean;
  /** 1 = first. Decides which one shows when two are due together. */
  priority: number;
  headline: L;
  body: L;
  /** Sign-up: welcome discount % and its validity, minimum spend (halalas) and the contact asked for. */
  pct: number;
  validDays: number;
  minSpend: number;
  channel: 'email' | 'mobile';
  /** Coupon reveal / exit offer: one of the store's own active coupon codes. */
  coupon: string;
  /** Announcement: button text and where it goes (a store path such as /c/abayas, or empty for no button). */
  cta: L;
  link: string;
  rules: DisplayRules;
  /** Schedule, YYYY-MM-DD in Riyadh time (empty = no limit). */
  start: string;
  end: string;
}
export interface PopupApp { campaigns: PopupCampaign[] }

export const WELCOME_ID = 'welcome';
const BLANK = { ar: '', en: '' };
export function newCampaign(type: CampaignType, id: string, priority: number): PopupCampaign {
  const base: PopupCampaign = {
    id, name: '', type, active: true, priority, headline: BLANK, body: BLANK, pct: 10, validDays: 14, minSpend: 0, channel: 'email', coupon: '', cta: BLANK, link: '',
    rules: { ...RULES_DEFAULTS }, start: '', end: '',
  };
  if (type === 'signup') return { ...base, name: 'نافذة اشتراك', headline: { ar: 'خصم ترحيبي لأول طلب', en: 'A welcome discount on your first order' } };
  if (type === 'announce') return { ...base, name: 'إعلان', headline: { ar: 'وصل الجديد', en: 'New arrivals are in' }, cta: { ar: 'تسوّق الآن', en: 'Shop now' }, link: '/search' };
  if (type === 'coupon') return { ...base, name: 'كشف كوبون', headline: { ar: 'هدية لك: كود خصم', en: 'A gift for you: a discount code' } };
  return { ...base, name: 'عرض قبل المغادرة', headline: { ar: 'قبل أن تغادر', en: 'Before you go' }, rules: { ...RULES_DEFAULTS, trigger: 'exit', pages: ['product', 'cart'] } };
}

/** The welcome campaign built from the single pop-up's settings (before campaigns). */
export function welcomeFrom(legacy: PopupSettings): PopupCampaign {
  return {
    ...newCampaign('signup', WELCOME_ID, 1), name: 'نافذة الترحيب', headline: legacy.headline, pct: legacy.pct, validDays: legacy.validDays, minSpend: legacy.minSpend, channel: legacy.channel,
    rules: { ...RULES_DEFAULTS, trigger: legacy.trigger, delaySec: legacy.delaySec, scrollPct: legacy.scrollPct, pages: legacy.pages, capDays: legacy.capDays },
  };
}
/** Saved settings in either shape → campaigns. Already-migrated settings pass through unchanged. */
export function migratePopup(raw: Record<string, unknown> | undefined): PopupApp {
  if (raw && Array.isArray(raw.campaigns)) return { campaigns: raw.campaigns as PopupCampaign[] };
  return { campaigns: [welcomeFrom({ ...POPUP_DEFAULTS, ...((raw ?? {}) as Partial<PopupSettings>) })] };
}

export type CampaignError = 'name' | 'headline' | 'body' | 'pct' | 'valid' | 'coupon' | 'link' | 'cta' | 'dates' | 'priority' | RulesError;
/** A coupon a pop-up may show: the store's own (not one-person) code, active, not automatic and not over its limit. */
export const showableCoupon = (c: Coupon, today: string) => !c.origin && !c.auto && c.status === 'active' && c.starts <= today && (!c.ends || c.ends >= today) && (c.limitTotal === null || c.used < c.limitTotal);

export function campaignProblems(c: PopupCampaign, coupons: Coupon[], today: string): CampaignError[] {
  const out: CampaignError[] = [];
  const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  if (!c.name.trim() || c.name.length > 40) out.push('name');
  if (!c.headline.ar.trim() || !c.headline.en.trim() || c.headline.ar.length > 80 || c.headline.en.length > 80) out.push('headline');
  if (c.body.ar.length > 200 || c.body.en.length > 200) out.push('body');
  if (!int(c.priority, 1, 99)) out.push('priority');
  if (c.type === 'signup') {
    if (!int(c.pct, 1, 50)) out.push('pct');
    if (!int(c.validDays, 1, 90)) out.push('valid');
  }
  if ((c.type === 'coupon' || c.type === 'exit') && !coupons.some((k) => k.code === c.coupon && showableCoupon(k, today))) out.push('coupon');
  if (c.type === 'announce') {
    if (c.link && !/^\/[\w\-/?=&.%]*$/.test(c.link)) out.push('link');
    if (c.link && (!c.cta.ar.trim() || !c.cta.en.trim() || c.cta.ar.length > 30 || c.cta.en.length > 30)) out.push('cta');
  }
  if (!validDate(c.start) || !validDate(c.end) || (c.start && c.end && c.end < c.start)) out.push('dates');
  out.push(...rulesProblems(c.type === 'exit' ? { ...c.rules, trigger: 'exit' } : c.rules));
  return out;
}
/** Problems of the whole app as `<campaign id>:<error>` (for the save bar). At most 10 campaigns. */
export function popupAppProblems(a: PopupApp, coupons: Coupon[], today: string): string[] {
  const out = a.campaigns.flatMap((c) => campaignProblems(c, coupons, today).map((e) => `${c.id}:${e}`));
  if (a.campaigns.length > 10) out.push('*:count');
  return out;
}

/** The rules a campaign really runs with (an exit offer always opens on exit intent). */
export const rulesOf = (c: PopupCampaign): DisplayRules => (c.type === 'exit' ? { ...c.rules, trigger: 'exit' } : c.rules);

export type CampaignState = 'live' | 'paused' | 'scheduled' | 'ended';
export function campaignState(c: PopupCampaign, today: string): CampaignState {
  if (!c.active) return 'paused';
  if (c.start && today < c.start) return 'scheduled';
  if (c.end && today > c.end) return 'ended';
  return 'live';
}

/** Campaigns that may arm for this visitor now, best priority first. `done` = campaign ids the visitor converted on. */
export function dueCampaigns(a: PopupApp, v: Omit<VisitorCtx, 'done' | 'lastShownAt' | 'shownThisVisit'> & { today: string; shownAt: Record<string, number>; shownVisit: string[]; done: Record<string, string> }): PopupCampaign[] {
  return [...a.campaigns]
    .filter((c) => c.active && inSchedule(c.start, c.end, v.today))
    .filter((c) => eligibleCampaign(c, v))
    .sort((x, y) => x.priority - y.priority || a.campaigns.indexOf(x) - a.campaigns.indexOf(y));
}
function eligibleCampaign(c: PopupCampaign, v: Omit<VisitorCtx, 'done' | 'lastShownAt' | 'shownThisVisit'> & { shownAt: Record<string, number>; shownVisit: string[]; done: Record<string, string> }): boolean {
  // A sign-up campaign is done for anyone who already signed up through any sign-up campaign.
  const done = !!v.done[c.id] || (c.type === 'signup' && Object.values(v.done).includes('signup'));
  return eligibleRules(rulesOf(c), { ...v, lastShownAt: v.shownAt[c.id], shownThisVisit: v.shownVisit.includes(c.id), done });
}

export interface CampaignCounts { views: number; closes: number; conversions: number }
export type CampaignLog = Record<string, CampaignCounts>;
/** What counts as a conversion per type. */
export const CONVERSION: Record<CampaignType, L> = {
  signup: { ar: 'اشتراك', en: 'Sign-up' }, announce: { ar: 'ضغطة على الزر', en: 'Button click' },
  coupon: { ar: 'كشف الكود', en: 'Code revealed' }, exit: { ar: 'تطبيق الكود على الحقيبة', en: 'Code applied to bag' },
};
export const bumpLog = (log: CampaignLog, id: string, k: keyof CampaignCounts): CampaignLog => {
  const c = log[id] ?? { views: 0, closes: 0, conversions: 0 };
  return { ...log, [id]: { ...c, [k]: c[k] + 1 } };
};
export const rate = (c: CampaignCounts | undefined) => (c && c.views ? Math.round((c.conversions / c.views) * 1000) / 10 : 0);
/** Paid orders that used a code shown by this campaign (its welcome codes, or the coupon it reveals). */
export function campaignOrders(c: PopupCampaign, signups: Signup[], orders: Order[]): { orders: number; revenue: number } {
  const codes = new Set(c.type === 'signup' ? signups.filter((x) => (x.campaign ?? WELCOME_ID) === c.id).map((x) => x.code) : c.coupon ? [c.coupon] : []);
  const paid = orders.filter((o) => o.coupon && codes.has(o.coupon) && (o.pay === 'paid' || o.pay === 'partially_refunded') && !o.cancelled);
  return { orders: paid.length, revenue: paid.reduce((s, o) => s + total(o), 0) };
}
