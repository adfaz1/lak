// «نشاط»: a dark, high-energy sports and outdoor store. An always-dark header and footer, a full-width action hero
// (video when the merchant links a video file, a picture otherwise), shop-by-activity tiles from real categories,
// a size-by-activity guide from the merchant's own size charts, and cards that show in-stock and sold-out sizes.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, Plus, Ruler } from 'lucide-react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type SectionProps } from '../contract';
import { chartsByActivity, ordinal, sizeStrip, videoSrc } from './logic';
import meta from './meta';

/** Shopper prefers reduced motion (live). */
function useReducedMotion() {
  const [reduce, setReduce] = useState(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setReduce(q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return reduce;
}

const SEC = 'pt-[var(--sf-section,3.5rem)] sm:pt-[var(--sf-section-sm,3.5rem)]';
const H2 = 'text-[length:var(--sf-h2-sm,24px)] leading-tight text-fg sm:text-[length:var(--sf-h2,30px)]';

function NashatHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  const ext = (e: boolean) => (e ? { target: '_blank', rel: 'noopener' } : {});
  return (
    <header className="nsh-ink sticky top-0 z-30 border-b border-border" data-theme-header="nashat">
      <div className={cn(wrap, 'flex h-16 items-center gap-1.5')}>
        <span className="-ms-2 lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} className="flex min-w-0 items-center gap-2.5 text-lg font-extrabold uppercase italic tracking-tight text-fg sm:text-2xl">
          <span aria-hidden="true" className="h-6 w-1.5 shrink-0 -skew-x-12 bg-brand-500" />
          <span className="truncate font-[family-name:var(--sf-font-heading)] max-sm:max-w-[44vw]">{parts.logo}</span>
        </a>
        <nav aria-label={kit.t.cats} className="ms-6 hidden min-w-0 lg:block">
          <ul className="flex items-center gap-1 overflow-hidden">
            {parts.nav.slice(0, 7).map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...ext(n.external)} aria-current={n.current ? 'page' : undefined}
                  className={cn('relative inline-flex h-16 items-center whitespace-nowrap px-3 text-[13px] font-bold uppercase tracking-wide transition-colors', n.current ? 'text-fg' : 'text-muted hover:text-fg')}>
                  {n.label}
                  <span aria-hidden="true" className={cn('absolute inset-x-3 bottom-0 h-1 -skew-x-12 bg-brand-500 transition-transform motion-reduce:transition-none', n.current ? 'scale-x-100' : 'scale-x-0')} />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ms-auto flex items-center gap-0.5">
          <div className="me-1 hidden xl:block [&_input]:w-56 [&_input]:rounded-[var(--sf-radius-input)] [&_input]:bg-surface-2">{parts.search}</div>
          <span className="xl:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      {parts.nav.length > 0 && (
        <nav aria-label={kit.t.cats} className="border-t border-border lg:hidden">
          <ul className={cn(wrap, 'scrollbar-thin flex h-12 items-center gap-1.5 overflow-x-auto')}>
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0">
                <a href={n.href} {...ext(n.external)} aria-current={n.current ? 'page' : undefined}
                  className={cn('inline-flex h-8 items-center whitespace-nowrap rounded-[var(--sf-radius-btn)] px-3 text-[12px] font-bold uppercase tracking-wide', n.current ? 'bg-brand-600 text-white' : 'bg-surface-2 text-fg hover:bg-border')}>{n.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {parts.drawer}
    </header>
  );
}

/** Action hero: the merchant's video file or picture across the page, a slanted lower edge, the headline in caps. */
function ActionHero({ kit, section, title, headingId, home, products, categories }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  const pic = home.image(section.image);
  const product = pic.product ?? products.find((p) => kit.hasPhoto(p.id)) ?? products[0];
  const vid = videoSrc(section.link);
  const reduce = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (reduce) { v.pause(); return; }
    v.play().catch(() => { /* autoplay refused: the poster frame stays */ });
  }, [reduce, vid]);
  const toggle = () => { const v = ref.current; if (!v) return; if (v.paused) void v.play().catch(() => {}); else v.pause(); };
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const cta = vid || !section.link ? kit.href.all() : kit.href.resolve(section.link);
  const media = 'absolute inset-0 size-full object-cover';
  return (
    <section aria-labelledby={headingId} className="nsh-ink nsh-slant relative isolate overflow-hidden" data-theme-section="nashat-hero">
      <div className="absolute inset-0 -z-10">
        {vid ? (
          <video ref={ref} src={vid} poster={pic.src} muted loop playsInline preload="metadata" aria-hidden="true" className={media}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} />
        ) : pic.src ? <img src={pic.src} alt="" className={media} />
          : product ? <Photo p={product} eager variant="hero" className="!absolute inset-0 !aspect-auto size-full !rounded-none" /> : null}
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#07090c] via-[#07090c]/75 to-[#07090c]/20 md:from-[#07090c]/95 md:via-[#07090c]/60 md:to-transparent md:ltr:bg-gradient-to-r md:rtl:bg-gradient-to-l" />
      </div>
      <div className={cn(wrap, 'flex min-h-[min(74svh,620px)] flex-col justify-end pb-16 pt-32 sm:min-h-[min(82vh,700px)] sm:pb-24')}>
        <p className="w-fit max-w-full -skew-x-12 bg-brand-600 px-3 py-1 text-[12px] font-extrabold uppercase tracking-wider text-white"><span className="block truncate skew-x-12">{home.storeName}</span></p>
        <h1 id={headingId} className="mt-4 max-w-4xl text-[38px] italic leading-[1.08] text-white [overflow-wrap:anywhere] sm:text-[length:var(--sf-h1,64px)]" dir="auto">{title}</h1>
        {section.body && <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/85 max-sm:line-clamp-3 sm:text-lg" dir="auto">{section.body}</p>}
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <a href={cta} className="inline-flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-brand-600 px-7 text-[14px] font-extrabold uppercase tracking-wide text-white transition-colors hover:bg-brand-700">
            {kit.t.heroCta}<Arrow className="size-4" aria-hidden="true" />
          </a>
          {categories.slice(0, 3).map((c) => (
            <a key={c.id} href={kit.href.category(c.id)} className="inline-flex h-12 items-center rounded-[var(--sf-radius-btn)] border border-white/35 px-4 text-[13px] font-bold uppercase text-white hover:border-white hover:bg-white/10 max-sm:hidden">{kit.l(c.name)}</a>
          ))}
        </div>
      </div>
      {vid && (
        <button type="button" onClick={toggle} aria-label={playing ? kit.tx('إيقاف الفيديو مؤقتًا', 'Pause video') : kit.tx('تشغيل الفيديو', 'Play video')}
          className="absolute bottom-12 end-4 grid size-11 place-items-center rounded-full border border-white/40 bg-black/45 text-white backdrop-blur hover:bg-black/65 sm:end-8">
          {playing ? <Pause className="size-5" aria-hidden="true" /> : <Play className="size-5" aria-hidden="true" />}
        </button>
      )}
    </section>
  );
}

