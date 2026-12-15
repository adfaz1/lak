// Parts of the dashboard frame that are always present: key caps, the create action and the phone bottom bar.
// The «أنشئ» menu and the shortcut sheet live in shell-menus.tsx and load on first use.
import { lazy, type ComponentType, type ReactNode } from 'react';
import { Boxes, Home, Megaphone, MoreHorizontal, Package, Search, ShoppingBag, Users, Wallet, BarChart3, ListChecks, Warehouse } from 'lucide-react';
import { useLang } from '../../core/lang';
import { navigate } from '../../core/router';
import { canSee, type Page, type Role } from '../merchant/perms';
import { cn, useTx } from '../../ds/ui';
import { dhref } from './shell';
import { preloadSection } from './pages';
import type { CreateEntry } from './model/create';

/** Menus are loaded on first use, and prefetched when the pointer reaches their button or the page is idle. */
const loadMenus = () => import('./shell-menus');
export const preloadMenus = () => { void loadMenus(); };
export const CreateMenu = lazy(() => loadMenus().then((m) => ({ default: m.CreateMenu })));
export const ShortcutHelp = lazy(() => loadMenus().then((m) => ({ default: m.ShortcutHelp })));
export const GoHint = lazy(() => loadMenus().then((m) => ({ default: m.GoHint })));

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return <kbd dir="ltr" className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border bg-surface px-1 font-sans text-[11px] font-semibold text-muted', className)}>{children}</kbd>;
}

/** Opens the entry's real route. A store page is created as a draft first, exactly like «صفحة جديدة» on the pages list. */
export async function runCreate(e: CreateEntry) {
  if (e.run === 'page') {
    const [{ newPage }, { contentStore }] = await Promise.all([import('./storefront/content'), import('./storefront/state')]);
    const p = newPage(contentStore.get().pages, new Date().toISOString());
    contentStore.set((c) => ({ ...c, pages: [...c.pages, p] }));
    navigate(dhref(`storefront/pages/${p.id}`));
    return;
  }
  navigate(dhref(e.tool.path, e.tool.query));
}

/* ---------- Phone bottom bar ---------- */

const BAR_ICON: Record<string, ComponentType<{ className?: string }>> = {
  orders: ShoppingBag, products: Package, customers: Users, inventory: Warehouse, marketing: Megaphone, finance: Wallet, analytics: BarChart3, work: ListChecks,
};
const BAR_LABEL: Record<string, { ar: string; en: string }> = {
  orders: { ar: 'الطلبات', en: 'Orders' }, products: { ar: 'المنتجات', en: 'Products' }, customers: { ar: 'العملاء', en: 'Customers' },
  inventory: { ar: 'المخزون', en: 'Inventory' }, marketing: { ar: 'التسويق', en: 'Marketing' }, finance: { ar: 'المالية', en: 'Finance' },
  analytics: { ar: 'التقارير', en: 'Reports' }, work: { ar: 'مركز العمل', en: 'Work' },
};
/** The two sections next to Home: orders and products when the role can open them, otherwise its next daily sections. */
export function barSections(role: Role): string[] {
  return ['orders', 'products', 'customers', 'inventory', 'marketing', 'finance', 'analytics'].filter((k) => canSee(role, k as Page)).concat('work').slice(0, 2);
}

/**
 * Bottom bar below 768px. It never covers content: the page gets padding for it, and SaveBar, toasts and the review bar
 * sit above it through `--lak-bb`. Pages that bring their own fixed action bar (order detail, new order, POS) hide it.
 */
export function BottomBar({ role, active, toFulfil, onSearch, onMore, moreOpen }: { role: Role; active: string; toFulfil: number; onSearch: () => void; onMore: () => void; moreOpen: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const cell = 'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 pt-1.5 text-[11px] font-medium';
  const tone = (on: boolean) => (on ? 'text-brand-700 dark:text-brand-300' : 'text-muted');
  const bar = barSections(role);
  return (
    <nav aria-label={tx('التنقل السريع', 'Quick navigation')} className="lak-bnav glass fixed inset-x-0 bottom-0 z-30 border-t border-border pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="flex h-[60px] items-stretch">
        <li className="flex flex-1"><a href={dhref()} aria-current={active === 'home' ? 'page' : undefined} className={cn(cell, tone(active === 'home'))}><Home className="size-[22px]" aria-hidden="true" />{tx('الرئيسية', 'Home')}</a></li>
        {bar.map((k) => {
          const Icon = BAR_ICON[k] ?? Boxes;
          const count = k === 'orders' && toFulfil > 0 ? toFulfil : 0;
          return (
            <li key={k} className="flex flex-1">
              <a href={dhref(k)} aria-current={active === k ? 'page' : undefined} onTouchStart={() => preloadSection(k)} onFocus={() => preloadSection(k)}
                aria-label={count ? tx(`الطلبات، ${count} للتجهيز`, `Orders, ${count} to fulfil`) : undefined} className={cn(cell, tone(active === k))} data-bar={k}>
                <span className="relative"><Icon className="size-[22px]" aria-hidden="true" />
                  {count > 0 && <span className="absolute -top-1.5 -end-2.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-surface" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
                </span>
                <span className="max-w-full truncate">{BAR_LABEL[k][lang]}</span>
                {count > 0 && <span className="sr-only">{tx(`${count} للتجهيز`, `${count} to fulfil`)}</span>}
              </a>
            </li>
          );
        })}
        <li className="flex flex-1"><button type="button" onClick={onSearch} aria-haspopup="dialog" className={cn(cell, tone(false))}><Search className="size-[22px]" aria-hidden="true" />{tx('بحث', 'Search')}</button></li>
        <li className="flex flex-1"><button type="button" onClick={onMore} aria-haspopup="dialog" aria-expanded={moreOpen} className={cn(cell, tone(moreOpen))}><MoreHorizontal className="size-[22px]" aria-hidden="true" />{tx('المزيد', 'More')}</button></li>
      </ul>
    </nav>
  );
}

/** Styles that tie the bottom bar to the rest of the page (see BottomBar). */
export const FRAME_CSS = `
@media (max-width: 767.98px) {
  html:has(.lak-bnav) { --lak-bb: calc(60px + env(safe-area-inset-bottom)); }
  html:has(#lak-main .fixed.bottom-0, #lak-main .fixed.bottom-4) { --lak-bb: 0px; }
  html:has(#lak-main .fixed.bottom-0, #lak-main .fixed.bottom-4) .lak-bnav { display: none; }
}`;
