// Side cart in the online store (free app «sidecart», only when installed and on). Adding to the bag anywhere in the
// store opens a drawer with the real bag (or only the bag icon does, by the merchant's choice): lines with quantity
// within stock, remove, free-delivery progress (bar app's threshold when on, else the shipping settings), up to three
// suggestions from the recommendations model, an optional note that travels with the order, the merchant's own trust
// lines, and the way to the bag and checkout. It respects the store's «one overlay at a time» guard.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Lock, Plus, ShieldCheck, ShoppingBag, Truck, X, AlertTriangle } from 'lucide-react';
import { createStore } from '../../../../core/store';
import type { Route } from '../../../../core/router';
import { Button, LinkButton, Money, cn, useTx } from '../../../../ds/ui';
import { ordersStore, productsStore, settingsStore } from '../../../merchant/stores';
import { shopperView } from '../../storefront/model';
import { addToCart, cityById, computeTotals, itemCount, pricedLines, removeLine, setQty, validateCart, variantById, type Cart, type Product } from '../../../storefront/domain';
import { bagDeals, cartStore, checkoutStore } from '../../../storefront/state';
import { useCart, useCatalog, useConfig } from '../../../storefront/data';
import { ProductPhoto, Stepper, to, useS, variantLabel } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { threshold } from './bar-model';
import { UPSELL_DEFAULTS, bagSuggestions, coPurchases } from './upsell-model';
import { upsellStats } from './upsell-model';
import { closeOverlay, overlayVisitStore } from './overlay-runtime';
import { useHolidayPause } from './hours-store';
import { useMinOrder } from './checkout-store';
import { MAX_SUGGEST, NOTE_LEN, SIDECART_DEFAULTS, addedLines, freeShipState, lineMax, opensOnAdd, shownTrust, userClaim, type SideCartEvent, type SideCartSettings } from './sidecart-model';

/** What the drawer did in this session (simulated traffic: only what really happened in this tab). */
export const sidecartLog = createStore.key('dashboard.freeApps.sidecartLog')<{ events: SideCartEvent[] }>(() => ({ events: [] }));
const record = (e: SideCartEvent) => sidecartLog.set((l) => ({ events: [...l.events, e].slice(-500) }));
/** Orders and revenue from products added through the drawer's suggestions (orders placed after the add). */
export const suggestRevenue = (events: SideCartEvent[], orders: Parameters<typeof upsellStats>[1]) =>
  upsellStats(events.filter((e) => e.kind === 'suggest' && e.sku).map((e) => ({ productId: e.productId ?? '', sku: e.sku!, at: e.at, from: 'bag' as const })), orders);

interface DrawerState { open: boolean; how?: 'add' | 'icon'; added?: string }
const drawerStore = createStore<DrawerState>(() => ({ open: false }));
let opener: HTMLElement | null = null;

const ID = 'sidecart';
const storePage = () => { const p = location.hash.replace(/^#\/?/, '').split('?')[0].split('/').filter(Boolean); return p[0] === 'store' ? p[1] : '\u0000'; };

export function useSideCart(): SideCartSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, ID) ? settingsOf(apps, ID, SIDECART_DEFAULTS) : null;
}

function openDrawer(how: 'add' | 'icon', added?: string): boolean {
  const v = overlayVisitStore.get();
  const g = userClaim(v.guard, ID);
  if (!g) return false;
  opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
  overlayVisitStore.set({ ...v, guard: g });
  drawerStore.set({ open: true, how, added });
  record({ kind: 'open', at: Date.now(), how });
  return true;
}
function closeDrawer() {
  if (!drawerStore.get().open) return;
  drawerStore.set({ open: false });
  closeOverlay(ID);
  const back = opener;
  opener = null;
  if (back && back.isConnected) window.setTimeout(() => back.focus(), 0);
}