/** Shop by activity: the merchant's categories as big numbered tiles, the first one doubled on wide screens. */
function Activities({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id)) ?? products.find((p) => p.cat === id);
  const tiles = categories.slice(0, 5), rest = categories.slice(5);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="nashat-activities">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 id={headingId} className={H2}>{title}</h2>
        <a href={kit.href.all()} className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-bold uppercase text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>
      </div>
      <ul className={cn('grid gap-2 sm:gap-3', tiles.length === 1 ? 'grid-cols-1' : 'grid-cols-2 lg:grid-cols-4')}>
        {tiles.map((c, i) => {
          const p = cover(c.id);
          const big = i === 0 && tiles.length > 2;
          return (
            <li key={c.id} className={cn(big && 'col-span-2 lg:row-span-2', tiles.length === 2 && 'lg:col-span-2', tiles.length % 2 === 0 && i === tiles.length - 1 && tiles.length > 2 && 'max-lg:col-span-2')}>
              <a href={kit.href.category(c.id)} className={cn('group relative block h-full overflow-hidden rounded-[var(--sf-radius-card)] bg-[#0b0d11] text-white', big ? 'aspect-[16/10] lg:aspect-auto lg:min-h-full' : tiles.length === 1 ? 'aspect-[21/9]' : 'aspect-[4/5] sm:aspect-square')}>
                {p && <Photo p={p} variant="card" eager={i < 2} className="!absolute inset-0 !aspect-auto size-full !rounded-none opacity-85" />}
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/10" />
                <span aria-hidden="true" className="absolute top-3 start-3 font-[family-name:var(--sf-font-heading)] text-sm font-extrabold italic text-white/90 tabular-nums">{ordinal(i)}</span>
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 sm:p-5">
                  <span className="min-w-0">
                    <span className={cn('line-clamp-2 font-[family-name:var(--sf-font-heading)] font-extrabold uppercase italic leading-tight', big ? 'text-2xl sm:text-4xl' : 'text-[17px] sm:text-2xl')}>{kit.l(c.name)}</span>
                    <span className="mt-1 block text-xs text-white/85 tabular-nums">{kit.t.resultN(String(c.count))}</span>
                  </span>
                  <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] bg-brand-600 transition-transform group-hover:-translate-y-0.5 motion-reduce:transition-none"><Arrow className="size-4" /></span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={kit.t.cats}>
          {rest.map((c) => <li key={c.id}><a href={kit.href.category(c.id)} className="inline-flex h-10 items-center gap-2 rounded-[var(--sf-radius-btn)] border border-border bg-surface px-4 text-[13px] font-bold uppercase text-fg hover:border-fg">{kit.l(c.name)}<span className="text-xs font-medium text-muted tabular-nums">{c.count}</span></a></li>)}
        </ul>
      )}
    </section>
  );
}

