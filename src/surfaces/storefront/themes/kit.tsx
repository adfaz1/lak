// ThemeKit: the one door a theme has to the store (contract.ts → ThemeKit). Built from the storefront's live data
// and the free apps, so a theme never imports stores, the router or app code. Also the active-theme context the
// storefront provides (published theme for shoppers, the requested theme inside a dashboard preview).
import { createContext, useContext, type ReactNode } from 'react';
import { ThemeAppsCtx } from './theme-apps';
import { Heart, Star } from 'lucide-react';
import { navigate } from '../../../core/router';
import { cn, useTx } from '../../../ds/ui';
import { useToast } from '../../../ds/kit';
import { reviewsStore, settingsStore, themeStore } from '../../merchant/stores';
import type { StoreIdentity, ThemeState } from '../../merchant/workspace';
import { shopperView } from '../../dashboard/storefront/model';
import { addToCart, colorInfo, fromPrice, hasPriceRange, inStock, itemCount, type Product } from '../domain';
import { Price, ProductPhoto, Swatch, WRAP, to, useS } from '../kit';
import { hasPhoto } from '../photos';
import { cartStore, toggleWish } from '../state';
import { liveIdentity } from '../theme';
import { useWishIds } from '../../dashboard/apps/free/wishlist-hooks';
import { useHolidayPause } from '../../dashboard/apps/free/hours-store';
import { BadgeChip, useProductBadge } from '../../dashboard/apps/free/badges-store';
import { StoreCardSwatches } from '../../dashboard/apps/free/swatches-store';
import { CompareToggle } from '../../dashboard/apps/free/compare-store';
import { StoreTryOnButton, StoreTryOnCard, openTryOn, setupOf, useTryOnSettings } from '../../dashboard/apps/free/tryon-store';
import { KIND_CTA, TRYON_KINDS } from '../tryon/config';
import type { AddResult, ThemeApp, ThemeDesign, ThemeKit, ThemeLinks } from './contract';
import { BASE_DESIGN, loadedTheme, themeIdOf } from './registry';

/* ───────────── Active theme ───────────── */

export interface PreviewInfo { source: 'draft' | 'theme'; themeId: string }
export interface SfTheme {
  design: ThemeDesign;
  /** The theme state to render as "live": the published one, or a preview's draft. */
  state: ThemeState;
  identity: StoreIdentity;
  /** Set inside a dashboard preview (never for shoppers). */
  preview: PreviewInfo | null;
}
const SfThemeCtx = createContext<SfTheme | null>(null);
const NO_APPS: readonly ThemeApp[] = [];
export const SfThemeProvider = ({ value, children }: { value: SfTheme; children: ReactNode }) => (
  <SfThemeCtx.Provider value={value}><ThemeAppsCtx.Provider value={value.design.apps ?? NO_APPS}>{children}</ThemeAppsCtx.Provider></SfThemeCtx.Provider>
);
/** The theme the storefront is wearing. Outside the storefront provider: the published theme if loaded, else base. */
export function useSfTheme(): SfTheme {
  const ctx = useContext(SfThemeCtx);
  const state = themeStore.use();
  if (ctx) return ctx;
  const identity = liveIdentity(state);
  return { design: loadedTheme(themeIdOf(identity)) ?? BASE_DESIGN, state, identity, preview: null };
}

/* ───────────── Kit ───────────── */

export const links: ThemeLinks = {
  home: () => to(), all: () => to('/c/all'), category: (id) => to(`/c/${id}`), product: (id, q) => to(`/p/${id}`, q),
  search: (q) => to('/search', { q: q || undefined }), cart: () => to('/cart'), checkout: () => to('/checkout'), account: () => to('/account'),
  wishlist: () => to('/wishlist'), track: () => to('/track'), page: (slug) => to(`/page/${slug}`),
  resolve: (x) => (x.startsWith('/') ? to(x) : x),
};

/** Real published reviews of one product (never invented): average and count, or null. */
export function ratingOf(reviews: { kind: string; productId: string; status: string; rating?: number }[], productId: string): { avg: number; count: number } | null {
  const rs = reviews.filter((r) => r.kind === 'review' && r.status === 'published' && r.productId === productId && typeof r.rating === 'number');
  if (!rs.length) return null;
  return { avg: Math.round((rs.reduce((n, r) => n + (r.rating ?? 0), 0) / rs.length) * 10) / 10, count: rs.length };
}

/** The one variant a quick add would put in the bag, when nothing needs choosing. */
export function quickVariant(p: Product) {
  if (p.x?.type === 'booking') return undefined;
  return p.variants.length === 1 ? p.variants[0] : undefined;
}

