// «تقنية»: a devices store that leads with the specs. A dark console bar, spec cards (brand, key fields, stock,
// compare), a spec table on the product page from the product's own fields, a light compare of up to 4 products (the
// «compare» free app takes over when it is on) and «Shop by brand» from the real brands.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Columns3, Cpu, ShoppingCart, Trash2, X } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import meta from './meta';
import { cardSpecs, compareMatrix, specRows, type Product } from './specs';
import { clearPicks, pick, unpick, usePicks } from './compare-state';

const rowsOf = (kit: ThemeKit, p: Product) => specRows(p, kit.colors(p).map((c) => ({ ar: c.name, en: c.name })));
const stockOf = (kit: ThemeKit, p: Product): 'in' | 'low' | 'out' => {
  if (kit.soldOut(p)) return 'out';
  const n = p.variants.reduce((a, v) => a + Math.max(0, v.stock), 0);
  return n <= 3 ? 'low' : 'in';
};
const DOT = { in: 'bg-emerald-500', low: 'bg-amber-500', out: 'bg-red-500' } as const;

function StockLine({ kit, p, className }: { kit: ThemeKit; p: Product; className?: string }) {
  const s = stockOf(kit, p);
  return <span className={kit.ui.cn('inline-flex items-center gap-1.5 text-[12px] font-medium text-muted', className)}><span aria-hidden="true" className={kit.ui.cn('size-2 rounded-full', DOT[s])} />{kit.t.stock[s]}</span>;
}

/* ───────────── Compare (own, light; hidden while the «compare» app is on) ───────────── */

function CompareButton({ kit, p, wide }: { kit: ThemeKit; p: Product; wide?: boolean }) {
  const picks = usePicks();
  const [full, setFull] = useState(false);
  useEffect(() => { if (!full) return; const t = window.setTimeout(() => setFull(false), 2200); return () => window.clearTimeout(t); }, [full]);
  const on = picks.some((x) => x.id === p.id);
  const name = kit.l(p.name);
  return (
    <button type="button" data-tq-cmp aria-pressed={on} onClick={() => { if (!pick(p)) setFull(true); }}
      aria-label={on ? kit.tx(`أزل ${name} من المقارنة`, `Remove ${name} from compare`) : kit.tx(`أضف ${name} للمقارنة`, `Add ${name} to compare`)}
      className={kit.ui.cn('inline-flex h-10 min-w-0 items-center justify-center gap-1 rounded-[var(--sf-radius-btn)] border px-2 text-[13px] sm:gap-1.5 sm:px-3 font-medium transition-colors',
        on ? 'border-brand-600 bg-brand-600/10 text-brand-700 dark:text-brand-300' : 'border-border text-fg hover:bg-surface-2', wide ? 'w-auto' : 'flex-1')}>
      {on ? <Check className="size-4 shrink-0" aria-hidden="true" /> : <Columns3 className="size-4 shrink-0" aria-hidden="true" />}
      <span className="truncate" aria-live="polite">{full ? kit.tx('الحد 4 منتجات', 'Max 4 products') : on ? kit.tx('في المقارنة', 'Comparing') : kit.tx('قارن', 'Compare')}</span>
    </button>
  );
}

