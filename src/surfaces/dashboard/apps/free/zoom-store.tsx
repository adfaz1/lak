// Product image zoom in the online store (free app «zoom», only when installed and on). `StoreZoom` wraps the product
// page's gallery without changing it: it finds the main photo inside (whatever drew it — the store photo, «Images by
// colour» or a thumbnail the shopper picked; never the 360° viewer or the thumbnails) and adds, on a computer, a lens
// or side panel while hovering, and everywhere a «zoom» button and click/tap that opens the full-screen viewer with
// pinch, double-tap, drag, wheel and keyboard zoom. Lens and viewer uses are counted from this tab only.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minus, Plus, RotateCcw, X, ZoomIn } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { cn, useTx } from '../../../../ds/ui';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { overlayRoot, useBackClose } from './back-close';
import { RESET, ZOOM_DEFAULTS, clampView, doubleTapScale, fitRect, keyView, lensView, pinchScale, sideView, zoomAt, type Size, type View, type ZoomSettings } from './zoom-model';

export const zoomLog = createStore.key('dashboard.freeApps.zoomLog')<{ lens: number; viewer: number }>(() => ({ lens: 0, viewer: 0 }));

export function useZoomSettings(): ZoomSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'zoom') ? settingsOf(apps, 'zoom', ZOOM_DEFAULTS) : null;
}

/** The main photo inside the gallery: the first image that is not a thumbnail and not a 360° frame. */
function heroOf(root: HTMLElement | null): HTMLImageElement | null {
  if (!root) return null;
  for (const img of root.querySelectorAll('img')) {
    if (img.closest('[role="group"],[role="slider"],[data-zoom-skip]')) continue;
    if (!img.getAttribute('src')) continue;
    return img;
  }
  return null;
}

const hoverable = () => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

/** Wraps the product gallery. Without the app it renders the gallery exactly as before. */
export function StoreZoom({ children, name }: { children: ReactNode; name: string }) {
  const s = useZoomSettings();
  if (!s) return <>{children}</>;
  return <ZoomArea s={s} name={name} track>{children}</ZoomArea>;
}

