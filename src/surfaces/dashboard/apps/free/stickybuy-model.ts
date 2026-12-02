// Sticky buy button (free app «stickybuy»): rules only. On phones, once the page's own add-to-bag row has scrolled out
// of view, a bar stays at the bottom with the price and the same button. It never shows on wider screens, never for a
// product that cannot be bought, and never twice: it hides again when the real button is back in view.
export interface StickySettings {
  showPrice: boolean;
  showName: boolean;
  /** 'add' = add to bag; 'buy' = add and go straight to checkout. */
  action: 'add' | 'buy';
}
export const STICKY_DEFAULTS: StickySettings = { showPrice: true, showName: true, action: 'add' };
/** Phones only: below this viewport width (px), matching the store's `sm` breakpoint. */
export const PHONE_MAX = 640;

export function stickyProblems(_s: StickySettings): never[] { return []; }

/** Whether the bar should show right now. */
export function stickyVisible(o: { on: boolean; width: number; buttonInView: boolean; buyable: boolean }): boolean {
  return o.on && o.width < PHONE_MAX && !o.buttonInView && o.buyable;
}