/** Size by activity: the merchant's words and their size charts, one tab per chart named after its categories. */
function SizeByActivity({ kit, section, title, headingId, products, categories }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const groups = chartsByActivity(products, categories);
  const [on, setOn] = useState(0);
  const body = section.body?.trim();
  if (!groups.length && !body) return null;
  const g = groups[Math.min(on, groups.length - 1)];
  const unit = (u: 'cm' | 'in') => (u === 'cm' ? kit.tx('سم', 'cm') : kit.tx('إنش', 'in'));
  const tabId = (i: number) => `${headingId}-t${i}`;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="nashat-sizing">
      <div className={cn('nsh-ink grid overflow-hidden rounded-[var(--sf-radius-card)]', groups.length > 0 && (body || section.link) && 'lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]')}>
        <div className="p-6 sm:p-10">
          <p className="inline-flex items-center gap-2 text-[12px] font-extrabold uppercase tracking-wider text-brand-300"><Ruler className="size-4" aria-hidden="true" />{kit.tx('دليل المقاسات', 'Size guide')}</p>
          <h2 id={headingId} className="mt-3 text-[length:var(--sf-h2-sm,24px)] leading-tight text-fg sm:text-[length:var(--sf-h2,30px)]" dir="auto">{title}</h2>
          {body && <p className="mt-4 whitespace-pre-line leading-relaxed text-muted" dir="auto">{body}</p>}
          {section.link && <a href={kit.href.resolve(section.link)} className="mt-6 inline-flex h-11 items-center rounded-[var(--sf-radius-btn)] border border-border px-5 text-[13px] font-bold uppercase text-fg hover:border-fg">{kit.t.viewAll}</a>}
        </div>
        {g && (
          <div className={cn('border-t border-border bg-surface p-6 sm:p-10', (body || section.link) && 'lg:border-s lg:border-t-0')}>
            {groups.length > 1 && (
              <div role="tablist" aria-label={kit.tx('النشاط', 'Activity')} className="mb-5 flex flex-wrap gap-1.5">
                {groups.map((x, i) => (
                  <button key={x.chart.id} id={tabId(i)} type="button" role="tab" aria-selected={i === on} aria-controls={`${headingId}-panel`} onClick={() => setOn(i)}
                    className={cn('h-10 rounded-[var(--sf-radius-btn)] px-4 text-[13px] font-bold uppercase', i === on ? 'bg-brand-600 text-white' : 'bg-surface-2 text-fg hover:bg-border')}>{x.cats.map((c) => kit.l(c.name)).join(kit.tx('، ', ', '))}</button>
                ))}
              </div>
            )}
            <div id={`${headingId}-panel`} role={groups.length > 1 ? 'tabpanel' : undefined} aria-labelledby={groups.length > 1 ? tabId(on) : undefined}>
              {groups.length === 1 && <p className="mb-3 text-[13px] font-bold uppercase text-fg">{g.cats.map((c) => kit.l(c.name)).join(kit.tx('، ', ', '))}</p>}
              <div className="scrollbar-thin overflow-x-auto">
                <table className="w-full min-w-[18rem] text-[14px]">
                  <caption className="pb-3 text-start text-xs text-muted">{kit.l(g.chart.name)} · {unit(g.chart.unit)}</caption>
                  <thead><tr className="border-b-2 border-fg"><th scope="col" className="py-2 pe-3 text-start text-[12px] font-extrabold uppercase text-muted">{kit.t.size}</th>
                    {g.chart.sizes.map((s) => <th key={s} scope="col" className="px-2 py-2 text-center font-extrabold text-fg"><bdi>{s}</bdi></th>)}</tr></thead>
                  <tbody>{g.chart.rows.map((r, i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <th scope="row" className="py-2.5 pe-3 text-start font-semibold text-muted">{kit.l(r.label)}</th>
                      {g.chart.sizes.map((s, j) => <td key={s} className="whitespace-nowrap px-2 py-2.5 text-center text-fg tabular-nums"><bdi dir="ltr">{r.values[j] || '—'}</bdi></td>)}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {kit.l(g.chart.note) && <p className="mt-3 text-[13px] text-muted" dir="auto">{kit.l(g.chart.note)}</p>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Kit card: picture, category in the accent, the name, every size with sold-out ones struck, price and a quick add. */
function KitCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const pct = kit.discountPct(p);
  const name = kit.l(p.name);
  const quick = kit.quickAdd(p) && kit.canOrder && !out;
  const list = layout === 'list';
  const sizes = sizeStrip(p);
  const shown = sizes.slice(0, 6);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const choose = kit.tx('اختر المقاس أو الخيار', 'Choose size or option');
  return (
    <article className={cn('group relative flex h-full', list ? 'flex-row gap-3 border-b border-border pb-3' : 'flex-col')} data-card="nashat">
      <a href={kit.href.product(p.id)} className={cn('block min-w-0 rounded-[var(--sf-radius-image)]', list && 'flex flex-1 gap-3')}>
        <span className={cn('relative block overflow-hidden rounded-[var(--sf-radius-image)]', list && 'w-28 shrink-0 sm:w-36')}>
          <Photo p={p} eager={eager} className={cn('aspect-[4/5] !rounded-none', out && 'opacity-60 grayscale')} />
          {!out && pct ? <span className="absolute bottom-2 start-2 -skew-x-12 bg-brand-600 px-2 py-0.5 text-[12px] font-extrabold text-white tabular-nums" aria-label={kit.tx(`خصم ${pct}%`, `${pct}% off`)}><span className="block skew-x-12">−{pct}%</span></span>
            : <Badge p={p} className="absolute top-2 start-2" />}
        </span>
        <span className={cn('block min-w-0', !list && 'mt-2.5')}>
          <span className="block truncate text-[11px] font-extrabold uppercase tracking-wider text-brand-700 dark:text-brand-300">{kit.l(p.catName)}</span>
          <span className="mt-0.5 line-clamp-2 text-[14px] font-semibold leading-snug text-fg [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-4">{name}</span>
        </span>
      </a>
      <div className={cn('flex min-w-0 flex-col', list ? 'w-32 shrink-0 justify-between sm:w-40' : 'flex-1')}>
        {shown.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1" aria-label={kit.t.size}>
            {shown.map((s) => (
              <li key={s.size} className={cn('inline-flex h-6 min-w-7 items-center justify-center rounded-[3px] border px-1.5 text-[11px] font-bold tabular-nums', s.inStock ? 'border-border text-fg' : 'border-dashed border-border text-muted line-through')}>
                <bdi>{s.size}</bdi>{!s.inStock && <span className="sr-only"> – {kit.t.soldOut}</span>}
              </li>
            ))}
            {sizes.length > shown.length && <li className="inline-flex h-6 items-center px-1 text-[11px] font-bold text-muted tabular-nums">+{sizes.length - shown.length}</li>}
          </ul>
        )}
        <Stars productId={p.id} className="mt-1.5" />
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 text-[16px] font-extrabold" />
          {quick ? (
            <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
              className="grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] bg-fg text-bg transition-colors hover:bg-brand-600 hover:text-white"><Plus className="size-5" aria-hidden="true" /></button>
          ) : !out ? (
            <a href={kit.href.product(p.id)} aria-label={`${choose}: ${name}`}
              className="grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] border border-border text-fg hover:border-fg"><Arrow className="size-5" aria-hidden="true" /></a>
          ) : <span className="shrink-0 text-[12px] font-extrabold uppercase text-muted">{kit.t.soldOut}</span>}
        </div>
      </div>
      <WishButton p={p} className="absolute top-2 end-2 size-9" />
      <CardApps p={p} />
    </article>
  );
}

function NashatFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = 'inline-flex min-h-8 items-center text-muted hover:text-fg';
  const col = (heading: string, children: ReactNode) => (
    <nav aria-label={heading}>
      <h2 className="text-[12px] font-extrabold uppercase tracking-wider text-brand-300">{heading}</h2>
      <ul className="mt-3 space-y-1 text-sm">{children}</ul>
    </nav>
  );
  return (
    <footer className="nsh-ink mt-20" data-theme-footer="nashat">
      <div aria-hidden="true" className="h-1.5 bg-brand-600" />
      <div className={cn(wrap, 'grid gap-10 py-14 md:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]')}>
        <div className="min-w-0">
          <p className="font-[family-name:var(--sf-font-heading)] text-3xl font-extrabold uppercase italic leading-tight text-fg [overflow-wrap:anywhere]">{parts.storeName}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>
          <div className="mt-5">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
        {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
      </div>
      <div className={cn(wrap, 'border-t border-border py-5 text-xs text-muted')}>{parts.careHours} · {parts.vatNote}</div>
      {parts.legal}
    </footer>
  );
}

// Dark slabs keep their own palette in light mode too, so every token-based class inside them stays readable.
const css = (S: string) => [
  `${S} .nsh-ink{--bg:#0b0d11;--surface:#12151b;--surface-2:#1c2029;--border:#2e3440;--fg:#f2f4f7;--muted:#b4bbc7;--subtle:#8b93a1;background:var(--bg);color:var(--fg);color-scheme:dark}`,
  `${S} .nsh-slant{clip-path:polygon(0 0,100% 0,100% calc(100% - 28px),0 100%)}`,
  `${S} [data-card=nashat] a:focus-visible,${S} [data-theme-section^=nashat] a:focus-visible{outline:2px solid var(--color-brand-500);outline-offset:3px}`,
].join('\n');

export default defineTheme(meta, {
  Header: NashatHeader,
  Footer: NashatFooter,
  Hero: ActionHero,
  ProductCard: KitCard,
  sections: { categories: Activities, sizing: SizeByActivity },
  css,
});
