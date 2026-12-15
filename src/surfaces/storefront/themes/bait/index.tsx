// «بيت»: a furniture and home store. The room comes first: a wide picture with a side panel that names the pictured
// piece, a shoppable room with numbered points on the merchant's own picture, large landscape cards with a real size
// line, and a product page that sets out size and material from the product's own fields.
import { Fragment, useState } from 'react';
import { ArrowLeft, ArrowRight, Layers, Plus, Ruler } from 'lucide-react';
import { defineTheme, type HeaderSlotProps, type ProductCardProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import { parseHotspots, sizeLine, specsOf, type Text } from './logic';
import meta from './meta';

const pick = (kit: ThemeKit, x: Text) => kit.l(x);
const H2 = 'text-[length:var(--sf-h2-sm)] font-medium leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const SECTION = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';
const choose = (kit: ThemeKit) => kit.tx('اختر الخيارات', 'Choose options');

/* ───────────── Header ───────────── */

function BaitHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="bait">
      <div className={cn(wrap, 'flex h-16 items-center gap-2 lg:h-[76px] lg:gap-8')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="min-w-0 max-w-[46vw] truncate text-lg font-semibold tracking-tight text-fg sm:text-xl lg:max-w-[260px]">{parts.logo}</a>
        <nav aria-label={kit.t.cats} className="hidden min-w-0 flex-1 lg:block">
          <ul className="flex items-center gap-7 overflow-hidden">
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                  className={cn('relative inline-flex h-10 items-center text-[14px] transition-colors after:absolute after:inset-x-0 after:bottom-1 after:h-px after:bg-current after:transition-transform motion-reduce:after:transition-none',
                    n.current ? 'text-fg after:scale-x-100' : 'text-muted after:scale-x-0 hover:text-fg hover:after:scale-x-100')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-0.5">
          {parts.searchLink}
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          <span className="ms-1 grid place-items-center rounded-[var(--sf-radius-btn)] border border-border">{parts.bag}</span>
        </div>
      </div>
      {parts.drawer}
    </header>
  );
}

/* ───────────── Hero: wide picture, side panel ───────────── */

function RoomHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, Price, cn } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const pictured = !pic.src && product ? product : null;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const img = 'h-[56svh] max-h-[500px] min-h-[300px] w-full lg:h-full lg:max-h-none';
  return (
    <section aria-labelledby={headingId} className="relative" data-theme-section="bait-hero">
      <div className="lg:grid lg:min-h-[min(78vh,720px)] lg:grid-cols-12">
        <div className="relative lg:col-span-8">
          {pic.src ? <img src={pic.src} alt="" className={cn(img, 'object-cover')} />
            : product ? <Photo p={product} eager variant="hero" className={cn(img, '!aspect-auto !rounded-none')} />
            : <div className={cn(img, 'bg-surface-2')} />}
        </div>
        <div className="relative z-10 mx-4 -mt-16 rounded-[var(--sf-radius-card)] border border-border bg-surface p-6 sm:mx-8 sm:p-8 lg:col-span-4 lg:m-0 lg:flex lg:flex-col lg:justify-end lg:rounded-none lg:border-0 lg:border-s lg:p-12">
          <h1 id={headingId} className="text-[length:var(--sf-h1-sm)] font-medium leading-[1.2] text-fg sm:text-[length:var(--sf-h1)]" dir="auto">{title}</h1>
          {section.body && <p className="mt-4 text-[15px] leading-relaxed text-muted" dir="auto">{section.body}</p>}
          <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()}
            className="mt-6 inline-flex h-12 items-center gap-2 self-start rounded-[var(--sf-radius-btn)] bg-brand-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-700">
            {kit.t.all}<Arrow className="size-4" aria-hidden="true" />
          </a>
          {pictured && (
            <a href={kit.href.product(pictured.id)} className="group mt-8 flex items-center gap-3 border-t border-border pt-5">
              <Photo p={pictured} variant="thumb" className="size-14 shrink-0 !rounded-[var(--sf-radius-image)]" />
              <span className="min-w-0">
                <span className="block text-[12px] text-muted">{kit.tx('في الصورة', 'In the picture')}</span>
                <span className="line-clamp-1 text-sm font-medium text-fg group-hover:underline">{kit.l(pictured.name)}</span>
                <Price v={kit.fromPrice(pictured)} compareAt={pictured.compareAt} from={kit.hasRange(pictured)} className="text-[13px]" />
              </span>
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/* ───────────── Shoppable room ───────────── */

function Room({ kit, section, title, headingId, home, products }: SectionProps) {
  const { Photo, Price, cn, wrap } = kit.ui;
  const pic = home.image(section.image);
  const { spots, text } = parseHotspots(section.body);
  const items = spots.flatMap((s) => { const p = products.find((x) => x.id === s.id); return p ? [{ ...s, p }] : []; });
  const [active, setActive] = useState(0);
  if (!pic.src && !pic.product) return null;
  const words = text || (items.length ? '' : home.about);
  const cur = items[active];
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SECTION)} data-theme-section="bait-room">
      <div className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
        <div className="min-w-0">
          <h2 id={headingId} className={H2} dir="auto">{title}</h2>
          {words && <p className="mt-2 max-w-2xl whitespace-pre-line text-[15px] text-muted" dir="auto">{words}</p>}
        </div>
        {section.link && <a href={kit.href.resolve(section.link)} className="shrink-0 text-sm font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>}
      </div>
      <div className={cn('grid gap-6', items.length > 0 && 'lg:grid-cols-[minmax(0,1fr)_320px]')}>
        {/* The points sit on the picture itself (left/top in %, never mirrored), so they stay where the merchant put them. */}
        <div className="relative self-start overflow-hidden rounded-[var(--sf-radius-image)]" dir="ltr">
          {pic.src ? <img src={pic.src} alt="" loading="lazy" className="block h-auto w-full" />
            : <Photo p={pic.product!} variant="hero" className="!aspect-[4/3] !rounded-none" />}
          {items.map((s, i) => (
            <button key={s.id} type="button" onClick={() => setActive(i)} aria-pressed={i === active}
              aria-label={`${i + 1}. ${kit.l(s.p.name)}`}
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
              className="group/dot absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              {i !== active && <span className="absolute inset-1.5 rounded-full bg-white/60 motion-safe:animate-ping" aria-hidden="true" />}
              <span className={cn('relative grid size-7 place-items-center rounded-full text-[12px] font-semibold shadow-[0_2px_10px_rgb(0_0_0/.35)] transition-transform motion-reduce:transition-none',
                i === active ? 'scale-110 bg-brand-600 text-white ring-2 ring-white' : 'bg-white text-[#1c1a17] group-hover/dot:scale-110')}>{i + 1}</span>
            </button>
          ))}
          {cur && (
            <a href={kit.href.product(cur.p.id)} dir={kit.dir}
              style={cur.x > 55 ? { right: `${100 - cur.x + 4}%`, top: `${cur.y}%` } : { left: `${cur.x + 4}%`, top: `${cur.y}%` }}
              className="absolute hidden max-w-[240px] -translate-y-1/2 rounded-[var(--sf-radius-card)] bg-surface/95 px-4 py-3 shadow-[0_12px_30px_-12px_rgb(0_0_0/.45)] backdrop-blur hover:bg-surface md:block">
              <span className="line-clamp-2 text-sm font-medium text-fg">{kit.l(cur.p.name)}</span>
              <Price v={kit.fromPrice(cur.p)} compareAt={cur.p.compareAt} from={kit.hasRange(cur.p)} className="mt-0.5 text-[13px]" />
            </a>
          )}
        </div>
        {items.length > 0 && (
          <ol className="self-start divide-y divide-border border-y border-border" aria-label={title}>
            {items.map((s, i) => {
              const out = kit.soldOut(s.p);
              const quick = kit.quickAdd(s.p) && kit.canOrder && !out;
              return (
                <li key={s.id} className={cn('flex items-center gap-3 py-3 transition-colors', i === active && 'bg-surface-2/70')} onMouseEnter={() => setActive(i)}>
                  <span className={cn('ms-2 grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-semibold', i === active ? 'bg-brand-600 text-white' : 'border border-border text-fg')} aria-hidden="true">{i + 1}</span>
                  <a href={kit.href.product(s.p.id)} className="flex min-w-0 flex-1 items-center gap-3" onFocus={() => setActive(i)}>
                    <Photo p={s.p} variant="thumb" className="size-14 shrink-0 !rounded-[var(--sf-radius-image)]" />
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium leading-snug text-fg">{kit.l(s.p.name)}</span>
                      {out ? <span className="text-[13px] text-muted">{kit.t.soldOut}</span>
                        : <Price v={kit.fromPrice(s.p)} compareAt={s.p.compareAt} from={kit.hasRange(s.p)} className="text-[13px]" />}
                    </span>
                  </a>
                  {quick && (
                    <button type="button" onClick={() => kit.addToBag(s.p)} aria-label={`${kit.t.add}: ${kit.l(s.p.name)}`}
                      className="me-2 grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] border border-border text-fg transition-colors hover:border-brand-600 hover:bg-brand-600 hover:text-white">
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

/* ───────────── Categories as wide tiles ───────────── */

function RoomTiles({ kit, title, headingId, categories, products }: SectionProps) {
  const { Photo, cn, wrap } = kit.ui;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id));
  const cats = categories.filter((c) => c.count > 0);
  if (!cats.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SECTION)} data-theme-section="bait-categories">
      <div className="mb-5 flex items-end justify-between gap-4 sm:mb-7">
        <h2 id={headingId} className={H2}>{title}</h2>
        <a href={kit.href.all()} className="shrink-0 text-sm font-medium text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}</a>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {cats.map((c, i) => {
          const p = cover(c.id);
          const big = i < 2 && cats.length > 2;
          return (
            <li key={c.id} className={cn(big && 'col-span-2')}>
              <a href={kit.href.category(c.id)} className="group relative block overflow-hidden rounded-[var(--sf-radius-image)]">
                {p ? <Photo p={p} className={cn('!rounded-none', big ? '!aspect-[16/9]' : '!aspect-[4/3]')} />
                  : <span className={cn('grid place-items-center bg-surface-2 px-4 text-center font-[family-name:var(--sf-font-heading)] text-6xl font-medium text-muted/50 sm:text-7xl', big ? 'aspect-[16/9]' : 'aspect-[4/3]')} aria-hidden="true">{kit.l(c.name).trim().charAt(0)}</span>}
                <span className="absolute bottom-3 start-3 inline-flex max-w-[calc(100%-24px)] items-baseline gap-2 rounded-[var(--sf-radius-btn)] bg-surface px-3 py-2 text-fg">
                  <span className="truncate text-sm font-medium">{kit.l(c.name)}</span>
                  <span className="shrink-0 text-xs text-muted tabular-nums">{c.count}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Card: landscape picture, size line ───────────── */

function BaitCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const name = kit.l(p.name);
  const out = kit.soldOut(p);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const size = sizeLine(p);
  const list = layout === 'list';
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row gap-4' : 'flex-col')} data-card="bait">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 focus-visible:outline-none', list && 'flex flex-1 gap-4')}>
        <span className={cn('relative block', list && 'w-36 shrink-0 sm:w-48')}>
          <Photo p={p} eager={eager} className={cn('!aspect-[4/3]', out && 'opacity-60 grayscale-[35%]')} />
          <Badge p={p} className="absolute top-3 start-3" />
        </span>
        <span className={cn('flex min-w-0 items-start justify-between gap-4', !list && 'mt-4')}>
          <span className="min-w-0">
            <span className="block text-[12px] text-muted">{kit.l(p.catName)}</span>
            <span className="mt-0.5 line-clamp-2 text-[16px] font-medium leading-snug text-fg underline-offset-4 group-hover:underline">{name}</span>
            {size && <span className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted"><Ruler className="size-3.5 shrink-0" aria-hidden="true" /><span className="truncate" dir="auto">{pick(kit, size)}</span></span>}
            <Stars productId={p.id} className="mt-1" />
          </span>
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="max-w-[45%] shrink-0 justify-end text-end text-[15px]" />
        </span>
      </a>
      <div className={cn('mt-auto pt-3', list && 'hidden')}>
        {quick ? (
          <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-[var(--sf-radius-btn)] border border-border px-4 text-[13px] font-medium text-fg transition-colors hover:border-brand-600 hover:bg-brand-600 hover:text-white">
            <Plus className="size-4" aria-hidden="true" />{kit.t.add}
          </button>
        ) : (
          <a href={kit.href.product(p.id)} aria-label={`${out ? kit.t.soldOut : choose(kit)}: ${name}`}
            className={cn('inline-flex h-10 items-center rounded-[var(--sf-radius-btn)] px-1 text-[13px] font-medium underline-offset-4 hover:underline', out ? 'text-muted' : 'text-fg')}>
            {out ? kit.t.soldOut : choose(kit)}
          </a>
        )}
      </div>
      <WishButton p={p} className="absolute top-2 end-2 size-10" />
      <CardApps p={p} />
    </article>
  );
}

/* ───────────── Product page: wide gallery, size and material panel ───────────── */

function SpecPanel({ kit, specs }: { kit: ThemeKit; specs: ReturnType<typeof specsOf> }) {
  const groups = [
    { key: 'size', icon: Ruler, title: kit.tx('القياسات', 'Measurements'), rows: specs.size },
    { key: 'make', icon: Layers, title: kit.tx('الخامة', 'Material'), rows: specs.make },
  ].filter((g) => g.rows.length);
  if (!groups.length) return null;
  return (
    <section aria-labelledby="bait-spec-h" className="rounded-[var(--sf-radius-card)] border border-border bg-surface-2/60 p-5" data-theme-part="bait-specs">
      <h2 id="bait-spec-h" className="text-[15px] font-semibold text-fg">{groups.length > 1 ? kit.tx('المقاس والخامة', 'Size and material') : groups[0].title}</h2>
      <div className={kit.ui.cn('mt-3 grid gap-4', groups.length > 1 && 'sm:grid-cols-2')}>
        {groups.map((g) => (
          <div key={g.key} className="min-w-0">
            {groups.length > 1 && <p className="flex items-center gap-2 text-[12px] font-semibold text-muted"><g.icon className="size-4" aria-hidden="true" />{g.title}</p>}
            <dl className="mt-2 space-y-1.5 text-sm">
              {g.rows.map((r, i) => (
                <div key={i} className="flex flex-wrap gap-x-2">
                  <dt className={pick(kit, r.label) === g.title ? 'sr-only' : 'text-muted'}>{pick(kit, r.label)}</dt>
                  <dd className="min-w-0 break-words font-medium text-fg" dir="auto">{pick(kit, r.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}

function BaitProduct({ kit, product, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const specs = specsOf(product);
  const end = layout.gallery === 'end';
  return (
    <div className={cn(wrap, 'py-6 sm:py-10')} data-product-layout="bait">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:gap-14">
        <div className={cn('min-w-0 md:sticky md:top-24 md:self-start', end && 'md:order-2')}>{gallery}</div>
        <div className="min-w-0 space-y-6">
          {layout.order.map((k) => <Fragment key={k}>{parts[k]}{k === 'header' && <SpecPanel kit={kit} specs={specs} />}</Fragment>)}
        </div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

export default defineTheme(meta, {
  Header: BaitHeader,
  Hero: RoomHero,
  ProductCard: BaitCard,
  ProductPage: BaitProduct,
  sections: { room: Room, categories: RoomTiles },
});
