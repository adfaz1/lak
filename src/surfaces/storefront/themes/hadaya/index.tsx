// «هدايا»: a gift shop that helps the shopper decide. A gift finder (occasion and «for whom» from the merchant's own
// product fields, category, budget), budget bands from real prices, a gift-card spotlight, a hero that wraps the
// product photo as a gift box, and cards whose price hangs on a gift tag.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Gift, RotateCcw } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type SectionProps, type ThemeKit } from '../contract';
import { bandSummary, facetsOf, findGifts, isGiftCard, roundMoney, type BandId, type Pick } from './logic';
import meta from './meta';

type Product = ProductCardProps['product'];
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-bg';
const secPad = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';

/** A drawn ribbon bow (decorative). */
function Bow({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 120 64" className={className}>
      <path className="fill-brand-700 dark:fill-brand-400" d="M56 34 40 62l-8-4 14-26zM64 34l16 28 8-4-14-26z" />
      <path className="fill-brand-600 dark:fill-brand-500" d="M58 30C44 8 18 2 10 12s6 30 48 22zM62 30C76 8 102 2 110 12s-6 30-48 22z" />
      <path className="fill-brand-800 dark:fill-brand-300" d="M60 30c-6-8-24-17-36-13 14 2 26 9 32 15zM60 30c6-8 24-17 36-13-14 2-26 9-32 15z" opacity=".35" />
      <rect className="fill-brand-700 dark:fill-brand-400" x="50" y="24" width="20" height="16" rx="6" />
    </svg>
  );
}

/** "Under 100 SAR" / "100 – 300 SAR" / "Over 300 SAR" in the shopper's currency and language. */
function bandLabel(kit: ThemeKit, id: BandId): string {
  const m = (v: number) => roundMoney(kit.money(v));
  return id === 'u100' ? kit.tx(`أقل من ${m(10_000)}`, `Under ${m(10_000)}`)
    : id === '100-300' ? `${m(10_000)} – ${m(30_000)}` : kit.tx(`أكثر من ${m(30_000)}`, `Over ${m(30_000)}`);
}

/* ───────────── Header ───────────── */

function RibbonHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur" data-theme-header="hadaya">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 sm:h-[72px] lg:gap-6')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className={cn('flex min-w-0 shrink items-center gap-2 rounded-lg font-[family-name:var(--sf-font-heading)] text-[22px] font-bold text-fg sm:text-[26px]', focus)}>
          <Gift className="size-6 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" /><span className="truncate">{parts.logo}</span>
        </a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex flex-wrap items-center justify-center gap-1">
            {parts.nav.map((n) => (
              <li key={n.id}>
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('hd-nav relative inline-flex h-10 items-center rounded-lg px-3 text-[15px] font-medium text-fg hover:bg-surface-2', focus, n.current && 'hd-nav-on')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex shrink-0 items-center gap-0.5 lg:ms-0">
          {parts.searchLink}
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      <div className="relative h-1.5 bg-brand-600" aria-hidden="true">
        <Bow className="absolute top-1/2 left-1/2 h-7 w-14 -translate-x-1/2 -translate-y-1/2" />
      </div>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Hero: the gift box ───────────── */

function GiftBoxHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? home.featured(1)[0] ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const card = products.find((p) => isGiftCard(p) && !kit.soldOut(p));
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className="hd-hero overflow-hidden" data-theme-section="hadaya-hero">
      <div className={cn(wrap, 'grid items-center gap-10 py-10 sm:py-14 md:grid-cols-2 lg:gap-16 lg:py-20')}>
        <div className="min-w-0">
          <p className="inline-flex max-w-full items-center gap-2 text-[14px] font-semibold text-brand-700 dark:text-brand-300"><Gift className="size-4 shrink-0" aria-hidden="true" /><span className="truncate">{home.storeName}</span></p>
          <h1 id={headingId} className="mt-3 text-[clamp(32px,7vw,58px)] leading-[1.2] text-fg [overflow-wrap:anywhere]" dir="auto">{title}</h1>
          {section.body && <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-muted max-sm:line-clamp-3" dir="auto">{section.body}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn('inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-[16px] font-semibold text-white hover:bg-brand-700', focus)}>
              {kit.tx('تصفّح الهدايا', 'Browse gifts')}<Arrow className="size-5" aria-hidden="true" />
            </a>
            {card && (
              <a href={kit.href.product(card.id)} className={cn('inline-flex h-12 max-w-full items-center gap-2 rounded-[var(--sf-radius-btn)] border-2 border-brand-600 px-5 text-[16px] font-semibold text-brand-700 hover:bg-brand-600 hover:text-white dark:text-brand-300', focus)}>
                <Gift className="size-5 shrink-0" aria-hidden="true" /><span className="truncate">{kit.l(card.name)}</span>
              </a>
            )}
          </div>
        </div>
        <div className="hd-box relative mx-auto mt-6 aspect-square w-full max-w-[300px] rounded-[28px] p-5 sm:max-w-[440px] sm:p-6 md:mt-8">
          <span aria-hidden="true" className="hd-rib absolute inset-y-0 left-1/2 w-6 -translate-x-1/2 sm:w-7" />
          <span aria-hidden="true" className="hd-rib absolute inset-x-0 top-1/2 h-6 -translate-y-1/2 sm:h-7" />
          <span className="relative z-[1] block size-full overflow-hidden rounded-[18px] bg-surface">
            {pic.src ? <img src={pic.src} alt="" className="size-full object-cover" />
              : product ? <Photo p={product} eager variant="hero" className="!aspect-auto size-full !rounded-none" /> : null}
          </span>
          <Bow className="absolute -top-10 left-1/2 z-[2] h-16 w-32 -translate-x-1/2 sm:-top-12 sm:h-20 sm:w-40" />
        </div>
      </div>
    </section>
  );
}

/* ───────────── Product card: price on a gift tag ───────────── */

function TagCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  const giftCard = isGiftCard(p);
  const choose = out ? kit.t.soldOut : kit.canOrder ? kit.tx('اختر الخيارات', 'Choose options') : kit.tx('عرض المنتج', 'View product');
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row gap-4 rounded-[var(--sf-radius-card)] bg-surface p-3 shadow-[var(--sf-shadow-card)]' : 'flex-col')} data-card="hadaya">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 rounded-[var(--sf-radius-card)]', focus, list && 'flex flex-1 gap-4')}>
        <span className={cn('relative block', list && 'w-28 shrink-0 sm:w-36')}>
          <Photo p={p} eager={eager} className={cn(list ? 'aspect-square' : 'aspect-[4/5]', out && 'opacity-60')} />
          <Badge p={p} className="absolute top-3 start-3" />
          {giftCard && (
            <span className="absolute bottom-3 start-3 inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-[12px] font-semibold text-fg">
              <Gift className="size-3.5 text-brand-700 dark:text-brand-300" aria-hidden="true" />{kit.tx('بطاقة هدية', 'Gift card')}
            </span>
          )}
        </span>
        <span className={cn('block min-w-0', !list && 'px-0.5')}>
          {!list && (
            <span data-dir={kit.dir} className="hd-tag relative z-[1] -mt-4 ms-3 inline-flex max-w-[calc(100%-1rem)] items-center py-1.5 pe-3 ps-6 text-[15px]">
              <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0" />
            </span>
          )}
          <span className={cn('block text-[12px] font-medium text-muted', list ? 'mt-0' : 'mt-2')}>{kit.l(p.catName)}</span>
          <span className="mt-0.5 line-clamp-2 text-[15px] font-medium leading-snug text-fg group-hover:underline group-hover:underline-offset-4 [overflow-wrap:anywhere]">{name}</span>
          <Stars productId={p.id} className="mt-1" />
          {list && <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="mt-2 text-[15px]" />}
        </span>
      </a>
      <div className={cn('mt-auto pt-3', list && 'flex shrink-0 items-end pt-0')}>
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className={cn('inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--sf-radius-btn)] border-2 border-brand-600 px-4 text-[14px] font-semibold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white dark:text-brand-300', focus)}>
            <Gift className="size-4" aria-hidden="true" />{kit.t.add}
          </button>
        ) : (
          <a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`}
            className={cn('inline-flex h-11 w-full items-center justify-center rounded-[var(--sf-radius-btn)] border-2 border-border px-4 text-[14px] font-semibold text-fg hover:border-fg/40', focus)}>
            {choose}
          </a>
        )}
      </div>
      <WishButton p={p} className={cn('absolute top-2 end-2 size-10', list && 'top-4 end-4')} />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Shared pieces ───────────── */

function Head({ kit, id, title, body, href }: { kit: ThemeKit; id: string; title: string; body?: string; href?: string }) {
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 sm:mb-8">
      <div className="min-w-0">
        <h2 id={id} className="text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
        {body && <p className="mt-2 max-w-2xl text-muted" dir="auto">{body}</p>}
      </div>
      {href && <a href={href} className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-1 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300 ${focus}`}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>}
    </div>
  );
}

