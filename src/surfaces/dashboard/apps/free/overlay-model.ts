// Display rules shared by the store's overlays (pop-up campaigns «popup» and the prize wheel «wheel»): which pages,
// which device, new or returning visitors, bag value, how often, and what opens it (delay, scroll depth, exit intent on
// desktop, number of pages viewed this visit). Plus the «one overlay at a time» guard: only one of them can be open,
// and after one closes the next waits a short cool-off so the shopper is never hit by two in a row. Pure rules only.

export type OverlayTrigger = 'delay' | 'exit' | 'scroll' | 'pages';
export type OverlayPage = 'home' | 'listing' | 'product' | 'cart' | 'content';
export const OVERLAY_PAGES: OverlayPage[] = ['home', 'listing', 'product', 'cart', 'content'];
export type OverlayDevice = 'all' | 'desktop' | 'mobile';
export type OverlayAudience = 'all' | 'new' | 'returning';

export interface DisplayRules {
  trigger: OverlayTrigger;
  delaySec: number;
  scrollPct: number;
  /** Pages viewed in this visit before it opens (trigger 'pages'). */
  pageCount: number;
  pages: OverlayPage[];
  device: OverlayDevice;
  audience: OverlayAudience;
  /** Only when the bag is worth at least this much, halalas (0 = any). */
  minCart: number;
  /** Show the same visitor again only after this many days (0 = once per visit). */
  capDays: number;
}
export const RULES_DEFAULTS: DisplayRules = { trigger: 'delay', delaySec: 8, scrollPct: 50, pageCount: 2, pages: ['home', 'listing', 'product'], device: 'all', audience: 'all', minCart: 0, capDays: 7 };

export type RulesError = 'delay' | 'scroll' | 'pageCount' | 'pages' | 'minCart' | 'cap';
const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
export function rulesProblems(r: DisplayRules): RulesError[] {
  const out: RulesError[] = [];
  if (r.trigger === 'delay' && !int(r.delaySec, 0, 300)) out.push('delay');
  if (r.trigger === 'scroll' && !int(r.scrollPct, 10, 100)) out.push('scroll');
  if (r.trigger === 'pages' && !int(r.pageCount, 1, 50)) out.push('pageCount');
  if (!r.pages.length) out.push('pages');
  if (!int(r.minCart, 0, 100_000_00)) out.push('minCart');
  if (!int(r.capDays, 0, 365)) out.push('cap');
  return out;
}

/** Page kind from the storefront path's first segment. Checkout, order, account and returns never show an overlay. */
export function pageKind(first: string | undefined): OverlayPage | null {
  if (first === undefined) return 'home';
  if (first === 'c' || first === 'search') return 'listing';
  if (first === 'p') return 'product';
  if (first === 'cart') return 'cart';
  if (first === 'page' || first === 'blog' || first === 'lp') return 'content';
  return null;
}

/** Phones have no exit intent: it falls back to 50% scroll depth. */
export const effectiveTrigger = (r: Pick<DisplayRules, 'trigger' | 'scrollPct'>, desktop: boolean): { trigger: OverlayTrigger; scrollPct: number } =>
  r.trigger === 'exit' && !desktop ? { trigger: 'scroll', scrollPct: 50 } : { trigger: r.trigger, scrollPct: r.scrollPct };

/** What the store knows about the visitor right now. */
export interface VisitorCtx {
  page: OverlayPage | null;
  desktop: boolean;
  returning: boolean;
  pagesThisVisit: number;
  /** Bag value, halalas. */
  cartValue: number;
  now: number;
  lastShownAt?: number;
  shownThisVisit?: boolean;
  /** Converted already (signed up, spun the wheel…): never shown again. */
  done?: boolean;
}

/** May this overlay arm for this visitor now? (Its trigger still decides the moment.) */
export function eligible(r: DisplayRules, v: VisitorCtx): boolean {
  if (!v.page || !r.pages.includes(v.page) || v.done || v.shownThisVisit) return false;
  if (r.device === 'desktop' && !v.desktop) return false;
  if (r.device === 'mobile' && v.desktop) return false;
  if (r.audience === 'new' && v.returning) return false;
  if (r.audience === 'returning' && !v.returning) return false;
  if (r.minCart > 0 && v.cartValue < r.minCart) return false;
  if (v.lastShownAt === undefined) return true;
  return r.capDays > 0 && v.now - v.lastShownAt >= r.capDays * 86_400_000;
}

/** Within the schedule (dates YYYY-MM-DD in Riyadh time; empty = open-ended). */
export const inSchedule = (start: string, end: string, today: string) => (!start || today >= start) && (!end || today <= end);
export const validDate = (s: string) => !s || (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)));

/** Has the trigger's moment come? */
export function triggerFires(r: Pick<DisplayRules, 'trigger' | 'delaySec' | 'scrollPct' | 'pageCount'>, desktop: boolean, s: { elapsedSec: number; scrolledPct: number; pagesThisVisit: number; exitIntent: boolean }): boolean {
  const t = effectiveTrigger(r, desktop);
  if (t.trigger === 'delay') return s.elapsedSec >= r.delaySec;
  if (t.trigger === 'scroll') return s.scrolledPct >= t.scrollPct;
  if (t.trigger === 'pages') return s.pagesThisVisit >= r.pageCount;
  return s.exitIntent;
}

/* ---------- One overlay at a time ---------- */

export interface OverlayGuard { open: string | null; closedAt: number }
/** After one overlay closes, the next may open only after this pause. */
export const COOL_OFF_MS = 30_000;
export const canOpen = (g: OverlayGuard, id: string, now: number) => g.open === id || (g.open === null && now - g.closedAt >= COOL_OFF_MS);
export const claim = (g: OverlayGuard, id: string, now: number): OverlayGuard | null => (canOpen(g, id, now) ? { open: id, closedAt: g.closedAt } : null);
export const release = (g: OverlayGuard, id: string, now: number): OverlayGuard => (g.open === id ? { open: null, closedAt: now } : g);

/** Of several candidates whose trigger fired together, the one with the best (lowest) priority number wins; ties by order. */
export function byPriority<T extends { priority: number }>(list: T[]): T[] {
  return list.map((x, i) => ({ x, i })).sort((a, b) => a.x.priority - b.x.priority || a.i - b.i).map((y) => y.x);
}
