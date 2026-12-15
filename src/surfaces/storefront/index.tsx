// P04 merchant storefront (`#/store/...`). The shop wears the merchant's brand (theme.ts) on the LAK design system;
// LAK appears only as a small "powered by" mark in the footer. Review tools live in review.tsx (`?review=1` only).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Heart, Languages, Menu, Moon, Search, ShoppingBag, Sun, User, Store as StoreIcon, Wrench } from 'lucide-react';
import { useLang } from '../../core/lang';
import { useReviewMode } from '../../core/review';
import { link, navigate, replace, type Route } from '../../core/router';
import { Button, ErrorState, IconButton, LinkButton, Skeleton, cn, useTx } from '../../ds/ui';
import { Drawer, ToastProvider } from '../../ds/kit';
import { settingsStore, themeStore } from '../merchant/stores';
import { shopperView, type ShopperView } from '../dashboard/storefront/model';
import { itemCount } from './domain';
import { H1, WRAP, setPreviewParams, to, useS } from './kit';
import { useCart, useCategories, useConfig, useStoreContent } from './data';
import { partnerRef, servedPage, socialLinks } from './bridge';
import { recordPartnerVisit } from '../dashboard/marketing/affiliates-store';
import ContentPage, { useDocTitle } from './pages/Content';
import { ReviewPanel, setSfState, useSfState } from './review';
import { headingText, liveAnnouncement, liveIdentity, mediaSrc } from './theme';
import type { FooterParts, HeaderParts } from './themes/contract';
import { SfThemeProvider, useSfTheme, useThemeKit, type SfTheme } from './themes/kit';
import { metaById, themeIdOf, useThemeDesign } from './themes/registry';
import { themeCss } from './themes/tokens';
import { previewState, readPreview } from './themes/preview';
import { annColours } from '../dashboard/storefront/identity';
import { mediaStore } from '../dashboard/storefront/state';
import Home from './pages/Home';
import Listing from './pages/Listing';
import ProductPage from './pages/Product';
import CartPage from './pages/Cart';
import Checkout from './pages/Checkout';
import { OrderPage, TrackLookup, TrackPage } from './pages/Order';
import AccountPage from './pages/Account';
import ReturnsPage from './pages/Returns';
import PolicyPage, { POLICY_IDS } from './pages/Policy';
import LandingRoute from './pages/Landing';
import { BlogList, BlogPostPage } from './pages/Blog';
import { blogStore, redirectsStore } from '../dashboard/storefront/state';
import { servedPosts } from '../dashboard/storefront/blog-model';
import { useRCtx } from '../dashboard/storefront/redirect-ctx';
import { servedPath, trace } from '../dashboard/storefront/redirects-model';
// Store-facing free apps (dashboard → Apps → Free): each renders only when installed and on.
import { StoreLiveChat } from '../dashboard/apps/free/livechat-store';
import { StoreWelcomePopup } from '../dashboard/apps/free/popup-store';
import { StoreWheel } from '../dashboard/apps/free/wheel-store';
import { StorePush } from '../dashboard/apps/free/push-store';
import { StoreSideCart } from '../dashboard/apps/free/sidecart-store';
import { StoreTryOnHost } from '../dashboard/apps/free/tryon-store';
import { StoreBarTop } from '../dashboard/apps/free/bar-store';
import { useSmartSuggest } from '../dashboard/apps/free/smartsearch-store';
import { StoreHoursBar } from '../dashboard/apps/free/hours-store';
import '../dashboard/apps/free/webhooks-runtime';
import '../dashboard/apps/free/dropship-runtime';
import { StoreWhatsApp, useLinkVisit } from '../dashboard/apps/free/integrations-store';
import { CurrencyNote, CurrencyPicker } from '../dashboard/apps/free/currency-store';
import { StoreMarketingLinks, marketingPage, useMarketingVisit } from '../dashboard/apps/free/marketing-store';
import { CodConfirmPage } from '../dashboard/apps/free/checkout-store';
import { CustomRequestLink, CustomRequestRoute } from '../dashboard/apps/free/customorder-store';
import { ComparePage, StoreCompareTray } from '../dashboard/apps/free/compare-store';
import { StoreFollow, StoreFollowRow, useFollowFooterOn } from '../dashboard/apps/free/follow-store';
import { WishlistPage } from '../dashboard/apps/free/wishlist-store';
import { useWishHref, useWishIds } from '../dashboard/apps/free/wishlist-hooks';
import { StoreHeatmap } from '../dashboard/apps/free/heatmap-store';
import { StoreTags } from '../dashboard/apps/free/tags-store';
import { BranchesLink, BranchesPage } from '../dashboard/apps/free/locator-store';
import { DriverRoute } from '../dashboard/apps/free/drivers-page';
import { FeedFile, LlmsFile, RobotsFile } from './pages/Files';
import { ComplaintsPage, LicencesPage } from './pages/Legal';
import { legalStore } from '../dashboard/settings/stores';
import '../../ds/lak.css';