/** Sold-out last; products without a photo after photographed ones (they never lead a homepage row). */
const showFirst = (kit: ThemeKit, list: Product[]) => [...list].sort((a, b) => 2 * (Number(kit.soldOut(a)) - Number(kit.soldOut(b))) + Number(!kit.hasPhoto(a.id)) - Number(!kit.hasPhoto(b.id)));

/** Product results with a «show more» step. */
function Results({ kit, list, cols, step }: { kit: ThemeKit; list: Product[]; cols: string; step: number }) {
  // First view: photographed products only (a grey tile never leads a homepage row); the rest come with «show more».
  const lead = list.filter((p) => kit.hasPhoto(p.id)).length;
  const [n, setN] = useState(lead ? Math.min(lead, step) : step);
  return (
    <>
      <ul className={`grid grid-cols-2 gap-x-[var(--sf-gap-x)] gap-y-[var(--sf-gap-y)] ${cols}`}>
        {list.slice(0, n).map((p, i) => <li key={p.id}><TagCard kit={kit} product={p} layout="grid" index={i} /></li>)}
      </ul>
      {list.length > n && (
        <div className="mt-8 text-center">
          <button type="button" onClick={() => setN(n + step)} className={`inline-flex h-11 items-center rounded-[var(--sf-radius-btn)] border-2 border-border bg-surface px-6 text-sm font-semibold text-fg hover:border-fg/40 ${focus}`}>
            {kit.tx('عرض المزيد', 'Show more')} <span className="ms-1 text-muted tabular-nums">({list.length - n})</span>
          </button>
        </div>
      )}
    </>
  );
}

/* ───────────── Gift finder ───────────── */

interface Row { key: keyof Pick; legend: string; options: { value: string; label: string; n: number }[] }