/** The zoom behaviour around any content holding one main photo; also the dashboard preview. */
export function ZoomArea({ s, name, children, track, className }: { s: ZoomSettings; name: string; children: ReactNode; track?: boolean; className?: string }) {
  const tx = useTx();
  const root = useRef<HTMLDivElement>(null);
  const [hero, setHero] = useState<{ src: string; alt: string; top: number; h: number; left: number; w: number } | null>(null);
  const [hover, setHover] = useState<null | { lens: ReturnType<typeof lensView> | null; side: (ReturnType<typeof sideView> & { panel: { x: number; y: number; w: number; h: number } }) | null }>(null);
  const [open, setOpen] = useState(false);
  const usedLens = useRef(false);
  const btn = useRef<HTMLButtonElement>(null);

  // Track the main photo (it changes with colour, thumbnails and the 360° tile) and where it sits in the wrapper.
  const measure = useCallback(() => {
    const r = root.current;
    const img = heroOf(r);
    if (!r || !img) { setHero(null); return; }
    const box = (img.parentElement ?? img).getBoundingClientRect(), rr = r.getBoundingClientRect();
    const next = { src: img.currentSrc || img.src, alt: img.alt, top: box.top - rr.top, left: box.left - rr.left, w: box.width, h: box.height };
    setHero((h) => (h && h.src === next.src && h.top === next.top && h.left === next.left && h.w === next.w && h.h === next.h ? h : next));
  }, []);
  useLayoutEffect(() => {
    measure();
    const r = root.current;
    if (!r) return;
    const mo = new MutationObserver(measure);
    mo.observe(r, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'aria-pressed'] });
    const ro = new ResizeObserver(measure);
    ro.observe(r);
    r.addEventListener('load', measure, true);
    return () => { mo.disconnect(); ro.disconnect(); r.removeEventListener('load', measure, true); };
  }, [measure]);

  const inHero = (x: number, y: number) => !!hero && x >= hero.left && x <= hero.left + hero.w && y >= hero.top && y <= hero.top + hero.h;

  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !hoverable()) return;
    const img = heroOf(root.current);
    const rr = root.current!.getBoundingClientRect();
    const x = e.clientX - rr.left, y = e.clientY - rr.top;
    if (!img || !hero || !inHero(x, y) || (e.target as HTMLElement).closest('button:not([data-zoom-btn]),a,[role="group"]')) { if (hover) setHover(null); return; }
    const nat = { w: img.naturalWidth, h: img.naturalHeight };
    if (!nat.w) return;
    const box = { w: hero.w, h: hero.h };
    const pt = { x: x - hero.left, y: y - hero.top };
    if (track && !usedLens.current) { usedLens.current = true; zoomLog.set((l) => ({ ...l, lens: l.lens + 1 })); }
    if (s.mode === 'lens') { setHover({ lens: lensView(box, nat, pt, s.level, s.lens), side: null }); return; }
    // Side panel: the same size as the photo, beside it on the reading-end side, inside the window.
    const hb = { left: rr.left + hero.left, top: rr.top + hero.top };
    const rtl = getComputedStyle(root.current!).direction === 'rtl';
    const gap = 16;
    const pw = Math.min(hero.w, rtl ? hb.left - gap - 8 : window.innerWidth - (hb.left + hero.w) - gap - 8);
    if (pw < 200) { setHover({ lens: lensView(box, nat, pt, s.level, Math.min(s.lens, 200)), side: null }); return; }
    const ph = Math.min(hero.h, window.innerHeight - 16);
    const panel = { x: rtl ? hb.left - gap - pw : hb.left + hero.w + gap, y: Math.max(8, Math.min(hb.top, window.innerHeight - ph - 8)), w: pw, h: ph };
    setHover({ lens: null, side: { ...sideView(box, nat, pt, s.level, { w: pw, h: ph }), panel } });
  };

  const openViewer = () => { if (!hero) return; setHover(null); setOpen(true); if (track) zoomLog.set((l) => ({ ...l, viewer: l.viewer + 1 })); };
  const onClick = (e: React.MouseEvent) => {
    if (!s.viewer || !hero) return;
    if ((e.target as HTMLElement).closest('button,a,[role="group"],[role="slider"],input,label')) return;
    const rr = root.current!.getBoundingClientRect();
    if (inHero(e.clientX - rr.left, e.clientY - rr.top)) openViewer();
  };

  const touchHint = !hoverable();
  return (
    <div ref={root} className={cn('relative', className)} onPointerMove={onMove} onPointerLeave={() => setHover(null)} onClick={onClick} data-free-app-zoom="on">
      {children}
      {hero && (
        <>
          {hover?.lens && (
            <span aria-hidden="true" className="pointer-events-none absolute z-10 rounded-full border-2 border-white shadow-[0_6px_24px_rgba(0,0,0,.35)] ring-1 ring-black/20"
              style={{ left: hero.left + hover.lens.left, top: hero.top + hover.lens.top, width: hover.lens.size, height: hover.lens.size, backgroundImage: `url("${hero.src}")`, backgroundRepeat: 'no-repeat', backgroundSize: `${hover.lens.bgW}px ${hover.lens.bgH}px`, backgroundPosition: `${hover.lens.bgX}px ${hover.lens.bgY}px` }} data-zoom-lens />
          )}
          {hover?.side && (
            <>
              <span aria-hidden="true" className="pointer-events-none absolute z-10 border border-white/90 bg-white/25 shadow-[0_0_0_1px_rgba(0,0,0,.2)]" style={{ left: hero.left + hover.side.frame.x, top: hero.top + hover.side.frame.y, width: hover.side.frame.w, height: hover.side.frame.h }} />
              {createPortal(<span aria-hidden="true" data-zoom-side className="pointer-events-none fixed z-40 overflow-hidden rounded-2xl border border-border bg-surface shadow-pop"
                style={{ left: hover.side.panel.x, top: hover.side.panel.y, width: hover.side.panel.w, height: hover.side.panel.h, backgroundImage: `url("${hero.src}")`, backgroundRepeat: 'no-repeat', backgroundSize: `${hover.side.bgW}px ${hover.side.bgH}px`, backgroundPosition: `${hover.side.bgX}px ${hover.side.bgY}px` }} />, overlayRoot())}
            </>
          )}
          {s.viewer && (
            <button ref={btn} type="button" data-zoom-btn onClick={(e) => { e.stopPropagation(); openViewer(); }}
              className="absolute z-10 grid size-10 place-items-center rounded-full bg-surface/90 text-fg shadow-sm ring-1 ring-border backdrop-blur hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
              style={{ top: hero.top + 12, insetInlineEnd: 12 }} aria-label={tx(`كبّر صورة ${name}`, `Zoom into the photo of ${name}`)} title={tx('تكبير', 'Zoom')}>
              <ZoomIn className="size-5" aria-hidden="true" />
            </button>
          )}
          {s.hint && !hover && (
            <span aria-hidden="true" className="pointer-events-none absolute z-10 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur" style={{ top: hero.top + hero.h - 36, insetInlineEnd: 12 }}>
              {touchHint ? (s.viewer ? tx('اضغط للتكبير', 'Tap to zoom') : '') : tx('مرّر للتكبير', 'Hover to zoom')}
            </span>
          )}
        </>
      )}
      {open && hero && <ZoomViewer src={hero.src} alt={hero.alt || name} max={s.level} onClose={() => { setOpen(false); window.setTimeout(() => btn.current?.focus(), 0); }} />}
    </div>
  );
}

