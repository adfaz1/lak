// «رقمي»: a store for digital cards, codes and subscriptions. A floating search-first header, voucher-shaped cards
// (card-ratio picture, a perforated stub with the price and how the item is delivered), an «Instant» mark only for
// what is really emailed after payment (codes and downloads), honest code counts, and value pickers built from real
// variants or from sibling products that are the same card in another value.
import { Fragment } from 'react';
import { ArrowLeft, ArrowRight, CalendarClock, Download, KeyRound, Plus, Truck, Zap } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import { LOW_CODES, chipsOf, codesLeft, deliveryOf, denomsOf, isInstant, siblingValues, stemOf, type Delivery } from './logic';
import meta from './meta';

type P = ProductCardProps['product'];

const DELIVERY_ICON = { code: KeyRound, file: Download, appointment: CalendarClock, ship: Truck } as const;
function deliveryLabel(kit: ThemeKit, d: Delivery) {
  return {
    code: kit.tx('رمز بالبريد', 'Emailed code'),
    file: kit.tx('ملف بالبريد', 'Emailed file'),
    appointment: kit.tx('بموعد', 'Appointment'),
    ship: kit.tx('يُشحن', 'Shipped'),
  }[d];
}

/** «فوري» chip: only for codes and downloads (emailed after payment, nothing shipped). */
function InstantChip({ kit, className }: { kit: ThemeKit; className?: string }) {
  return (
    <span className={kit.ui.cn('inline-flex items-center gap-1 rounded-full bg-[#0e1322]/85 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur', className)}>
      <Zap className="size-3 fill-current text-amber-300" aria-hidden="true" />{kit.tx('فوري', 'Instant')}
    </span>
  );
}

/** Honest code count: the real number when the pool is low, «out of codes» when empty. */
function CodesLine({ kit, p, className }: { kit: ThemeKit; p: P; className?: string }) {
  const n = codesLeft(p);
  if (n === null || n > LOW_CODES) return null;
  return (
    <span className={kit.ui.cn('inline-flex items-center gap-1.5 text-[12px] font-semibold', n === 0 ? 'text-muted' : 'text-amber-800 dark:text-amber-300', className)}>
      <span aria-hidden="true" className={kit.ui.cn('size-1.5 rounded-full', n === 0 ? 'bg-subtle' : 'bg-amber-500')} />
      {n === 0 ? kit.tx('نفدت الرموز', 'Out of codes') : kit.tx(n === 1 ? 'بقي رمز واحد' : n === 2 ? 'بقي رمزان' : `بقي ${n} رموز`, `${n} code${n === 1 ? '' : 's'} left`)}
    </span>
  );
}

/* ───────────── Header ───────────── */

function DockHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 pt-2 sm:pt-3" data-theme-header="raqmi">
      <div className={wrap}>
        <div className="rounded-[18px] border border-border bg-surface/90 shadow-[0_10px_30px_-18px_rgb(10_14_30/0.35)] backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-2 sm:h-16 sm:gap-4 sm:px-3">
            <span className="lg:hidden">{parts.menuButton}</span>
            <a href={kit.href.home()} className="min-w-0 max-w-[46vw] truncate font-[family-name:var(--sf-font-heading)] text-lg font-bold tracking-tight text-fg sm:max-w-[30vw] sm:text-xl">{parts.logo}</a>
            <div className="raqmi-search hidden min-w-0 flex-1 md:block">{parts.search}</div>
            <div className="ms-auto flex items-center gap-0.5 md:ms-0">
              <span className="md:hidden">{parts.searchLink}</span>
              {parts.currency}
              <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
              <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
              <span className="grid place-items-center rounded-xl bg-brand-600 text-white [&_*]:text-white">{parts.bag}</span>
            </div>
          </div>
          {parts.nav.length > 0 && (
            <nav aria-label={kit.t.cats} className="hidden border-t border-border lg:block">
              <ul className="flex h-12 items-center gap-1.5 overflow-x-auto px-3">
                {parts.nav.map((n) => (
                  <li key={n.id} className="shrink-0">
                    <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                      className={cn('inline-flex h-8 items-center rounded-full border px-3.5 text-[13px] font-medium transition-colors', n.current ? 'border-fg bg-fg text-bg' : 'border-border text-muted hover:border-fg hover:text-fg')}>{n.label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </div>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Cards ───────────── */

function VoucherCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const d = deliveryOf(p);
  const Icon = DELIVERY_ICON[d];
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const denoms = p.options?.length || p.colors.length ? [] : denomsOf(p, kit.lang);
  const chips = chipsOf(p, kit.lang, 2);
  const list = layout === 'list';
  const Go = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const pick = (v: { id: string }) => { const x = p.variants.find((y) => y.id === v.id); return kit.href.product(p.id, { color: x?.color, size: x?.size }); };
  return (
    <article className={cn('raqmi-card group relative flex h-full overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface shadow-[var(--sf-shadow-card)] transition-shadow hover:shadow-[0_0_0_1.5px_var(--color-brand-600)]', list ? 'flex-row' : 'flex-col')} data-card="raqmi">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 focus-visible:outline-none', list ? 'flex flex-1 gap-3 p-2.5' : 'flex-1 p-2.5 pb-0')}>
        <span className={cn('relative block', list && 'w-32 shrink-0 sm:w-40')}>
          <Photo p={p} eager={eager} className={cn('!aspect-[8/5] rounded-[var(--sf-radius-image)]', out && 'opacity-60 grayscale')} />
          <Badge p={p} className="absolute top-2 start-2" />
          {isInstant(p) && !out && <InstantChip kit={kit} className="absolute bottom-2 start-2" />}
        </span>
        <span className={cn('block min-w-0', list ? 'py-1' : 'px-1 pt-3')}>
          <span className="line-clamp-2 min-h-[2.6em] text-[14px] font-semibold leading-snug text-fg">{name}</span>
          {chips.length > 0 && (
            <span className="mt-1.5 flex flex-wrap gap-1">
              {chips.map((c) => <span key={c.key} title={c.label} className="max-w-full truncate rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-muted">{c.value}</span>)}
            </span>
          )}
          <Stars productId={p.id} className="mt-1" />
        </span>
      </a>
      {!list && <div className="raqmi-perf mx-0 mt-3" aria-hidden="true" />}
      <div className={cn('flex flex-col gap-2', list ? 'w-40 shrink-0 justify-center border-s border-dashed border-border p-3' : 'px-3.5 pb-3.5 pt-3')}>
        {denoms.length > 1 && (
          <ul className="flex flex-wrap gap-1" aria-label={kit.tx('القيم المتاحة', 'Available values')}>
            {denoms.slice(0, 4).map((v) => (
              <li key={v.id}><a href={pick(v)} className={cn('inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-semibold tabular-nums', v.out ? 'border-border text-subtle line-through' : 'border-border text-fg hover:border-brand-600')}>
                <bdi>{v.label}</bdi></a></li>
            ))}
            {denoms.length > 4 && <li className="inline-flex h-7 items-center px-1 text-[11px] text-muted">+{denoms.length - 4}</li>}
          </ul>
        )}
        <div className="flex items-end justify-between gap-2">
          <span className="min-w-0">
            <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[15px] font-semibold" />
            <span className="mt-0.5 flex items-center gap-1 text-[11.5px] text-muted"><Icon className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate">{deliveryLabel(kit, d)}</span></span>
            <CodesLine kit={kit} p={p} className="mt-0.5" />
          </span>
          {quick ? (
            <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className="grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] bg-brand-600 text-white transition-colors hover:bg-brand-700"><Plus className="size-5" aria-hidden="true" /></button>
          ) : (
            <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : kit.tx('اختر القيمة', 'Choose a value')}: ${name}`}
              className="grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] border border-border text-fg hover:bg-surface-2"><Go className="size-5" aria-hidden="true" /></a>
          )}
        </div>
      </div>
      <WishButton p={p} className="absolute top-4 end-4 size-9" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Hero ───────────── */

function ConsoleHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const instant = products.filter((p) => isInstant(p) && !kit.soldOut(p));
  const seen = [...(pic.product ? [pic.product] : []), ...instant, ...home.featured(8)];
  const fan = [...new Map([...seen.filter((p) => kit.hasPhoto(p.id)), ...seen].map((p) => [p.id, p])).values()].slice(0, 3);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const steps = [kit.tx('اختر القيمة', 'Choose a value'), kit.tx('ادفع', 'Pay'), kit.tx('يصلك بالبريد', 'It arrives by email')];
  return (
    <section aria-labelledby={headingId} className="raqmi-hero relative overflow-hidden" data-theme-section="raqmi-hero">
      <div className={cn(wrap, 'grid items-center gap-8 py-8 sm:py-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14')}>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">{home.storeName}</p>
          <h1 id={headingId} className="mt-2 text-[30px] font-bold leading-[1.15] tracking-tight text-fg sm:text-[46px] lg:text-[54px]" dir="auto">{title}</h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base" dir="auto">{section.body?.trim() || home.about}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className="inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-[15px] font-semibold text-white transition-colors hover:bg-brand-700">
              {kit.t.all}<Arrow className="size-4" aria-hidden="true" />
            </a>
          </div>
          {instant.length > 0 && (
            <ol className="mt-7 flex flex-wrap items-center gap-2 text-[13px]" aria-label={kit.tx('طريقة استلام المنتجات الرقمية', 'How digital items arrive')}>
              {steps.map((s, i) => (
                <li key={s} className="flex items-center gap-2">
                  <span className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-3 font-medium text-fg">
                    <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[11px] font-bold text-white tabular-nums">{i + 1}</span>{s}
                  </span>
                  {i < steps.length - 1 && <Arrow className="size-3.5 text-subtle" aria-hidden="true" />}
                </li>
              ))}
            </ol>
          )}
        </div>
        {pic.src ? <img src={pic.src} alt="" className="aspect-[8/5] w-full rounded-[22px] object-cover shadow-[0_30px_60px_-30px_rgb(0_0_0/0.45)]" />
          : fan.length > 0 && (
          <div className="raqmi-fan relative mx-auto aspect-[8/6] w-full max-w-[560px]" aria-hidden={false}>
            {fan.map((p, i) => (
              <a key={p.id} href={kit.href.product(p.id)} aria-label={kit.l(p.name)} data-i={i}
                className="raqmi-fan-card absolute block w-[70%] overflow-hidden rounded-[18px] border border-white/20 bg-surface shadow-[0_24px_48px_-20px_rgb(0_0_0/0.5)]">
                <Photo p={p} eager={i < 2} variant="card" className="!aspect-[8/5] !rounded-none" />
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 pt-10 text-white">
                  <span className="line-clamp-1 text-[13px] font-semibold">{kit.l(p.name)}</span>
                  {isInstant(p) && <Zap className="size-4 shrink-0 fill-current text-amber-300" aria-hidden="true" />}
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ───────────── «Sent right after payment» ───────────── */

/** Digital items only; values of the same card (same name apart from a number) become one card with a value picker. */
function InstantRow({ kit, section, title, headingId, products }: SectionProps) {
  const { Photo, Price, cn, wrap } = kit.ui;
  const items = products.filter((p) => isInstant(p));
  if (!items.length) return null;
  const groups: P[][] = [];
  for (const p of items) {
    if (groups.some((g) => g.includes(p))) continue;
    const sib = siblingValues(p, items, kit.lang);
    groups.push(sib.length ? sib : [p]);
  }
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="raqmi-instant">
      <div className="rounded-[24px] bg-[#0e1322] p-4 text-white sm:p-8">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 id={headingId} className="flex items-center gap-2 font-[family-name:var(--sf-font-heading)] text-[22px] font-semibold sm:text-[28px]" dir="auto">
              <Zap className="size-6 shrink-0 fill-current text-amber-300" aria-hidden="true" />{title}
            </h2>
            <p className="mt-1 max-w-xl text-[14px] text-white/80" dir="auto">{section.body?.trim() || kit.tx('رموز وملفات رقمية تصلك بالبريد بعد تأكيد الدفع، بلا شحن.', 'Codes and downloads emailed once payment is confirmed; nothing is shipped.')}</p>
          </div>
          {section.link && <a href={kit.href.resolve(section.link)} className="inline-flex h-10 items-center gap-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline">{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>}
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {groups.slice(0, 6).map((g) => {
            const p = g[0];
            const out = g.every((q) => kit.soldOut(q));
            return (
              <li key={p.id} className="flex min-w-0 gap-3 rounded-[18px] bg-white/[0.07] p-2.5 ring-1 ring-white/10">
                <a href={kit.href.product(p.id)} className="w-28 shrink-0 sm:w-32" aria-label={kit.l(p.name)}><Photo p={p} variant="thumb" className={cn('!aspect-[8/5] !rounded-[10px]', out && 'opacity-60 grayscale')} /></a>
                <div className="min-w-0 flex-1">
                  <a href={kit.href.product(p.id)} className="line-clamp-2 text-[14px] font-semibold leading-snug text-white hover:underline">{g.length > 1 ? stemOf(kit.l(p.name)).stem.replace('#', '').trim() || kit.l(p.name) : kit.l(p.name)}</a>
                  {g.length > 1 ? (
                    <ul className="mt-2 flex flex-wrap gap-1" aria-label={kit.tx('اختر القيمة', 'Choose a value')}>
                      {g.map((q) => (
                        <li key={q.id}><a href={kit.href.product(q.id)} className={cn('inline-flex h-8 items-center rounded-lg px-2.5 text-[12px] font-semibold tabular-nums ring-1', kit.soldOut(q) ? 'text-white/60 line-through ring-white/15' : 'text-white ring-white/30 hover:bg-white hover:text-[#0e1322]')}>
                          <bdi>{stemOf(kit.l(q.name)).n}</bdi></a></li>
                      ))}
                    </ul>
                  ) : (
                    <div className="mt-1 [&_*]:!text-white"><Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="text-[14px]" /></div>
                  )}
                  <p className="mt-1 text-[12px] text-white/75">{deliveryLabel(kit, deliveryOf(p))}{out ? ` · ${kit.t.soldOut}` : ''}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── Categories as platform tiles ───────────── */

function PlatformTiles({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  const instantIn = (id: string) => products.some((p) => p.cat === id && isInstant(p));
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]')} data-theme-section="raqmi-categories">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 id={headingId} className="font-[family-name:var(--sf-font-heading)] text-[length:var(--sf-h2-sm)] font-semibold text-fg sm:text-[length:var(--sf-h2)]">{title}</h2>
        <a href={kit.href.all()} className="shrink-0 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="min-w-0">
              <a href={kit.href.category(c.id)} className="flex h-full min-h-16 items-center gap-3 rounded-[16px] border border-border bg-surface p-2 transition-colors hover:border-brand-600">
                {p ? <Photo p={p} variant="thumb" className="size-12 shrink-0 !rounded-[10px]" /> : <span className="size-12 shrink-0 rounded-[10px] bg-surface-2" aria-hidden="true" />}
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold text-fg">{kit.l(c.name)}</span>
                  <span className="flex items-center gap-1 text-[12px] text-muted tabular-nums">{kit.t.resultN(String(c.count))}{instantIn(c.id) && <Zap className="size-3 fill-current text-amber-500" aria-label={kit.tx('فيها منتجات فورية', 'Has instant items')} />}</span>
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

function VoucherPage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const d = deliveryOf(p);
  const Icon = DELIVERY_ICON[d];
  const chips = chipsOf(p, kit.lang, 4);
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="raqmi">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:gap-14">
        <div className="min-w-0 md:sticky md:top-28 md:self-start">
          <div className="overflow-hidden rounded-[var(--sf-radius-card)] border border-border bg-surface">
            <div className="p-3">{gallery}</div>
            <div className="raqmi-perf" aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 text-[13px]">
              <span className="inline-flex items-center gap-2 font-semibold text-fg"><Icon className="size-4 text-brand-700 dark:text-brand-300" aria-hidden="true" />{deliveryLabel(kit, d)}</span>
              {isInstant(p) && !kit.soldOut(p) && <InstantChip kit={kit} className="!bg-brand-600" />}
              <CodesLine kit={kit} p={p} />
            </div>
            {chips.length > 0 && (
              <dl className="flex flex-wrap gap-2 border-t border-border px-4 py-3.5">
                {chips.map((c) => <div key={c.key} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-[12px]"><dt className="text-muted">{c.label}</dt><dd className="font-semibold text-fg">{c.value}</dd></div>)}
              </dl>
            )}
          </div>
        </div>
        <div className={cn('min-w-0 space-y-6', layout.sticky === 'info' && 'md:sticky md:top-28 md:self-start')}>
          {layout.order.map((k) => <Fragment key={k}>{parts[k]}</Fragment>)}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

const css = (s: string) => [
  `${s} .raqmi-search form{width:100%}`,
  `${s} .raqmi-search input{height:44px;width:100%;border-radius:999px;background:var(--surface-2)}`,
  `${s} .raqmi-perf{position:relative;height:0;border-top:1.5px dashed var(--border)}`,
  `${s} .raqmi-perf::before,${s} .raqmi-perf::after{content:"";position:absolute;top:-9px;width:18px;height:18px;border-radius:999px;background:var(--bg);box-shadow:inset 0 0 0 1px var(--border)}`,
  `${s} .raqmi-perf::before{inset-inline-start:-10px}`,
  `${s} .raqmi-perf::after{inset-inline-end:-10px}`,
  `${s} .raqmi-hero{background:radial-gradient(60% 80% at 85% 10%,color-mix(in oklab,var(--color-brand-600) 14%,transparent),transparent 70%),linear-gradient(var(--bg),var(--bg))}`,
  `${s} .raqmi-fan-card[data-i="2"]{inset-inline-start:3%;top:4%;transform:rotate(-6deg);z-index:1}`,
  `${s} .raqmi-fan-card[data-i="1"]{inset-inline-start:12%;top:15%;transform:rotate(2deg);z-index:2}`,
  `${s} .raqmi-fan-card[data-i="0"]{inset-inline-start:24%;top:28%;transform:rotate(5deg);z-index:3}`,
  `@media (prefers-reduced-motion:no-preference){${s} .raqmi-fan-card{transition:transform .35s ease}${s} .raqmi-fan-card:hover{transform:rotate(0) translateY(-6px);z-index:4}}`,
].join('');

export default defineTheme(meta, {
  Header: DockHeader,
  Hero: ConsoleHero,
  ProductCard: VoucherCard,
  ProductPage: VoucherPage,
  sections: { instant: InstantRow, categories: PlatformTiles },
  css,
});
