// Virtual try-on in the online store (free app «tryon», only when installed and on). This file is light on purpose:
// it reads the settings and shows the «جرّبيه على وجهك» button; the panel, the studio and the face tracker load only
// when a shopper presses it. Themes reach it through `kit.tryOn` (themes/kit.tsx), the base product page and the
// product cards (`ui.CardApps`) get it automatically.
import { lazy, Suspense, useEffect, type MouseEvent } from 'react';
import { ScanFace } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { cn, useTx } from '../../../../ds/ui';
import { to, useS } from '../../../storefront/kit';
import { useCatalog } from '../../../storefront/data';
import type { Product } from '../../../storefront/domain';
import { KIND_CTA, TRYON_KINDS, isTryOnKind, type ProductTryOn, type TryOnKind, type TryOnSettings } from '../../../storefront/tryon/config';
import { freeAppsStore, isOn } from './registry';
import { countShown, settingsOf } from './store-runtime';
import { bump } from './product-runtime';
import { TRYON_APP_DEFAULTS } from './tryon-model';
import { tryOnFramesStore } from './tryon-frames';
import { useCompare } from './compare-store';
import { useThemeApps } from '../../../storefront/themes/theme-apps';

const Panel = lazy(() => import('../../../storefront/tryon/Panel'));

/** The app's settings when installed and on; with a theme built around try-on (ThemeMeta.apps), its ready setup
 *  while the merchant has never installed it (a paused app stays off). Else null. */
export function useTryOnSettings(): TryOnSettings | null {
  const apps = freeAppsStore.use();
  const themeWants = useThemeApps().includes('tryon');
  if (isOn(apps, 'tryon')) return settingsOf(apps, 'tryon', TRYON_APP_DEFAULTS);
  return themeWants && !apps.tryon ? TRYON_APP_DEFAULTS : null;
}
/** A product's try-on setup in these settings, or null (not set up, digital, or an unknown kind). */
export function setupOf(s: TryOnSettings | null, p: Pick<Product, 'id' | 'digital'>): ProductTryOn | null {
  const c = s?.products?.[p.id];
  return c && !p.digital && isTryOnKind(c.kind) ? c : null;
}
/** `available(p)`: the try-on kind for a product, or null when the app is off or the product isn't set up. */
export function useTryOnAvailable(): (p: Pick<Product, 'id' | 'digital'>) => TryOnKind | null {
  const s = useTryOnSettings();
  return (p) => setupOf(s, p)?.kind ?? null;
}

/** Which product the panel is open for (memory only: never stored). One panel at a time for the whole store. */
const openStore = createStore<{ pid: string; vid?: string } | null>(() => null);
export const openTryOn = (p: Pick<Product, 'id'>, variantId?: string) => openStore.set({ pid: p.id, vid: variantId });
export const closeTryOn = () => openStore.set(null);

export type TryOnButtonLook = 'solid' | 'soft' | 'outline' | 'icon';
export interface TryOnButtonProps {
  p: Product;
  /** The variant to start on (e.g. the shade picked on the product page). */
  variantId?: string;
  look?: TryOnButtonLook;
  /** Replace the default words (keep them short and honest). */
  label?: string;
  className?: string;
}
/** The button that opens try-on for a product. Renders nothing when the product has no try-on. */
export function StoreTryOnButton({ p, variantId, look = 'soft', label, className }: TryOnButtonProps) {
  const { l } = useS();
  const tx = useTx();
  const kind = setupOf(useTryOnSettings(), p)?.kind;
  if (!kind) return null;
  const words = label ?? l(KIND_CTA[kind]);
  const open = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); openTryOn(p, variantId); };
  if (look === 'icon') {
    return (
      <button type="button" onClick={open} aria-label={`${words} · ${l(p.name)}`} title={words} data-free-app="tryon" data-tryon-open={p.id}
        className={cn('grid size-10 place-items-center rounded-full bg-surface/85 text-fg backdrop-blur transition-colors hover:bg-surface', className)}>
        <ScanFace className="size-[18px]" aria-hidden="true" />
      </button>
    );
  }
  return (
    <button type="button" onClick={open} data-free-app="tryon" data-tryon-open={p.id} aria-haspopup="dialog"
      className={cn('inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors',
        look === 'solid' ? 'bg-brand-600 text-white hover:bg-brand-700' : look === 'outline' ? 'border border-border bg-surface text-fg hover:bg-surface-2' : 'bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-300',
        className)}>
      <ScanFace className="size-[18px]" aria-hidden="true" />{words}
      <span className="sr-only">{tx(` · ${l(p.name)}`, ` · ${l(p.name)}`)}</span>
    </button>
  );
}

/** On product cards (`ui.CardApps`), when the merchant shows it there: a round icon under the card's other icons. */
export function StoreTryOnCard({ p }: { p: Product }) {
  const s = useTryOnSettings();
  const cmp = useCompare();
  if (!s?.onCards || !setupOf(s, p)) return null;
  return <StoreTryOnButton p={p} look="icon" className={cn('absolute end-2', cmp?.cards ? 'top-[6.5rem]' : 'top-14')} />;
}

/** The panel, mounted once in the store. Closing it unmounts the studio, which stops the camera. */
export function StoreTryOnHost({ demo = true }: { demo?: boolean }) {
  const open = openStore.use();
  const s = useTryOnSettings();
  const products = useCatalog();
  const frames = tryOnFramesStore.use();
  const p = open ? products.find((x) => x.id === open.pid) : undefined;
  const cfg = p ? setupOf(s, p) : null;
  const shown = open && p && cfg ? `${p.id}:${open.vid ?? ''}` : '';
  // Count each opening once (simulated traffic for the merchant's results; nothing about the shopper is kept).
  useEffect(() => { if (shown) { countShown('tryon', `tryon:${shown}:${Date.now()}`); bump('tryon', 'open'); } }, [shown]);
  if (!open || !p || !cfg || !s) return null;
  return (
    <Suspense fallback={null}>
      <Panel key={p.id} p={p} cfg={cfg} variantId={open.vid} idleMinutes={s.idleMinutes} frames={frames} productHref={(id, q) => to(`/p/${id}`, q)} demo={demo}
        onClose={closeTryOn} onShade={() => bump('tryon', 'click')} />
    </Suspense>
  );
}

export const TRYON_KIND_LIST = TRYON_KINDS;
