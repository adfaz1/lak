// «لك · التاجر» — the merchant mobile app (`#/m`). Phase 0: an installable web app (PWA) on the same demo data as the
// dashboard, built so the same screens can later be wrapped for the App Store and Google Play.
// Sections: home (يحتاجك الآن), orders, scan, chat, more (catalog, stock, money, team, settings). Each section owns
// its folder and reads its own sub-route.
import { Suspense, lazy, useEffect, type ComponentType } from 'react';
import { Home, MessageCircle, MoreHorizontal, ScanLine, ShoppingBag } from 'lucide-react';
import { useLang } from '../../core/lang';
import { navigate, type Route } from '../../core/router';
import { cn, Skeleton, useTx } from '../../ds/ui';
import { ToastProvider } from '../../ds/kit';
import { ordersStore } from '../merchant/stores';
import { useCases } from '../dashboard/inbox/state';
import { bucketCounts } from './chat/model';
import { VIEWS } from '../merchant/domain';
import { Count } from './kit';
import { mhref, TABS, tabOf, type TabId } from './nav';
import { useOrderAccess } from './orders/ui';
import { mountHead, noticesLog, registerWorker } from './pwa';
import { themePref, useAppTheme } from './more/theme';
import { isNative, mountNative, nativeTheme } from './native';
import { mountSync, syncStatus } from './sync/engine';
import '../dashboard/apps/free/webhooks-runtime';
import '../../ds/lak.css';

const SECTIONS: Record<string, ComponentType<{ route: Route }>> = {
  home: lazy(() => import('./home')),
  orders: lazy(() => import('./orders')),
  scan: lazy(() => import('./catalog/scan')),
  catalog: lazy(() => import('./catalog')),
  chat: lazy(() => import('./chat')),
  more: lazy(() => import('./more')),
};
/** Top-level path → section (unknown paths fall back to home). */
const HOME = new Set(['', 'home', 'alerts', 'live']);
const CATALOG = new Set(['catalog', 'products', 'stock']);
const sectionOf = (k: string) => (HOME.has(k) ? 'home' : CATALOG.has(k) ? 'catalog' : SECTIONS[k] ? k : 'more');

const ICONS: Record<TabId, ComponentType<{ className?: string }>> = { home: Home, orders: ShoppingBag, scan: ScanLine, chat: MessageCircle, more: MoreHorizontal };

export default function MerchantApp({ route: full }: { route: Route }) {
  const { lang } = useLang();
  const tx = useTx();
  // App.tsx already passes the path after `m`.
  const route = full;
  const key = sectionOf(route.path[0] ?? '');
  const Section = SECTIONS[key];
  const tab = tabOf(route.path);

  useAppTheme();
  const dark = themePref.use() === 'dark';
  useEffect(() => mountHead(), []);
  useEffect(() => mountNative(), []);
  // Signed in: orders sync with the server (phase 2). Signed out: nothing runs and local demo data is used.
  useEffect(() => mountSync(), []);
  useEffect(() => nativeTheme(dark), [dark]);
  // Design-system toasts sit above this app's tab bar (the DS reads --lak-bb).
  useEffect(() => { const r = document.documentElement.style; r.setProperty('--lak-bb', 'calc(72px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)))'); return () => { r.removeProperty('--lak-bb'); }; }, []);
  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; }, [lang]);
  // A tap on a system notification (or one of its buttons) opens the right screen in this window.
  useEffect(() => {
    if (isNative() || !('serviceWorker' in navigator)) return;
    if (Notification?.permission === 'granted') registerWorker();
    const on = (e: MessageEvent) => { if (e.data?.type === 'lak-m-open' && typeof e.data.url === 'string') { const h = new URL(e.data.url).hash; if (h) navigate(h); } };
    navigator.serviceWorker.addEventListener('message', on);
    return () => navigator.serviceWorker.removeEventListener('message', on);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [route.path.join('/')]);

  const orders = ordersStore.use();
  // A role without order access sees no order count either.
  const { see: seeOrders } = useOrderAccess();
  const needs = seeOrders ? orders.filter(VIEWS.needs).length : 0;
  // Same count as the chats list «يحتاج رد» (stored and derived cases).
  const unread = bucketCounts(useCases().all).reply;
  const alerts = noticesLog.use().filter((n) => !n.read).length;
  const counts: Partial<Record<TabId, number>> = { home: alerts, orders: needs, chat: unread };

  return (
    <div className={cn('lak min-h-dvh bg-surface-2 text-fg', dark && 'dark')} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-m-app>
      <ToastProvider>
        <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-bg md:border-x md:border-border md:shadow-xl">
          <SyncNote />
          <main id="main" className="flex-1" style={{ paddingBottom: 'calc(72px + var(--safe-area-inset-bottom, env(safe-area-inset-bottom)))' }}>
            <Suspense fallback={<div className="space-y-4 p-4" aria-busy="true"><Skeleton className="h-10 w-40" /><Skeleton className="h-28 w-full rounded-2xl" /><Skeleton className="h-28 w-full rounded-2xl" /></div>}>
              <Section route={route} />
            </Suspense>
          </main>
          <nav aria-label={tx('أقسام التطبيق', 'App sections')} data-m-tabs
            className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[480px] border-t border-border bg-surface/95 backdrop-blur" style={{ paddingBottom: 'var(--safe-area-inset-bottom, env(safe-area-inset-bottom))' }}>
            <ul className="grid grid-cols-5">
              {TABS.map((t) => {
                const Icon = ICONS[t.id]; const on = tab === t.id;
                if (t.id === 'scan') return (
                  <li key={t.id} className="grid place-items-center">
                    <a href={mhref('scan')} aria-current={on ? 'page' : undefined} data-m-tab={t.id} className="-mt-5 grid size-14 no-underline place-items-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-bg active:scale-95" aria-label={t.label[lang]}>
                      <Icon className="size-6" aria-hidden="true" />
                    </a>
                  </li>
                );
                return (
                  <li key={t.id}>
                    <a href={mhref(t.id === 'home' ? '' : t.id)} aria-current={on ? 'page' : undefined} data-m-tab={t.id}
                      className={cn('relative flex min-h-16 flex-col no-underline items-center justify-center gap-1 text-[11px] font-semibold', on ? 'text-brand-600 dark:text-brand-300' : 'text-muted')}>
                      <span className="relative"><Icon className="size-6" aria-hidden="true" />{!!counts[t.id] && <Count n={counts[t.id]!} className="absolute -end-3 -top-1.5" />}</span>
                      {t.label[lang]}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </ToastProvider>
    </div>
  );
}

/** A sync event the merchant must know about (their edit lost to a newer copy, a field their role can't change, a
 * renumbered order). Shown over every screen until dismissed, since it can happen on any of them. */
function SyncNote() {
  const tx = useTx();
  const note = syncStatus.use().note;
  if (!note) return null;
  return (
    <div role="alert" data-m-sync-note className="fixed inset-x-0 z-40 mx-auto max-w-[480px] px-3" style={{ top: 'calc(64px + var(--safe-area-inset-top, env(safe-area-inset-top)))' }}>
      <div className="flex items-start gap-3 rounded-2xl border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950 shadow-lg dark:bg-amber-950 dark:text-amber-100">
        <p className="min-w-0 flex-1">{tx(note.ar, note.en)}</p>
        <button type="button" className="shrink-0 rounded-lg px-2 py-1 font-semibold" onClick={() => syncStatus.set((s) => ({ ...s, note: null }))}>{tx('حسنًا', 'OK')}</button>
      </div>
    </div>
  );
}