function Finder({ kit, title, headingId, products, categories, section }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const [pick, setPick] = useState<Pick>({});
  const price = kit.fromPrice;
  const rows: Row[] = [];
  const occ = facetsOf(products, 'occasion');
  if (occ.length) rows.push({ key: 'occasion', legend: kit.tx('المناسبة', 'Occasion'), options: occ.map((f) => ({ value: f.key, label: kit.l(f.label), n: f.ids.length })) });
  const rec = facetsOf(products, 'recipient');
  if (rec.length) rows.push({ key: 'recipient', legend: kit.tx('لمن الهدية؟', 'Who is it for?'), options: rec.map((f) => ({ value: f.key, label: kit.l(f.label), n: f.ids.length })) });
  if (categories.length > 1) rows.push({ key: 'cat', legend: kit.tx('نوع الهدية', 'Kind of gift'), options: categories.map((c) => ({ value: c.id, label: kit.l(c.name), n: c.count })) });
  const bands = bandSummary(products, price);
  if (bands.length > 1) rows.push({ key: 'band', legend: kit.tx('الميزانية', 'Budget'), options: bands.map((b) => ({ value: b.id, label: bandLabel(kit, b.id), n: b.ids.length })) });
  if (!rows.length) return null;
  const found = showFirst(kit, findGifts(products, pick, price, kit.soldOut));
  const any = Object.values(pick).some(Boolean);
  const set = (k: keyof Pick, v: string) => setPick((x) => ({ ...x, [k]: x[k] === v ? undefined : v }));
  return (
    <section aria-labelledby={headingId} className={cn(wrap, secPad)} data-theme-section="hadaya-finder">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-12">
        <div className="hd-panel h-fit rounded-[24px] p-5 sm:p-7 lg:sticky lg:top-28">
          <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {section.body && <p className="mt-2 text-muted" dir="auto">{section.body}</p>}
          {rows.map((r) => (
            <fieldset key={r.key} className="mt-6">
              <legend className="mb-2.5 text-[14px] font-semibold text-fg">{r.legend}</legend>
              <div className="flex flex-wrap gap-2">
                {r.options.map((o) => {
                  const on = pick[r.key] === o.value;
                  return (
                    <button key={o.value} type="button" aria-pressed={on} onClick={() => set(r.key, o.value)}
                      className={cn('inline-flex h-10 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-[14px] font-medium transition-colors', focus,
                        on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg hover:border-brand-500')}>
                      <span className="truncate">{o.label}</span><span className={cn('text-[12px] tabular-nums', on ? 'text-white/90' : 'text-muted')}>{o.n}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-dashed border-border pt-4">
            <p className="text-[14px] font-semibold text-fg tabular-nums" aria-live="polite">{kit.t.resultN(String(found.length))}</p>
            {any && (
              <button type="button" onClick={() => setPick({})} className={cn('inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-[14px] font-semibold text-brand-700 hover:underline dark:text-brand-300', focus)}>
                <RotateCcw className="size-4" aria-hidden="true" />{kit.t.clear}
              </button>
            )}
          </div>
        </div>
        <div className="min-w-0">
          {found.length ? <Results key={JSON.stringify(pick)} kit={kit} list={found} cols="md:grid-cols-3" step={6} />
            : (
              <div className="grid min-h-60 place-items-center rounded-[24px] border-2 border-dashed border-border p-8 text-center">
                <div>
                  <Gift className="mx-auto size-10 text-muted" strokeWidth={1.5} aria-hidden="true" />
                  <p className="mt-3 font-semibold text-fg">{kit.t.noMatch}</p>
                  <p className="mt-1 text-sm text-muted">{kit.tx('جرّب ميزانية أو مناسبة أخرى.', 'Try another budget or occasion.')}</p>
                  <button type="button" onClick={() => setPick({})} className={cn('mt-4 inline-flex h-11 items-center rounded-[var(--sf-radius-btn)] bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700', focus)}>{kit.t.clear}</button>
                </div>
              </div>
            )}
        </div>
      </div>
    </section>
  );
}

/* ───────────── Shop by budget ───────────── */

function Bands({ kit, title, headingId, products, section }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const bands = bandSummary(products, kit.fromPrice);
  const [sel, setSel] = useState<BandId | null>(null);
  if (!bands.length) return null;
  const cur = bands.find((b) => b.id === sel) ?? bands[0];
  const list = showFirst(kit, findGifts(products, { band: cur.id }, kit.fromPrice, kit.soldOut));
  const byId = (id: string) => products.find((p) => p.id === id)!;
  const m = (v: number) => roundMoney(kit.money(v));
  return (
    <section aria-labelledby={headingId} className={cn(wrap, secPad)} data-theme-section="hadaya-bands">
      <Head kit={kit} id={headingId} title={title} body={section.body} />
      <div role="group" aria-label={title} className={cn('grid gap-3 sm:gap-4', bands.length === 3 ? 'sm:grid-cols-3' : bands.length === 2 ? 'sm:grid-cols-2' : 'sm:max-w-md')}>
        {bands.map((b, i) => {
          const on = b.id === cur.id;
          const thumbs = b.ids.map(byId).filter((p) => kit.hasPhoto(p.id)).slice(0, 3);
          return (
            <button key={b.id} type="button" aria-pressed={on} onClick={() => setSel(b.id)} data-step={i}
              className={cn('hd-band group relative flex min-h-[124px] items-center justify-between gap-3 overflow-hidden rounded-[22px] border-2 p-5 text-start transition-colors', focus, on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg hover:border-brand-500')}>
              <span className="min-w-0">
                <span className="block font-[family-name:var(--sf-font-heading)] text-[22px] font-bold leading-tight sm:text-[24px]">{bandLabel(kit, b.id)}</span>
                <span className={cn('mt-1 block text-[13px] tabular-nums', on ? 'text-white/90' : 'text-muted')}>
                  {kit.t.resultN(String(b.ids.length))}{b.low !== b.high ? ` · ${m(b.low)} – ${m(b.high)}` : ` · ${m(b.low)}`}
                </span>
              </span>
              {thumbs.length > 0 && (
                <span className="flex shrink-0 -space-x-4 rtl:space-x-reverse" aria-hidden="true">
                  {thumbs.map((p) => <span key={p.id} className="block size-12 overflow-hidden rounded-full border-2 border-surface"><Photo p={p} variant="thumb" className="size-full !rounded-full" /></span>)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">{`${bandLabel(kit, cur.id)}: ${kit.t.resultN(String(list.length))}`}</p>
      <div className="mt-8"><Results key={cur.id} kit={kit} list={list} cols="md:grid-cols-4" step={4} /></div>
    </section>
  );
}

/* ───────────── Gift cards (and the merchant's wrapping note) ───────────── */

function GiftCards({ kit, title, headingId, products, section, home }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const cards = products.filter((p) => isGiftCard(p));
  const note = section.body?.trim();
  if (!cards.length && !note) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, secPad)} data-theme-section="hadaya-giftcards">
      <div className="hd-panel grid gap-8 rounded-[28px] p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:items-center lg:p-12">
        <div className="min-w-0">
          <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]" dir="auto">{title}</h2>
          {note && <p className="mt-3 whitespace-pre-line text-[17px] leading-relaxed text-muted" dir="auto">{note}</p>}
          {section.link && <a href={kit.href.resolve(section.link)} className={cn('mt-5 inline-flex h-11 items-center rounded-lg text-[15px] font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300', focus)}>{kit.t.viewAll}</a>}
        </div>
        {cards.length > 0 && (
          <ul className={cn('grid gap-4', cards.length > 1 ? 'sm:grid-cols-2' : 'w-full max-w-md justify-self-center lg:justify-self-end')}>
            {cards.slice(0, 4).map((p, i) => {
              const out = kit.soldOut(p);
              return (
                <li key={p.id}>
                  <a href={kit.href.product(p.id)} className={cn('hd-gc relative flex aspect-[16/10] flex-col justify-between overflow-hidden rounded-[20px] p-5 text-white shadow-[0_18px_40px_-22px_rgb(0_0_0/0.6)] transition-transform motion-safe:hover:-translate-y-1', focus, i % 2 === 1 && 'hd-gc-alt')}>
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 truncate font-[family-name:var(--sf-font-heading)] text-[18px] font-bold">{home.storeName}</span>
                      <Gift className="size-7 shrink-0" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-[15px] font-medium [overflow-wrap:anywhere]">{kit.l(p.name)}</span>
                      <span className="mt-1 flex items-baseline gap-2">
                        <span className="text-[24px] font-bold tabular-nums">{kit.money(kit.fromPrice(p))}</span>
                        {out && <span className="rounded-full bg-white px-2 py-0.5 text-[12px] font-semibold text-[#2a1519]">{kit.t.soldOut}</span>}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ───────────── Categories: each one on a gift tag ───────────── */

function TagCategories({ kit, title, headingId, categories, products, section }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, secPad)} data-theme-section="hadaya-categories">
      <Head kit={kit} id={headingId} title={title} body={section.body} href={kit.href.all()} />
      <ul className="grid grid-cols-2 gap-x-[var(--sf-gap-x)] gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id}>
              <a href={kit.href.category(c.id)} className={cn('group block rounded-[var(--sf-radius-card)]', focus)}>
                {p ? <Photo p={p} variant="thumb" className="!aspect-square !rounded-[var(--sf-radius-image)]" /> : <span className="block aspect-square rounded-[var(--sf-radius-image)] bg-surface-2" />}
                <span data-dir={kit.dir} className="hd-tag relative z-[1] -mt-5 ms-2 inline-flex max-w-[calc(100%-1rem)] flex-col py-1.5 pe-3 ps-6">
                  <span className="truncate text-[15px] font-semibold text-fg group-hover:underline group-hover:underline-offset-4">{kit.l(c.name)}</span>
                  <span className="text-[12px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Footer ───────────── */

function TagFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = cn('inline-flex min-h-10 items-center rounded-md text-muted hover:text-fg', focus);
  const col = (label: string, links: { id: string; label: string; href: string; external?: boolean }[], extra?: ReactNode) => (
    <nav aria-label={label}>
      <h2 className="text-[17px] font-bold text-fg">{label}</h2>
      <ul className="mt-2 text-[15px]">
        {links.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}
        {extra}
      </ul>
    </nav>
  );
  return (
    <footer className="mt-24 bg-surface-2" data-theme-footer="hadaya">
      <div className="relative border-t-2 border-dashed border-brand-600/60" aria-hidden="true">
        <Bow className="absolute top-0 left-1/2 h-8 w-16 -translate-x-1/2 -translate-y-1/2" />
      </div>
      <div className={cn(wrap, 'grid gap-8 pt-14 pb-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]')}>
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-[family-name:var(--sf-font-heading)] text-[26px] font-bold text-fg"><Gift className="size-6 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" /><span className="truncate">{parts.storeName}</span></p>
          <p className="mt-2 max-w-sm text-[15px] text-muted">{parts.about}</p>
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-x-4" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop)}
        {col(parts.headings.care, parts.care, parts.careExtras(a))}
        {col(parts.headings.policies, parts.policies)}
      </div>
      <p className={cn(wrap, 'pb-6 text-[13px] text-muted')}>{parts.careHours} · {parts.vatNote}</p>
      {parts.legal}
    </footer>
  );
}

/* ───────────── Scoped CSS ───────────── */

const css = (S: string) => `
${S}{--hd-tag:#fde6ec;--hd-box:#f6dde3;--hd-panel:#f8ebe6}
${S}.dark{--hd-tag:#3d1d28;--hd-box:#3a1d27;--hd-panel:#2b1b21}
${S} .hd-hero{background:radial-gradient(120% 80% at 85% 0%,var(--hd-box),transparent 60%),var(--bg)}
${S} .hd-box{background:var(--hd-box)}
${S} .hd-rib{background:var(--color-brand-600);box-shadow:inset 0 0 0 2px rgb(255 255 255/.18)}
${S} .hd-panel{background:var(--hd-panel)}
${S} .hd-tag{background:var(--hd-tag);color:var(--fg);filter:drop-shadow(0 1px 0 var(--border)) drop-shadow(0 6px 10px rgb(0 0 0/.08))}
${S} .hd-tag[data-dir=ltr]{clip-path:polygon(14px 0,100% 0,100% 100%,14px 100%,0 50%)}
${S} .hd-tag[data-dir=rtl]{clip-path:polygon(0 0,calc(100% - 14px) 0,100% 50%,calc(100% - 14px) 100%,0 100%)}
${S} .hd-tag::before{content:"";position:absolute;inset-inline-start:11px;top:50%;width:6px;height:6px;margin-top:-3px;border-radius:50%;background:var(--bg);box-shadow:inset 0 0 0 1px var(--border)}
${S} .hd-nav-on::after{content:"";position:absolute;inset-inline:12px;bottom:4px;height:3px;border-radius:3px;background:var(--color-brand-600)}
${S} .hd-gc{background:linear-gradient(135deg,var(--color-brand-700),var(--color-brand-900))}
${S} .hd-gc-alt{background:linear-gradient(135deg,var(--color-brand-800),var(--color-brand-600))}
${S} .hd-gc::after{content:"";position:absolute;inset-block:0;inset-inline-end:22%;width:18px;background:rgb(255 255 255/.16);pointer-events:none}
`;

export default defineTheme(meta, {
  Header: RibbonHeader,
  Footer: TagFooter,
  Hero: GiftBoxHero,
  ProductCard: TagCard,
  sections: { finder: Finder, bands: Bands, giftcards: GiftCards, categories: TagCategories },
  css,
});
