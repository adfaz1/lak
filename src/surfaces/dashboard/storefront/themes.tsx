// Theme store (`#/dashboard/storefront/themes`): LAK's own original themes, all free. Every preview is the merchant's
// real store (their products, sections and texts) rendered in an iframe at true phone/tablet/desktop widths, with the
// theme tried on the DRAFT in memory only. «جرّب على متجري» applies the theme to the draft; nothing reaches shoppers
// until the merchant publishes through the existing review-and-publish flow (with rollback to any version).
// URL: `?q=` search, `?sector=` filter, `?preview=<id>&device=&page=&mode=` full preview, `?compare=a,b`, `?apply=<id>`.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Brush, Check, Columns2, Eye, Moon, Palette, Sun, Upload, Users, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { replace, type Route } from '../../../core/router';
import { can, canSee } from '../../merchant/perms';
import { logAction, themeStore } from '../../merchant/stores';
import { publishTheme, rollbackTheme } from '../../merchant/workspace';
import { liveIdentity } from '../../storefront/theme';
import { useCatalog } from '../../storefront/data';
import { SECTOR_NAMES, type Sector, type ThemeMeta } from '../../storefront/themes/contract';
import { FONTS } from '../../storefront/themes/fonts';
import { metaById, themeIdOf, themeMetas, themeName } from '../../storefront/themes/registry';
import { applyTheme, planApply } from '../../storefront/themes/apply';
import { previewHref, type PreviewPage } from '../../storefront/themes/preview';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorState, LinkButton, Segmented, Skeleton, cn, useTx } from '../../../ds/ui';
import { Alert, Checkbox, FilterChip, Modal, PageHeader, SearchInput, Simulated, useToast } from '../../../ds/kit';
import { useDashState, setDashState } from '../review';
import { NoAccess, ReviewRole, useRole } from '../marketing/access';
import { DecisionMarker } from '../settings/decision-marker';
import { StoreTabs, storeHref } from './nav';
import { draftIdentity, identityChanges } from './identity';
import { pendingChanges } from './model';
import { freeAppsStore } from '../apps/free/registry';
import { useIdentityLabels } from './identity-panel';

type Device = 'phone' | 'tablet' | 'desktop';
type Mode = 'light' | 'dark';
const DEVICES: Record<Device, { w: number; h: number }> = { phone: { w: 390, h: 800 }, tablet: { w: 820, h: 1100 }, desktop: { w: 1280, h: 820 } };
const PAGES: PreviewPage[] = ['home', 'listing', 'product'];

/** Keep the current query and change some keys ('' or undefined removes a key). */
function go(route: Route, q: Record<string, string | undefined>, keep = true) {
  const next: Record<string, string | undefined> = {};
  if (keep) route.query.forEach((v, k) => { if (k !== 'apply') next[k] = v; });
  for (const [k, v] of Object.entries(q)) next[k] = v || undefined;
  replace(storeHref('themes', next));
}
const one = <T extends string>(v: string | null, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);

/** A product that shows the product page well: in stock, with several variants when there is one. */
function useSampleProduct(): string | undefined {
  const cat = useCatalog();
  return useMemo(() => (cat.find((p) => p.variants.length > 1 && p.variants.some((v) => v.stock > 0)) ?? cat[0])?.id, [cat]);
}

// Mini cards each run a full store in an iframe. Loading 24 at once starves the browser, so a mini frame mounts only
// when its card is near the screen, and at most MINI_SLOTS load at the same time; the rest wait their turn.
const MINI_SLOTS = 3;
let miniBusy = 0;
const miniWaiting: (() => void)[] = [];
function takeMiniSlot(go: () => void): () => void {
  let cancelled = false;
  const run = () => { if (!cancelled) { miniBusy++; go(); } };
  if (miniBusy < MINI_SLOTS) run(); else miniWaiting.push(run);
  return () => { cancelled = true; const i = miniWaiting.indexOf(run); if (i >= 0) miniWaiting.splice(i, 1); };
}
function freeMiniSlot() {
  miniBusy = Math.max(0, miniBusy - 1);
  const next = miniWaiting.shift();
  if (next) next();
}

