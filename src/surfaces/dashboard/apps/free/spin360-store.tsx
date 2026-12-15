// The 360° viewer (free app «spin360»): drag or swipe sideways to turn the product (pointer events, so mouse, pen and
// touch all work; vertical swipes still scroll the page), arrow keys for keyboard users, and an optional slow turn on
// its own that stops at the first touch and never runs for people who ask for reduced motion. Frames are preloaded
// with a progress bar before turning is allowed. Used on the product page and in the app's own preview.
import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Rotate3d } from 'lucide-react';
import { cn, useTx } from '../../../../ds/ui';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { autoInterval, frameFromDrag, frameFromKey, showable, stepDegrees, wrap, SPIN_DEFAULTS, type Sensitivity, type SpinSet, type SpinSettings } from './spin360-model';
import { spinFramesStore } from './spin360-frames';
import { bump } from './product-runtime';

/** The product's 360° set when the app is installed, on, and the set has enough frames; else null. */
export function useSpin(productId: string): { set: SpinSet; frames: string[]; s: SpinSettings } | null {
  const apps = freeAppsStore.use();
  const frames = spinFramesStore.use();
  if (!isOn(apps, 'spin360')) return null;
  const s = settingsOf(apps, 'spin360', SPIN_DEFAULTS);
  const set = s.sets?.[productId];
  if (!showable(set, (id) => !!frames[id])) return null;
  return { set, frames: set.frames.map((id) => frames[id].src), s };
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function SpinViewer({ frames, start, auto, reverse, sensitivity, name, className, track }: {
  frames: string[]; start: number; auto: boolean; reverse: boolean; sensitivity: Sensitivity; name: string; className?: string;
  /** Count drags in the app's results (store only). */ track?: boolean;
}) {
  const tx = useTx();
  const n = frames.length;
  const [cur, setCur] = useState(() => wrap(start, n));
  const [loaded, setLoaded] = useState(0);
  const [playing, setPlaying] = useState(() => auto && !reducedMotion());
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; id: number; moved: boolean } | null>(null);
  const ready = loaded >= n;
  const key = frames.join('|');

  // Preload every frame; the viewer turns only once all are in memory (no blank frames mid-turn).
  useEffect(() => {
    let alive = true;
    let done = 0;
    setLoaded(0);
    const imgs = frames.map((src) => {
      const i = new Image();
      const fin = () => { if (alive) setLoaded(++done); };
      i.onload = fin; i.onerror = fin;
      i.src = src;
      return i;
    });
    return () => { alive = false; imgs.forEach((i) => { i.onload = null; i.onerror = null; }); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setCur(wrap(start, n)); }, [start, n]);
  useEffect(() => { setPlaying(auto && !reducedMotion()); }, [auto]);
  useEffect(() => {
    if (!playing || !ready || n < 2) return;
    const t = setInterval(() => setCur((c) => wrap(c + (reverse ? -1 : 1), n)), autoInterval(n));
    return () => clearInterval(t);
  }, [playing, ready, n, reverse]);

  const down = (e: React.PointerEvent) => {
    if (!ready || (e.pointerType === 'mouse' && e.button !== 0)) return;
    setPlaying(false);
    drag.current = { x: e.clientX, from: cur, id: e.pointerId, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const w = box.current?.clientWidth ?? 0;
    // Pointer x is physical, so turning follows the finger in both reading directions.
    const next = frameFromDrag(d.from, e.clientX - d.x, w, n, { reverse, sensitivity });
    if (next !== d.from) d.moved = true;
    setCur(next);
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved && track) bump('spin360', 'click');
  };
  const keyDown = (e: React.KeyboardEvent) => {
    const next = frameFromKey(e.key, cur, n, start);
    if (next === null || !ready) return;
    e.preventDefault();
    setPlaying(false);
    setCur(next);
  };

  return (
    <div className={cn('relative overflow-hidden bg-surface-2', className)} data-free-app="spin360">
      <div ref={box} role="slider" tabIndex={0} aria-label={tx(`${name}: عرض 360°. اسحب أو استخدم الأسهم للتدوير`, `${name}: 360° view. Drag or use the arrow keys to turn`)}
        aria-valuemin={1} aria-valuemax={n} aria-valuenow={cur + 1} aria-valuetext={tx(`زاوية ${Math.round((cur * 360) / n)}° · الإطار ${cur + 1} من ${n}`, `${Math.round((cur * 360) / n)}° · frame ${cur + 1} of ${n}`)}
        aria-busy={!ready}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keyDown}
        className={cn('absolute inset-0 select-none outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-500/40', ready ? 'cursor-grab active:cursor-grabbing' : 'cursor-progress')}
        style={{ touchAction: 'pan-y' }}>
        <img src={frames[cur]} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-contain" />
      </div>
      {!ready ? (
        <div className="absolute inset-x-4 bottom-4 rounded-xl bg-surface/90 p-3 text-xs shadow backdrop-blur" role="status">
          <p className="mb-1.5 font-medium text-fg">{tx(`تحميل صور الدوران ${loaded} من ${n}`, `Loading the turn ${loaded} of ${n}`)}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={n} aria-valuenow={loaded} aria-label={tx('تحميل صور الدوران', 'Loading the turn')}>
            <div className="h-full rounded-full bg-brand-gradient transition-[width]" style={{ width: `${Math.round((loaded / Math.max(1, n)) * 100)}%` }} />
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur"><Rotate3d className="size-4" aria-hidden="true" />{tx('اسحب للتدوير', 'Drag to turn')}</span>
          <button type="button" onClick={() => setPlaying((p) => !p)} aria-pressed={playing} aria-label={playing ? tx('أوقف الدوران التلقائي', 'Stop turning') : tx('دوّر تلقائيًا', 'Turn on its own')}
            className="pointer-events-auto grid size-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/70">
            {playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
          </button>
        </div>
      )}
      <span className="sr-only" aria-live="polite">{ready ? tx(`${n} صورة، كل ${stepDegrees(n)}°`, `${n} photos, every ${stepDegrees(n)}°`) : ''}</span>
    </div>
  );
}
