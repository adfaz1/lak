// The shopper's side of the store overlays (pop-up campaigns, prize wheel, push prompt) in this browser: pages viewed
// this visit, new vs returning, when each overlay was last shown, what the visitor already did, and the shared
// «one overlay at a time» guard. Visit data lives in the tab session; the new/returning mark in localStorage (guarded).
import { useEffect } from 'react';
import { createStore } from '../../../../core/store';
import { pricedLines } from '../../../storefront/domain';
import { cartStore, liveCatalog } from '../../../storefront/state';
import { claim, effectiveTrigger, release, type DisplayRules, type OverlayGuard } from './overlay-model';

export interface OverlayVisit {
  pages: number;
  lastPath: string;
  guard: OverlayGuard;
  /** Overlay id → last shown (ms). Kept for the frequency cap. */
  shownAt: Record<string, number>;
  /** Overlay ids shown in this visit. */
  shownVisit: string[];
  /** Overlay id → what the visitor did (signed up, spun, revealed…): never shown again. */
  done: Record<string, string>;
}
export const overlayVisitStore = createStore.key('storefront.overlays')<OverlayVisit>(() => ({ pages: 0, lastPath: '\u0000', guard: { open: null, closedAt: 0 }, shownAt: {}, shownVisit: [], done: {} }));

/** Count a page view once per path change (several overlays call it; the first one counts). */
export function notePage(path: string): void {
  const v = overlayVisitStore.get();
  if (v.lastPath === path) return;
  overlayVisitStore.set({ ...v, lastPath: path, pages: v.pages + 1 });
}

let returningMemo: boolean | null = null;
/** A visitor who came in an earlier browser session (localStorage mark; blocked storage = treated as new). */
export function isReturning(): boolean {
  if (returningMemo !== null) return returningMemo;
  try {
    // The answer is fixed for the whole visit (tab session): set on its first page.
    const fixed = sessionStorage.getItem('lak.visitor.ret');
    if (fixed !== null) returningMemo = fixed === '1';
    else {
      returningMemo = !!localStorage.getItem('lak.visitor.first');
      if (!returningMemo) localStorage.setItem('lak.visitor.first', String(Date.now()));
      sessionStorage.setItem('lak.visitor.ret', returningMemo ? '1' : '0');
    }
  } catch { returningMemo = false; }
  return returningMemo;
}

export const isDesktop = () => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 1024px) and (pointer: fine)').matches;
export const bagValue = () => { try { return pricedLines(cartStore.get(), liveCatalog()).reduce((s, l) => s + l.amount, 0); } catch { return 0; } };

export function openOverlay(id: string): boolean {
  const v = overlayVisitStore.get();
  const g = claim(v.guard, id, Date.now());
  if (!g) return false;
  overlayVisitStore.set({ ...v, guard: g, shownAt: { ...v.shownAt, [id]: Date.now() }, shownVisit: v.shownVisit.includes(id) ? v.shownVisit : [...v.shownVisit, id] });
  return true;
}
export function closeOverlay(id: string): void {
  overlayVisitStore.set((v) => ({ ...v, guard: release(v.guard, id, Date.now()) }));
}
export const markDone = (id: string, what: string) => overlayVisitStore.set((v) => ({ ...v, done: { ...v.done, [id]: what } }));

/**
 * Wait for a trigger's moment and call `fire` (delay, scroll depth, exit intent on desktop, or the page count reached).
 * Returns the cleanup. Phones use 50% scroll instead of exit intent.
 */
export function arm(r: DisplayRules, fire: () => void): () => void {
  const t = effectiveTrigger(r, isDesktop());
  if (t.trigger === 'pages') {
    if (overlayVisitStore.get().pages < r.pageCount) return () => undefined;
    const h = window.setTimeout(fire, 600); return () => window.clearTimeout(h);
  }
  if (t.trigger === 'delay') { const h = window.setTimeout(fire, r.delaySec * 1000); return () => window.clearTimeout(h); }
  if (t.trigger === 'scroll') {
    const on = () => { const h = document.documentElement; const max = h.scrollHeight - h.clientHeight; if (max <= 0 || (h.scrollTop / max) * 100 >= t.scrollPct) fire(); };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }
  const onOut = (e: MouseEvent) => { if (!e.relatedTarget && e.clientY <= 0) fire(); };
  document.addEventListener('mouseout', onOut);
  return () => document.removeEventListener('mouseout', onOut);
}

/** Arm one overlay while `armed` (re-armed when `deps` change). */
export function useTrigger(armed: boolean, r: DisplayRules, fire: () => void, deps: unknown[]): void {
  useEffect(() => (armed ? arm(r, fire) : undefined), [armed, r.trigger, r.delaySec, r.scrollPct, r.pageCount, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}

// A fresh page load means nothing is on screen: drop a guard left open by a reload while an overlay was showing.
if (overlayVisitStore.get().guard.open) overlayVisitStore.set((v) => ({ ...v, guard: { open: null, closedAt: v.guard.closedAt } }));