/** Mounted once in the store: watches adds and the bag icon, and shows the drawer. */
export function StoreSideCart({ route }: { route: Route }) {
  const s = useSideCart();
  const cart = cartStore.use();
  const st = drawerStore.use();
  const prev = useRef<Cart>(cart);
  // An add (the bag's quantity went up) opens the drawer on browsing pages, once the add's own navigation settled.
  useEffect(() => {
    const before = prev.current;
    prev.current = cart;
    if (!s || drawerStore.get().open) return;
    const added = addedLines(before, cart);
    if (!added.length) return;
    const h = window.setTimeout(() => {
      const otherOverlay = !!overlayVisitStore.get().guard.open && overlayVisitStore.get().guard.open !== ID;
      if (opensOnAdd(s, { added: added.length, page: storePage(), open: drawerStore.get().open, otherOverlay })) openDrawer('add', added[added.length - 1].vid);
    }, 0);
    return () => window.clearTimeout(h);
  }, [cart]); // eslint-disable-line react-hooks/exhaustive-deps
  // The header's bag icon opens the drawer instead of leaving the page (both modes).
  useEffect(() => {
    if (!s) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.(`header a[href="${to('/cart')}"]`);
      if (!a || storePage() === 'cart') return;
      if (openDrawer('icon')) e.preventDefault();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [!!s]); // eslint-disable-line react-hooks/exhaustive-deps
  // Leaving the page (a link in the drawer, checkout) or switching the app off closes it.
  const path = route.path.join('/');
  useEffect(() => { closeDrawer(); }, [path]);
  useEffect(() => { if (!s) closeDrawer(); }, [s]);
  if (!s || !st.open) return null;
  return <Drawer s={s} added={st.added} />;
}

function Drawer({ s, added }: { s: SideCartSettings; added?: string }) {
  const tx = useTx();
  const { t, l, lang, m } = useS();
  const cart = useCart();
  const products = useCatalog();
  const cfg = useConfig();
  const apps = freeAppsStore.use();
  const co = checkoutStore.use();
  const panel = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const [say, setSay] = useState('');
  const [capped, setCapped] = useState<string | null>(null);

  const lines = pricedLines(cart, products);
  const issues = validateCart(cart, products);
  const deals = bagDeals(cart, products);
  const totals = computeTotals(lines, { discount: deals.discount });
  const goods = totals.subtotal - totals.discount;
  const n = itemCount(cart);
  // Free delivery: the bar app's zone-aware threshold when it is on (the checkout city when chosen), else the lowest
  // amount in the shipping settings, exactly as the bag page shows it.
  const barOn = isOn(apps, 'bar');
  const th = threshold(cfg.zones, barOn ? cityById(co.addr.city)?.name : undefined);
  const fs = freeShipState(goods, th, !!deals.freeShip);
  const holiday = useHolidayPause();
  const canOrder = shopperView(settingsStore.use().status) === 'open' && !holiday;
  const belowMin = useMinOrder(goods, n)?.ok === false;
  const blocked = issues.length > 0 || !canOrder || belowMin;

  // Suggestions: the recommendations model (manual picks and real co-purchases), with that app's settings when on.
  const orders = ordersStore.use();
  const mProducts = productsStore.use();
  const coMap = useMemo(() => coPurchases(orders, mProducts), [orders, mProducts]);
  const upS = isOn(apps, 'upsell') ? settingsOf(apps, 'upsell', UPSELL_DEFAULTS) : UPSELL_DEFAULTS;
  const bagIds = [...new Set(cart.lines.map((x) => x.vid.split('~')[0]))];
  const sugs = s.suggest ? bagSuggestions(bagIds, coMap, upS, products, MAX_SUGGEST) : [];
  const byId = new Map(products.map((p) => [p.id, p]));

  useEffect(() => {
    const a = added && variantById(products, added);
    setSay(a ? tx(`أُضيف «${l(a.product.name)}» إلى حقيبتك`, `Added “${l(a.product.name)}” to your bag`) : '');
    head.current?.focus();
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = before; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc closes; Tab stays inside the drawer.
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeDrawer(); return; }
    if (e.key !== 'Tab' || !panel.current) return;
    const f = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === head.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const change = (vid: string, q: number, stock: number) => {
    const max = lineMax(stock);
    setCapped(q > max ? vid : null);
    cartStore.set((c) => setQty(c, vid, Math.min(q, max), stock));
  };
  const addSuggestion = (p: Product) => {
    const only = p.variants.length === 1 ? p.variants[0] : undefined;
    if (!only || only.stock <= 0) return;
    cartStore.set((c) => addToCart(c, only.id, 1, only.stock));
    record({ kind: 'suggest', at: Date.now(), productId: p.id, sku: only.sku });
    setSay(tx(`أُضيف «${l(p.name)}» إلى حقيبتك`, `Added “${l(p.name)}” to your bag`));
    head.current?.focus();
  };
  const trust = shownTrust(s.trust);
  const dark = !!document.querySelector('.lak.dark');

  return createPortal(
    <div className={cn('lak', dark && 'dark')} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-store-sidecart="">
      <div className="fixed inset-0 z-50 bg-black/40" onMouseDown={(e) => { if (e.target === e.currentTarget) closeDrawer(); }} data-free-app="sidecart">
        <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="sc-h" onKeyDown={onKey}
          className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col rounded-t-3xl border-t border-border bg-surface text-fg shadow-pop sm:inset-y-0 sm:left-auto sm:right-0 sm:max-h-none sm:w-[420px] sm:rounded-none sm:border-t-0 sm:border-s">
          <div className="flex items-center gap-3 border-b border-border px-5 py-4">
            <h2 id="sc-h" ref={head} tabIndex={-1} className="flex-1 text-base font-bold outline-none">{t.bagTitle} <span className="font-normal text-muted tabular-nums">({n})</span></h2>
            <button type="button" onClick={closeDrawer} aria-label={tx('إغلاق الحقيبة', 'Close bag')} className="grid size-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg"><X className="size-5" aria-hidden="true" /></button>
          </div>
          <p className="sr-only" role="status" aria-live="polite">{say}</p>

          {!cart.lines.length ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-surface-2 text-muted"><ShoppingBag className="size-6" aria-hidden="true" /></span>
              <p className="font-semibold">{t.bagEmpty}</p>
              <LinkButton href={to('/c/all')} variant="secondary">{t.keepShopping}</LinkButton>
            </div>
          ) : (
            <>
              <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-5 py-4">
                {fs.kind !== 'none' && (
                  <div className="space-y-2 rounded-xl bg-surface-2 px-3 py-2.5" data-sidecart-ship="">
                    <p className="flex items-center gap-2 text-[13px]"><Truck className="size-4 shrink-0 text-muted" aria-hidden="true" />{fs.kind === 'coupon' ? tx('شحنك مجاني بالكوبون', 'Free delivery with your coupon') : fs.reached ? t.freeOk : t.freeLeft(m(fs.left))}</p>
                    {fs.kind === 'progress' && <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fs.pct} aria-label={tx('التقدّم نحو الشحن المجاني', 'Progress to free delivery')}>
                      <div className="h-full rounded-full bg-brand-600 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${fs.pct}%` }} />
                    </div>}
                  </div>
                )}

                <ul className="divide-y divide-border" aria-label={t.bagTitle}>
                  {cart.lines.map((line) => {
                    const f = variantById(products, line.vid);
                    if (!f) return (
                      <li key={line.vid} className="flex items-center gap-3 py-3"><p className="flex-1 text-sm">{t.issueMissing}</p>
                        <Button size="sm" variant="secondary" onClick={() => cartStore.set((x) => removeLine(x, line.vid))}>{t.remove}</Button></li>
                    );
                    const { product: p, variant: v } = f;
                    const name = l(p.name);
                    const issue = issues.find((i) => i.vid === line.vid);
                    const max = lineMax(v.stock);
                    return (
                      <li key={line.vid} className={cn('flex gap-3 py-3', line.vid === added && 'rounded-xl')} data-sidecart-line={line.vid}>
                        <a href={to(`/p/${p.id}`, { color: v.color, size: v.size })} tabIndex={-1} aria-hidden="true" className="w-16 shrink-0"><ProductPhoto p={p} color={v.color} variant="thumb" className="rounded-lg" /></a>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <a href={to(`/p/${p.id}`, { color: v.color, size: v.size })} className="line-clamp-2 text-sm font-medium hover:underline">{name}</a>
                              <p className="text-xs text-muted">{[variantLabel(p, v.color, v.size, lang), line.vid === added ? tx('أُضيفت الآن', 'Just added') : ''].filter(Boolean).join(' · ')}</p>
                            </div>
                            <Money v={v.price * line.qty} className="shrink-0 text-sm font-semibold" />
                          </div>
                          {issue && issue.kind !== 'missing' && (
                            <p role="alert" className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-900 dark:text-amber-200">
                              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" /><span className="flex-1">{issue.kind === 'sold_out' ? t.issueSold : t.issueReduced(String(issue.available))}</span>
                              {issue.kind === 'reduced' && <button type="button" className="font-semibold underline" onClick={() => cartStore.set((x) => setQty(x, line.vid, issue.available, v.stock))}>{t.setTo(String(issue.available))}</button>}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {v.stock > 0 ? (
                              <Stepper value={line.qty} max={Math.max(1, max)} label={t.qtyFor(name)} decLabel={t.dec} incLabel={t.inc}
                                onChange={(q) => change(line.vid, q, v.stock)} onRemove={() => cartStore.set((x) => removeLine(x, line.vid))} removeLabel={t.removeN(name)} />
                            ) : <span />}
                            <button type="button" className="text-xs font-medium text-muted underline-offset-4 hover:text-fg hover:underline" aria-label={t.removeN(name)} onClick={() => cartStore.set((x) => removeLine(x, line.vid))}>{t.remove}</button>
                          </div>
                          {v.stock > 0 && line.qty >= max && (max < 10 || capped === line.vid) && <p className="text-xs text-muted" data-sidecart-cap="">{max < 10 ? tx(`المتوفر ${v.stock} فقط`, `Only ${v.stock} available`) : tx('الحد الأعلى ١٠ قطع للصنف', 'Up to 10 per item')}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {sugs.length > 0 && (
                  <section aria-labelledby="sc-sug-h" className="space-y-2.5" data-sidecart-suggest="">
                    <h3 id="sc-sug-h" className="text-sm font-semibold">{tx('يُشترى عادة مع ما في حقيبتك', 'Often bought with what’s in your bag')}</h3>
                    <ul className="space-y-2.5">
                      {sugs.map((x) => {
                        const p = byId.get(x.id);
                        if (!p) return null;
                        const only = p.variants.length === 1 ? p.variants[0] : undefined;
                        const price = Math.min(...p.variants.map((v) => v.price));
                        return (
                          <li key={x.id} className="flex items-center gap-3" data-sidecart-sug={x.id}>
                            <span className="w-12 shrink-0"><ProductPhoto p={p} variant="thumb" className="rounded-lg" /></span>
                            <div className="min-w-0 flex-1">
                              <a href={to(`/p/${p.id}`)} className="line-clamp-1 text-sm font-medium hover:underline">{l(p.name)}</a>
                              <p className="text-xs text-muted">{m(price)}</p>
                            </div>
                            {only ? <Button size="sm" variant="secondary" onClick={() => addSuggestion(p)} aria-label={tx(`أضف ${l(p.name)} للحقيبة`, `Add ${l(p.name)} to bag`)}><Plus className="size-4" aria-hidden="true" />{tx('أضف', 'Add')}</Button>
                              : <a href={to(`/p/${p.id}`)} className="text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('اختر', 'Choose')}</a>}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                {s.note && (
                  <div className="space-y-1.5">
                    <label htmlFor="sc-note" className="text-sm font-semibold">{tx('ملاحظة على الطلب', 'Order note')} <span className="font-normal text-muted">({tx('اختياري', 'optional')})</span></label>
                    <textarea id="sc-note" rows={2} maxLength={NOTE_LEN} value={co.addr.notes ?? ''} aria-describedby="sc-note-h"
                      onChange={(e) => checkoutStore.set((c) => ({ ...c, addr: { ...c.addr, notes: e.target.value.slice(0, NOTE_LEN) } }))}
                      className="min-h-16 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm leading-relaxed focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15" />
                    <p id="sc-note-h" className="text-xs text-muted">{tx('تصل للمتجر مع عنوان التوصيل، ويمكنك تعديلها عند الدفع.', 'Reaches the store with your delivery address; you can edit it at checkout.')}</p>
                  </div>
                )}

                {trust.length > 0 && (
                  <ul className="space-y-1.5 rounded-xl border border-border px-3 py-2.5" aria-label={tx('من المتجر', 'From the store')} data-sidecart-trust="">
                    {trust.map((x, i) => <li key={i} className="flex gap-2 text-[13px]"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{x}</li>)}
                  </ul>
                )}
              </div>

              <div className="space-y-3 border-t border-border px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm text-muted">{tx('المجموع', 'Subtotal')}{totals.discount > 0 && <> · {tx('بعد الخصم', 'after discount')}</>}</span>
                  <Money v={goods} className="text-base font-bold" />
                </div>
                <p className="text-xs text-muted">{tx('شامل الضريبة. الشحن يُحسب عند إتمام الشراء حسب مدينتك.', 'VAT included. Delivery is priced at checkout for your city.')}</p>
                {blocked ? (
                  <>
                    <Button size="lg" className="h-12 w-full" disabled aria-describedby="sc-blocked">{t.toCheckout}</Button>
                    <p id="sc-blocked" className="text-xs text-amber-800 dark:text-amber-300">{!canOrder ? t.browseOnly : issues.length ? t.blocked : tx('لم تصل الحقيبة للحد الأدنى للطلب. التفاصيل في صفحة الحقيبة.', 'The bag is below the minimum order. Details on the bag page.')}</p>
                  </>
                ) : (
                  <LinkButton href={to('/checkout')} size="lg" className="h-12 w-full" onClick={() => record({ kind: 'checkout', at: Date.now() })} data-sidecart-checkout=""><Lock className="size-4" aria-hidden="true" />{t.toCheckout}</LinkButton>
                )}
                <div className="flex items-center justify-between gap-3">
                  <a href={to('/cart')} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('عرض الحقيبة', 'View bag')}</a>
                  <button type="button" onClick={closeDrawer} className="text-sm font-medium text-muted hover:text-fg">{t.keepShopping}</button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The drawer as the merchant's preview shows it (no store side effects). */
export function SideCartPreview({ s, p, th }: { s: SideCartSettings; p?: Product; th?: { from: number } }) {
  const tx = useTx();
  const { t, l, m } = useS();
  const v = p?.variants.find((x) => x.stock > 0) ?? p?.variants[0];
  const goods = v?.price ?? 0;
  const fs = freeShipState(goods, th, false);
  const trust = shownTrust(s.trust);
  return (
    <div className="ms-auto w-full max-w-[300px] overflow-hidden rounded-xl border border-border bg-surface text-fg shadow-pop" aria-label={tx('معاينة السلة الجانبية', 'Side cart preview')}>
      <div className="flex items-center justify-between border-b border-border px-3 py-2.5"><span className="text-sm font-bold">{t.bagTitle} <span className="font-normal text-muted">(1)</span></span><X className="size-4 text-muted" aria-hidden="true" /></div>
      <div className="space-y-3 p-3">
        {fs.kind === 'progress' && <div className="space-y-1.5 rounded-lg bg-surface-2 px-2.5 py-2"><p className="flex items-center gap-1.5 text-[11px]"><Truck className="size-3.5 shrink-0" aria-hidden="true" />{fs.reached ? t.freeOk : t.freeLeft(m(fs.left))}</p><div className="h-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15"><div className="h-full rounded-full bg-brand-600" style={{ width: `${fs.pct}%` }} /></div></div>}
        {p && v ? <div className="flex gap-2.5"><span className="w-12 shrink-0"><ProductPhoto p={p} variant="thumb" className="rounded-lg" /></span><div className="min-w-0 flex-1"><p className="line-clamp-1 text-xs font-medium">{l(p.name)}</p><p className="text-[11px] text-muted">{m(v.price)}</p><div className="mt-1 inline-flex h-7 items-center gap-3 rounded-lg border border-border px-2 text-xs" aria-hidden="true">−<b>1</b>+</div></div></div>
          : <p className="text-xs text-muted">{tx('لا منتج متاح للمعاينة', 'No product available to preview')}</p>}
        {s.suggest && <p className="rounded-lg border border-dashed border-border px-2.5 py-2 text-[11px] text-muted">{tx('حتى ٣ اقتراحات من طلباتك الفعلية تظهر هنا', 'Up to 3 suggestions from your real orders show here')}</p>}
        {s.note && <div className="h-9 rounded-lg border border-border px-2 py-1.5 text-[11px] text-subtle">{tx('ملاحظة على الطلب', 'Order note')}</div>}
        {trust.length > 0 && <ul className="space-y-1">{trust.map((x, i) => <li key={i} className="flex gap-1.5 text-[11px]"><ShieldCheck className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />{x}</li>)}</ul>}
        <div className="flex items-center justify-between text-xs"><span className="text-muted">{tx('المجموع', 'Subtotal')}</span><Money v={goods} className="font-bold" /></div>
        <div className="grid h-9 place-items-center rounded-lg bg-brand-600 text-xs font-semibold text-white">{t.toCheckout}</div>
      </div>
    </div>
  );
}