/** Whether a mini frame may mount: near the screen and holding a load slot. Full previews mount at once. */
function useMiniGate(mini: boolean | undefined, box: React.RefObject<HTMLDivElement | null>): [boolean, () => void] {
  const [near, setNear] = useState(!mini);
  const [go, setGo] = useState(!mini);
  const held = useRef(false);
  const done = () => { if (held.current) { held.current = false; freeMiniSlot(); } };
  useEffect(() => {
    if (!mini || near) return;
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setNear(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [mini, near, box]);
  useEffect(() => {
    if (!mini || !near || go) return;
    return takeMiniSlot(() => { held.current = true; setGo(true); setTimeout(() => done(), 15000); });
  }, [mini, near, go]);
  useEffect(() => () => done(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return [go, done];
}

/** The real storefront in an iframe at a true device width, scaled down to fit its box. */
function Frame({ theme, device, page, mode, title, mini, height }: { theme: string; device: Device; page: PreviewPage; mode: Mode; title: string; mini?: boolean; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const productId = useSampleProduct();
  const [go, loaded] = useMiniGate(mini, box);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const d = DEVICES[device];
  const vh = height ?? d.h;
  const scale = w ? Math.min(1, w / d.w) : 0;
  const src = `${location.pathname}${location.search}${previewHref({ theme, source: 'theme', dark: mode === 'dark', page, productId })}`;
  return (
    <div ref={box} className={cn('relative w-full overflow-hidden bg-surface-2/50', !mini && 'rounded-xl border border-border')} style={{ height: scale ? vh * scale : mini ? 300 : 480 }}>
      {scale > 0 && go ? (
        <iframe key={src} src={src} title={title} onLoad={() => setTimeout(loaded, 1500)} width={d.w} height={vh} tabIndex={mini ? -1 : undefined} aria-hidden={mini || undefined}
          className={cn('absolute top-0 border-0 bg-surface', mini && 'pointer-events-none')}
          style={{ left: Math.max(0, (w - d.w * scale) / 2), transform: `scale(${scale})`, transformOrigin: 'top left' }} />
      ) : <Skeleton className="size-full" />}
    </div>
  );
}

export default function ThemesPage({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const role = useRole();
  const state = useDashState();
  const theme = themeStore.use();
  const metas = themeMetas();
  const live = themeIdOf(liveIdentity(theme));
  const inDraft = themeIdOf(draftIdentity(theme));
  const q = route.query;
  const preview = metaById(q.get('preview'));
  const compare = (q.get('compare') ?? '').split(',').map((id) => metaById(id)).filter((m): m is ThemeMeta => !!m).slice(0, 2);
  const apply = metaById(q.get('apply'));
  const status = { live, inDraft };

  const header = (
    <>
      <PageHeader title={tx('متجر الثيمات', 'Theme store')}
        description={tx(`${metas.length} ثيمات أصلية من «لك»، كلها مجانية · جرّبها على متجرك كمسودة ثم انشر`, `${metas.length} original LAK themes, all free · try one on your store as a draft, then publish`)}
        meta={<Badge tone="green">{tx(`الحالي: ${themeName(live, 'ar')}`, `Current: ${themeName(live, 'en')}`)}</Badge>}
        actions={<LinkButton variant="secondary" href={storeHref('theme', { edit: 'identity' })}><Brush className="size-4" aria-hidden="true" />{tx('محرر الهوية', 'Identity editor')}</LinkButton>} />
      <StoreTabs current="themes" />
      <ReviewRole />
    </>
  );
  if (!canSee(role, 'storefront')) return <div className="space-y-6"><ReviewRole /><NoAccess title={tx('المتجر الإلكتروني غير متاح لدورك', 'The online store is not available for your role')} /></div>;
  if (state === 'loading') return (
    <div className="space-y-6" aria-busy="true">{header}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3" role="status" aria-label="Loading">{[0, 1, 2].map((i) => <div key={i} className="space-y-3 rounded-2xl border border-border bg-surface p-4"><Skeleton className="h-64 w-full rounded-xl" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-3/4" /></div>)}</div>
    </div>
  );
  if (state === 'error') return (
    <div className="space-y-6">{header}
      <Card><ErrorState as="h2" title={tx('تعذّر تحميل الثيمات', 'Themes could not load')} onRetry={() => setDashState('live')}>{tx('متجرك المنشور لم يتغير. المرجع SIM-THEME-504.', 'Your live store did not change. Ref SIM-THEME-504.')}</ErrorState></Card>
    </div>
  );

  const draftBanner = inDraft !== live && (
    <Alert tone="info" title={tx(`ثيم «${themeName(inDraft, 'ar')}» في المسودة`, `“${themeName(inDraft, 'en')}” is in your draft`)}
      action={<LinkButton size="sm" href={storeHref('theme', { edit: 'identity' })}><Upload className="size-4" aria-hidden="true" />{tx('راجع وانشر', 'Review and publish')}</LinkButton>}>
      {tx(`العملاء يرون «${themeName(live, 'ar')}» حتى تنشر المسودة.`, `Shoppers see “${themeName(live, 'en')}” until you publish the draft.`)}
    </Alert>
  );

  return (
    <div className="space-y-6">
      {header}
      {draftBanner}
      {preview ? <PreviewView route={route} meta={preview} status={status} />
        : compare.length === 2 ? <CompareView route={route} a={compare[0]} b={compare[1]} status={status} />
        : <Gallery route={route} metas={metas} status={status} lang={lang} />}
      {apply && <ApplyModal meta={apply} onClose={() => go(route, {})} />}
    </div>
  );
}

interface Status { live: string; inDraft: string }

function StatusBadges({ id, status }: { id: string; status: Status }) {
  const tx = useTx();
  return (
    <>
      {status.live === id && <Badge tone="green">{tx('الحالي', 'Current')}</Badge>}
      {status.inDraft === id && status.live !== id && <Badge tone="brand">{tx('في المسودة', 'In draft')}</Badge>}
    </>
  );
}

function TryButton({ route, meta, status, size = 'sm' }: { route: Route; meta: ThemeMeta; status: Status; size?: 'sm' }) {
  const tx = useTx();
  const live = status.live === meta.id;
  return (
    <Button size={size} disabled={live} onClick={() => go(route, { apply: meta.id })}>
      {live ? <><Check className="size-4" aria-hidden="true" />{tx('مفعّل على متجرك', 'Live on your store')}</>
        : status.inDraft === meta.id ? tx('انشره على متجري', 'Publish on my store') : tx('استخدم هذا الثيم', 'Use this theme')}
    </Button>
  );
}

function Gallery({ route, metas, status, lang }: { route: Route; metas: ThemeMeta[]; status: Status; lang: 'ar' | 'en' }) {
  const tx = useTx();
  const search = route.query.get('q') ?? '';
  const sector = route.query.get('sector') ?? '';
  const [picked, setPicked] = useState<string[]>([]);
  const used = useMemo(() => [...new Set(metas.flatMap((m) => m.sectors))] as Sector[], [metas]);
  const needle = search.trim().toLowerCase();
  const shown = metas.filter((m) => (!sector || m.sectors.includes(sector as Sector))
    && (!needle || [m.name.ar, m.name.en, m.tagline.ar, m.tagline.en, ...m.features.flatMap((f) => [f.ar, f.en]), ...m.sectors.flatMap((s) => [SECTOR_NAMES[s].ar, SECTOR_NAMES[s].en])].some((x) => x.toLowerCase().includes(needle))));
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p.filter((x) => x !== id), id].slice(-2) : p.filter((x) => x !== id)));

  return (
    <section aria-labelledby="h-lak-themes" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="h-lak-themes" className="me-auto flex items-center gap-1.5 text-[15px] font-semibold text-fg"><Palette className="size-4 text-muted" aria-hidden="true" />{tx('ثيمات لك', 'LAK themes')}<Badge>{shown.length}</Badge><Badge tone="green">{tx('مجانية', 'Free')}</Badge></h2>
        <SearchInput value={search} onChange={(v) => go(route, { q: v })} placeholder={tx('ابحث في الثيمات', 'Search themes')} />
        <FilterChip label={tx('القطاع', 'Sector')} value={sector} onChange={(v) => go(route, { sector: v })} options={used.map((s) => ({ value: s, label: SECTOR_NAMES[s][lang] }))} />
      </div>
      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3 text-sm" role="status">
          <Columns2 className="size-4 text-muted" aria-hidden="true" />
          <span className="me-auto">{picked.length === 2 ? tx(`قارن «${themeName(picked[0], 'ar')}» و«${themeName(picked[1], 'ar')}»`, `Compare “${themeName(picked[0], 'en')}” and “${themeName(picked[1], 'en')}”`) : tx('اختر ثيمًا ثانيًا للمقارنة', 'Pick a second theme to compare')}</span>
          <Button size="sm" variant="secondary" onClick={() => setPicked([])}><X className="size-4" aria-hidden="true" />{tx('إلغاء', 'Clear')}</Button>
          <Button size="sm" disabled={picked.length < 2} onClick={() => go(route, { compare: picked.join(',') }, false)}>{tx('قارن', 'Compare')}</Button>
        </div>
      )}
      {shown.length === 0 ? (
        <Card><EmptyState icon={<Palette className="size-6" aria-hidden="true" />} title={tx('لا ثيمات تطابق البحث', 'No themes match')}
          action={<Button variant="secondary" onClick={() => go(route, { q: '', sector: '' })}>{tx('مسح البحث والقطاع', 'Clear search and sector')}</Button>}>{tx('جرّب كلمة أخرى أو قطاعًا آخر.', 'Try another word or sector.')}</EmptyState></Card>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((m) => (
            <li key={m.id}>
              <Card className="flex h-full flex-col overflow-hidden">
                <div className="border-b border-border"><Frame theme={m.id} device="phone" page="home" mode="light" mini height={760} title={m.name[lang]} /></div>
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 flex-1 text-[15px] font-semibold text-fg">{m.name[lang]}</h3>
                    <StatusBadges id={m.id} status={status} />
                  </div>
                  <p className="mt-0.5 text-[13px] text-muted">{m.tagline[lang]}</p>
                  <p className="mt-2 flex flex-wrap gap-1">{m.sectors.slice(0, 4).map((s) => <Badge key={s}>{SECTOR_NAMES[s][lang]}</Badge>)}</p>
                  <ul className="mt-3 flex-1 space-y-1 text-xs text-muted">{m.features.slice(0, 3).map((f) => <li key={f.en} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{f[lang]}</li>)}</ul>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => go(route, { preview: m.id }, false)}><Eye className="size-4" aria-hidden="true" />{tx('معاينة', 'Preview')}</Button>
                    <TryButton route={route} meta={m} status={status} />
                    <label className="ms-auto inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                      <Checkbox checked={picked.includes(m.id)} onChange={(on) => toggle(m.id, on)} label={tx(`قارن ${m.name.ar}`, `Compare ${m.name.en}`)} />{tx('قارن', 'Compare')}
                    </label>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card>
        <CardHeader title={<span className="flex items-center gap-1.5"><Users className="size-4 text-muted" aria-hidden="true" />{tx('ثيمات المصممين', 'Designer themes')}</span>} action={<DecisionMarker id="themeRevenue" />} />
        <EmptyState icon={<Palette className="size-6" aria-hidden="true" />} title={tx('ثيمات المصممين الخارجيين بانتظار الاعتماد', 'Third-party designer themes are pending approval')}>
          {tx('لا نعرض ثيمات أو مصممين قبل اعتماد شروط المراجعة.', 'No themes or designers are listed before review terms are approved.')}
        </EmptyState>
      </Card>
    </section>
  );
}

function usePreviewControls(route: Route, devices: Device[]) {
  const tx = useTx();
  const device = one(route.query.get('device'), devices, devices[0]);
  const page = one(route.query.get('page'), PAGES, 'home');
  const mode = one(route.query.get('mode'), ['light', 'dark'] as const, 'light');
  const L: Record<Device | PreviewPage, string> = { phone: tx('جوال', 'Phone'), tablet: tx('جهاز لوحي', 'Tablet'), desktop: tx('كمبيوتر', 'Desktop'), home: tx('الرئيسية', 'Home'), listing: tx('المنتجات', 'Products'), product: tx('صفحة منتج', 'Product page'), cart: tx('السلة', 'Bag') };
  const controls = (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented label={tx('الجهاز', 'Device')} value={device} onChange={(v) => go(route, { device: v })} options={devices.map((d) => ({ value: d, label: L[d] }))} />
      <Segmented label={tx('الصفحة', 'Page')} value={page} onChange={(v) => go(route, { page: v })} options={PAGES.map((p) => ({ value: p, label: L[p] }))} />
      <Button size="sm" variant="secondary" aria-pressed={mode === 'dark'} onClick={() => go(route, { mode: mode === 'dark' ? 'light' : 'dark' })}>
        {mode === 'dark' ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}{mode === 'dark' ? tx('الوضع الفاتح', 'Light mode') : tx('الوضع الداكن', 'Dark mode')}
      </Button>
    </div>
  );
  return { device, page, mode, controls };
}

const Back = ({ route }: { route: Route }) => {
  const tx = useTx();
  return <Button size="sm" variant="secondary" onClick={() => go(route, { preview: '', compare: '', device: '', page: '', mode: '' })}><ArrowRight className="size-4 ltr:rotate-180" aria-hidden="true" />{tx('كل الثيمات', 'All themes')}</Button>;
};

function PreviewView({ route, meta, status }: { route: Route; meta: ThemeMeta; status: Status }) {
  const tx = useTx();
  const { lang } = useLang();
  const { device, page, mode, controls } = usePreviewControls(route, ['phone', 'tablet', 'desktop']);
  const fonts = meta.tokens.fonts ? [...new Set([meta.tokens.fonts.heading, meta.tokens.fonts.body])].map((f) => FONTS[f].name[lang]) : [tx('خط المتجر الحالي', 'Your current store font')];
  return (
    <section aria-labelledby="h-theme-preview" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Back route={route} />
        <h2 id="h-theme-preview" className="me-auto text-[17px] font-semibold text-fg">{tx(`معاينة «${meta.name.ar}»`, `Preview “${meta.name.en}”`)}</h2>
        <StatusBadges id={meta.id} status={status} />
        <TryButton route={route} meta={meta} status={status} />
      </div>
      {controls}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className={cn('mx-auto w-full', device === 'phone' ? 'max-w-[390px]' : device === 'tablet' ? 'max-w-[820px]' : '')}>
          <Frame theme={meta.id} device={device} page={page} mode={mode} title={tx(`معاينة ${meta.name.ar} بمنتجاتك`, `${meta.name.en} preview with your products`)} />
          <p className="mt-2 text-xs text-muted">{tx('معاينة بمنتجاتك وأقسامك الحالية؛ لا يراها العملاء ولا تُحفظ.', 'With your current products and sections; shoppers do not see it and nothing is saved.')}</p>
        </div>
        <Card className="h-fit space-y-3 p-4 text-sm">
          <p className="text-muted">{meta.tagline[lang]}</p>
          <ul className="space-y-1.5">{meta.features.map((f) => <li key={f.en} className="flex gap-1.5"><Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{f[lang]}</li>)}</ul>
          <dl className="space-y-1.5 border-t border-border pt-3 text-xs">
            <div className="flex justify-between gap-3"><dt className="text-muted">{tx('القطاعات', 'Sectors')}</dt><dd className="text-end">{meta.sectors.map((s) => SECTOR_NAMES[s][lang]).join(tx('، ', ', '))}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">{tx('الخطوط', 'Fonts')}</dt><dd className="text-end">{fonts.join(tx('، ', ', '))}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">{tx('السعر', 'Price')}</dt><dd>{tx('مجاني', 'Free')}</dd></div>
          </dl>
        </Card>
      </div>
    </section>
  );
}

function CompareView({ route, a, b, status }: { route: Route; a: ThemeMeta; b: ThemeMeta; status: Status }) {
  const tx = useTx();
  const { lang } = useLang();
  const { device, page, mode, controls } = usePreviewControls(route, ['phone', 'desktop']);
  return (
    <section aria-labelledby="h-theme-compare" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Back route={route} />
        <h2 id="h-theme-compare" className="me-auto text-[17px] font-semibold text-fg">{tx(`مقارنة «${a.name.ar}» و«${b.name.ar}»`, `Compare “${a.name.en}” and “${b.name.en}”`)}</h2>
      </div>
      {controls}
      <div className="grid gap-4 md:grid-cols-2">
        {[a, b].map((m) => (
          <div key={m.id} className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="me-auto text-[15px] font-semibold text-fg">{m.name[lang]}</h3>
              <StatusBadges id={m.id} status={status} />
              <Button size="sm" variant="secondary" onClick={() => go(route, { compare: '', preview: m.id })}><Eye className="size-4" aria-hidden="true" />{tx('معاينة كاملة', 'Full preview')}</Button>
              <TryButton route={route} meta={m} status={status} />
            </div>
            <div className={cn('mx-auto w-full', device === 'phone' && 'max-w-[390px]')}>
              <Frame theme={m.id} device={device} page={page} mode={mode} title={tx(`معاينة ${m.name.ar}`, `${m.name.en} preview`)} />
            </div>
            <ul className="space-y-1 text-xs text-muted">{m.features.map((f) => <li key={f.en} className="flex gap-1.5"><Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{f[lang]}</li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Installs the free apps a theme is built around that the merchant doesn't have yet; returns the ones installed.
 *  An app the merchant has (on or paused) is left exactly as it is. */
function installThemeApps(meta: ThemeMeta): string[] {
  const want = (meta.apps ?? []).filter((a) => !freeAppsStore.get()[a]);
  if (want.length) freeAppsStore.set((s) => ({ ...s, ...Object.fromEntries(want.map((a) => [a, { on: true, installedAt: new Date().toISOString(), settings: {} }])) }));
  return want;
}

function ApplyModal({ meta, onClose }: { meta: ThemeMeta; onClose: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const L = useIdentityLabels();
  const theme = themeStore.use();
  const plan = planApply(theme, meta);
  // A theme with its own fonts ignores the identity typeface, so show the theme's fonts instead of that change.
  const themeFonts = meta.tokens.fonts && [...new Set([meta.tokens.fonts.heading, meta.tokens.fonts.body])].map((f) => FONTS[f].name[lang]).join(tx('، ', ', '));
  const idCh = identityChanges(draftIdentity(theme), draftIdentity(plan.next)).filter((c) => !(themeFonts && c.key === 'font'));
  const hadDraft = pendingChanges(theme).length > 0 || identityChanges(liveIdentity(theme), draftIdentity(theme)).length > 0;
  const value = (k: string, v: string | null) => (k === 'theme' ? themeName(v, lang) : k === 'font' ? L.font(v as never) : k === 'button' ? L.button(v as never) : k === 'header' ? L.header(v as never) : v ?? '—');
  const role = useRole();
  const mayPublish = can(role, 'theme.publish');
  const publishNow = () => {
    const before = themeStore.get();
    const prev = before.published.version;
    themeStore.set((t) => publishTheme(applyTheme(t, meta), `Theme: ${meta.name.en}`));
    // The free apps the theme is built around come with it (an app the merchant already has keeps its settings).
    const added = installThemeApps(meta);
    if (added.length) logAction('store', { ar: `ثبّت تطبيق «التجربة الافتراضية» مع ثيم «${meta.name.ar}»`, en: `Installed the Virtual try-on app with the “${meta.name.en}” theme` }, { target: 'tryon' });
    logAction('store', { ar: `طبّق ثيم «${meta.name.ar}» ونشره على المتجر`, en: `Applied and published the “${meta.name.en}” theme` }, { target: meta.id });
    toast({ tone: 'ok', text: tx(`«${meta.name.ar}» صار على متجرك. افتح المتجر لتراه`, `“${meta.name.en}” is now live on your store. Open the store to see it`),
      action: { label: tx('رجوع للسابق', 'Roll back'), run: () => { themeStore.set((t) => rollbackTheme(t, prev)); logAction('store', { ar: `رجع المتجر للإصدار ${prev} بعد تجربة «${meta.name.ar}»`, en: `Rolled the store back to v${prev} after “${meta.name.en}”` }, { target: meta.id }); } } });
    onClose();
    window.open(`${location.pathname}${location.search}#/store`, '_blank', 'noopener');
  };
  const run = () => {
    const before = themeStore.get();
    themeStore.set((t) => applyTheme(t, meta));
    logAction('store', { ar: `جرّب ثيم «${meta.name.ar}» على مسودة المتجر (لم يُنشر)`, en: `Tried the “${meta.name.en}” theme on the store draft (not published)` }, { target: meta.id });
    toast({ tone: 'ok', text: tx(`طُبّق «${meta.name.ar}» على المسودة`, `“${meta.name.en}” applied to the draft`), action: { label: tx('تراجع', 'Undo'), run: () => { themeStore.set(before); logAction('store', { ar: `تراجع عن تجربة ثيم «${meta.name.ar}» على المسودة`, en: `Undid trying the “${meta.name.en}” theme on the draft` }, { target: meta.id }); } } });
    onClose();
  };
  const secName = (themeKind?: string) => { const k = themeKind?.split(':')[1] ?? ''; return metaById(themeKind?.split(':')[0])?.sections?.[k]?.name[lang] ?? k; };
  return (
    <Modal title={tx(`تجربة «${meta.name.ar}» على متجرك`, `Try “${meta.name.en}” on your store`)} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button>
        <Button variant={mayPublish ? 'secondary' : undefined} onClick={run}>{tx('على المسودة فقط', 'Draft only')}</Button>
        {mayPublish && <Button onClick={publishNow}><Upload className="size-4" aria-hidden="true" />{tx('طبّق وانشر على متجري', 'Apply and publish')}</Button>}</>}>
      <div className="rounded-xl border border-border p-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-fg"><ArrowLeftRight className="size-3.5" aria-hidden="true" />{tx('ما يتغير في المسودة', 'What changes in the draft')}</p>
        <ul className="space-y-1.5 text-sm">
          {idCh.map((c) => (
            <li key={c.key} className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="text-muted">{L.key(c.key)}:</span>
              {c.key === 'accent' ? <span className="inline-flex items-center gap-1.5"><span className="size-3.5 rounded-full border border-border" style={{ background: c.before ?? undefined }} />{tx('←', '→')}<span className="size-3.5 rounded-full border border-border" style={{ background: c.after ?? undefined }} /><bdi dir="ltr" className="text-xs">{c.after}</bdi></span>
                : <span>{value(c.key, c.before)} {tx('←', '→')} {value(c.key, c.after)}</span>}
            </li>
          ))}
          {themeFonts && <li><span className="text-muted">{tx('الخطوط', 'Fonts')}:</span> {themeFonts}</li>}
          {meta.apps?.includes('tryon') && <li>{tx('مع النشر يُثبَّت تطبيق «التجربة الافتراضية» المجاني: عملاؤك يجرّبون المنتج على وجوههم بكاميرا الجوال أو الكمبيوتر', 'Publishing also installs the free Virtual try-on app: shoppers try products on their own face with their phone or computer camera')}</li>}
          {plan.added.map((s) => <li key={s.id}>{tx(`قسم جديد: «${secName(s.themeKind)}» بنص افتراضي تعدّله أنت`, `New section: “${secName(s.themeKind)}” with default text you can edit`)}</li>)}
          <li className="text-muted">{plan.moved ? tx(`ترتيب ${plan.moved} أقسام في الصفحة الرئيسية`, `Order of ${plan.moved} homepage sections`) : tx('ترتيب الأقسام كما هو', 'Section order unchanged')}</li>
          {plan.dormant.length > 0 && <li className="text-muted">{tx(`${plan.dormant.length} أقسام من ثيم آخر تبقى محفوظة ولا تظهر مع هذا الثيم`, `${plan.dormant.length} sections from another theme stay saved but do not show with this theme`)}</li>}
          {idCh.length === 0 && plan.moved === 0 && plan.added.length === 0 && <li className="text-muted">{tx('لا تغيير؛ المسودة تطابق هذا الثيم', 'No change; the draft already matches')}</li>}
        </ul>
      </div>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted">{tx('يبقى كما هو', 'Kept')}</dt><dd className="text-end">{tx('الشعار والأيقونة والمنتجات ونصوص أقسامك', 'Logo, favicon, products and your section texts')}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">{tx('ما يراه العملاء', 'What shoppers see')}</dt><dd className="text-end">{mayPublish ? tx('الثيم فورًا مع «طبّق وانشر»، ولا شيء مع «المسودة فقط»', 'The theme at once with “Apply and publish”; nothing with “Draft only”') : tx('لا شيء حتى ينشر المالك', 'Nothing until the Owner publishes')}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">{tx('السعر', 'Price')}</dt><dd>{tx('مجاني', 'Free')}</dd></div>
      </dl>
      {hadDraft && <Alert tone="warn">{tx('لديك تعديلات غير منشورة؛ يستبدل الثيم اللون والخط والأزرار والرأس ويعيد ترتيب الأقسام، ولا يحذف شيئًا.', 'You have unpublished edits; the theme replaces colour, type, buttons and header and reorders sections, and deletes nothing.')}</Alert>}
      <p className="flex items-center gap-2 text-xs text-muted"><Simulated />{tx('كل نشر يُحفظ كإصدار، وتقدر ترجع لأي إصدار سابق من «رجوع للسابق» أو سجل الإصدارات.', 'Every publish is saved as a version; roll back from “Roll back” or the version history.')}</p>
    </Modal>
  );
}
