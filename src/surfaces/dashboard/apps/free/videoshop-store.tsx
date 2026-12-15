// Shoppable videos & stories in the online store (free app «videoshop», only when installed and on): a strip of story
// circles on the home page (and category pages when chosen), «Watch it» on the product page of each tagged product,
// and the full-screen vertical player. In the player the shopper swipes, taps or uses the arrow keys to move between
// clips, Esc or the phone's back closes it, and each tagged product shows its live price and stock with a working
// «Add to bag» (options chosen in place). Plays, watched-to-the-end and adds are counted from this tab only.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, ExternalLink, Pause, Play, ShoppingBag, Volume2, VolumeX, X } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { cn, useTx } from '../../../../ds/ui';
import { settingsStore } from '../../../merchant/stores';
import { shopperView } from '../../storefront/model';
import { addToCart, colorInfo, findByOpts, findVariant, missingOptions, missingOpts, pickedOpts, stockLevel, valueSoldOut, type ColorId } from '../../../storefront/domain';
import { cartStore } from '../../../storefront/state';
import { useCart, useCatalog } from '../../../storefront/data';
import { ProductPhoto, Swatch, WRAP, sizeLabel, to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { countShown, settingsOf } from './store-runtime';
import { useHolidayPause } from './hours-store';
import { EMPTY_LOG, VIDEO_DEFAULTS, clock, completed, keyAction, logEvent, progressPct, socialLink, step, swipeAction, tapAction, videosFor, type Placement, type ShopVideo, type VideoEvent, type VideoLog, type VideoSettings } from './videoshop-model';
import { useClips } from './videoshop-media';
import { overlayRoot, useBackClose } from './back-close';

export const videoLog = createStore.key('dashboard.freeApps.videoshopLog')<VideoLog>(() => EMPTY_LOG);
const record = (e: VideoEvent, id: string) => videoLog.set((l) => logEvent(l, e, id));

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The videos a placement shows now (installed, on, file available, products still sold). */
export function useStoreVideos(where: Placement, productId?: string): { list: ShopVideo[]; s: VideoSettings } | null {
  const apps = freeAppsStore.use();
  const clips = useClips();
  const catalog = useCatalog();
  if (!isOn(apps, 'videoshop')) return null;
  const s = settingsOf(apps, 'videoshop', VIDEO_DEFAULTS);
  const sells = new Set(catalog.map((p) => p.id));
  const list = videosFor(s, where, { productId, sells: (id) => sells.has(id), hasFile: (id) => !!clips.urls[id] });
  return { list, s };
}

function Cover({ v, className, children }: { v: ShopVideo; className?: string; children?: ReactNode }) {
  return (
    <span className={cn('relative block overflow-hidden bg-neutral-800', className)}>
      {v.cover ? <img src={v.cover} alt="" className="absolute inset-0 size-full object-cover" /> : <Play className="absolute inset-0 m-auto size-6 text-white/70" aria-hidden="true" />}
      {children}
    </span>
  );
}

/** The caption under a story: the merchant's title, else the first tagged product's name. */
function useCaption() {
  const { l } = useS();
  const catalog = useCatalog();
  const tx = useTx();
  return (v: ShopVideo) => v.title.trim() || (catalog.find((p) => p.id === v.products[0]) ? l(catalog.find((p) => p.id === v.products[0])!.name) : tx('فيديو', 'Video'));
}

/** Stories strip: the home page (top) or a category page. */
export function StoreStories({ where, className }: { where: Extract<Placement, 'home' | 'listing'>; className?: string }) {
  const tx = useTx();
  const vs = useStoreVideos(where);
  const caption = useCaption();
  const [open, setOpen] = useState<number | null>(null);
  const list = vs?.list ?? [];
  useEffect(() => { if (list.length) countShown('videoshop', `vs:${where}:${location.hash.split('?')[0]}`); }, [list.length, where]);
  if (!vs || !list.length) return null;
  return (
    <section aria-label={tx('فيديوهات المتجر', 'Store videos')} className={cn(where === 'home' && WRAP, where === 'home' ? 'pt-4 sm:pt-6' : 'mt-5', className)} data-free-app="videoshop">
      <ul className="scrollbar-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-2 pt-1 sm:gap-4">
        {list.map((v, i) => (
          <li key={v.id} className="shrink-0">
            <button type="button" onClick={() => setOpen(i)} className="group flex w-[76px] flex-col items-center gap-1.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand-500 sm:w-[84px]"
              aria-label={tx(`شاهد: ${caption(v)} (${clock(v.file.duration)})`, `Watch: ${caption(v)} (${clock(v.file.duration)})`)}>
              <span className="rounded-full bg-gradient-to-tr from-brand-600 via-fuchsia-500 to-amber-400 p-[2.5px]">
                <span className="block rounded-full bg-bg p-[2px]"><Cover v={v} className="size-[64px] rounded-full sm:size-[72px]" /></span>
              </span>
              <span className="line-clamp-2 w-full text-center text-[12px] leading-tight text-fg">{caption(v)}</span>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <StoryPlayer list={list} start={open} s={vs.s} onClose={() => setOpen(null)} />}
    </section>
  );
}

/** «Watch it» on a product page: the clips tagged with this product. */
export function StoreProductVideos({ productId, className }: { productId: string; className?: string }) {
  const tx = useTx();
  const vs = useStoreVideos('product', productId);
  const caption = useCaption();
  const [open, setOpen] = useState<number | null>(null);
  const list = vs?.list ?? [];
  useEffect(() => { if (list.length) countShown('videoshop', `vs:p:${productId}`); }, [list.length, productId]);
  if (!vs || !list.length) return null;
  return (
    <section aria-labelledby="sf-vs-h" className={cn('mt-4', className)} data-free-app="videoshop">
      <h2 id="sf-vs-h" className="mb-2 text-sm font-semibold">{tx('شاهد المنتج', 'Watch it')}</h2>
      <ul className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">
        {list.map((v, i) => (
          <li key={v.id} className="shrink-0">
            <button type="button" onClick={() => setOpen(i)} className="block w-24 overflow-hidden rounded-xl text-start outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-brand-500"
              aria-label={tx(`شغّل فيديو: ${caption(v)} (${clock(v.file.duration)})`, `Play video: ${caption(v)} (${clock(v.file.duration)})`)}>
              <Cover v={v} className="aspect-[9/16] w-full">
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-[11px] font-medium text-white"><Play className="size-3 fill-current" aria-hidden="true" /><bdi dir="ltr">{clock(v.file.duration)}</bdi></span>
              </Cover>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <StoryPlayer list={list} start={open} s={vs.s} onClose={() => setOpen(null)} />}
    </section>
  );
}

/* ───────────── The player ───────────── */

export function StoryPlayer({ list, start, s, onClose, preview }: { list: ShopVideo[]; start: number; s: Pick<VideoSettings, 'autoNext' | 'muted'>; onClose: () => void; preview?: boolean }) {
  const tx = useTx();
  const { lang } = useS();
  const rtl = lang === 'ar';
  const clips = useClips();
  const caption = useCaption();
  const [i, setI] = useState(Math.min(start, list.length - 1));
  const [muted, setMuted] = useState(s.muted);
  const [paused, setPaused] = useState(reducedMotion());
  const [pct, setPct] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const counted = useRef(new Set<string>());
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const v = list[i];
  useBackClose(onClose);

  // Lock the page behind, focus the player, give focus back on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      opener?.focus?.();
    };
  }, []);

  const close = () => onClose();
  const go = (dir: 1 | -1) => {
    const j = step(i, list.length, dir);
    if (j === null) return close();
    setI(j); setPct(0);
  };
  const toggle = () => {
    const el = video.current;
    if (!el) return;
    if (el.paused) { el.play().then(() => setBlocked(false)).catch(() => setBlocked(true)); setPaused(false); } else { el.pause(); setPaused(true); }
  };

  // Each clip starts from the beginning; autoplay unless the shopper asked for reduced motion or paused.
  useEffect(() => {
    const el = video.current;
    if (!el) return;
    el.currentTime = 0;
    setPct(0);
    if (!paused) el.play().then(() => setBlocked(false)).catch(() => { setBlocked(true); setPaused(true); });
  }, [i]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTime = () => {
    const el = video.current;
    if (!el || !v) return;
    const d = Number.isFinite(el.duration) ? el.duration : v.file.duration;
    setPct(progressPct(el.currentTime, d));
    const k = `${i}:${v.id}`;
    if (!preview && completed(el.currentTime, d) && !counted.current.has(`c${k}`)) { counted.current.add(`c${k}`); record('completes', v.id); }
  };
  const onPlaying = () => {
    if (!v || preview) return;
    const k = `p${i}:${v.id}`;
    if (!counted.current.has(k)) { counted.current.add(k); record('plays', v.id); }
  };
  const onEnded = () => {
    onTime();
    if (s.autoNext && i < list.length - 1) go(1);
    else setPaused(true);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if ((e.target as HTMLElement).closest('input[type="text"],input[type="search"],select,textarea')) return;
    if (e.key === 'Tab') {
      const f = [...(box.current?.querySelectorAll<HTMLElement>('button,a[href],input,select,[tabindex="0"]') ?? [])].filter((x) => !x.hasAttribute('disabled'));
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement).closest('button,a')) return;
    const a = keyAction(e.key, rtl);
    if (!a) return;
    e.preventDefault();
    if (a === 'close') close(); else if (a === 'next') go(1); else if (a === 'prev') go(-1); else if (a === 'toggle') toggle(); else if (a === 'mute') setMuted((m) => !m);
  };

  // Keys work wherever focus is while the player is open (focus can fall to the page when a button is replaced).
  const keyRef = useRef(onKey); keyRef.current = onKey;
  useEffect(() => { const h = (e: KeyboardEvent) => keyRef.current(e); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);

  if (!v) return null;
  const src = clips.urls[v.id];
  const social = socialLink(v.link);
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;
  const ctrl = 'grid size-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur hover:bg-black/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';

  return createPortal(
    <div ref={box} role="dialog" aria-modal="true" aria-label={tx(`فيديو ${i + 1} من ${list.length}: ${caption(v)}`, `Video ${i + 1} of ${list.length}: ${caption(v)}`)} tabIndex={-1}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/95 outline-none" data-free-app="videoshop" dir={rtl ? 'rtl' : 'ltr'}>
      {i > 0 && <button type="button" onClick={() => go(-1)} className={cn(ctrl, 'absolute start-4 top-1/2 hidden -translate-y-1/2 md:grid')} aria-label={tx('الفيديو السابق', 'Previous video')}><Prev className="size-6" aria-hidden="true" /></button>}
      {i < list.length - 1 && <button type="button" onClick={() => go(1)} className={cn(ctrl, 'absolute end-4 top-1/2 hidden -translate-y-1/2 md:grid')} aria-label={tx('الفيديو التالي', 'Next video')}><Next className="size-6" aria-hidden="true" /></button>}

      <div className="relative flex h-full max-h-[100dvh] w-full max-w-[440px] flex-col overflow-hidden bg-black md:my-4 md:h-[calc(100dvh-2rem)] md:rounded-2xl">
        {/* Progress, one segment per clip */}
        <div className="absolute inset-x-0 top-0 z-20 space-y-2 bg-gradient-to-b from-black/60 to-transparent px-3 pb-6 pt-3">
          <div className="flex gap-1" aria-hidden="true">
            {list.map((x, k) => <span key={x.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30"><span className="block h-full bg-white" style={{ width: `${k < i ? 100 : k > i ? 0 : pct}%` }} /></span>)}
          </div>
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{caption(v)} <span className="font-normal text-white/70">· {i + 1}/{list.length}</span></p>
            <button type="button" className={ctrl} onClick={() => setMuted((m) => !m)} aria-pressed={!muted} aria-label={muted ? tx('تشغيل الصوت', 'Unmute') : tx('كتم الصوت', 'Mute')}>{muted ? <VolumeX className="size-5" aria-hidden="true" /> : <Volume2 className="size-5" aria-hidden="true" />}</button>
            <button type="button" className={ctrl} onClick={toggle} aria-label={paused ? tx('تشغيل', 'Play') : tx('إيقاف مؤقت', 'Pause')}>{paused ? <Play className="size-5" aria-hidden="true" /> : <Pause className="size-5" aria-hidden="true" />}</button>
            <button type="button" className={ctrl} onClick={close} aria-label={tx('إغلاق', 'Close')} data-close><X className="size-5" aria-hidden="true" /></button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 touch-pan-y select-none"
          onTouchStart={(e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY, t: Date.now() }; }}
          onTouchEnd={(e) => {
            const s0 = touch.current; touch.current = null;
            if (!s0) return;
            const t = e.changedTouches[0];
            const a = swipeAction(t.clientX - s0.x, t.clientY - s0.y, rtl);
            if (a) { if (e.cancelable) e.preventDefault(); if (a === 'close') close(); else go(a === 'next' ? 1 : -1); }
          }}
          onClick={(e) => {
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            const a = tapAction(e.clientX - r.left, r.width, rtl);
            if (a === 'toggle') toggle(); else go(a === 'next' ? 1 : -1);
          }}>
          {src ? (
            <video key={v.id} ref={video} src={src} poster={v.cover || undefined} muted={muted} playsInline preload="auto" className="absolute inset-0 size-full object-contain"
              onTimeUpdate={onTime} onPlaying={onPlaying} onEnded={onEnded} onPlay={() => setPaused(false)} onPause={() => setPaused(true)} aria-label={caption(v)} />
          ) : <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/80">{tx('هذا الفيديو غير متاح الآن.', 'This video isn’t available right now.')}</p>}
          {paused && src && (
            <span className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="grid size-16 place-items-center rounded-full bg-black/45 text-white"><Play className="size-8 fill-current" aria-hidden="true" /></span>
              {blocked && <span className="sr-only">{tx('اضغط للتشغيل', 'Tap to play')}</span>}
            </span>
          )}
        </div>

        <div className="z-20 space-y-2 bg-gradient-to-t from-black via-black/90 to-black/0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {v.products.length > 0 && <ul className="scrollbar-thin flex gap-2 overflow-x-auto pb-1" aria-label={tx('المنتجات في الفيديو', 'Products in this video')}>
            {v.products.map((pid) => <VideoProductCard key={`${v.id}-${pid}`} pid={pid} videoId={v.id} preview={preview} onBusy={() => { video.current?.pause(); }} single={v.products.length === 1} />)}
          </ul>}
          {social && (
            <a href={social.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[12px] font-medium text-white no-underline hover:bg-white/20">
              <ExternalLink className="size-3.5" aria-hidden="true" />{social.kind === 'tiktok' ? tx('شاهده على تيك توك', 'View on TikTok') : tx('شاهده على إنستغرام', 'View on Instagram')}
              <span className="text-white/60">· {tx('رابط خارجي', 'external link')}</span>
            </a>
          )}
        </div>
      </div>
    </div>,
    overlayRoot(),
  );
}

/** One tagged product: live price and stock, and «Add to bag» (options picked in place when it has any). */
function VideoProductCard({ pid, videoId, preview, onBusy, single }: { pid: string; videoId: string; preview?: boolean; onBusy: () => void; single: boolean }) {
  const tx = useTx();
  const { l, m, t, lang } = useS();
  const catalog = useCatalog();
  const cart = useCart();
  const holiday = useHolidayPause();
  const canOrder = shopperView(settingsStore.use().status) === 'open' && !holiday;
  const p = catalog.find((x) => x.id === pid);
  const [color, setColor] = useState<ColorId | undefined>(undefined);
  const [size, setSize] = useState<string | undefined>(undefined);
  const [pick, setPick] = useState<Record<number, string>>({});
  const [choosing, setChoosing] = useState(false);
  const [added, setAdded] = useState(false);
  const [err, setErr] = useState('');
  const opts = useMemo(() => p ? { c: p.colors.length === 1 ? p.colors[0] : color, z: p.sizes.length === 1 ? p.sizes[0] : size } : { c: undefined, z: undefined }, [p, color, size]);
  if (!p) return null;
  // Free options (الوزن، الطحن…): the shopper picks each option here, never a default variant.
  const free = !!p.options?.length;
  const sel = free ? pickedOpts(p, (i) => pick[i]) : [];
  const variant = free ? findByOpts(p, sel) : findVariant(p, opts.c, opts.z);
  const inBag = variant ? cart.lines.find((x) => x.vid === variant.id)?.qty ?? 0 : 0;
  const room = variant ? Math.max(0, variant.stock - inBag) : 0;
  const allOut = p.variants.every((x) => x.stock <= 0);
  const price = variant?.price ?? Math.min(...p.variants.map((x) => x.price));
  const level = variant ? stockLevel(variant) : allOut ? 'out' : null;
  const needs = free ? (p.options ?? []).some((o) => o.values.length > 1) : p.colors.length > 1 || p.sizes.length > 1;

  const add = () => {
    setErr('');
    if (free) {
      const missing = missingOpts(p, sel);
      if (missing.length) { setChoosing(true); onBusy(); setErr(tx(`اختر ${p.options![missing[0]].name.ar}`, `Choose ${p.options![missing[0]].name.en.toLowerCase()}`)); return; }
      if (!variant) { setErr(tx('هذا الاختيار غير متوفر، جرّب قيمة أخرى.', 'That combination isn’t sold; try another value.')); return; }
    }
    const miss = free ? [] : missingOptions(p, opts.c, opts.z);
    if (miss.length) { setChoosing(true); onBusy(); setErr(miss[0] === 'color' ? t.chooseColor : t.chooseSize); return; }
    if (!variant) return;
    if (variant.stock <= 0) { setErr(t.soldOut); return; }
    if (room <= 0) { setErr(t.maxed); return; }
    if (preview) { setAdded(true); return; }
    cartStore.set((c) => addToCart(c, variant.id, 1, variant.stock));
    record('adds', videoId);
    setAdded(true);
  };

  return (
    <li className={cn('shrink-0 rounded-xl bg-white p-2 text-neutral-900', single ? 'w-full' : 'w-[260px]')}>
      <div className="flex items-center gap-2">
        <a href={to(`/p/${p.id}`)} className="w-12 shrink-0" tabIndex={-1} aria-hidden="true"><ProductPhoto p={p} color={opts.c} variant="thumb" className="rounded-lg" /></a>
        <div className="min-w-0 flex-1">
          <a href={to(`/p/${p.id}`)} className="line-clamp-1 text-[13px] font-semibold text-neutral-900 no-underline hover:underline">{l(p.name)}</a>
          <p className="flex flex-wrap items-center gap-x-2 text-[12px]">
            <span className="font-semibold">{m(price)}</span>
            {level && <span className={cn(level === 'out' ? 'text-red-700' : level === 'low' ? 'text-amber-700' : 'text-emerald-700')}>{level === 'out' ? t.soldOut : t.stock[level]}</span>}
          </p>
        </div>
        {added ? (
          <a href={to('/cart')} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[12px] font-semibold text-white no-underline"><Check className="size-4" aria-hidden="true" />{tx('في الحقيبة', 'In bag')}</a>
        ) : (
          <button type="button" onClick={add} disabled={!canOrder || allOut}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-neutral-900 px-2.5 text-[12px] font-semibold text-white disabled:opacity-40"
            aria-label={tx(`أضف ${l(p.name)} للحقيبة`, `Add ${l(p.name)} to bag`)}>
            <ShoppingBag className="size-4" aria-hidden="true" />{needs && !choosing ? tx('اختر وأضف', 'Choose') : tx('أضف', 'Add')}
          </button>
        )}
      </div>
      {choosing && !added && (
        <div className="mt-2 space-y-2 border-t border-neutral-200 pt-2">
          {free && (p.options ?? []).map((o, oi) => o.values.length > 1 && (
            <fieldset key={o.id}><legend className="mb-1 text-[11px] font-medium text-neutral-600">{l(o.name)}</legend>
              <div className="flex flex-wrap gap-1.5">{o.values.map((x) => {
                const out = valueSoldOut(p, sel, oi, x.v);
                return (
                  <label key={x.v} className={cn('inline-flex h-8 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-neutral-300 px-2 text-[12px] font-medium has-[:checked]:border-neutral-900 has-[:checked]:bg-neutral-900 has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500', out && 'text-neutral-400 line-through')}>
                    <input type="radio" name={`vs-o${oi}-${videoId}-${p.id}`} className="sr-only" checked={sel[oi] === x.v} onChange={() => { setPick((s) => ({ ...s, [oi]: x.v })); setErr(''); }} />
                    {x.hex && <span aria-hidden="true" className="size-3.5 rounded-full ring-1 ring-neutral-300" style={{ background: x.hex }} />}
                    <bdi>{l(x.label)}</bdi>{out && <span className="sr-only"> – {t.soldOut}</span>}
                  </label>
                );
              })}</div>
            </fieldset>
          ))}
          {p.colors.length > 1 && (
            <fieldset><legend className="sr-only">{t.color}</legend>
              <div className="flex flex-wrap gap-1.5">{p.colors.map((c) => {
                const out = p.variants.filter((x) => x.color === c).every((x) => x.stock <= 0);
                return (
                  <label key={c} title={l(colorInfo(c).name)} className={cn('grid size-8 cursor-pointer place-items-center rounded-full ring-1 ring-neutral-300 has-[:checked]:ring-2 has-[:checked]:ring-neutral-900 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500', out && 'opacity-40')}>
                    <input type="radio" name={`vs-c-${videoId}-${p.id}`} className="sr-only" checked={opts.c === c} onChange={() => { setColor(c); setErr(''); }} />
                    <Swatch c={c} size={22} /><span className="sr-only">{l(colorInfo(c).name)}{out ? ` – ${t.soldOut}` : ''}</span>
                  </label>
                );
              })}</div>
            </fieldset>
          )}
          {p.sizes.length > 1 && (
            <fieldset><legend className="sr-only">{t.size}</legend>
              <div className="flex flex-wrap gap-1.5">{p.sizes.map((z) => {
                const out = p.variants.filter((x) => x.size === z && (!opts.c || x.color === opts.c)).every((x) => x.stock <= 0);
                return (
                  <label key={z} className={cn('inline-flex h-8 min-w-10 cursor-pointer items-center justify-center rounded-lg border border-neutral-300 px-2 text-[12px] font-medium has-[:checked]:border-neutral-900 has-[:checked]:bg-neutral-900 has-[:checked]:text-white has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-500', out && 'text-neutral-400 line-through')}>
                    <input type="radio" name={`vs-s-${videoId}-${p.id}`} className="sr-only" checked={opts.z === z} onChange={() => { setSize(z); setErr(''); }} />
                    <bdi>{sizeLabel(z, lang)}</bdi>{out && <span className="sr-only"> – {t.soldOut}</span>}
                  </label>
                );
              })}</div>
            </fieldset>
          )}
        </div>
      )}
      {err && <p role="alert" className="mt-1 text-[12px] font-medium text-red-700">{err}</p>}
      {!canOrder && <p className="mt-1 text-[11px] text-neutral-500">{t.browseOnly}</p>}
    </li>
  );
}