function readPref(key: string, fallback: string) { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function writePref(key: string, v: string) { try { localStorage.setItem(key, v); } catch { /* preference only */ } }

export default function Storefront({ route }: { route: Route }) {
  const { lang } = useLang();
  const { t } = useS();
  const tx = useTx();
  const review = useReviewMode();
  const state = useSfState();
  const stored = themeStore.use();
  const status = settingsStore.use().status;
  const view = shopperView(status);
  // A dashboard preview (iframe, this tab's key only) shows the draft, optionally with a theme tried on it.
  const pv = readPreview(route.query);
  const pvKey = pv ? `${pv.source}|${pv.theme ?? ''}|${pv.dark ? 1 : 0}` : '';
  const theme = useMemo(() => (pv ? previewState(stored, pv.theme ? metaById(pv.theme) : undefined) : stored), [stored, pvKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setPreviewParams(pv ? { pv: route.query.get('pv') ?? '', pvs: pv.source, pvd: pv.dark ? '1' : '0', pvt: pv.theme } : null);
    if (pv) document.documentElement.dataset.sfPreview = '1'; else delete document.documentElement.dataset.sfPreview;
  }, [pvKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (pv) setPreviewParams({ pv: route.query.get('pv') ?? '', pvs: pv.source, pvd: pv.dark ? '1' : '0', pvt: pv.theme });
  const [darkPref, setDark] = useState(() => readPref('lak.theme', 'light') === 'dark');
  const dark = pv ? pv.dark : darkPref;
  useEffect(() => { if (!pv) writePref('lak.theme', darkPref ? 'dark' : 'light'); }, [darkPref]); // eslint-disable-line react-hooks/exhaustive-deps

  // The merchant brand applies to everything the storefront renders, including dialogs portalled to <body>.
  useEffect(() => {
    document.body.dataset.sf = '1';
    return () => { delete document.body.dataset.sf; };
  }, []);
  // The merchant's published identity (or the preview's draft): favicon while the store is open (removed on leaving).
  const identity = liveIdentity(theme);
  // The published theme's design; null only while a theme's components load the first time.
  const design = useThemeDesign(themeIdOf(identity), identity);
  const sfTheme: SfTheme | null = useMemo(() => (design ? { design, state: theme, identity, preview: pv ? { source: pv.source, themeId: themeIdOf(identity) } : null } : null), [design, theme, identity, pvKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const media = mediaStore.use();
  const favicon = mediaSrc(identity.favicon, media);
  useEffect(() => {
    if (!favicon) return;
    const el = document.createElement('link');
    el.rel = 'icon'; el.href = favicon; el.dataset.sf = '1';
    document.head.appendChild(el);
    return () => { el.remove(); };
  }, [favicon]);

  const [a, b] = route.path;
  // A partner link (`?ref=CODE`) is remembered for the merchant's cookie window (marketing/affiliates).
  const pref = partnerRef(route.query);
  useEffect(() => { if (pref) recordPartnerVisit(pref); }, [pref]);
  // A short link or QR code (`?lk=CODE`, free QR app) is counted and remembered for attribution.
  useLinkVisit(route);
  // A newsletter (`?nl=`) or link-in-bio (`?lb=`) visit is remembered for attribution (free marketing apps).
  useMarketingVisit(route);
  const content = useStoreContent();
  const legal = legalStore.use();
  useDocTitle(route);
  const page = (() => {
    switch (a) {
      case undefined: return <Home />;
      case 'c': return <Listing route={route} cat={b} />;
      case 'search': return <Listing route={route} search />;
      case 'p': return <ProductPage key={b} route={route} id={b ?? ''} />;
      case 'cart': return <CartPage />;
      case 'checkout': return pv ? <PreviewOnly /> : <Checkout />;
      case 'order': return <OrderPage key={b} reference={b ?? ''} />;
      case 'confirm': return <CodConfirmPage key={b} reference={b ?? ''} token={route.query.get('k') ?? ''} />;
      case 'request': return <CustomRequestRoute key={b ?? 'new'} id={b} />;
      case 'track': return b ? <TrackPage key={b} reference={b} route={route} /> : <TrackLookup route={route} />;
      case 'account': return <AccountPage route={route} />;
      case 'returns': return <ReturnsPage key={b} reference={b ?? ''} route={route} />;
      case 'page': return POLICY_IDS.includes(b as never) ? <PolicyPage id={b as never} /> : b === 'complaints' && legal.complaints.on ? <ComplaintsPage /> : b === 'licences' && legal.licences.on ? <LicencesPage /> : servedPage(content.pages, b) ? <ContentPage page={servedPage(content.pages, b)!} /> : <NotFound route={route} />;
      case 'lp': return b ? <LandingRoute key={b} slug={b} route={route} /> : <NotFound route={route} />;
      case 'blog': return b ? <BlogPostPage key={b} slug={b} /> : <BlogList route={route} />;
      case 'compare': return <ComparePage />;
      case 'wishlist': return <WishlistPage />;
      case 'branches': return <BranchesPage fallback={<NotFound route={route} />} />;
      default: return marketingPage(route) ?? <NotFound route={route} />;
    }
  })();

  // Move focus to the new page's heading on navigation, so keyboard and screen-reader users land on the content.
  const mainRef = useRef<HTMLElement>(null);
  const pathKey = route.path.join('/');
  const prevPath = useRef(pathKey);
  useEffect(() => {
    if (prevPath.current === pathKey) return;
    prevPath.current = pathKey;
    const h = mainRef.current?.querySelector('h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.style.outline = 'none'; h.focus({ preventScroll: true }); }
    window.scrollTo({ top: 0 });
  }, [pathKey]);

  // Free app «drivers»: a driver's private route page, without the shop around it (a closed store still delivers).
  if (a === 'driver') return <DriverRoute token={b ?? ''} dark={dark} setDark={setDark} />;
  // Files for crawlers, AI assistants and ad platforms: plain text, without the shop around them (pages/Files.tsx).
  if (a === 'llms.txt') return <LlmsFile />;
  if (a === 'robots.txt') return <RobotsFile />;
  if (a === 'feed' && b) return <FeedFile name={b} query={route.query} />;
  const announcement = liveAnnouncement(theme, Date.now());
  const annC = announcement ? annColours(announcement) : null;
  // A closed store keeps its policies and order tracking reachable; review mode can still look around.
  const closed = (view === 'hidden' || view === 'maintenance') && !review && !['page', 'track', 'order'].includes(a ?? '');

  let body: ReactNode = page;
  if (closed) body = <Closed view={view} message={status.message} until={status.until} />;
  else if (state === 'loading') body = <PageSkeleton kind={a} />;
  else if (state === 'error') body = (
    <div className={cn(WRAP, 'py-16')}>
      <ErrorState as="h1" title={t.loadErrT} onRetry={() => setSfState('live')}>{t.loadErrB}</ErrorState>
    </div>
  );

  // First visit with a theme whose components are still loading: a calm skeleton in the store's colours, no flash.
  if (!sfTheme) return (
    <div className={cn('lak', dark && 'dark')} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-store="dar-nuwa">
      <style>{themeCss(identity, metaById(themeIdOf(identity)))}</style>
      <div className="min-h-screen bg-bg text-fg"><div className="h-16 border-b border-border" /><PageSkeleton kind={a} /></div>
    </div>
  );
  // Previews never run shopper-facing overlays or record visits (heatmap, tags, recently viewed).
  const live = !closed && !pv;

  return (
    <SfThemeProvider value={sfTheme}>
    <div className={cn('lak', dark && 'dark')} dir={lang === 'ar' ? 'rtl' : 'ltr'} data-store="dar-nuwa" data-theme={sfTheme.design.id}>
      <style>{themeCss(identity, sfTheme.design, sfTheme.design.slots.css)}{pv ? 'html[data-sf-preview] .topbar{display:none}' : ''}</style>
      <ToastProvider>
        <a href="#sf-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2">{tx('تخطَّ إلى المحتوى', 'Skip to content')}</a>
        <div className="flex min-h-screen flex-col bg-bg text-fg">
          {pv && <p className="bg-sky-500/15 px-4 py-1.5 text-center text-[12px] font-medium text-sky-900 dark:text-sky-200" role="status" data-preview="">{tx('معاينة غير منشورة · لا يراها العملاء', 'Unpublished preview · shoppers do not see this')}</p>}
          {view === 'browseOnly' && <p className="bg-amber-500/15 px-4 py-2 text-center text-[13px] font-medium text-amber-900 dark:text-amber-200" role="status">{t.browseOnly}</p>}
          {(view === 'hidden' || view === 'maintenance') && review && <p className="bg-amber-500/15 px-4 py-2 text-center text-[13px] font-medium text-amber-900 dark:text-amber-200" role="status">{view === 'hidden' ? t.closedHiddenReview : t.closedMaintReview}</p>}
          {announcement && annC && <p className="px-4 py-2 text-center text-[13px]" style={{ background: annC.bg, color: annC.fg }} data-announcement="">
            {announcement.link ? <a href={announcement.link.startsWith('/') ? to(announcement.link) : announcement.link} {...(announcement.link.startsWith('/') ? {} : { target: '_blank', rel: 'noopener' })} className="underline underline-offset-2">{headingText(announcement.heading, lang)}</a> : headingText(announcement.heading, lang)}
          </p>}
          <Header route={route} dark={dark} setDark={setDark} />
          {!closed && <CurrencyNote />}
          {!closed && <StoreBarTop />}
          {!closed && <StoreHoursBar />}
          <main id="sf-main" ref={mainRef} className="flex-1" aria-busy={state === 'loading' || undefined}>{body}</main>
          <Footer />
        </div>
        {live && <StoreLiveChat />}
        {live && <StoreWhatsApp route={route} />}
        {live && <StoreFollow route={route} />}
        {live && <StoreWelcomePopup route={route} />}
        {live && <StoreWheel route={route} />}
        {live && <StorePush route={route} />}
        {live && <StoreSideCart route={route} />}
        {live && <StoreCompareTray page={a} />}
        {!closed && <StoreTryOnHost />}
        {live && <StoreHeatmap path={`/${route.path.join('/')}`} />}
        {!pv && <StoreTags path={`/${route.path.join('/')}`} />}
        {!pv && <ReviewPanel />}
      </ToastProvider>
    </div>
    </SfThemeProvider>
  );
}

/** Checkout inside a dashboard preview: nothing is ordered from a preview. */
function PreviewOnly() {
  const tx = useTx();
  return (
    <div className={cn(WRAP, 'flex flex-col items-center py-24 text-center')}>
      <h1 className={H1}>{tx('الدفع غير متاح في المعاينة', 'Checkout is not available in a preview')}</h1>
      <p className="mt-2 max-w-md text-muted">{tx('المعاينة تعرض شكل متجرك فقط. جرّب الدفع من متجرك بعد النشر.', 'A preview shows how your store looks. Try checkout in your store after publishing.')}</p>
      <LinkButton href={to('/cart')} variant="secondary" className="mt-6">{tx('السلة', 'Bag')}</LinkButton>
    </div>
  );
}

/** Unknown address: follow the merchant's custom URLs (Online store → Custom URLs) before showing "not found". */
function NotFound({ route }: { route: Route }) {
  const { t, lang } = useS();
  const ctx = useRCtx();
  const list = redirectsStore.use();
  const path = `/${route.path.join('/')}`;
  const tr = servedPath(path, ctx) ? null : trace(path, list, ctx);
  const target = tr && tr.matched && !tr.loop && !tr.tooLong && tr.final && (tr.served || tr.external) ? tr.final : null;
  useEffect(() => {
    if (!tr?.matched || !target) return;
    const froms = new Set(tr.hops.map((h) => h.from));
    redirectsStore.set((l) => l.map((r) => (r.on && froms.has(r.from) ? { ...r, hits: r.hits + 1 } : r)));
    if (!tr.external) replace(to(target, Object.fromEntries(route.query)));
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps
  if (target && tr?.external) return (
    <div className={cn(WRAP, 'flex flex-col items-center py-24 text-center')}>
      <h1 className={H1}>{lang === 'ar' ? 'هذه الصفحة انتقلت' : 'This page has moved'}</h1>
      <p className="mt-2 text-muted">{lang === 'ar' ? 'تتابع خارج المتجر إلى:' : 'It continues outside the store at:'} <bdi dir="ltr">{new URL(target).host}</bdi></p>
      <LinkButton href={target} rel="noopener" size="lg" className="mt-6">{lang === 'ar' ? 'تابع' : 'Continue'}</LinkButton>
    </div>
  );
  if (target) return <PageSkeleton kind={undefined} />;
  return (
    <div className={cn(WRAP, 'flex flex-col items-center py-24 text-center')}>
      <h1 className={H1}>{t.notFoundPage}</h1>
      <LinkButton href={to()} size="lg" className="mt-6">{t.storeHome}</LinkButton>
    </div>
  );
}

function Closed({ view, message, until }: { view: ShopperView; message: string; until?: number | null }) {
  const { t, l, lang } = useS();
  const cfg = useConfig();
  return (
    <div className={cn(WRAP, 'flex flex-col items-center py-24 text-center')}>
      <span className="grid size-14 place-items-center rounded-2xl bg-brand-500/10 text-brand-700 dark:text-brand-300">{view === 'maintenance' ? <Wrench className="size-6" aria-hidden="true" /> : <StoreIcon className="size-6" aria-hidden="true" />}</span>
      <h1 className={cn(H1, 'mt-5')}>{view === 'maintenance' ? t.maintT : t.hiddenT}</h1>
      <p className="mt-2 max-w-md text-muted">{view === 'maintenance' && message ? message : t.closedB(l(cfg.name))}</p>
      {view === 'maintenance' && until && <p className="mt-2 text-sm font-semibold">{lang === 'ar' ? 'نعود ' : 'Back '}{new Date(until).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>}
      <LinkButton href={to('/track')} variant="secondary" className="mt-6">{t.trackTitle}</LinkButton>
    </div>
  );
}

/** Skeletons that match each page's layout, so nothing jumps when content arrives. */
function PageSkeleton({ kind }: { kind?: string }) {
  const grid = (
    <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className="space-y-3"><Skeleton className="aspect-[4/5] w-full rounded-2xl" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/3" /></div>)}
    </div>
  );
  const two = (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-36 w-full rounded-2xl" />)}</div>
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  );
  return (
    <div className={cn(WRAP, 'py-8')} role="status" aria-label="Loading">
      {kind === undefined ? (
        <div className="space-y-10"><Skeleton className="aspect-[4/5] w-full rounded-3xl sm:aspect-[21/9]" />{grid}</div>
      ) : kind === 'p' ? (
        <div className="grid gap-8 md:grid-cols-2"><Skeleton className="aspect-[4/5] w-full rounded-2xl" /><div className="space-y-4"><Skeleton className="h-9 w-2/3" /><Skeleton className="h-6 w-1/4" /><Skeleton className="h-20 w-full" /><Skeleton className="h-12 w-full rounded-xl" /></div></div>
      ) : kind === 'c' || kind === 'search' ? (
        <div className="space-y-6"><Skeleton className="h-9 w-48" />{grid}</div>
      ) : (
        <div className="space-y-6"><Skeleton className="h-9 w-56" />{two}</div>
      )}
    </div>
  );
}

function Header({ route, dark, setDark }: { route: Route; dark: boolean; setDark: (f: (d: boolean) => boolean) => void }) {
  const { t, l, lang } = useS();
  const { setLang } = useLang();
  const tx = useTx();
  const cart = useCart();
  const wishN = useWishIds().length; // guest list when the «wishlist» free app is on and nobody is signed in
  const wishHref = useWishHref();
  const cats = useCategories();
  const cfg = useConfig();
  const content = useStoreContent();
  const { design, identity } = useSfTheme();
  const kit = useThemeKit();
  const logo = mediaSrc(identity.logo, mediaStore.use());
  const layout = identity.header;
  // The merchant's published header menu (Online store → Menus); categories when the menu is empty.
  const menuLinks = content.header.length ? content.header
    : [{ id: 'all', label: { ar: t.all, en: t.all }, path: '/c/all', url: null }, ...cats.map((c) => ({ id: c.id, label: c.name, path: `/c/${c.id}`, url: null }))];
  const n = itemCount(cart);
  const [menu, setMenu] = useState(false);
  const onSearch = route.path[0] === 'search';
  const routeQ = onSearch ? route.query.get('q') ?? '' : '';
  const [q, setQ] = useState(routeQ);
  useEffect(() => { setQ(routeQ); }, [routeQ]);
  const sg = useSmartSuggest(q, { className: 'end-0 w-[min(26rem,90vw)]' }); // «Smart search» free app; nothing when off
  const curCat = route.path[0] === 'c' ? route.path[1] : undefined;
  useEffect(() => { setMenu(false); }, [route]);
  const isCurrent = (path: string | null | undefined) => !!path && (path === `/c/${curCat}` || (!!route.path[0] && path === `/${route.path.join('/')}`));

  const navLink = (href: string, label: string, on: boolean) => (
    <a key={href} href={href} aria-current={on ? 'page' : undefined}
      className={cn('relative inline-flex h-12 items-center whitespace-nowrap px-1 text-[14px] font-medium transition-colors', on ? 'text-fg' : 'text-muted hover:text-fg')}>
      {label}{on && <span className="absolute inset-x-0 bottom-2 h-px bg-fg" aria-hidden="true" />}
    </a>
  );
  const bagLink = (
    <a href={to('/cart')} aria-label={t.bagN(String(n))} aria-current={route.path[0] === 'cart' ? 'page' : undefined} data-sf-bag={n}
      className="relative grid size-10 place-items-center rounded-xl text-fg transition-colors hover:bg-surface-2">
      <ShoppingBag className="size-5" aria-hidden="true" />
      {n > 0 && <span aria-hidden="true" className="absolute top-0.5 end-0.5 grid min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold leading-[18px] text-white tabular-nums">{n}</span>}
    </a>
  );
  const langToggle = <IconButton label={lang === 'ar' ? 'English' : 'العربية'} onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Languages className="size-5" aria-hidden="true" /></IconButton>;
  const darkToggle = <IconButton label={dark ? tx('الوضع الفاتح', 'Light mode') : tx('الوضع الداكن', 'Dark mode')} onClick={() => setDark((d) => !d)}>{dark ? <Sun className="size-5" aria-hidden="true" /> : <Moon className="size-5" aria-hidden="true" />}</IconButton>;
  const prefs = <>{langToggle}{darkToggle}</>;
  const searchForm = (cls: string) => (
    <form role="search" className={cls} onSubmit={(e) => { e.preventDefault(); sg.close(); navigate(to('/search', { q: q.trim() || undefined })); }}>
      <label htmlFor="sf-q" className="sr-only">{t.search}</label>
      <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
      <input id="sf-q" type="search" value={q} placeholder={t.searchPh} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); if (onSearch) replace(to('/search', { q: e.target.value || undefined, sort: route.query.get('sort') ?? undefined })); }}
        className="h-10 w-60 rounded-full border border-border bg-surface ps-9 pe-3 text-sm placeholder:text-subtle focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15" {...sg.inputProps} />
      {sg.box}
    </form>
  );
  const searchLink = (cls: string) => <a href={to('/search')} aria-label={t.search} className={cls}><Search className="size-5" aria-hidden="true" /></a>;
  const wishLink = (cls: string) => (
    <a href={wishHref} aria-label={`${t.wishlist}${wishN ? ` (${wishN})` : ''}`} className={cls}>
      <Heart className="size-5" aria-hidden="true" />{wishN > 0 && <span aria-hidden="true" className="absolute top-2 end-2 size-2 rounded-full bg-brand-600" />}
    </a>
  );
  const accountLink = (cls: string) => <a href={to('/account')} aria-label={t.account} className={cls}><User className="size-5" aria-hidden="true" /></a>;
  const menuButton = (cls: string) => <IconButton label={t.menu} onClick={() => setMenu(true)} className={cls}><Menu className="size-5" aria-hidden="true" /></IconButton>;
  const drawer = menu && (
    <Drawer title={l(cfg.name)} onClose={() => setMenu(false)}>
      <nav aria-label={t.cats}>
        <p className="mb-2 text-xs font-semibold text-subtle">{t.cats}</p>
        <ul className="divide-y divide-border">
          {menuLinks.map((x) => ({ href: x.url ?? to(x.path!), label: l(x.label) })).map((x) => (
            <li key={x.href}><a href={x.href} className="flex h-12 items-center text-[15px] font-medium">{x.label}</a></li>
          ))}
        </ul>
      </nav>
      <ul className="space-y-1 border-t border-border pt-4 text-[15px]">
        <li><a href={to('/account')} className="flex h-11 items-center gap-3"><User className="size-5 text-muted" aria-hidden="true" />{t.account}</a></li>
        <li><a href={wishHref} className="flex h-11 items-center gap-3"><Heart className="size-5 text-muted" aria-hidden="true" />{t.wishlist}{wishN > 0 && <span className="text-sm text-muted tabular-nums">({wishN})</span>}</a></li>
        <li><a href={to('/track')} className="flex h-11 items-center gap-3"><Search className="size-5 text-muted" aria-hidden="true" />{t.track}</a></li>
      </ul>
      <div className="flex gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}><Languages className="size-4" aria-hidden="true" />{lang === 'ar' ? 'English' : 'العربية'}</Button>
        <Button variant="secondary" onClick={() => setDark((d) => !d)}>{dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}{dark ? tx('فاتح', 'Light') : tx('داكن', 'Dark')}</Button>
      </div>
    </Drawer>
  );
  const icon = 'grid size-10 place-items-center rounded-xl text-fg hover:bg-surface-2';

  // A theme's own header gets every piece ready-made (search with suggestions, currency, bag count, menu drawer).
  const Slot = design.slots.Header;
  if (Slot) {
    const parts: HeaderParts = {
      storeName: l(cfg.name), logoSrc: logo,
      logo: logo ? <img src={logo} alt={l(cfg.name)} className="h-9 w-auto max-w-[150px] object-contain sm:h-10 sm:max-w-[200px]" /> : l(cfg.name),
      nav: menuLinks.map((x) => ({ id: x.id, label: l(x.label), href: x.url ?? to(x.path!), external: !!x.url, current: !x.url && isCurrent(x.path) })),
      search: searchForm('relative'), searchLink: searchLink(icon), currency: <CurrencyPicker />, langToggle, darkToggle,
      wish: wishLink(cn('relative', icon)), account: accountLink(icon), bag: bagLink, menuButton: menuButton('text-fg'), openMenu: () => setMenu(true),
      drawer: drawer || null, bagCount: n, wishCount: wishN, isDark: dark,
    };
    return <Slot kit={kit} parts={parts} layout={layout} route={route} />;
  }

  return (
    <header className="glass sticky top-0 z-30 border-b border-border">
      <div className={cn(WRAP, 'flex h-16 items-center gap-2', layout === 'centered' && 'lg:relative')} data-header={layout}>
        {menuButton(cn('-ms-2 text-fg', layout !== 'minimal' && 'lg:hidden'))}
        <a href={to()} className={cn('text-[22px] font-bold tracking-tight text-fg max-lg:absolute max-lg:start-1/2 max-lg:-translate-x-1/2 max-lg:rtl:translate-x-1/2 sm:text-2xl', layout === 'centered' && 'lg:absolute lg:start-1/2 lg:-translate-x-1/2 lg:rtl:translate-x-1/2')}>
          {logo ? <img src={logo} alt={l(cfg.name)} className="h-9 w-auto max-w-[150px] object-contain sm:h-10 sm:max-w-[200px]" /> : l(cfg.name)}
        </a>
        <nav aria-label={t.cats} className={cn('ms-10 hidden items-center gap-6', layout === 'classic' && 'lg:flex')}>
          {menuLinks.map((x) => (x.url ? <a key={x.id} href={x.url} target="_blank" rel="noopener" className="inline-flex h-12 items-center whitespace-nowrap px-1 text-[14px] font-medium text-muted hover:text-fg">{l(x.label)}</a>
            : navLink(to(x.path!), l(x.label), isCurrent(x.path))))}
        </nav>
        <div className="ms-auto flex items-center gap-0.5">
          {searchForm('relative me-1 hidden xl:block')}
          <CurrencyPicker />
          {searchLink(cn(icon, 'xl:hidden'))}
          <span className="hidden items-center lg:flex">{prefs}</span>
          {wishLink('relative hidden size-10 place-items-center rounded-xl text-fg hover:bg-surface-2 sm:grid')}
          {accountLink('hidden size-10 place-items-center rounded-xl text-fg hover:bg-surface-2 sm:grid')}
          {bagLink}
        </div>
      </div>
      {layout === 'centered' && (
        <nav aria-label={t.cats} className={cn(WRAP, 'hidden h-11 items-center justify-center gap-7 border-t border-border lg:flex')}>
          {menuLinks.map((x) => (x.url ? <a key={x.id} href={x.url} target="_blank" rel="noopener" className="inline-flex h-11 items-center whitespace-nowrap px-1 text-[14px] font-medium text-muted hover:text-fg">{l(x.label)}</a>
            : navLink(to(x.path!), l(x.label), isCurrent(x.path))))}
        </nav>
      )}
      {drawer}
    </header>
  );
}

/** "Blog" in the footer once the merchant has a live article and keeps the link on (Online store → Blog → Settings). */
function BlogLink({ cls }: { cls: string }) {
  const { lang } = useS();
  const blog = blogStore.use();
  if (!blog.settings.inMenu || !servedPosts(blog, Date.now()).length) return null;
  return <li><a href={to('/blog')} className={cls}>{lang === 'ar' ? 'المدونة' : 'Blog'}</a></li>;
}

const SOCIAL_NAME: Record<string, string> = { instagram: 'Instagram', x: 'X', tiktok: 'TikTok', snapchat: 'Snapchat', facebook: 'Facebook', linkedin: 'LinkedIn', youtube: 'YouTube' };

function Footer() {
  const { t, l } = useS();
  const tx = useTx();
  const cats = useCategories();
  const cfg = useConfig();
  const content = useStoreContent();
  const social = socialLinks(settingsStore.use().store.social);
  const legal = legalStore.use();
  const { design } = useSfTheme();
  const kit = useThemeKit();
  // Free app «follow»: its «Follow us» icons replace the plain social links.
  const followRow = useFollowFooterOn();
  const col = 'space-y-2.5 text-sm';
  const a = 'text-muted hover:text-fg';
  const care = content.footer.length ? content.footer : [{ id: 'track', label: { ar: t.track, en: t.track }, path: '/track', url: null }, { id: 'acc', label: { ar: t.account, en: t.account }, path: '/account', url: null }];
  const careExtras = (cls: string) => <><BlogLink cls={cls} /><StoreMarketingLinks cls={cls} /><CustomRequestLink className={cls} /><BranchesLink className={cls} /></>;
  const policies = [
    { id: 'shipping', label: t.pShipping, href: to('/page/shipping') }, { id: 'returns', label: t.pReturns, href: to('/page/returns') },
    { id: 'privacy', label: t.pPrivacy, href: to('/page/privacy') }, { id: 'terms', label: t.pTerms, href: to('/page/terms') },
    ...(legal.complaints.on ? [{ id: 'complaints', label: tx('الشكاوى والاقتراحات', 'Complaints and suggestions'), href: to('/page/complaints') }] : []),
    ...(legal.licences.on ? [{ id: 'licences', label: tx('الرخص والسجل التجاري', 'Licences and registration'), href: to('/page/licences') }] : []),
  ];
  const bottom = (
    <div className={cn(WRAP, 'flex flex-col gap-3 border-t border-border py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between')}>
      <p>{t.demoFoot} <a href="/products/credits.html" target="_blank" rel="noopener" className="underline-offset-2 hover:underline">{t.credits}</a></p>
      <a href={link('/site')} className="inline-flex items-center gap-1.5 text-subtle hover:text-muted">{t.powered} <bdi dir="ltr" className="font-semibold">LAK</bdi></a>
    </div>
  );
  const Slot = design.slots.Footer;
  if (Slot) {
    const parts: FooterParts = {
      storeName: l(cfg.name), about: t.aboutBody(l(cfg.name)), vatNote: t.vatNote, careHours: t.careHours,
      follow: <StoreFollowRow />, social: followRow ? [] : social.map((x) => ({ id: x.id, label: SOCIAL_NAME[x.id], href: x.url, external: true })),
      shop: cats.map((c) => ({ id: c.id, label: l(c.name), href: to(`/c/${c.id}`) })),
      care: care.map((x) => ({ id: x.id, label: l(x.label), href: x.url ?? to(x.path!), external: !!x.url })),
      policies, careExtras, legal: bottom,
      headings: { shop: t.shopH, care: t.care, policies: t.policies, follow: tx('حساباتنا', 'Follow us') },
    };
    return <Slot kit={kit} parts={parts} />;
  }
  return (
    <footer className="mt-20 border-t border-border bg-surface">
      <div className={cn(WRAP, 'grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
        <div className="space-y-3">
          <p className="text-xl font-bold tracking-tight">{l(cfg.name)}</p>
          <p className="max-w-xs text-sm text-muted">{t.aboutBody(l(cfg.name))}</p>
          <StoreFollowRow />
          {!followRow && social.length > 0 && (
            <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs" aria-label={tx('حساباتنا', 'Follow us')}>
              {social.map((x) => <li key={x.id}><a href={x.url} target="_blank" rel="noopener" className="font-medium text-muted underline-offset-2 hover:text-fg hover:underline">{SOCIAL_NAME[x.id]}</a></li>)}
            </ul>
          )}
          <p className="text-xs text-muted">{t.vatNote}</p>
        </div>
        <nav aria-label={t.cats}>
          <h2 className="mb-3 text-[13px] font-semibold">{t.shopH}</h2>
          <ul className={col}>{cats.map((c) => <li key={c.id}><a href={to(`/c/${c.id}`)} className={a}>{l(c.name)}</a></li>)}</ul>
        </nav>
        <nav aria-label={t.care}>
          <h2 className="mb-3 text-[13px] font-semibold">{t.care}</h2>
          <ul className={col}>
            {care.map((x) => (
              <li key={x.id}><a href={x.url ?? to(x.path!)} {...(x.url ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{l(x.label)}</a></li>
            ))}
            {careExtras(a)}
            <li className="text-xs leading-relaxed text-muted">{t.careHours}</li>
          </ul>
        </nav>
        <nav aria-label={t.policies}>
          <h2 className="mb-3 text-[13px] font-semibold">{t.policies}</h2>
          <ul className={col}>
            {policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>)}
          </ul>
        </nav>
      </div>
      {bottom}
    </footer>
  );
}
