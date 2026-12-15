// Side cart (free app «sidecart»): rules only. When on, adding to the bag anywhere in the store (or tapping the bag
// icon) opens a drawer with the real bag. Quantities follow the store's own limits (stock and the per-line maximum),
// free-delivery progress reuses the bar app's threshold rules, suggestions come from the recommendations model, and
// the drawer takes part in the store's «one overlay at a time» guard. Pure functions; the drawer is sidecart-store.tsx.
import { MAX_QTY, type Cart, type CartLine } from '../../../storefront/domain';
import { progressOf } from './bar-model';
import type { OverlayGuard } from './overlay-model';

export type SideCartOpen = 'add' | 'icon';
export interface SideCartSettings {
  /** 'add' = opens after every add to the bag and from the bag icon; 'icon' = only from the bag icon. */
  open: SideCartOpen;
  suggest: boolean;
  note: boolean;
  /** Short lines the merchant writes (returns, payment, delivery). Shown as written; nothing is added for them. */
  trust: string[];
}
export const SIDECART_DEFAULTS: SideCartSettings = { open: 'add', suggest: true, note: true, trust: [] };
export const MAX_TRUST = 4;
export const TRUST_LEN = 80;
export const NOTE_LEN = 300;
export const MAX_SUGGEST = 3;

export type SideCartError = 'trustEmpty' | 'trustLong' | 'trustMany';
export function sidecartProblems(s: SideCartSettings): SideCartError[] {
  const out: SideCartError[] = [];
  if (s.trust.some((t) => !t.trim())) out.push('trustEmpty');
  if (s.trust.some((t) => t.trim().length > TRUST_LEN)) out.push('trustLong');
  if (s.trust.length > MAX_TRUST) out.push('trustMany');
  return out;
}

/** The most a line can hold: what is in stock, never more than the store's per-line maximum. */
export const lineMax = (stock: number) => Math.max(0, Math.min(stock, MAX_QTY));

/**
 * One tap on − or +. Going below 1 removes the line; going above the limit stays at the limit and says so.
 */
export function stepQty(qty: number, delta: number, stock: number): { qty: number; removed: boolean; capped: boolean } {
  const max = lineMax(stock);
  const want = qty + delta;
  if (want <= 0 || max === 0) return { qty: 0, removed: true, capped: false };
  if (want > max) return { qty: max, removed: false, capped: true };
  return { qty: want, removed: false, capped: false };
}

/** Lines whose quantity went up between two bags (an add), with how many were added; the last one is the latest add. */
export function addedLines(prev: Cart, next: Cart): CartLine[] {
  const before = new Map(prev.lines.map((l) => [l.vid, l.qty]));
  return next.lines.flatMap((l) => { const d = l.qty - (before.get(l.vid) ?? 0); return d > 0 ? [{ vid: l.vid, qty: d }] : []; });
}

/** Store pages where the drawer may open by itself (never on the bag, checkout, order, account or returns pages). */
export function drawerPage(first: string | undefined): boolean {
  return first === undefined || ['c', 'search', 'p', 'page', 'blog', 'lp', 'compare', 'wishlist', 'branches'].includes(first);
}

/** Should an add open the drawer now? */
export function opensOnAdd(s: Pick<SideCartSettings, 'open'>, ctx: { added: number; page: string | undefined; open: boolean; otherOverlay: boolean }): boolean {
  return s.open === 'add' && ctx.added > 0 && !ctx.open && !ctx.otherOverlay && drawerPage(ctx.page);
}

/**
 * The drawer opens because the shopper acted (added, or tapped the bag), so it does not wait for the pop-ups'
 * cool-off; it never opens over another overlay (pop-up, wheel, push prompt) that is showing. Null = do not open.
 */
export function userClaim(g: OverlayGuard, id: string): OverlayGuard | null {
  if (g.open && g.open !== id) return null;
  return { open: id, closedAt: g.closedAt };
}

export type FreeShip = { kind: 'none' } | { kind: 'coupon' } | { kind: 'progress'; left: number; pct: number; reached: boolean; from: number };
/** Free-delivery progress of the bag's goods (after discounts) against the threshold, or a free-delivery coupon. */
export function freeShipState(goods: number, th: { from: number } | undefined, couponFreeShip: boolean): FreeShip {
  if (couponFreeShip) return { kind: 'coupon' };
  if (!th) return { kind: 'none' };
  return { kind: 'progress', ...progressOf(goods, th.from), from: th.from };
}

/** Trust lines as the shopper sees them: trimmed, empty lines dropped, at most MAX_TRUST. */
export const shownTrust = (lines: string[]) => lines.map((t) => t.trim()).filter(Boolean).slice(0, MAX_TRUST);

export interface SideCartEvent { kind: 'open' | 'checkout' | 'suggest'; at: number; how?: 'add' | 'icon'; productId?: string; sku?: string }
/** What the drawer did in this session: opens (by add / icon), checkout clicks, suggestions added, and the rate. */
export function sidecartStats(events: SideCartEvent[]): { opens: number; byAdd: number; byIcon: number; checkouts: number; suggested: number; checkoutRate: number | null } {
  const opens = events.filter((e) => e.kind === 'open');
  const checkouts = events.filter((e) => e.kind === 'checkout').length;
  return {
    opens: opens.length, byAdd: opens.filter((e) => e.how === 'add').length, byIcon: opens.filter((e) => e.how === 'icon').length,
    checkouts, suggested: events.filter((e) => e.kind === 'suggest').length, checkoutRate: opens.length ? checkouts / opens.length : null,
  };
}