function CompareDialog({ kit, open, onClose }: { kit: ThemeKit; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const picks = usePicks();
  const [diff, setDiff] = useState(false);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => { if (open && !picks.length) onClose(); }, [open, picks.length, onClose]);
  const { Photo, Price, cn } = kit.ui;
  const lines = compareMatrix(picks.map((p) => rowsOf(kit, p)));
  const shown = diff ? lines.filter((x) => !x.same) : lines;
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="tq-cmp-h" data-tq-dialog
      className="m-auto max-h-[88vh] w-[min(1040px,calc(100vw-24px))] overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface p-0 text-fg backdrop:bg-black/60">
      {open && (
        <div className="flex max-h-[88vh] flex-col">
          <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-6">
            <h2 id="tq-cmp-h" className="font-[family-name:var(--sf-font-heading)] text-lg font-bold">{kit.tx('مقارنة المنتجات', 'Compare products')}</h2>
            <label className="ms-auto inline-flex h-10 cursor-pointer items-center gap-2 text-[13px] text-muted">
              <input type="checkbox" checked={diff} onChange={(e) => setDiff(e.target.checked)} className="size-4 accent-[var(--color-brand-600)]" />{kit.tx('الفروق فقط', 'Differences only')}
            </label>
            <button type="button" onClick={onClose} aria-label={kit.tx('إغلاق', 'Close')} className="grid size-10 place-items-center rounded-[var(--sf-radius-btn)] hover:bg-surface-2"><X className="size-5" aria-hidden="true" /></button>
          </div>
          <div className="overflow-auto px-4 pb-5 sm:px-6">
            <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-0 text-[13px]">
              <caption className="sr-only">{kit.tx('المنتجات المختارة جنبًا إلى جنب', 'The chosen products side by side')}</caption>
              <colgroup><col className="w-28 sm:w-40" />{picks.map((p) => <col key={p.id} />)}</colgroup>
              <thead>
                <tr>
                  <td />
                  {picks.map((p) => (
                    <th key={p.id} scope="col" className="px-2 pt-4 pb-3 align-top text-start font-normal">
                      <div className="relative">
                        <a href={kit.href.product(p.id)} onClick={onClose} className="block"><Photo p={p} variant="thumb" className="aspect-square w-full max-w-40" /></a>
                        <button type="button" onClick={() => unpick(p.id)} aria-label={kit.tx(`أزل ${kit.l(p.name)}`, `Remove ${kit.l(p.name)}`)}
                          className="absolute top-1 end-1 grid size-9 place-items-center rounded-full bg-surface/90 text-fg hover:bg-surface"><X className="size-4" aria-hidden="true" /></button>
                      </div>
                      <a href={kit.href.product(p.id)} onClick={onClose} className="mt-2 line-clamp-2 font-semibold leading-snug hover:underline">{kit.l(p.name)}</a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row" className="border-t border-border py-2.5 pe-3 text-start align-top font-semibold text-muted">{kit.t.price}</th>
                  {picks.map((p) => <td key={p.id} className="border-t border-border px-2 py-2.5 align-top"><Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} /></td>)}
                </tr>
                <tr>
                  <th scope="row" className="border-t border-border py-2.5 pe-3 text-start align-top font-semibold text-muted">{kit.t.avail}</th>
                  {picks.map((p) => <td key={p.id} className="border-t border-border px-2 py-2.5 align-top"><StockLine kit={kit} p={p} /></td>)}
                </tr>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="border-t border-border py-2.5 pe-3 text-start align-top font-semibold text-muted">{kit.l(r.label)}</th>
                    {r.values.map((v, i) => <td key={picks[i].id} className={cn('border-t border-border px-2 py-2.5 align-top', !r.same && 'font-semibold text-fg')}>{v ? kit.l(v) : <span className="text-muted">—</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {diff && !shown.length && <p className="mt-4 text-sm text-muted">{kit.tx('لا فروق في المواصفات المسجّلة.', 'No differences in the recorded specs.')}</p>}
          </div>
        </div>
      )}
    </dialog>
  );
}

function CompareBar({ kit }: { kit: ThemeKit }) {
  const picks = usePicks();
  const [open, setOpen] = useState(false);
  const { cn, wrap, Photo } = kit.ui;
  if (!picks.length) return null;
  return (
    <div data-tq-tray role="region" aria-label={kit.tx('المقارنة', 'Compare')} className="border-b border-border bg-surface">
      <div className={cn(wrap, 'flex h-14 items-center gap-2 sm:gap-3')}>
        <Columns3 className="size-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />
        <span className="shrink-0 text-[13px] font-semibold tabular-nums">{kit.tx(`المقارنة ${picks.length}/4`, `Compare ${picks.length}/4`)}</span>
        <ul className="hidden min-w-0 items-center gap-1.5 sm:flex">
          {picks.map((p) => (
            <li key={p.id} className="relative">
              <Photo p={p} variant="thumb" className="!size-10 rounded-md" />
              <button type="button" onClick={() => unpick(p.id)} aria-label={kit.tx(`أزل ${kit.l(p.name)}`, `Remove ${kit.l(p.name)}`)}
                className="absolute -top-1.5 -end-1.5 grid size-5 place-items-center rounded-full bg-fg text-bg"><X className="size-3" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <div className="ms-auto flex items-center gap-1.5">
          <button type="button" onClick={clearPicks} aria-label={kit.tx('امسح المقارنة', 'Clear compare')} className="grid size-10 place-items-center rounded-[var(--sf-radius-btn)] text-muted hover:bg-surface-2 hover:text-fg"><Trash2 className="size-4" aria-hidden="true" /></button>
          <button type="button" onClick={() => setOpen(true)} disabled={picks.length < 2} aria-haspopup="dialog"
            className="inline-flex h-10 items-center gap-1.5 rounded-[var(--sf-radius-btn)] bg-brand-600 px-4 text-[13px] font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:text-muted">
            {picks.length < 2 ? kit.tx('اختر منتجًا آخر', 'Pick one more') : kit.tx('قارن الآن', 'Compare now')}
          </button>
        </div>
      </div>
      <CompareDialog kit={kit} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/* ───────────── Header ───────────── */

function ConsoleHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30" data-theme-header="tiqniya">
      <div className="dark border-b border-border bg-bg text-fg" data-tq-console>
        <div className={cn(wrap, 'flex h-16 items-center gap-2 md:gap-5')}>
          <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
          <a href={kit.href.home()} className="flex min-w-0 shrink items-center gap-2 font-[family-name:var(--sf-font-heading)] text-lg font-bold tracking-tight text-fg sm:text-xl">
            {!parts.logoSrc && <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-600 text-white"><Cpu className="size-4" /></span>}
            <span className="truncate">{parts.logo}</span>
          </a>
          <div className="hidden min-w-0 max-w-xl flex-1 md:block [&_form]:w-full [&_input]:h-11 [&_input]:w-full [&_input]:rounded-[var(--sf-radius-input)] [&_input]:bg-surface-2">{parts.search}</div>
          <div className="ms-auto flex items-center gap-0.5">
            <span className="md:hidden">{parts.searchLink}</span>
            {parts.currency}
            <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
            <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
            {parts.bag}
          </div>
        </div>
        <nav aria-label={kit.t.cats} className="border-t border-border/70">
          <ul className={cn(wrap, 'scrollbar-thin flex h-11 items-center gap-5 overflow-x-auto')}>
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('relative inline-flex h-11 items-center whitespace-nowrap text-[13px] font-medium transition-colors', n.current ? 'text-fg' : 'text-muted hover:text-fg')}>
                  {n.label}{n.current && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand-400" />}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <CompareBar kit={kit} />
      {parts.drawer}
    </header>
  );
}

/* ───────────── Card ───────────── */

function SpecCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const name = kit.l(p.name);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  const specs = cardSpecs(p, list ? 4 : 2);
  const Go = kit.dir === 'rtl' ? ChevronLeft : ChevronRight;
  return (
    <article data-card="tiqniya" className={cn('group relative flex h-full overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface motion-safe:transition-colors hover:border-brand-500/60', list ? 'flex-row' : 'flex-col')}>
      <a href={kit.href.product(p.id)} className={cn('block min-w-0', list ? 'flex flex-1' : '')}>
        <span className={cn('tq-stage relative block p-3', list && 'w-32 shrink-0 sm:w-44')}>
          <Photo p={p} eager={eager} className={cn('aspect-square', out && 'opacity-60 grayscale')} />
          <Badge p={p} className="absolute top-2 start-2" />
        </span>
        <span className="block min-w-0 px-3 pt-3">
          <span className="block truncate text-[11px] font-semibold uppercase tracking-wider text-muted">{p.x?.brand ? kit.l(p.x.brand.name) : kit.l(p.catName)}</span>
          <span className="mt-1 line-clamp-2 min-h-[2.6em] text-[14px] font-semibold leading-snug text-fg group-hover:text-brand-700 dark:group-hover:text-brand-300">{name}</span>
          {specs.length > 0 && (
            <span className="mt-2 flex flex-wrap gap-1">
              {specs.map((s) => <span key={s.en} className="max-w-full truncate rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-muted">{kit.l(s)}</span>)}
            </span>
          )}
          <Stars productId={p.id} className="mt-1.5" />
        </span>
      </a>
      <div className={cn('mt-auto px-3 pb-3 pt-3', list && 'flex w-40 shrink-0 flex-col justify-end sm:w-52')}>
        <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[16px] font-bold" />
          <StockLine kit={kit} p={p} />
        </div>
        <div className="mt-2.5 flex gap-2">
          <CompareButton kit={kit} p={p} />
          {quick ? (
            <button type="button" data-tq-add onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className="grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] bg-brand-600 text-white transition-colors hover:bg-brand-700"><ShoppingCart className="size-[18px]" aria-hidden="true" /></button>
          ) : (
            <a href={kit.href.product(p.id)} data-tq-add aria-label={`${out ? kit.t.soldOut : kit.tx('اختر الخيارات', 'Choose options')}: ${name}`}
              className="grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] border border-border text-fg hover:bg-surface-2"><Go className="size-[18px]" aria-hidden="true" /></a>
          )}
        </div>
      </div>
      <WishButton p={p} className="absolute top-2 end-2 size-9" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Hero ───────────── */

function ConsoleHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const pic = home.image(section.image);
  const cover = pic.product ?? home.featured(1)[0] ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const readout = cover ? rowsOf(kit, cover).filter((r) => r.id !== 'cat').slice(0, 4) : [];
  return (
    <section aria-labelledby={headingId} className="dark tq-grid relative overflow-hidden border-b border-border bg-bg text-fg" data-tq-console data-theme-section="tiqniya-hero">
      <div className={cn(wrap, 'relative grid items-center gap-8 py-10 sm:py-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-14 lg:py-20')}>
        <div className="min-w-0">
          <p className="inline-flex h-7 max-w-full items-center gap-2 rounded-full border border-border bg-surface px-3 text-[12px] font-semibold text-brand-300">
            <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-brand-400" /><span className="truncate">{home.storeName}</span>
          </p>
          <h1 id={headingId} dir="auto" className="mt-4 line-clamp-3 font-[family-name:var(--sf-font-heading)] text-[30px] font-bold leading-[1.15] tracking-tight text-fg sm:text-[46px] lg:text-[54px]">{title}</h1>
          <p dir="auto" className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted sm:text-base">{section.body || home.about}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700">
              {kit.tx('تسوّق الآن', 'Shop now')}<Arrow className="size-4" aria-hidden="true" />
            </a>
            {cover && <a href={kit.href.product(cover.id)} className="inline-flex h-12 items-center rounded-[var(--sf-radius-btn)] border border-border px-5 text-sm font-semibold text-fg hover:bg-surface">{kit.tx('مواصفات المنتج', 'See the specs')}</a>}
          </div>
        </div>
        {cover && (
          <div className="relative min-w-0 rounded-[calc(var(--sf-radius-card)+6px)] border border-border bg-surface/80 p-3 sm:p-5">
            <a href={kit.href.product(cover.id)} className="tq-stage block rounded-[var(--sf-radius-card)] p-4" aria-label={kit.l(cover.name)}>
              {pic.src ? <img src={pic.src} alt="" className="mx-auto aspect-[4/3] w-full rounded-[var(--sf-radius-image)] object-cover" />
                : <Photo p={cover} eager variant="hero" className="mx-auto aspect-[4/3] max-h-[340px] w-full" />}
            </a>
            <div className="mt-4 flex items-start justify-between gap-3">
              <p className="line-clamp-2 min-w-0 text-[14px] font-semibold text-fg">{kit.l(cover.name)}</p>
              <Price v={kit.fromPrice(cover)} compareAt={cover.compareAt} from={kit.hasRange(cover)} className="shrink-0 text-[15px] font-bold" />
            </div>
            {readout.length > 0 && (
              <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                {readout.map((r) => (
                  <div key={r.id} className="min-w-0 rounded-md border border-border bg-bg/60 px-2.5 py-2">
                    <dt className="truncate text-muted">{kit.l(r.label)}</dt>
                    <dd className="truncate font-semibold text-fg">{kit.l(r.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────── Shop by brand ───────────── */

function Brands({ kit, title, headingId, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const brands = new Map<string, { name: { ar: string; en: string }; logo: string; n: number; cover?: Product }>();
  for (const p of products) {
    const b = p.x?.brand;
    if (!b) continue;
    const cur = brands.get(b.id) ?? { name: b.name, logo: b.logo, n: 0 };
    cur.n += 1;
    if (!cur.cover || (!kit.hasPhoto(cur.cover.id) && kit.hasPhoto(p.id))) cur.cover = p;
    brands.set(b.id, cur);
  }
  if (!brands.size) return null;
  const base = kit.href.all();
  const href = (id: string) => `${base}${base.includes('?') ? '&' : '?'}brand=${encodeURIComponent(id)}`;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="tiqniya-brands">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id={headingId} className="font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-bold text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
        <a href={base} className="shrink-0 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[...brands].sort((a, b) => b[1].n - a[1].n).map(([id, b]) => (
          <li key={id}>
            <a href={href(id)} className="group flex h-full items-center gap-3 rounded-[var(--sf-radius-card)] border border-border bg-surface p-3 hover:border-brand-500/60">
              {b.logo ? <img src={b.logo} alt="" loading="lazy" className="size-12 shrink-0 rounded-md object-contain" />
                : b.cover ? <Photo p={b.cover} variant="thumb" className="!size-12 shrink-0 rounded-md" /> : null}
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold text-fg group-hover:text-brand-700 dark:group-hover:text-brand-300">{kit.l(b.name)}</span>
                <span className="block text-[12px] text-muted tabular-nums">{kit.t.resultN(String(b.n))}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Categories as compact console tiles: a thumbnail, the name and the real count. */
function CategoryTiles({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="tiqniya-categories">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id={headingId} className="font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-bold text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
        <a href={kit.href.all()} className="shrink-0 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id}>
              <a href={kit.href.category(c.id)} className="group flex h-full flex-col overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface hover:border-brand-500/60">
                <span className="tq-stage block p-3">{p ? <Photo p={p} variant="thumb" className="mx-auto !aspect-[4/3] w-full" /> : <span aria-hidden="true" className="block aspect-[4/3]" />}</span>
                <span className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <span className="truncate text-[14px] font-semibold text-fg group-hover:text-brand-700 dark:group-hover:text-brand-300">{kit.l(c.name)}</span>
                  <span className="shrink-0 rounded bg-surface-2 px-1.5 text-[11px] font-semibold text-muted tabular-nums">{c.count}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Product page ───────────── */

function SpecPage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const rows = rowsOf(kit, p);
  const glance = rows.filter((r) => r.id !== 'cat').slice(0, 4);
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="tiqniya">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12">
        <div className="min-w-0 md:sticky md:top-32 md:self-start">
          <div data-tq-gallery className="tq-stage rounded-[var(--sf-radius-card)] border border-border p-2 sm:p-4">{gallery}</div>
        </div>
        <div className="min-w-0 space-y-6">
          {layout.order.map((k) => (
            <div key={k} className="empty:hidden" {...(k === 'details' ? { 'data-tq-details': '' } : {})}>
              {parts[k]}
              {k === 'header' && (
                <div className="mt-5 space-y-4">
                  {glance.length > 0 && (
                    <dl className="grid grid-cols-2 gap-2 text-[13px]">
                      {glance.map((r) => (
                        <div key={r.id} className="min-w-0 rounded-[var(--sf-radius-input)] border border-border bg-surface px-3 py-2.5">
                          <dt className="truncate text-[12px] text-muted">{kit.l(r.label)}</dt>
                          <dd className="truncate font-semibold text-fg">{kit.l(r.value)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <CompareButton kit={kit} p={p} wide />
                    <a href="#tq-specs" onClick={(e) => { e.preventDefault(); document.getElementById('tq-specs')?.scrollIntoView({ block: 'start' }); }} className="text-[13px] font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.tx('كل المواصفات', 'All specs')}</a>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <section id="tq-specs" aria-labelledby="tq-specs-h" className="scroll-mt-32 pt-12 sm:pt-16">
        <h2 id="tq-specs-h" className="mb-4 font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-bold text-fg sm:text-[length:var(--sf-h2)]">{kit.tx('المواصفات', 'Specifications')}</h2>
        <dl className="grid overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface border-b-0 md:grid-cols-2" aria-label={kit.tx(`مواصفات ${kit.l(p.name)}`, `${kit.l(p.name)} specifications`)}>
          {rows.map((r) => (
            <div key={r.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 border-b border-border px-4 py-3 text-[14px] md:[&:nth-child(odd)]:border-e md:[&:last-child:nth-child(odd)]:col-span-2 md:[&:last-child:nth-child(odd)]:border-e-0">
              <dt className="font-medium text-muted">{kit.l(r.label)}</dt>
              <dd className="font-semibold text-fg [overflow-wrap:anywhere]">{kit.l(r.value)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {layout.after.map((k) => <div key={k} className="empty:hidden">{after[k]}</div>)}
      {sticky}
    </div>
  );
}

/* ───────────── Footer ───────────── */

function ConsoleFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'inline-flex min-h-8 items-center text-muted hover:text-fg';
  const col = (h: string, children: ReactNode) => (
    <nav aria-label={h}><h2 className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-fg">{h}</h2><ul className="space-y-1 text-sm">{children}</ul></nav>
  );
  return (
    <footer className="mt-20" data-theme-footer="tiqniya">
      <div className="dark border-t border-border bg-bg text-fg" data-tq-console>
        <div className={cn(wrap, 'grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-[family-name:var(--sf-font-heading)] text-xl font-bold"><span aria-hidden="true" className="grid size-7 place-items-center rounded-md bg-brand-600 text-white"><Cpu className="size-4" /></span><span className="truncate">{parts.storeName}</span></p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>
            <div className="mt-4">{parts.follow}</div>
            {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
          </div>
          {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
          {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
          {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        </div>
        <div className={cn(wrap, 'border-t border-border py-4 text-xs text-muted')}>{parts.careHours} · {parts.vatNote}</div>
      </div>
      {parts.legal}
    </footer>
  );
}

const CONSOLE = '--bg:#070b14;--surface:#0e1524;--surface-2:#152036;--border:#25324d;--fg:#e8eef8;--muted:#a6b3c9;--subtle:#7c8aa4;color-scheme:dark';

export default defineTheme(meta, {
  Header: ConsoleHeader,
  Footer: ConsoleFooter,
  Hero: ConsoleHero,
  ProductCard: SpecCard,
  ProductPage: SpecPage,
  sections: { brands: Brands, categories: CategoryTiles },
  css: (S) => [
    `${S} [data-tq-console]{${CONSOLE}}`,
    `${S} .tq-stage{background:radial-gradient(120% 90% at 50% 20%,color-mix(in oklab,var(--color-brand-500) 12%,var(--surface-2)),var(--surface-2) 70%)}`,
    `${S} .tq-grid{background-image:radial-gradient(55% 70% at 78% 35%,color-mix(in oklab,var(--color-brand-600) 30%,transparent),transparent 70%),linear-gradient(color-mix(in oklab,var(--border) 55%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in oklab,var(--border) 55%,transparent) 1px,transparent 1px);background-size:100% 100%,44px 44px,44px 44px}`,
    `${S}[dir=rtl] .tq-grid{background-image:radial-gradient(55% 70% at 22% 35%,color-mix(in oklab,var(--color-brand-600) 30%,transparent),transparent 70%),linear-gradient(color-mix(in oklab,var(--border) 55%,transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in oklab,var(--border) 55%,transparent) 1px,transparent 1px)}`,
    // Filters as a console panel in the side column; it stays clear of the two-row header.
    `${S} [data-filters^=sidebar]>aside>div{top:8.5rem;max-height:calc(100vh - 10rem);overflow:auto;padding:18px;border:1px solid var(--border);border-radius:var(--sf-radius-card);background:var(--surface)}`,
    // The spec table below the page replaces the spec list inside «details» (same data, once).
    `${S} [data-tq-details] details:has(>dl){display:none}`,
    // The «compare» free app, when on, owns compare: hide the theme's own toggle and bar.
    `${S}:has([data-free-app=compare]) :is([data-tq-cmp],[data-tq-tray]){display:none}`,
    `${S}:has([data-free-app=compare]) [data-tq-add]{flex:1}`,
    `${S} [data-card=tiqniya] a:focus-visible,${S} [data-tq-cmp]:focus-visible{outline:2px solid var(--color-brand-500);outline-offset:2px}`,
    `${S} [data-tq-dialog]::backdrop{background:rgb(3 6 12/.7)}`,
    `@media (max-width:639px){${S} [data-tq-gallery]{background:none;border:0;padding:0}}`,
  ].join(''),
});