/** Full-screen photo: pinch / double-tap / wheel / buttons / keys to zoom, drag or arrows to move, Esc to close. */
export function ZoomViewer({ src, alt, max, onClose }: { src: string; alt: string; max: number; onClose: () => void }) {
  const tx = useTx();
  const stage = useRef<HTMLDivElement>(null);
  const [v, setV] = useState<View>(RESET);
  const [nat, setNat] = useState<Size>({ w: 0, h: 0 });
  const [vp, setVp] = useState<Size>({ w: typeof window === 'undefined' ? 0 : window.innerWidth, h: typeof window === 'undefined' ? 0 : window.innerHeight });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number; view: View; mid: { x: number; y: number } } | null>(null);
  const drag = useRef<{ x: number; y: number; view: View } | null>(null);
  const lastTap = useRef(0);
  const lastType = useRef('mouse');
  useBackClose(onClose);

  // The image at scale 1 fits the viewport (contain).
  const img = (() => { const r = fitRect(vp, nat.w ? nat : vp, 'contain'); return { w: r.w, h: r.h }; })();
  const rel = (x: number, y: number) => { const r = stage.current!.getBoundingClientRect(); return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 }; };

  useEffect(() => {
    const onR = () => setVp({ w: stage.current?.clientWidth ?? window.innerWidth, h: stage.current?.clientHeight ?? window.innerHeight });
    onR();
    window.addEventListener('resize', onR);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    stage.current?.focus();
    return () => { window.removeEventListener('resize', onR); document.body.style.overflow = prev; };
  }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const at = rel(e.clientX, e.clientY); setV((cur) => zoomAt(cur, cur.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), at, vp, img, max)); };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });

  const down = (e: React.PointerEvent) => {
    lastType.current = e.pointerType;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      gesture.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), scale: v.scale, view: v, mid: rel((a.x + b.x) / 2, (a.y + b.y) / 2) };
      drag.current = null;
    } else if (pts.current.size === 1) {
      drag.current = { x: e.clientX, y: e.clientY, view: v };
      const now = Date.now();
      // Double-tap on touch and pen; a mouse uses the browser's double-click below.
      if (e.pointerType !== 'mouse' && now - lastTap.current < 300) { const at = rel(e.clientX, e.clientY); setV((cur) => zoomAt(cur, doubleTapScale(cur.scale, max), at, vp, img, max)); lastTap.current = 0; drag.current = null; }
      else lastTap.current = now;
    }
  };
  const move = (e: React.PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (g && pts.current.size >= 2) {
      const [a, b] = [...pts.current.values()];
      setV(zoomAt(g.view, pinchScale(g.scale, g.dist, Math.hypot(a.x - b.x, a.y - b.y), max), g.mid, vp, img, max));
      return;
    }
    const d = drag.current;
    if (d) setV(clampView({ ...d.view, x: d.view.x + e.clientX - d.x, y: d.view.y + e.clientY - d.y }, vp, img, max));
  };
  const up = (e: React.PointerEvent) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) gesture.current = null;
    if (pts.current.size === 1) { const [p] = [...pts.current.values()]; drag.current = { x: p.x, y: p.y, view: v }; } else if (!pts.current.size) drag.current = null;
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key === 'Tab') {
      const f = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')];
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      return;
    }
    const n = keyView(e.key, v, vp, img, max);
    if (n) { e.preventDefault(); setV(n); }
  };
  const btn = 'grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white';
  const pct = Math.round(v.scale * 100);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={tx(`تكبير: ${alt}`, `Zoom: ${alt}`)} className="fixed inset-0 z-[70] flex flex-col bg-black" onKeyDown={onKey} onClick={(e) => e.stopPropagation()} data-free-app="zoom">
      <div ref={stage} tabIndex={0} aria-label={tx(`${alt}. التكبير ${pct}٪. استخدم + و − للتكبير والأسهم للتحريك و0 للإرجاع`, `${alt}. Zoom ${pct}%. Use + and − to zoom, arrows to move, 0 to reset`)}
        className="relative min-h-0 flex-1 cursor-zoom-in overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60" style={{ touchAction: 'none', cursor: v.scale > 1 ? 'grab' : 'zoom-in' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onDoubleClick={(e) => { if (lastType.current === 'mouse') { const at = rel(e.clientX, e.clientY); setV((cur) => zoomAt(cur, doubleTapScale(cur.scale, max), at, vp, img, max)); } }}>
        <img src={src} alt={alt} draggable={false} onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
          className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none" data-zoom-image
          style={{ width: img.w, height: img.h, transform: `translate(-50%, -50%) translate(${v.x}px, ${v.y}px) scale(${v.scale})`, transformOrigin: 'center', transition: gesture.current || drag.current ? 'none' : 'transform 120ms ease-out' }} />
      </div>
      <div className="flex items-center justify-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3" dir="ltr">
        <button type="button" className={btn} onClick={() => setV((cur) => zoomAt(cur, cur.scale - 0.5, { x: 0, y: 0 }, vp, img, max))} disabled={v.scale <= 1} aria-label={tx('تصغير', 'Zoom out')}><Minus className="size-5" aria-hidden="true" /></button>
        <output className="min-w-16 text-center text-sm font-semibold tabular-nums text-white" aria-live="polite">{pct}%</output>
        <button type="button" className={btn} onClick={() => setV((cur) => zoomAt(cur, cur.scale + 0.5, { x: 0, y: 0 }, vp, img, max))} disabled={v.scale >= max} aria-label={tx('تكبير', 'Zoom in')}><Plus className="size-5" aria-hidden="true" /></button>
        <button type="button" className={btn} onClick={() => setV(RESET)} disabled={v.scale === 1} aria-label={tx('ملء الشاشة بلا تكبير', 'Fit to screen')}><RotateCcw className="size-5" aria-hidden="true" /></button>
        <button type="button" className={cn(btn, 'ms-4')} onClick={onClose} aria-label={tx('إغلاق', 'Close')} data-close><X className="size-5" aria-hidden="true" /></button>
      </div>
      <p className="pointer-events-none absolute inset-x-0 top-3 flex justify-center"><span className="rounded-full bg-black/60 px-3 py-1 text-[12px] text-white backdrop-blur"><Maximize2 className="me-1 inline size-3.5" aria-hidden="true" />{tx('قرّب بإصبعين أو بالضغط مرتين، واسحب للتحريك', 'Pinch or double-tap to zoom, drag to move')}</span></p>
    </div>,
    overlayRoot(),
  );
}
