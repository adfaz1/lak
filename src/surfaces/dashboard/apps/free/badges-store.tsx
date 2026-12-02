// Product badges in the online store (free app «badges», only when installed and on): one honest badge on product
// cards and the product page (almost gone, best seller, new, sale), all computed from the merchant's real stock,
// paid orders and prices (badges-model.ts). When the app is off, cards keep the store's built-in «sale» label.
import { useEffect, useMemo } from 'react';
import { cn, useTx } from '../../../../ds/ui';
import { ordersStore, productsStore } from '../../../merchant/stores';
import { riyadhToday } from '../../../merchant/catalog-extras';
import type { Product as MProduct } from '../../../merchant/catalog';
import type { Order } from '../../../merchant/domain';
import type { Product } from '../../../storefront/domain';
import { freeAppsStore, isOn, saveAppSettings } from './registry';
import { BADGE_DEFAULTS, badgeFor, bestSellers, stampNew, unitsSold, type BadgeKind, type BadgeSettings } from './badges-model';
import { countShown, settingsOf } from './store-runtime';

export const skuMap = (products: MProduct[]) => {
  const m = new Map<string, string>();
  for (const p of products) { m.set(p.sku, p.id); for (const v of p.variants) m.set(v.sku, p.id); }
  return m;
};
/** Best sellers by real paid units (shared by the store and the settings screen). */
export function bestOf(orders: Order[], products: MProduct[], s: Pick<BadgeSettings, 'bestDays' | 'bestTop' | 'bestMin'>, now: number) {
  const units = unitsSold(orders, skuMap(products), s.bestDays, now);
  return { units, best: bestSellers(units, s.bestTop, s.bestMin) };
}

/** Record products seen for the first time after install (their «added» date). Idempotent. */
export function stampProducts(ids: string[]) {
  const apps = freeAppsStore.get();
  if (!apps.badges) return;
  const s = settingsOf(apps, 'badges', BADGE_DEFAULTS);
  const next = stampNew(s, ids, riyadhToday());
  if (next) saveAppSettings('badges', next as unknown as Record<string, unknown>);
}

/** Settings and best sellers while the app is on; undefined when off. */
export function useBadges(): { s: BadgeSettings; best: string[]; today: string } | undefined {
  const apps = freeAppsStore.use();
  const orders = ordersStore.use();
  const products = productsStore.use();
  const on = isOn(apps, 'badges');
  const s = on ? settingsOf(apps, 'badges', BADGE_DEFAULTS) : null;
  const key = s ? `${s.bestDays}|${s.bestTop}|${s.bestMin}` : '';
  const best = useMemo(() => (s ? bestOf(orders, products, s, Date.now()).best : []), [orders, products, key]); // eslint-disable-line react-hooks/exhaustive-deps
  // «Added» = the day a product first appears in the online store (active and sold online).
  useEffect(() => { if (on) stampProducts(products.filter((p) => p.status === 'active' && p.channels.online).map((p) => p.id)); }, [on, products]);
  return s ? { s, best, today: riyadhToday() } : undefined;
}

/** The badge for a store product: a kind, null (no badge), or undefined when the app is off. */
export function useProductBadge(p: Product): BadgeKind | null | undefined {
  const b = useBadges();
  return b ? badgeFor(p, b.s, b.best, b.today) : undefined;
}

const TONE: Record<BadgeKind, string> = {
  low: 'bg-amber-500 text-black',
  best: 'bg-fg text-bg',
  new: 'bg-emerald-700 text-white',
  sale: 'bg-red-700 text-white',
};
export function BadgeChip({ kind, className }: { kind: BadgeKind | null; className?: string }) {
  const tx = useTx();
  useEffect(() => { if (kind) countShown('badges', `badge:${kind}:${Math.random()}`); }, [kind]);
  if (!kind) return null;
  const text: Record<BadgeKind, string> = { low: tx('قارب على النفاد', 'Almost gone'), best: tx('الأكثر مبيعًا', 'Best seller'), new: tx('جديد', 'New'), sale: tx('تخفيض', 'Sale') };
  return <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold', TONE[kind], className)} data-free-app="badges" data-badge={kind}>{text[kind]}</span>;
}

/** Product page: the badge next to the price. */
export function StoreBadgeInline({ p }: { p: Product }) {
  const kind = useProductBadge(p);
  return kind ? <BadgeChip kind={kind} /> : null;
}
