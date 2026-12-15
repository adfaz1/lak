// «إطار»: an optician's store built around the on-device try-on. A crisp lab look (hairlines, a measuring ruler,
// drawn frame shapes), try-on wherever a product can be tried, «قارن على وجهك» to step through picked frames inside
// the shared try-on panel, a frame finder from the merchant's own data, measurements and a face-shape guide on the
// product page, and colour chips plus a prescription note for lenses. No camera UI here: everything opens kit.tryOn.
import { ArrowLeft, ArrowRight, Check, Columns2, Plus, RotateCcw, ScanFace, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { defineTheme, type FooterSlotProps, type HeaderSlotProps, type ProductCardProps, type ProductGridProps, type ProductPageProps, type SectionProps, type ThemeKit } from '../contract';
import meta from './meta';
import { FaceGlyph, FrameGlyph, WidthScale } from './glyphs';
import {
  BAND_NAMES, BAND_RANGE, FAMILY_HEX, FAMILY_NAMES, SHAPE_NAMES, TYPE_NAMES, applyFinder, factLine, faceIn, familiesOf, finderFacets, frameFacts,
  guideField, parseGuide, pickedVariant, rxNote, swatchesOf, usefulFacets, widthBand,
  type ColorFamily, type EyeType, type FinderItem, type FinderKey, type FinderSel, type FrameFacts, type Shape, type WidthBand,
} from './optics';
import { MAX_COMPARE, itar, useItar } from './state';

type P = ProductCardProps['product'];
const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500';
const H2 = 'text-[length:var(--sf-h2-sm)] leading-tight text-fg sm:text-[length:var(--sf-h2)]';
const SEC = 'pt-[var(--sf-section)] sm:pt-[var(--sf-section-sm)]';
const LABEL = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-muted';
const BTN = 'inline-flex h-11 items-center justify-center gap-2 rounded-[var(--sf-radius-btn)] px-5 text-sm font-semibold transition-colors';
const mm = (kit: ThemeKit, n: number) => kit.tx(`${n} مم`, `${n} mm`);
const isFrame = (t: EyeType | null) => t === 'optical' || t === 'sun';

/* ───────────── Shared bits ───────────── */

/** Products the shopper can see on their face right now (app on, product set up). */
const tryables = (kit: ThemeKit, list: P[]) => list.filter((p) => kit.tryOn.available(p));
/** Start «قارن على وجهك» on a list: the panel opens on the first frame, the strip inside it steps to the next. */
function startCompare(kit: ThemeKit, list: P[], from?: P) {
  const live = tryables(kit, list).slice(0, MAX_COMPARE);
  const first = from ?? live[0];
  if (!first) return;
  itar.setList(live.length ? live : [first]);
  itar.setCur(first.id);
  kit.tryOn.open(first);
}

function useItems(kit: ThemeKit, pool: P[]): FinderItem<P>[] {
  return pool
    .map((p) => ({ p, facts: frameFacts(p, kit.tryOn.available(p)), families: familiesOf(swatchesOf(p, kit.lang, kit.colors(p))) }))
    .filter((it) => it.facts.type);
}

/** The URL query of the current page (the product page writes the picked colour there as `o0`). */
function useHashQuery(): URLSearchParams {
  const read = () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.split('?')[1] ?? '');
  const [q, setQ] = useState(read);
  useEffect(() => {
    const f = () => setQ(read());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return q;
}

/** Add/remove a frame from «قارن على وجهك» (only for products that can be tried on). */
function CompareToggle({ kit, p, wide }: { kit: ThemeKit; p: P; wide?: boolean }) {
  const st = useItar();
  const { cn } = kit.ui;
  if (!kit.tryOn.available(p)) return null;
  const on = st.list.some((x) => x.id === p.id);
  const label = on ? kit.tx('في قائمة المقارنة على وجهك', 'In your compare-on-face list') : kit.tx('أضف لـ«قارن على وجهك»', 'Add to «Compare on your face»');
  return (
    <button type="button" aria-pressed={on} onClick={(e) => { e.preventDefault(); e.stopPropagation(); itar.toggle(p); }} data-itar-compare={p.id}
      aria-label={wide ? undefined : `${label}: ${kit.l(p.name)}`} title={label}
      className={cn('inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-[var(--sf-radius-btn)] text-[13px] font-semibold ring-1 transition-colors', wide ? 'px-4' : 'w-10',
        on ? 'bg-fg text-bg ring-fg' : 'bg-surface text-fg ring-border hover:ring-fg', focus)}>
      {on ? <Check className="size-4" aria-hidden="true" /> : <Columns2 className="size-4" aria-hidden="true" />}
      {wide && (on ? kit.tx('ضمن المقارنة', 'In compare') : kit.tx('قارن على وجهك', 'Compare on face'))}
    </button>
  );
}

/** Colour dots (display only), from the swatch option or the product's colours. */
function Dots({ kit, p }: { kit: ThemeKit; p: P }) {
  const sw = swatchesOf(p, kit.lang, kit.colors(p));
  if (sw.length < 2) return null;
  const shown = sw.slice(0, 5);
  return (
    <ul className="flex items-center gap-1" aria-label={kit.tx(`${sw.length} ألوان`, `${sw.length} colours`)}>
      {shown.map((s) => <li key={s.key} title={s.name}><span aria-hidden="true" className="block size-3.5 rounded-full ring-1 ring-black/20 dark:ring-white/30" style={{ background: s.hex }} /><span className="sr-only">{s.name}</span></li>)}
      {sw.length > shown.length && <li className="ps-0.5 text-[11px] tabular-nums text-muted">+{sw.length - shown.length}</li>}
    </ul>
  );
}

/* ───────────── Header ───────────── */

function LabHeader({ kit, parts }: HeaderSlotProps) {
  const { cn, wrap } = kit.ui;
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur" data-theme-header="itar">
      <div className={cn(wrap, 'flex h-16 items-center gap-1.5')}>
        <span className="lg:hidden">{parts.menuButton}</span>
        <a href={kit.href.home()} dir="auto" className={cn('ms-1 min-w-0 max-w-[44vw] truncate rounded font-[family-name:var(--sf-font-heading)] text-lg font-semibold tracking-tight text-fg sm:max-w-[30vw] sm:text-xl', focus)}>{parts.logo}</a>
        <div className="mx-auto hidden min-w-0 max-w-sm flex-1 px-4 md:block [&_form]:w-full [&_input]:h-10 [&_input]:w-full">{parts.search}</div>
        <div className="ms-auto flex items-center md:ms-0">
          <span className="md:hidden">{parts.searchLink}</span>
          {parts.currency}
          <span className="hidden items-center lg:flex">{parts.langToggle}{parts.darkToggle}</span>
          <span className="hidden items-center sm:flex">{parts.wish}{parts.account}</span>
          {parts.bag}
        </div>
      </div>
      {parts.nav.length > 0 && (
        <nav aria-label={kit.t.cats} className="hidden border-t border-border lg:block">
          <ul className={cn(wrap, 'flex h-11 items-center gap-6 overflow-x-auto')}>
            {parts.nav.map((n) => (
              <li key={n.id} className="shrink-0"><a href={n.href} {...(n.external ? { target: '_blank', rel: 'noopener' } : {})} aria-current={n.current ? 'page' : undefined}
                className={cn('itar-nav inline-flex h-11 items-center text-[13px] font-medium text-muted transition-colors hover:text-fg aria-[current=page]:text-fg', focus)}>{n.label}</a></li>
            ))}
          </ul>
        </nav>
      )}
      <div className="itar-ruler" aria-hidden="true" />
      <CompareTray kit={kit} />
      <PanelStrip kit={kit} />
      {parts.drawer}
    </header>
  );
}

/** The «قارن على وجهك» list under the header while it has frames. */
function CompareTray({ kit }: { kit: ThemeKit }) {
  const st = useItar();
  const { cn, wrap, Photo } = kit.ui;
  const list = tryables(kit, st.list);
  if (!list.length) return null;
  return (
    <div className="border-t border-border bg-surface" data-itar-tray="">
      <div className={cn(wrap, 'flex items-center gap-2 py-2')}>
        <ScanFace className="hidden size-5 shrink-0 text-brand-700 sm:block dark:text-brand-300" aria-hidden="true" />
        <p className="hidden shrink-0 text-[13px] font-semibold text-fg sm:block">{kit.tx('قارن على وجهك', 'Compare on your face')}</p>
        <ul className="scrollbar-thin flex min-w-0 flex-1 gap-1.5 overflow-x-auto py-0.5" aria-label={kit.tx('الإطارات المختارة للمقارنة', 'Frames picked to compare')}>
          {list.map((p) => (
            <li key={p.id} className="flex shrink-0 items-center gap-1 rounded-[var(--sf-radius-btn)] bg-surface-2 py-0.5 pe-0.5 ps-1">
              <Photo p={p} variant="thumb" className="!aspect-square size-8 shrink-0 !rounded" />
              <span className="max-w-[7.5rem] truncate text-[12px] font-medium text-fg" dir="auto">{kit.l(p.name)}</span>
              <button type="button" onClick={() => itar.toggle(p)} aria-label={kit.tx(`إزالة ${kit.l(p.name)}`, `Remove ${kit.l(p.name)}`)}
                className={cn('grid size-10 place-items-center rounded text-muted hover:text-fg', focus)}><X className="size-4" aria-hidden="true" /></button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => startCompare(kit, list)} data-itar-start=""
          className={cn(BTN, 'h-10 shrink-0 bg-brand-600 px-3 text-white hover:bg-brand-700 sm:px-4', focus)}>
          <ScanFace className="size-4" aria-hidden="true" /><span className="hidden sm:inline">{kit.tx('جرّبها على وجهك', 'Try them on')}</span><span className="sm:hidden">{kit.tx('جرّب', 'Try')}</span>
          <span className="tabular-nums">({list.length})</span>
        </button>
        <button type="button" onClick={() => itar.clear()} aria-label={kit.tx('مسح قائمة المقارنة', 'Clear the compare list')}
          className={cn('grid size-10 shrink-0 place-items-center rounded text-muted hover:text-fg', focus)}><RotateCcw className="size-4" aria-hidden="true" /></button>
      </div>
    </div>
  );
}

/**
 * Inside the shared try-on panel, while «قارن على وجهك» is running: a row under the studio with the picked frames and
 * «التالي». The panel is the store's (a portal); this only appends plain buttons to it and calls kit.tryOn.open, so
 * the camera, consent and privacy rules stay the panel's own. Removed as soon as the panel closes.
 */
function PanelStrip({ kit }: { kit: ThemeKit }) {
  const st = useItar();
  const kitRef = useRef(kit); kitRef.current = kit;
  useEffect(() => {
    const k = kitRef.current;
    const list = tryables(k, st.list);
    if (!st.cur || list.length < 2) return;
    let gone: number | undefined;
    const go = (p: P) => { itar.setCur(p.id); kitRef.current.tryOn.open(p); };
    const build = () => {
      const i = Math.max(0, list.findIndex((p) => p.id === st.cur));
      const el = document.createElement('div');
      el.setAttribute('data-itar-strip', '');
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', k.tx('قارن على وجهك', 'Compare on your face'));
      el.className = 'flex shrink-0 items-center gap-2 border-t border-border bg-surface-2 px-3 py-2 sm:px-5';
      const lab = document.createElement('span');
      lab.className = 'hidden shrink-0 text-[12px] font-semibold text-muted sm:inline';
      lab.textContent = k.tx(`قارن على وجهك · ${i + 1} من ${list.length}`, `Compare on your face · ${i + 1} of ${list.length}`);
      const row = document.createElement('div');
      row.className = 'flex min-w-0 flex-1 gap-1.5 overflow-x-auto';
      list.forEach((p, j) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('data-itar-step', p.id);
        if (j === i) b.setAttribute('aria-current', 'true');
        b.className = `inline-flex h-10 max-w-[10rem] shrink-0 items-center gap-1.5 rounded-[var(--sf-radius-btn)] px-3 text-[13px] font-medium ring-1 ${focus} ${j === i ? 'bg-surface text-fg ring-fg' : 'text-muted ring-border hover:text-fg'}`;
        const n = document.createElement('span'); n.className = 'tabular-nums font-semibold'; n.textContent = String(j + 1);
        const t = document.createElement('span'); t.className = 'truncate'; t.dir = 'auto'; t.textContent = k.l(p.name);
        b.append(n, t);
        b.onclick = () => { if (j !== i) go(p); };
        row.append(b);
      });
      const next = document.createElement('button');
      next.type = 'button';
      next.setAttribute('data-itar-next', '');
      next.className = `inline-flex h-10 shrink-0 items-center rounded-[var(--sf-radius-btn)] bg-brand-600 px-4 text-[13px] font-semibold text-white hover:bg-brand-700 ${focus}`;
      next.textContent = k.tx('الإطار التالي', 'Next frame');
      next.setAttribute('aria-label', k.tx(`الإطار التالي: ${k.l(list[(i + 1) % list.length].name)}`, `Next frame: ${k.l(list[(i + 1) % list.length].name)}`));
      next.onclick = () => go(list[(i + 1) % list.length]);
      el.append(lab, row, next);
      return el;
    };
    const mount = () => {
      const box = document.querySelector<HTMLElement>('[data-tryon-panel]');
      if (!box) {
        // Between two frames the panel is replaced; only a panel that stays closed ends the comparison.
        if (gone === undefined) gone = window.setTimeout(() => { gone = undefined; if (!document.querySelector('[data-tryon-panel]')) itar.setCur(null); }, 700);
        return;
      }
      if (gone !== undefined) { clearTimeout(gone); gone = undefined; }
      if (!box.querySelector('[data-itar-strip]')) box.append(build());
    };
    const mo = new MutationObserver(mount);
    mo.observe(document.body, { childList: true, subtree: true });
    mount();
    return () => { mo.disconnect(); if (gone !== undefined) clearTimeout(gone); document.querySelectorAll('[data-itar-strip]').forEach((n) => n.remove()); };
  }, [st.cur, st.list, kit.lang]);
  return null;
}

/* ───────────── Hero ───────────── */

function ChartHero({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const pic = home.image(section.image);
  const pool = home.featured(24).length ? home.featured(24) : products;
  const tries = tryables(kit, [...pool, ...products.filter((p) => !pool.includes(p))]).filter((p) => isFrame(frameFacts(p, kit.tryOn.available(p)).type)).slice(0, MAX_COMPARE);
  const photo = (l: P[]) => l.find((p) => kit.hasPhoto(p.id));
  // A frame leads whenever one can be tried on (drawn from its shape when it has no photo yet).
  const lead = pic.product ?? photo(tries) ?? tries[0] ?? photo(pool) ?? home.featured(1)[0] ?? products[0];
  const words = section.body?.trim() || home.about;
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const toFinder = (e: MouseEvent) => {
    const el = document.getElementById('itar-finder');
    if (!el) return;
    e.preventDefault();
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  };
  const facts = lead ? frameFacts(lead, kit.tryOn.available(lead)) : null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, 'pt-6 sm:pt-10')} data-theme-section="itar-hero">
      <div className="grid items-center gap-8 overflow-hidden rounded-[var(--sf-radius-card)] bg-surface px-5 py-8 ring-1 ring-border sm:px-10 sm:py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12 lg:px-14 lg:py-14">
        <div className="min-w-0">
          {tries.length > 0 && <p className={cn(LABEL, 'flex items-center gap-2 text-brand-700 dark:text-brand-300')}><ScanFace className="size-4" aria-hidden="true" />{kit.tx('تجربة على جهازك · بدون رفع صور', 'On your device · no photos uploaded')}</p>}
          <h1 id={headingId} className="mt-3 line-clamp-3 text-[30px] leading-[1.25] text-fg sm:text-[length:var(--sf-h1)]" dir="auto">{title}</h1>
          {words && <p className="mt-4 line-clamp-3 max-w-lg leading-relaxed text-muted" dir="auto">{words}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            {tries.length > 0 ? (
              <button type="button" onClick={() => startCompare(kit, tries)} data-itar-hero-try="" className={cn(BTN, 'h-12 bg-brand-600 px-6 text-white hover:bg-brand-700', focus)}>
                <ScanFace className="size-5" aria-hidden="true" />{kit.tx('جرّب النظارة على وجهك', 'Try the frame on your face')}
              </button>
            ) : (
              <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} className={cn(BTN, 'h-12 bg-brand-600 px-6 text-white hover:bg-brand-700', focus)}>
                {kit.tx('تسوّق الآن', 'Shop now')}<Arrow className="size-4" aria-hidden="true" />
              </a>
            )}
            <a href={section.link ? kit.href.resolve(section.link) : kit.href.all()} onClick={toFinder} className={cn(BTN, 'h-12 bg-surface text-fg ring-1 ring-border hover:ring-fg', focus)}>
              {kit.tx('اعثر على إطارك', 'Find your frame')}<Arrow className="size-4" aria-hidden="true" />
            </a>
          </div>
          {tries.length > 1 && (
            <div className="mt-8">
              <p className={LABEL}>{kit.tx('جرّب مباشرة', 'Try one now')}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {tries.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => startCompare(kit, tries, p)} aria-label={`${kit.tryOn.label(p) ?? ''}: ${kit.l(p.name)}`}
                      className={cn('flex h-12 items-center gap-2 rounded-[var(--sf-radius-btn)] bg-surface-2 pe-3 ps-1 text-[13px] font-medium text-fg ring-1 ring-transparent hover:ring-fg', focus)}>
                      {kit.hasPhoto(p.id) ? <Photo p={p} variant="thumb" className="!aspect-square size-10 shrink-0 !rounded" /> : <span className="w-1" aria-hidden="true" />}
                      {(() => { const f = frameFacts(p, kit.tryOn.available(p)); return f.shape ? <><FrameGlyph shape={f.shape} className="h-4 w-10 text-brand-700 dark:text-brand-300" /><span>{SHAPE_NAMES[f.shape][kit.lang]}</span></> : <span className="max-w-[8rem] truncate" dir="auto">{kit.l(p.name)}</span>; })()}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {lead && (
          <div className="relative mx-auto w-full max-w-[300px] sm:max-w-[380px]">
            <div className="itar-dial relative aspect-square rounded-full p-5 sm:p-7">
              <a href={kit.href.product(lead.id)} aria-label={kit.l(lead.name)} className={cn('relative block overflow-hidden rounded-full bg-surface-2 ring-1 ring-border', focus)}>
                {pic.src ? <img src={pic.src} alt="" className="aspect-square w-full object-cover" />
                  : kit.hasPhoto(lead.id) ? <Photo p={lead} eager variant="hero" className="!aspect-square !rounded-full" />
                  : <DrawnFrame kit={kit} p={lead} />}
                <span className="itar-cross pointer-events-none absolute inset-0" aria-hidden="true" />
              </a>
            </div>
            <div className="mx-auto -mt-4 w-max max-w-full rounded-[var(--sf-radius-btn)] bg-surface px-4 py-2 text-center shadow-[var(--sf-shadow-card)] ring-1 ring-border">
              <span className="line-clamp-1 text-[13px] font-semibold text-fg" dir="auto">{kit.l(lead.name)}</span>
              <span className="flex items-center justify-center gap-2 text-[12px] text-muted">
                {facts && factLine(facts, kit.lang).length > 0 && <span className="tabular-nums">{factLine(facts, kit.lang).join(' · ')}</span>}
                <Price v={kit.fromPrice(lead)} compareAt={lead.compareAt} from={kit.hasRange(lead)} className="text-[13px]" />
              </span>
              {kit.soldOut(lead) && <span className="block text-[11px] font-semibold text-muted">{kit.t.soldOut}</span>}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** No photo yet: the frame drawn from its real shape in its first colour (or the store's name of the product). */
function DrawnFrame({ kit, p }: { kit: ThemeKit; p: P }) {
  const f = frameFacts(p, kit.tryOn.available(p));
  const sw = swatchesOf(p, kit.lang, kit.colors(p));
  return (
    <span className="grid aspect-square w-full place-items-center bg-[radial-gradient(circle_at_50%_40%,var(--surface)_0,var(--surface-2)_70%)]" data-itar-drawn="">
      <span className="flex w-[72%] flex-col items-center gap-4">
        {f.shape ? <FrameGlyph shape={f.shape} className="w-full text-fg" /> : <ScanFace className="size-16 text-muted" aria-hidden="true" />}
        {f.shape && sw.length > 0 && (
          <span className="flex gap-1.5" aria-hidden="true">{sw.slice(0, 4).map((x) => <span key={x.key} className="size-3.5 rounded-full ring-1 ring-black/20 dark:ring-white/40" style={{ background: x.hex }} />)}</span>
        )}
      </span>
    </span>
  );
}

/** Categories as even tiles: two per row on phones, four on wide screens, an uneven last row centred. */
function CategoryTiles({ kit, title, headingId, categories, products }: SectionProps) {
  const { cn, wrap, Photo } = kit.ui;
  if (!categories.length) return null;
  const cover = (id: string) => products.find((p) => p.cat === id && kit.hasPhoto(p.id));
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="itar-categories">
      <div className="mb-6 flex items-end justify-between gap-3 border-b border-border pb-4">
        <h2 id={headingId} className={H2}>{title}</h2>
        <a href={kit.href.all()} className={cn('inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300', focus)}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>
      </div>
      <ul className="flex flex-wrap justify-center gap-3 sm:gap-4">
        {categories.map((c) => {
          const p = cover(c.id);
          return (
            <li key={c.id} className="w-[calc(50%-0.375rem)] sm:w-[calc(25%-0.75rem)]">
              <a href={kit.href.category(c.id)} className={cn('group flex h-full items-center gap-3 rounded-[var(--sf-radius-card)] bg-surface p-2 ring-1 ring-border transition-shadow hover:ring-fg', focus)}>
                {p ? <Photo p={p} variant="thumb" className="!aspect-square size-16 shrink-0 !rounded-[var(--sf-radius-image)] sm:size-20" />
                  : <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-[var(--sf-radius-image)] bg-surface-2 text-muted sm:size-20"><FrameGlyph shape="round" className="w-10" /></span>}
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-fg" dir="auto">{kit.l(c.name)}</span>
                  <span className="mt-0.5 block text-[12px] tabular-nums text-muted">{kit.t.resultN(String(c.count))}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ───────────── Card ───────────── */

function AddButton({ kit, p }: { kit: ThemeKit; p: P }) {
  const { cn } = kit.ui;
  const name = kit.l(p.name);
  if (kit.soldOut(p)) return <span className="shrink-0 rounded bg-surface-2 px-2.5 py-1.5 text-xs font-semibold text-muted">{kit.t.soldOut}</span>;
  if (kit.quickAdd(p) && kit.canOrder) return (
    <button type="button" onClick={() => kit.addToBag(p)} aria-label={`${kit.t.add}: ${name}`}
      className={cn('grid size-10 shrink-0 place-items-center rounded-[var(--sf-radius-btn)] bg-fg text-bg transition-opacity hover:opacity-85', focus)}><Plus className="size-5" aria-hidden="true" /></button>
  );
  return <a href={kit.href.product(p.id)} aria-label={`${kit.tx('اختر', 'Choose')}: ${name}`} className={cn('inline-flex h-10 shrink-0 items-center rounded-[var(--sf-radius-btn)] px-3 text-xs font-semibold text-fg ring-1 ring-border hover:ring-fg', focus)}>{kit.tx('اختر', 'Choose')}</a>;
}

function LensCard({ kit, product: p, layout, eager }: ProductCardProps) {
  const { Photo, Price, Badge, WishButton, CardApps, Stars, cn } = kit.ui;
  const out = kit.soldOut(p);
  const list = layout === 'list';
  const kind = kit.tryOn.available(p);
  const f = frameFacts(p, kind);
  const line = factLine(f, kit.lang);
  const TryBtn = kit.tryOn.Button;
  return (
    <article className={cn('group relative flex h-full rounded-[var(--sf-radius-card)] bg-surface p-2 ring-1 ring-border transition-shadow hover:ring-fg/40', list ? 'flex-row gap-3' : 'flex-col')} data-card="itar">
      <a href={kit.href.product(p.id)} tabIndex={-1} aria-hidden="true" className={cn('relative block overflow-hidden rounded-[var(--sf-radius-image)] bg-surface-2', list && 'w-28 shrink-0 self-start sm:w-36')}>
        <Photo p={p} eager={eager} className={cn('aspect-[4/3] motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.03]', out && 'opacity-60')} />
      </a>
      <div className={cn('flex min-w-0 flex-1 flex-col', list ? 'py-1 pe-1' : 'px-1.5 pb-1 pt-3')}>
        <p className="flex min-h-4 items-center gap-1.5 text-[11px] font-medium text-muted">
          {f.shape && <FrameGlyph shape={f.shape} className="h-3.5 w-9 shrink-0 text-brand-700 dark:text-brand-300" />}
          <span className="truncate tabular-nums">{line.length ? line.join(' · ') : f.type ? TYPE_NAMES[f.type][kit.lang] : kit.l(p.catName)}</span>
        </p>
        <a href={kit.href.product(p.id)} className={cn('mt-1 line-clamp-2 min-h-[2.7em] rounded text-[14px] font-medium leading-snug text-fg hover:text-brand-700 dark:hover:text-brand-300', focus)} dir="auto">{kit.l(p.name)}</a>
        <div className="mt-1.5 flex min-h-4 items-center gap-2"><Dots kit={kit} p={p} /><Stars productId={p.id} /></div>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2.5">
          <Price v={kit.fromPrice(p)} compareAt={p.compareAt} from={kit.hasRange(p)} className="min-w-0 flex-wrap text-[14px] font-semibold" />
          <AddButton kit={kit} p={p} />
        </div>
        {kind && (
          <div className="mt-2 flex gap-1.5 border-t border-border pt-2">
            <span className="contents" data-itar-trybtn="">
              <TryBtn p={p} look="outline" label={kit.tx('جرّب', 'Try on')} className={cn('!h-10 min-w-0 flex-1 !rounded-[var(--sf-radius-btn)] !px-2 !text-[13px]', focus)} />
            </span>
            <CompareToggle kit={kit} p={p} />
          </div>
        )}
      </div>
      <Badge p={p} className="absolute start-4 top-4" />
      <WishButton p={p} className="absolute end-3 top-3 size-10" />
      <span className="contents" data-itar-apps=""><CardApps p={p} /></span>
    </article>
  );
}

/* ───────────── Frame finder ───────────── */

const KEY_NAMES: Record<FinderKey, { ar: string; en: string }> = {
  type: { ar: 'النوع', en: 'Type' }, shape: { ar: 'الشكل', en: 'Shape' }, band: { ar: 'العرض', en: 'Width' }, color: { ar: 'اللون', en: 'Colour' },
};

function FinderChips({ kit, items, sel, setSel, stacked }: { kit: ThemeKit; items: FinderItem<P>[]; sel: FinderSel; setSel: (s: FinderSel) => void; stacked?: boolean }) {
  const { cn } = kit.ui;
  const facets = usefulFacets(finderFacets(items, sel));
  if (!facets.length) return null;
  const any = Object.values(sel).some(Boolean);
  const chip = (k: FinderKey, value: string, count: number) => {
    const on = sel[k] === value;
    const label = k === 'type' ? TYPE_NAMES[value as EyeType][kit.lang] : k === 'shape' ? SHAPE_NAMES[value as Shape][kit.lang] : k === 'band' ? BAND_NAMES[value as WidthBand][kit.lang] : FAMILY_NAMES[value as ColorFamily][kit.lang];
    return (
      <li key={value} className="shrink-0">
        <button type="button" aria-pressed={on} disabled={!count && !on} onClick={() => setSel({ ...sel, [k]: on ? undefined : value })} data-itar-chip={`${k}:${value}`}
          className={cn('inline-flex min-h-10 items-center gap-2 rounded-[var(--sf-radius-btn)] px-3 text-[13px] font-medium ring-1 transition-colors disabled:opacity-45',
            on ? 'bg-fg text-bg ring-fg' : 'bg-surface text-fg ring-border hover:ring-fg', focus)}>
          {k === 'shape' && <FrameGlyph shape={value as Shape} className="h-4 w-10 shrink-0" />}
          {k === 'color' && <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full ring-1 ring-black/20 dark:ring-white/30" style={{ background: FAMILY_HEX[value as ColorFamily] }} />}
          <span className="flex flex-col items-start leading-tight">
            <span>{label}</span>
            {k === 'band' && <span className={cn('text-[11px] tabular-nums', on ? 'opacity-80' : 'text-muted')}>{BAND_RANGE[value as WidthBand][kit.lang]}</span>}
          </span>
          <span className={cn('text-[11px] tabular-nums', on ? 'opacity-80' : 'text-muted')}>{count}</span>
        </button>
      </li>
    );
  };
  return (
    <div className={cn('grid gap-4', !stacked && 'lg:grid-cols-2')} data-itar-finder="">
      {facets.map((f) => (
        <fieldset key={f.key} className="min-w-0">
          <legend className={cn(LABEL, 'mb-2')}>{KEY_NAMES[f.key][kit.lang]}</legend>
          <ul className="scrollbar-thin -mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">{f.options.map((o) => chip(f.key, o.value, o.count))}</ul>
        </fieldset>
      ))}
      {any && (
        <p className={cn(!stacked && 'lg:col-span-2')}>
          <button type="button" onClick={() => setSel({})} className={cn('inline-flex min-h-10 items-center gap-1.5 rounded text-[13px] font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300', focus)}>
            <RotateCcw className="size-4" aria-hidden="true" />{kit.tx('إلغاء التصفية', 'Clear filters')}
          </button>
        </p>
      )}
    </div>
  );
}

const inStockFirst = (kit: ThemeKit, list: P[]) => [...list.filter((p) => !kit.soldOut(p)), ...list.filter((p) => kit.soldOut(p))];

function FinderSection({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const pool = section.source ? home.productsFor(section.source) : products;
  const items = useItems(kit, pool);
  const [sel, setSel] = useState<FinderSel>({});
  const st = useItar();
  useEffect(() => { if (st.preset) setSel(st.preset); }, [st.presetAt]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return null;
  const hits = applyFinder(items, sel).map((it) => it.p);
  const shown = inStockFirst(kit, hits).slice(0, 8);
  const Arrow = kit.dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <section id="itar-finder" aria-labelledby={headingId} className={cn(wrap, SEC, 'scroll-mt-28')} data-theme-section="itar-finder">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0">
          <h2 id={headingId} tabIndex={-1} className={cn(H2, 'outline-none')}>{title}</h2>
          {section.body && <p className="mt-2 max-w-xl text-muted" dir="auto">{section.body}</p>}
        </div>
        <a href={kit.href.all()} className={cn('inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300', focus)}>{kit.t.viewAll}<Arrow className="size-4" aria-hidden="true" /></a>
      </div>
      <div className="grid gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-36 lg:self-start">
          <FinderChips kit={kit} items={items} sel={sel} setSel={setSel} stacked />
        </div>
        <div className="min-w-0">
          <p className={cn(LABEL, 'mb-3')} aria-live="polite">{kit.t.resultN(String(hits.length))}</p>
          {shown.length ? (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-4 md:grid-cols-3">
              {shown.map((p, i) => <li key={p.id} className="min-w-0"><LensCard kit={kit} product={p} layout="grid" index={i} /></li>)}
            </ul>
          ) : (
            <div className="rounded-[var(--sf-radius-card)] border border-dashed border-border p-8 text-center">
              <p className="text-fg">{kit.tx('لا يوجد إطار بهذه المواصفات حاليًا.', 'No frame matches all of these right now.')}</p>
              <button type="button" onClick={() => setSel({})} className={cn(BTN, 'mt-4 bg-surface text-fg ring-1 ring-border hover:ring-fg', focus)}>{kit.tx('إلغاء التصفية', 'Clear filters')}</button>
            </div>
          )}
          {hits.length > shown.length && <p className="mt-6"><a href={kit.href.all()} className={cn('inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-semibold text-brand-700 underline underline-offset-4 dark:text-brand-300', focus)}>{kit.tx(`كل النتائج (${hits.length})`, `All ${hits.length} results`)}<Arrow className="size-4" aria-hidden="true" /></a></p>}
        </div>
      </div>
    </section>
  );
}

/** Listing grid: the finder chips above the store's own grid whenever the results hold two or more eyewear items. */
function FinderGrid({ kit, products, listing, Card, context }: ProductGridProps) {
  const items = useItems(kit, products);
  const [sel, setSel] = useState<FinderSel>({});
  const withFinder = context === 'listing' && items.length >= 2 && usefulFacets(finderFacets(items, {})).length > 0;
  const hitIds = new Set(applyFinder(items, sel).map((it) => it.p.id));
  const any = withFinder && Object.values(sel).some(Boolean);
  const shown = any ? products.filter((p) => hitIds.has(p.id)) : products;
  const layout = listing.layout;
  const fit = (n?: number) => (n && context !== 'listing' ? Math.min(n, Math.max(products.length, 1)) : n);
  const c = listing.columns;
  const cols: { base: number; sm?: number; md?: number; lg?: number; xl?: number } = layout === 'list' ? { base: 1, lg: 2 } : { base: c.base, sm: fit(c.sm), md: fit(c.md), lg: fit(c.lg), xl: fit(c.xl) };
  const c0 = cols.base, c1 = cols.sm ?? c0, c2 = cols.md ?? c1, c3 = cols.lg ?? c2, c4 = cols.xl ?? c3;
  return (
    <>
      {withFinder && (
        <details className="mb-6 rounded-[var(--sf-radius-card)] bg-surface ring-1 ring-border open:pb-4" open={any || undefined} data-itar-listing-finder="">
          <summary className={kit.ui.cn('flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-semibold text-fg [&::-webkit-details-marker]:hidden', focus)}>
            <FrameGlyph shape="rectangle" className="h-4 w-10 text-brand-700 dark:text-brand-300" />
            {kit.tx('باحث الإطار', 'Frame finder')}
            <span className="ms-auto text-[12px] font-medium tabular-nums text-muted">{kit.t.resultN(String(shown.length))}</span>
          </summary>
          <div className="px-4 pt-2"><FinderChips kit={kit} items={items} sel={sel} setSel={setSel} /></div>
        </details>
      )}
      {shown.length ? (
        <ul data-sf-grid={layout} style={{ '--c0': c0, '--c1': c1, '--c2': c2, '--c3': c3, '--c4': c4 } as never}>
          {shown.map((p, i) => <li key={p.id} className="min-w-0"><Card kit={kit} product={p} layout={layout} index={i} eager={i < 2 && context === 'home'} /></li>)}
        </ul>
      ) : (
        <p className="rounded-[var(--sf-radius-card)] border border-dashed border-border p-8 text-center text-fg">{kit.tx('لا يوجد إطار بهذه المواصفات هنا.', 'No frame here matches all of these.')}</p>
      )}
    </>
  );
}

/* ───────────── Compare section ───────────── */

function CompareSection({ kit, section, title, headingId, home, products }: SectionProps) {
  const { cn, wrap, Photo, Price } = kit.ui;
  const st = useItar();
  // Eyewear and lenses only: make-up set up for try-on belongs to other themes' shelves.
  const pool = tryables(kit, section.source ? home.productsFor(section.source) : products).filter((p) => frameFacts(p, kit.tryOn.available(p)).type).slice(0, 8);
  if (!pool.length) return null;
  const picked = tryables(kit, st.list);
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="itar-compare">
      <div className="rounded-[var(--sf-radius-card)] bg-fg px-5 py-8 text-bg sm:px-10 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 id={headingId} className="text-[length:var(--sf-h2-sm)] leading-tight sm:text-[length:var(--sf-h2)]">{title}</h2>
            {section.body && <p className="mt-2 max-w-xl opacity-80" dir="auto">{section.body}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={!picked.length} onClick={() => startCompare(kit, picked)} data-itar-compare-start=""
              className={cn(BTN, 'bg-bg text-fg hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50', 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current')}>
              <ScanFace className="size-4" aria-hidden="true" />{kit.tx('ابدأ على وجهك', 'Start on your face')}<span className="tabular-nums">({picked.length}/{MAX_COMPARE})</span>
            </button>
            {picked.length > 0 && <button type="button" onClick={() => itar.clear()} className={cn(BTN, 'px-3 ring-1 ring-current/40 hover:ring-current', 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current')}>{kit.tx('مسح', 'Clear')}</button>}
          </div>
        </div>
        <ul className="scrollbar-thin -mx-5 mt-6 flex gap-3 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 lg:grid-cols-4">
          {pool.map((p) => {
            const on = picked.some((x) => x.id === p.id);
            const f = frameFacts(p, kit.tryOn.available(p));
            return (
              <li key={p.id} className="w-40 shrink-0 sm:w-auto">
                <button type="button" aria-pressed={on} onClick={() => itar.toggle(p)} data-itar-pick={p.id}
                  className={cn('relative flex w-full flex-col gap-2 rounded-[var(--sf-radius-image)] bg-bg p-2 text-start text-fg ring-2 transition-shadow', on ? 'ring-brand-400' : 'ring-transparent hover:ring-bg/40', 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current')}>
                  <Photo p={p} variant="thumb" className="!aspect-[4/3] w-full !rounded" />
                  <span className="line-clamp-2 min-h-[2.6em] px-1 text-[13px] font-medium leading-snug" dir="auto">{kit.l(p.name)}</span>
                  <span className="flex items-center justify-between gap-2 px-1 pb-1">
                    <span className="truncate text-[12px] tabular-nums text-muted">{factLine(f, kit.lang).join(' · ') || (f.type ? TYPE_NAMES[f.type][kit.lang] : '')}</span>
                    <Price v={kit.fromPrice(p)} from={kit.hasRange(p)} className="shrink-0 text-[12px]" />
                  </span>
                  <span className={cn('absolute end-3 top-3 grid size-7 place-items-center rounded-full ring-1', on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-surface/90 text-transparent ring-border')} aria-hidden="true"><Check className="size-4" /></span>
                  <span className="sr-only">{on ? kit.tx('مختار للمقارنة', 'Picked to compare') : kit.tx('اضغط لاختياره', 'Press to pick')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ───────────── Face-shape guide ───────────── */

function GuideRows({ kit, body, highlight, compact }: { kit: ThemeKit; body: string; highlight?: Shape | null; compact?: boolean }) {
  const { cn } = kit.ui;
  const { rows, notes } = parseGuide(body);
  if (!rows.length && !notes.length) return null;
  const toFinder = (e: MouseEvent, shape: Shape) => {
    const el = document.getElementById('itar-finder');
    if (!el) return;
    e.preventDefault();
    itar.preset({ shape });
    el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  return (
    <>
      {rows.length > 0 && (
        <dl className={cn('grid', compact ? 'gap-2' : 'gap-3 sm:grid-cols-2 lg:grid-cols-3')}>
          {rows.map((r, i) => {
            const face = faceIn(r.face);
            const mine = !!highlight && r.frames.some((f) => f.shape === highlight);
            return (
              <div key={`${i}-${r.face}`} className={cn('flex gap-3', compact ? cn('items-center rounded-[var(--sf-radius-image)] p-2', mine ? 'bg-brand-50 ring-1 ring-brand-600/40 dark:bg-brand-900/40' : 'bg-surface-2') : 'rounded-[var(--sf-radius-card)] bg-surface p-4 ring-1 ring-border')} data-itar-guide-row={mine ? 'match' : ''}>
                {face && <FaceGlyph face={face} className={cn('shrink-0 text-muted', compact ? 'h-8 w-6' : 'h-12 w-10')} />}
                <div className="min-w-0">
                  <dt className="text-[14px] font-semibold text-fg" dir="auto">{r.face}</dt>
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">
                    {r.frames.map((f) => {
                      const hi = !!highlight && f.shape === highlight;
                      const inner = <>{f.shape && <FrameGlyph shape={f.shape} className="h-3.5 w-9 shrink-0" />}<span dir="auto">{f.text}</span></>;
                      const cls = cn('inline-flex min-h-8 items-center gap-1.5 rounded px-2 text-[12px] ring-1', hi ? 'bg-fg font-semibold text-bg ring-fg' : 'bg-surface text-fg ring-border');
                      return f.shape && !compact
                        ? <a key={f.text} href={kit.href.search(f.text)} onClick={(e) => toFinder(e, f.shape!)} className={cn(cls, 'min-h-10 hover:ring-fg', focus)}>{inner}</a>
                        : <span key={f.text} className={cls}>{inner}{hi && <span className="sr-only">{kit.tx(' (هذا الإطار)', ' (this frame)')}</span>}</span>;
                    })}
                  </dd>
                </div>
              </div>
            );
          })}
        </dl>
      )}
      {notes.length > 0 && <p className={cn('text-[13px] leading-relaxed text-muted', compact ? 'mt-2' : 'mt-4')} dir="auto">{notes.join(' ')}</p>}
    </>
  );
}

function FacesSection({ kit, section, title, headingId }: SectionProps) {
  const { cn, wrap } = kit.ui;
  const body = section.body?.trim();
  if (!body || !parseGuide(body).rows.length) return null;
  return (
    <section aria-labelledby={headingId} className={cn(wrap, SEC)} data-theme-section="itar-faces">
      <div className="mb-6 border-b border-border pb-4">
        <h2 id={headingId} className={H2}>{title}</h2>
      </div>
      <GuideRows kit={kit} body={body} />
    </section>
  );
}

/* ───────────── Product page ───────────── */

function Measurements({ kit, f }: { kit: ThemeKit; f: FrameFacts }) {
  const cells: [string, number | null][] = [
    [kit.tx('عرض الإطار', 'Frame width'), f.widthMm],
    [kit.tx('عرض العدسة', 'Lens width'), f.lensMm],
    [kit.tx('الجسر', 'Bridge'), f.bridgeMm],
    [kit.tx('طول الذراع', 'Temple length'), f.templeMm],
  ];
  const known = cells.filter(([, v]) => v != null) as [string, number][];
  if (!known.length) return null;
  const band = widthBand(f.widthMm);
  return (
    <section aria-labelledby="itar-mm-h" className="rounded-[var(--sf-radius-card)] bg-surface p-4 ring-1 ring-border sm:p-5" data-itar-measure="">
      <div className="flex items-center justify-between gap-3">
        <h2 id="itar-mm-h" className="text-[15px] font-semibold text-fg">{kit.tx('مقاسات الإطار', 'Frame measurements')}</h2>
        {f.shape && <span className="flex items-center gap-1.5 text-[12px] text-muted"><FrameGlyph shape={f.shape} className="h-4 w-10 text-brand-700 dark:text-brand-300" />{SHAPE_NAMES[f.shape][kit.lang]}</span>}
      </div>
      <dl className={kit.ui.cn('mt-4 grid gap-px overflow-hidden rounded-[var(--sf-radius-image)] bg-border ring-1 ring-border', known.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : known.length === 3 ? 'grid-cols-3' : known.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
        {known.map(([k, v]) => (
          <div key={k} className="bg-surface-2 px-3 py-2.5">
            <dt className="text-[11px] text-muted">{k}</dt>
            <dd className="mt-0.5 font-[family-name:var(--sf-font-heading)] text-lg font-semibold tabular-nums text-fg">{mm(kit, v)}</dd>
          </div>
        ))}
      </dl>
      {f.widthMm != null && band && (
        <div className="mt-4">
          <p className="mb-1 text-[13px] text-fg"><span className="font-semibold">{BAND_NAMES[band][kit.lang]}</span> <span className="text-muted tabular-nums">({BAND_RANGE[band][kit.lang]})</span></p>
          <WidthScale mm={f.widthMm} lang={kit.lang} />
        </div>
      )}
      <p className="mt-3 text-[12px] leading-relaxed text-muted">{kit.tx('قارنها بنظارة تلبسها وتريحك: المقاسات مطبوعة غالبًا على الذراع من الداخل.', 'Compare with a pair you wear comfortably: the sizes are usually printed inside the arm.')}</p>
    </section>
  );
}

/** Lens colours as large chips; each opens the try-on on that colour when try-on is on, else picks it on the page. */
function LensColours({ kit, p }: { kit: ThemeKit; p: P }) {
  const { cn } = kit.ui;
  const sw = swatchesOf(p, kit.lang, kit.colors(p));
  if (!sw.length) return null;
  const can = !!kit.tryOn.available(p);
  const si = Math.max(0, p.options?.findIndex((o) => o.display === 'swatch') ?? 0);
  return (
    <section aria-labelledby="itar-lc-h" className="rounded-[var(--sf-radius-card)] bg-surface p-4 ring-1 ring-border" data-itar-lenses="">
      <h2 id="itar-lc-h" className="text-[15px] font-semibold text-fg">{can ? kit.tx('شوف كل لون على عيونك', 'See each colour on your eyes') : kit.tx('ألوان العدسات', 'Lens colours')}</h2>
      <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
        {sw.map((s) => {
          const inner = (
            <>
              <span aria-hidden="true" className="relative grid size-12 place-items-center rounded-full ring-1 ring-black/15 dark:ring-white/25" style={{ background: `radial-gradient(circle at 50% 50%, #111 0 18%, ${s.hex} 19% 62%, color-mix(in srgb, ${s.hex} 70%, #000) 63% 100%)` }}>
                {can && <ScanFace className="absolute -bottom-1 -end-1 size-5 rounded-full bg-surface p-0.5 text-fg ring-1 ring-border" />}
              </span>
              <span className="line-clamp-1 text-[12px] text-fg" dir="auto">{s.name}</span>
              {s.soldOut && <span className="text-[10px] text-muted">{kit.t.soldOut}</span>}
            </>
          );
          const cls = cn('flex w-full flex-col items-center gap-1.5 rounded-[var(--sf-radius-image)] p-1.5 hover:bg-surface-2', focus);
          return (
            <li key={s.key}>
              {can
                ? <button type="button" onClick={() => kit.tryOn.open(p, s.variantId)} aria-label={kit.tx(`جرّب اللون ${s.name} على عيونك`, `Try ${s.name} on your eyes`)} className={cls} data-itar-lens={s.key}>{inner}</button>
                : <a href={kit.href.product(p.id, p.options?.length ? { [`o${si}`]: s.key } : { color: s.key })} className={cls}>{inner}</a>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function RxNote({ kit, text }: { kit: ThemeKit; text: string }) {
  return (
    <section aria-labelledby="itar-rx-h" className="rounded-[var(--sf-radius-card)] border-s-4 border-brand-600 bg-surface-2 p-4" data-itar-rx="">
      <h2 id="itar-rx-h" className="text-[15px] font-semibold text-fg">{kit.tx('تحتاج وصفة؟', 'Need a prescription?')}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-fg" dir="auto">{text}</p>
    </section>
  );
}

function FrameGuide({ kit, p, shape }: { kit: ThemeKit; p: P; shape: Shape | null }) {
  const body = guideField(p, kit.lang) ?? meta.sections!.faces.defaults.body![kit.lang];
  if (!parseGuide(body).rows.length) return null;
  return (
    <details className="group rounded-[var(--sf-radius-card)] bg-surface ring-1 ring-border" data-itar-guide="">
      <summary className={kit.ui.cn('flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 text-[15px] font-semibold text-fg [&::-webkit-details-marker]:hidden', focus)}>
        <FaceGlyph face="oval" className="h-7 w-6 shrink-0 text-brand-700 dark:text-brand-300" />
        <span className="min-w-0 flex-1">{kit.tx('أي وجه يناسبه هذا الإطار؟', 'Which face suits this frame?')}</span>
        <Plus className="size-4 shrink-0 text-muted motion-safe:transition-transform group-open:rotate-45" aria-hidden="true" />
      </summary>
      <div className="px-4 pb-4">
        <GuideRows kit={kit} body={body} highlight={shape} compact />
      </div>
    </details>
  );
}

function LabProductPage({ kit, product: p, layout, crumbs, gallery, parts, after, sticky }: ProductPageProps) {
  const { cn, wrap } = kit.ui;
  const kind = kit.tryOn.available(p);
  const f = frameFacts(p, kind);
  const vid = pickedVariant(p, useHashQuery());
  const rx = f.type ? rxNote(p, kit.lang, f.type === 'lenses') : null;
  const TryBtn = kit.tryOn.Button;
  const spec = [f.type ? TYPE_NAMES[f.type][kit.lang] : null, ...factLine(f, kit.lang), widthBand(f.widthMm) ? BAND_NAMES[widthBand(f.widthMm)!][kit.lang] : null].filter(Boolean) as string[];
  const info: ReactNode[] = [];
  for (const k of layout.order) {
    info.push(<Fragment key={k}>{parts[k]}</Fragment>);
    if (k === 'header' && spec.length) info.push(
      <ul key="spec" className="flex flex-wrap gap-1.5" aria-label={kit.tx('مواصفات', 'Specs')} data-itar-spec="">
        {spec.map((s, i) => <li key={s} className={cn('inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-[12px] font-medium tabular-nums', i === 0 ? 'bg-fg text-bg' : 'bg-surface-2 text-fg ring-1 ring-border')}>{i === 1 && f.shape && <FrameGlyph shape={f.shape} className="h-3.5 w-9" />}{s}</li>)}
      </ul>,
    );
    if (k === 'options') {
      if (kind) info.push(
        <div key="try" className="flex flex-wrap items-center gap-2 rounded-[var(--sf-radius-card)] bg-brand-50 p-3 ring-1 ring-brand-600/20 dark:bg-brand-900/30" data-itar-tryrow="">
          <TryBtn p={p} variantId={vid} look="solid" className={cn('!h-12 min-w-0 flex-1 !rounded-[var(--sf-radius-btn)] sm:flex-none sm:!px-6', focus)} />
          <CompareToggle kit={kit} p={p} wide />
          <p className="w-full text-[12px] text-fg/80">{kit.tx('تبدأ التجربة على اللون الذي اخترته، وتقدر تغيّره داخلها.', 'Try-on starts on the colour you picked; you can switch it inside.')}</p>
        </div>,
      );
      if (f.type === 'lenses') info.push(<LensColours key="lc" kit={kit} p={p} />);
    }
    if (k === 'buy') {
      if (isFrame(f.type)) info.push(<Measurements key="mm" kit={kit} f={f} />);
      if (rx) info.push(<RxNote key="rx" kit={kit} text={rx} />);
      if (isFrame(f.type)) info.push(<FrameGuide key="guide" kit={kit} p={p} shape={f.shape} />);
    }
  }
  return (
    <div className={cn(wrap, 'py-4 sm:py-8')} data-product-layout="itar">
      {crumbs}
      <div className="grid gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-14">
        <div className={cn(layout.sticky === 'gallery' && 'md:sticky md:top-36 md:self-start', layout.gallery === 'end' && 'md:order-2')}>
          <div className="rounded-[var(--sf-radius-card)] bg-surface p-2 ring-1 ring-border sm:p-4" data-itar-gal={kind ? '' : undefined}>{gallery}</div>
        </div>
        <div className={cn('min-w-0 space-y-5', layout.sticky === 'info' && 'md:sticky md:top-36 md:self-start')}>{info}</div>
      </div>
      {layout.after.map((k) => <Fragment key={k}>{after[k]}</Fragment>)}
      {sticky}
    </div>
  );
}

/* ───────────── Footer ───────────── */

function LabFooter({ kit, parts }: FooterSlotProps) {
  const { cn, wrap } = kit.ui;
  const a = cn('inline-block rounded py-1 text-muted transition-colors hover:text-fg', focus);
  const col = (label: string, body: ReactNode) => <nav aria-label={label}><h2 className={LABEL}>{label}</h2><ul className="mt-3 space-y-1 text-sm">{body}</ul></nav>;
  return (
    <footer className="mt-24 border-t border-border bg-surface" data-theme-footer="itar">
      <div className="itar-ruler" aria-hidden="true" />
      <div className={cn(wrap, 'grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]')}>
        <div className="min-w-0">
          <p className="line-clamp-2 font-[family-name:var(--sf-font-heading)] text-xl font-semibold text-fg">{parts.storeName}</p>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">{parts.about}</p>
          <div className="mt-4">{parts.follow}</div>
          {parts.social.length > 0 && <ul className="mt-3 flex flex-wrap gap-4 text-sm" aria-label={parts.headings.follow}>{parts.social.map((x) => <li key={x.id}><a href={x.href} target="_blank" rel="noopener" className={a}>{x.label}</a></li>)}</ul>}
        </div>
        {col(parts.headings.shop, parts.shop.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
        {col(parts.headings.care, <>{parts.care.map((x) => <li key={x.id}><a href={x.href} {...(x.external ? { target: '_blank', rel: 'noopener' } : {})} className={a}>{x.label}</a></li>)}{parts.careExtras(a)}</>)}
        {col(parts.headings.policies, parts.policies.map((x) => <li key={x.id}><a href={x.href} className={a}>{x.label}</a></li>))}
      </div>
      <p className={cn(wrap, 'pb-8 text-xs text-muted')}>{parts.careHours} · {parts.vatNote}</p>
      {parts.legal}
    </footer>
  );
}

export default defineTheme(meta, {
  Header: LabHeader,
  Footer: LabFooter,
  Hero: ChartHero,
  ProductCard: LensCard,
  ProductGrid: FinderGrid,
  ProductPage: LabProductPage,
  sections: { finder: FinderSection, compare: CompareSection, faces: FacesSection, categories: CategoryTiles },
  css: (S) => [
    // A measuring ruler under the header and above the footer: minor ticks every 6px, major every 60px.
    `${S} .itar-ruler{height:7px;background-image:linear-gradient(to right,var(--muted) 0 1px,transparent 1px),linear-gradient(to right,var(--border) 0 1px,transparent 1px);background-size:60px 7px,6px 4px;background-repeat:repeat-x;opacity:.9}`,
    // The hero «lens»: a degree ring around the photo and a crosshair over it.
    `${S} .itar-dial::before{content:'';position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(from 0deg,var(--muted) 0 .45deg,transparent .45deg 6deg);-webkit-mask:radial-gradient(circle,transparent 0 calc(50% - 12px),#000 calc(50% - 11px));mask:radial-gradient(circle,transparent 0 calc(50% - 12px),#000 calc(50% - 11px));opacity:.55}`,
    `${S} .itar-dial>a{position:absolute;inset:20px}`,
    `@media (min-width:640px){${S} .itar-dial>a{inset:28px}}`,
    `${S} .itar-cross{background:linear-gradient(var(--fg),var(--fg)) 50% 0/1px 14px no-repeat,linear-gradient(var(--fg),var(--fg)) 50% 100%/1px 14px no-repeat,linear-gradient(var(--fg),var(--fg)) 0 50%/14px 1px no-repeat,linear-gradient(var(--fg),var(--fg)) 100% 50%/14px 1px no-repeat;opacity:.55}`,
    `${S} .itar-nav{background:linear-gradient(currentColor,currentColor) no-repeat 50% 100%/0 2px}`,
    `${S} .itar-nav[aria-current=page],${S} .itar-nav:hover{background-size:100% 2px}`,
    `@media (prefers-reduced-motion:no-preference){${S} .itar-nav{transition:background-size .25s ease,color .2s}}`,
    // Our cards show a labelled «جرّب» button instead of the icon, and only when the merchant shows try-on on cards.
    `${S} [data-itar-apps] [data-tryon-open]{display:none!important}`,
    `${S} [data-card=itar]:not(:has([data-itar-apps] [data-tryon-open])) [data-itar-trybtn]{display:none}`,
    `${S} [data-product-layout=itar] h1{line-height:1.3}`,
    // The try-on button sits beside the colour choice (our try row), so the gallery's copy is hidden.
    `${S} [data-itar-gal] [data-tryon-open]{display:none}`,
  ].join(''),
});