function KitBadge({ p, className }: { p: Product; className?: string }) {
  const { t } = useS();
  const badge = useProductBadge(p);
  const out = !inStock(p);
  if (!out && badge !== undefined) return <BadgeChip kind={badge} className={className} />;
  if (!out && !p.compareAt) return null;
  return <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold', out ? 'bg-surface/95 text-fg' : 'bg-red-700 text-white', className)}>{out ? t.soldOut : t.sale}</span>;
}
function KitWish({ p, className }: { p: Product; className?: string }) {
  const { t, l } = useS();
  const on = useWishIds().includes(p.id);
  const name = l(p.name);
  return (
    <button type="button" aria-pressed={on} aria-label={on ? t.wishOff(name) : t.wishFor(name)} onClick={() => toggleWish(p.id)}
      className={cn('grid size-10 place-items-center rounded-full bg-surface/85 text-fg backdrop-blur transition-colors hover:bg-surface', className)}>
      <Heart className={cn('size-[18px]', on && 'fill-current text-brand-700 dark:text-brand-300')} aria-hidden="true" />
    </button>
  );
}
function KitCardApps({ p }: { p: Product }) {
  return <><StoreCardSwatches p={p} /><CompareToggle p={p} card /><StoreTryOnCard p={p} /></>;
}
function KitStars({ productId, className }: { productId: string; className?: string }) {
  const { lang } = useS();
  const r = ratingOf(reviewsStore.use(), productId);
  if (!r) return null;
  const label = lang === 'ar' ? `${r.avg} من 5، ${r.count} تقييم` : `${r.avg} out of 5, ${r.count} review${r.count === 1 ? '' : 's'}`;
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs text-muted', className)} aria-label={label} role="img">
      <Star className="size-3.5 fill-current text-amber-500" aria-hidden="true" /><span className="tabular-nums" aria-hidden="true">{r.avg} ({r.count})</span>
    </span>
  );
}

/** The kit for the current render. Cheap: build it in any slot (slots also receive it as the `kit` prop). */
export function useThemeKit(): ThemeKit {
  const s = useS();
  const tx = useTx();
  const toast = useToast();
  const cart = cartStore.use();
  const wish = useWishIds();
  const reviews = reviewsStore.use();
  const holiday = useHolidayPause();
  const tryOnSettings = useTryOnSettings();
  const tryKind = (p: Product) => setupOf(tryOnSettings, p)?.kind ?? null;
  const canOrder = shopperView(settingsStore.use().status) === 'open' && !holiday;
  const addToBag = (p: Product, qty = 1): AddResult => {
    if (!inStock(p)) return 'sold-out';
    if (!canOrder) return 'closed';
    const v = quickVariant(p);
    if (!v) return 'choose';
    if (v.stock <= 0) return 'sold-out';
    const inBag = cartStore.get().lines.find((x) => x.vid === v.id)?.qty ?? 0;
    const room = v.stock - inBag;
    if (room <= 0) return 'max';
    const n = Math.max(p.x?.limits?.min ?? 1, Math.min(qty, room, p.x?.limits?.max ?? 10));
    cartStore.set((c) => addToCart(c, v.id, n, v.stock));
    toast({ tone: 'ok', text: `${s.t.added} · ${s.l(p.name)}`, action: { label: s.t.viewBag, run: () => navigate(links.cart()) } });
    return 'added';
  };
  return {
    lang: s.lang, dir: s.lang === 'ar' ? 'rtl' : 'ltr', t: s.t, l: s.l, tx, money: s.m, href: links,
    bagCount: itemCount(cart), canOrder, addToBag, quickAdd: (p) => !!quickVariant(p) && inStock(p),
    isWished: (id) => wish.includes(id), toggleWish,
    soldOut: (p) => !inStock(p), onSale: (p) => !!p.compareAt && p.compareAt > fromPrice(p),
    discountPct: (p) => (p.compareAt && p.compareAt > fromPrice(p) ? Math.round((1 - fromPrice(p) / p.compareAt) * 100) : null),
    fromPrice, hasRange: hasPriceRange,
    colors: (p) => p.colors.map((c) => ({ id: c, name: s.l(colorInfo(c).name), hex: colorInfo(c).hex })),
    hasPhoto, rating: (id) => ratingOf(reviews, id),
    tryOn: {
      kinds: TRYON_KINDS, available: tryKind,
      label: (p) => { const k = tryKind(p); return k ? s.l(KIND_CTA[k]) : null; },
      open: (p, vid) => { if (tryKind(p)) openTryOn(p, vid); },
      Button: StoreTryOnButton,
    },
    ui: { Price, Photo: ProductPhoto, Badge: KitBadge, WishButton: KitWish, CardApps: KitCardApps, Stars: KitStars, Swatch, cn, wrap: WRAP },
  };
}
