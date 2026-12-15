// The try-on studio: consent, camera or photo, the face tracker, the look on the face, shade switching, before/after
// and a snapshot saved to the shopper's own device. Used by the store's try-on panel and by the dashboard preview.
// Privacy: frames stay in this tab (video → tracker → canvas). Nothing is uploaded or stored; the camera stops when the
// studio closes, the tab is hidden, or after `idleMinutes` without a touch.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Camera, CameraOff, Columns2, Download, ImageUp, Info, Loader2, RefreshCw, ShieldCheck, Sparkles } from 'lucide-react';
import { cn, useTx } from '../../../ds/ui';
import { isEyewear, KIND_NAMES, type ResolvedLook, type TryOnKind } from './config';
import { LOW_LIGHT, meanLuma } from './color';
import { faceIssues, toPx, type FaceIssue, type Pt } from './geometry';
import { LandmarkSmoother } from './smooth';
import { renderLook, type FrameImage } from './render';
import { cameraErrorOf, canUseCamera, loadTracker, openCamera, stopCamera, videoMode, type CameraError, type Tracker } from './engine';
import { useLang } from '../../../core/lang';

export interface StudioShade { id: string; label: string; hex: string; look: ResolvedLook; soldOut?: boolean; /** Data URL / URL of the merchant's frame picture. */ frameSrc?: string }
export interface StudioProps {
  productName: string;
  kind: TryOnKind;
  shades: StudioShade[];
  value: string;
  onChange: (id: string) => void;
  idleMinutes: number;
  /** Inside the dashboard: a smaller stage, no store-only notes. */
  compact?: boolean;
  /** A row of extra actions under the shades (e.g. «اختاري هذا اللون» in the store). */
  footer?: ReactNode;
  /** Marked as a demo store («متجر تجريبي»). */
  demo?: boolean;
}

type Phase = 'consent' | 'loading' | 'live' | 'photo' | 'paused' | 'error';
type Status = 'ok' | 'noface' | 'multi' | 'lowlight' | FaceIssue;

const MAX_SIDE = 1280;
const frameCache = new Map<string, Promise<FrameImage>>();
function loadFrame(src: string): Promise<FrameImage> {
  if (!frameCache.has(src)) frameCache.set(src, new Promise((res, rej) => { const i = new Image(); i.onload = () => res({ img: i, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = rej; i.src = src; }));
  return frameCache.get(src)!;
}

export default function Studio({ productName, kind, shades, value, onChange, idleMinutes, compact, footer, demo }: StudioProps) {
  const tx = useTx();
  const { lang } = useLang();
  const fem = !isEyewear(kind);
  const g = (f: string, m: string) => (fem ? f : m);
  const [phase, setPhase] = useState<Phase>('consent');
  const [pauseWhy, setPauseWhy] = useState<'idle' | 'hidden' | 'user'>('user');
  const [camErr, setCamErr] = useState<CameraError | 'tracker' | 'photo' | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<Status>('ok');
  const [split, setSplit] = useState<number | null>(null);
  const [frameImg, setFrameImg] = useState<FrameImage | null>(null);

  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const tracker = useRef<Tracker | null>(null);
  const raf = useRef(0);
  const smoother = useRef(new LandmarkSmoother());
  const face = useRef<Pt[] | null>(null);
  const photo = useRef<HTMLCanvasElement | null>(null);
  const lastTouch = useRef(Date.now());
  const frameNo = useRef(0);
  const lightCanvas = useRef<HTMLCanvasElement | null>(null);
  const lowLight = useRef(false);
  const statusRef = useRef<Status>('ok');

  const shade = shades.find((s) => s.id === value) ?? shades[0];
  const look = shade?.look;
  const lookRef = useRef(look); lookRef.current = look;
  const splitRef = useRef(split); splitRef.current = split;
  const rtlRef = useRef(lang === 'ar'); rtlRef.current = lang === 'ar';
  const frameRef = useRef(frameImg); frameRef.current = frameImg;
  const approx = isEyewear(kind) && !shade?.frameSrc;

  // The merchant's frame picture for this shade, when there is one.
  useEffect(() => {
    let alive = true;
    if (!shade?.frameSrc) { setFrameImg(null); return; }
    loadFrame(shade.frameSrc).then((f) => { if (alive) setFrameImg(f); }, () => { if (alive) setFrameImg(null); });
    return () => { alive = false; };
  }, [shade?.frameSrc]);

  const [faces, setFaces] = useState(0);
  const facesRef = useRef(0);
  const report = (s: Status, n: number) => {
    if (statusRef.current !== s) { statusRef.current = s; setStatus(s); }
    if (facesRef.current !== n) { facesRef.current = n; setFaces(n); }
  };

  /** Paint the current source + look into `ctx`; `cut` = canvas x before which the original shows (before/after). */
  const paintTo = useCallback((ctx: CanvasRenderingContext2D, src: CanvasImageSource, W: number, H: number, cut: number | null, mirrored: boolean) => {
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.drawImage(src, 0, 0, W, H);
    const lm = face.current; const lk = lookRef.current;
    if (!lm || !lk) return;
    renderLook(ctx, lm, lk, W, H, { frameImage: frameRef.current, mirrored });
    if (cut !== null) {
      // The untouched picture on the «before» side, which is the reading-start side of the screen (right in Arabic).
      // Mirrored displays show canvas-right on the screen's left, so the canvas side flips once for each.
      ctx.save(); ctx.beginPath();
      if (mirrored !== rtlRef.current) ctx.rect(cut, 0, W - cut, H); else ctx.rect(0, 0, cut, H);
      ctx.clip(); ctx.drawImage(src, 0, 0, W, H); ctx.restore();
      ctx.save(); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(cut - Math.max(1, W / 640), 0, Math.max(2, W / 320), H); ctx.restore();
    }
  }, []);

  /** Screen fraction (0–1 from the start side of the screen) → canvas x, honouring object-fit: cover and mirroring. */
  const cutX = useCallback((frac: number | null, W: number, H: number, mirrored: boolean): number | null => {
    const el = stage.current; if (frac === null || !el) return null;
    const cw = el.clientWidth, ch = el.clientHeight;
    // Live video fills the stage (cover); a photo is shown whole (contain).
    const k = mirrored ? Math.max(cw / W, ch / H) : Math.min(cw / W, ch / H); const ox = (cw - W * k) / 2;
    const screenX = (lang === 'ar' ? 1 - frac : frac) * cw; // the slider runs from the reading start
    const x = (screenX - ox) / k;
    return Math.min(W, Math.max(0, mirrored ? W - x : x));
  }, [lang]);

  /* ───────────── Live camera ───────────── */

  const stopLive = useCallback(() => {
    cancelAnimationFrame(raf.current);
    stopCamera(stream.current); stream.current = null;
    if (video.current) video.current.srcObject = null;
  }, []);

  const loop = useCallback(() => {
    const v = video.current, c = canvas.current, t = tracker.current;
    if (!v || !c || !t || !stream.current) return;
    if (v.readyState >= 2 && v.videoWidth) {
      const k = Math.min(1, MAX_SIDE / Math.max(v.videoWidth, v.videoHeight));
      const W = Math.round(v.videoWidth * k), H = Math.round(v.videoHeight * k);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const now = performance.now();
      let det;
      try { det = t.video(v, now); } catch { det = { faces: [], main: -1 }; }
      if (det.main >= 0) {
        face.current = smoother.current.apply(toPx(det.faces[det.main], W, H), now);
        const iss = faceIssues(face.current, W, H);
        report(det.faces.length > 1 ? 'multi' : lowLight.current ? 'lowlight' : iss[0] ?? 'ok', det.faces.length);
      } else { face.current = null; smoother.current.reset(); report(lowLight.current ? 'lowlight' : 'noface', 0); }
      // Light check twice a second on a tiny copy of the frame.
      if (frameNo.current++ % 15 === 0) {
        lightCanvas.current ??= Object.assign(document.createElement('canvas'), { width: 48, height: 36 });
        const lx = lightCanvas.current.getContext('2d', { willReadFrequently: true });
        if (lx) { lx.drawImage(v, 0, 0, 48, 36); lowLight.current = meanLuma(lx.getImageData(0, 0, 48, 36).data, 1) < LOW_LIGHT; }
      }
      const ctx = c.getContext('2d');
      if (ctx) paintTo(ctx, v, W, H, cutX(splitRef.current, W, H, true), true);
    }
    raf.current = requestAnimationFrame(loop);
  }, [paintTo, cutX]);

  const startCamera = async () => {
    setCamErr(null); setPhase('loading'); setProgress(0);
    lastTouch.current = Date.now();
    if (!canUseCamera()) { setCamErr('none'); setPhase('error'); return; }
    try {
      // Ask for the camera and load the tracker at the same time; either failing is reported plainly.
      const [s, t] = await Promise.all([openCamera(), loadTracker(setProgress)]);
      await videoMode();
      tracker.current = t; stream.current = s;
      const v = video.current!;
      v.srcObject = s; v.muted = true; v.playsInline = true;
      await v.play().catch(() => undefined);
      smoother.current.reset(); face.current = null; photo.current = null;
      setPhase('live');
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(loop);
    } catch (e) {
      stopLive();
      const msg = (e as Error)?.message ?? '';
      setCamErr(/model|wasm|fetch|Failed to/i.test(msg) && !(e as { name?: string })?.name?.includes('NotAllowed') ? 'tracker' : cameraErrorOf(e));
      setPhase('error');
    }
  };

  const pause = useCallback((why: 'idle' | 'hidden' | 'user') => {
    stopLive(); setPauseWhy(why); setPhase((p) => (p === 'live' || p === 'loading' ? 'paused' : p));
  }, [stopLive]);

  // Camera off when the tab is hidden or the page goes away, and after a quiet spell.
  useEffect(() => {
    const vis = () => { if (document.visibilityState === 'hidden' && stream.current) pause('hidden'); };
    const leave = () => stopLive();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', leave);
    const idle = window.setInterval(() => { if (stream.current && Date.now() - lastTouch.current > idleMinutes * 60_000) pause('idle'); }, 5000);
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('pagehide', leave); clearInterval(idle); stopLive(); };
  }, [idleMinutes, pause, stopLive]);

  /* ───────────── Photo ───────────── */

  const drawPhoto = useCallback(() => {
    const c = canvas.current, p = photo.current; if (!c || !p) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    paintTo(ctx, p, c.width, c.height, cutX(splitRef.current, c.width, c.height, false), false);
  }, [paintTo, cutX]);

  const loadPhoto = async (file: File) => {
    stopLive(); setCamErr(null);
    if (!/^image\//.test(file.type)) { setCamErr('photo'); setPhase('error'); return; }
    setPhase('loading'); setProgress(0);
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      URL.revokeObjectURL(url);
      const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k);
      const p = document.createElement('canvas'); p.width = W; p.height = H;
      p.getContext('2d')!.drawImage(img, 0, 0, W, H);
      photo.current = p;
      const t = await loadTracker(setProgress);
      tracker.current = t;
      const det = await t.image(p);
      const c = canvas.current!; c.width = W; c.height = H;
      face.current = det.main >= 0 ? toPx(det.faces[det.main], W, H) : null;
      const ctx = p.getContext('2d', { willReadFrequently: true })!;
      const dark = meanLuma(ctx.getImageData(0, 0, W, H).data, 16) < LOW_LIGHT;
      report(det.main < 0 ? 'noface' : det.faces.length > 1 ? 'multi' : dark ? 'lowlight' : faceIssues(face.current!, W, H).filter((x) => x !== 'turned')[0] ?? 'ok', det.faces.length);
      setPhase('photo');
    } catch (e) {
      setCamErr(/model|wasm|fetch/i.test((e as Error)?.message ?? '') ? 'tracker' : 'photo'); setPhase('error');
    }
  };
  // Redraw a still photo whenever the look, the frame picture or the split changes.
  useEffect(() => { if (phase === 'photo') drawPhoto(); }, [phase, look, frameImg, split, drawPhoto]);

  /* ───────────── Snapshot (to this device only) ───────────── */

  const snapshot = () => {
    const c = canvas.current; const src = phase === 'live' ? video.current : photo.current;
    if (!c || !src) return;
    const out = document.createElement('canvas'); out.width = c.width; out.height = c.height;
    const x = out.getContext('2d')!;
    const mirrored = phase === 'live';
    if (mirrored) { x.translate(out.width, 0); x.scale(-1, 1); }
    paintTo(x, src, out.width, out.height, null, mirrored);
    out.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `try-on-${Date.now()}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  };

  const touch = () => { lastTouch.current = Date.now(); };
  const showing = phase === 'live' || phase === 'photo';

  const statusText: Record<Exclude<Status, 'ok'>, string> = {
    noface: phase === 'photo' ? tx('ما لقينا وجه واضح في الصورة. جرّب صورة من الأمام بإضاءة جيدة.', 'No clear face in this photo. Try a front-facing photo in good light.')
      : tx(g('ما ظهر وجهك. خلّي وجهك كامل داخل الإطار ومقابل الضوء.', 'ما ظهر وجهك. خلّ وجهك كامل داخل الإطار ومقابل الضوء.'), 'We can’t see your face. Keep your whole face in the frame, facing the light.'),
    multi: tx('فيه أكثر من وجه، نجرّب على الأقرب للكاميرا.', 'More than one face: showing it on the one closest to the camera.'),
    lowlight: tx(g('الإضاءة خفيفة. قرّبي من النور عشان تطلع الألوان صح.', 'الإضاءة خفيفة. قرّب من النور عشان تطلع النتيجة أوضح.'), 'The light is low. Move toward a light so the colours look right.'),
    far: tx(g('قرّبي وجهك من الكاميرا شوي.', 'قرّب وجهك من الكاميرا شوي.'), 'Move a little closer to the camera.'),
    close: tx(g('بعّدي شوي عن الكاميرا.', 'ابعد شوي عن الكاميرا.'), 'Move back a little.'),
    edge: tx(g('وجهك طالع من الإطار، رجّعيه للنص.', 'وجهك طالع من الإطار، رجّعه للنص.'), 'Part of your face is outside the frame; centre it.'),
    turned: tx(g('لفّي وجهك للكاميرا مباشرة.', 'لفّ وجهك للكاميرا مباشرة.'), 'Turn to face the camera.'),
  };
  const errText = (e: typeof camErr) => e === 'denied' ? tx(g('ما سمحتي باستخدام الكاميرا. تقدرين تسمحين لها من إعدادات المتصفح، أو ترفعين صورة.', 'ما سمحت باستخدام الكاميرا. تقدر تسمح لها من إعدادات المتصفح، أو ترفع صورة.'), 'Camera access was not allowed. Allow it in your browser settings, or upload a photo.')
    : e === 'none' ? tx('ما لقينا كاميرا في هذا الجهاز. ارفع صورة لوجهك بدلها.', 'No camera found on this device. Upload a photo of your face instead.')
    : e === 'busy' ? tx('الكاميرا مستخدمة في تطبيق ثاني. سكّره وحاول مرة ثانية، أو ارفع صورة.', 'The camera is in use by another app. Close it and try again, or upload a photo.')
    : e === 'tracker' ? tx('تعذّر تحميل أداة التجربة. تأكد من الاتصال وحاول مرة ثانية.', 'Couldn’t load the try-on tool. Check your connection and try again.')
    : e === 'photo' ? tx('تعذّرت قراءة الصورة. اختر صورة JPG أو PNG.', 'Couldn’t read that picture. Choose a JPG or PNG photo.')
    : tx('صار خطأ في الكاميرا. حاول مرة ثانية أو ارفع صورة.', 'Something went wrong with the camera. Try again or upload a photo.');

  const privacy = (
    <ul className="space-y-1.5 text-[13px] leading-relaxed text-white/85">
      <li className="flex gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />{tx('التجربة كلها تصير على جهازك: ما نرفع ولا نحفظ أي صورة أو فيديو من الكاميرا.', 'Everything happens on your device: no camera picture or video is uploaded or saved.')}</li>
      <li className="flex gap-2"><CameraOff className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden="true" />{tx(`الكاميرا تطفي أول ما تسكّر النافذة أو تنتقل لتبويب ثاني، أو بعد ${idleMinutes === 1 ? 'دقيقة' : idleMinutes === 2 ? 'دقيقتين' : `${idleMinutes} دقائق`} بدون استخدام.`, `The camera turns off when you close this window or switch tabs, or after ${idleMinutes} minute${idleMinutes === 1 ? '' : 's'} without use.`)}</li>
      <li className="flex gap-2"><Info className="mt-0.5 size-4 shrink-0 text-white/60" aria-hidden="true" />{tx('أول مرة نحمّل أداة التعرّف على ملامح الوجه من المتجر نفسه (حوالي 8 ميغابايت).', 'The first time, the face-tracking tool loads from this store itself (about 8 MB).')}</li>
    </ul>
  );

  return (
    <div className={cn('flex min-h-0 flex-col gap-3', !compact && 'lg:flex-row lg:items-start lg:gap-5')} onPointerDown={touch} onKeyDown={touch} data-tryon-studio={phase} data-tryon-faces={faces}>
      {/* Stage */}
      <div ref={stage} className={cn('relative w-full overflow-hidden rounded-2xl bg-neutral-950 text-white', compact ? 'aspect-[4/5]' : 'aspect-[3/4] max-h-[58dvh] sm:aspect-[4/3] lg:max-h-none lg:flex-1')}
        onPointerMove={(e) => { if (split !== null && e.buttons === 1 && showing) { const r = e.currentTarget.getBoundingClientRect(); const f = (e.clientX - r.left) / r.width; setSplit(Math.min(1, Math.max(0, lang === 'ar' ? 1 - f : f))); } }}>
        <video ref={video} className="hidden" playsInline muted aria-hidden="true" />
        <canvas ref={canvas} data-tryon-canvas="" className={cn('absolute inset-0 size-full', phase === 'live' ? 'object-cover -scale-x-100' : 'object-contain', !showing && 'invisible')}
          role="img" aria-label={tx(`معاينة ${productName} على ${phase === 'photo' ? 'صورتك' : 'الكاميرا'}`, `${productName} previewed on your ${phase === 'photo' ? 'photo' : 'camera'}`)} />

        {phase === 'consent' && (
          <div className="absolute inset-0 flex flex-col justify-center gap-4 overflow-y-auto bg-gradient-to-b from-neutral-900 to-neutral-950 p-5 sm:p-7">
            <div className="flex items-center gap-2 text-[15px] font-bold"><Sparkles className="size-5 text-amber-300" aria-hidden="true" />{tx(g('جرّبي قبل ما تشترين', 'جرّب قبل ما تشتري'), 'Try before you buy')}</div>
            <p className="text-sm text-white/80">{tx(`نشغّل كاميرا جهازك الأمامية ونعرض ${KIND_NAMES[kind].ar} على وجهك مباشرة.`, `We’ll open your front camera and show the ${KIND_NAMES[kind].en.toLowerCase()} on your face, live.`)}</p>
            {privacy}
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={startCamera} data-tryon-start="camera" className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-white/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <Camera className="size-4" aria-hidden="true" />{tx(g('شغّلي الكاميرا', 'شغّل الكاميرا'), 'Turn on the camera')}
              </button>
              <button type="button" onClick={() => fileIn.current?.click()} data-tryon-start="photo" className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/30 px-4 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                <ImageUp className="size-4" aria-hidden="true" />{tx(g('ارفعي صورة بدلها', 'ارفع صورة بدلها'), 'Upload a photo instead')}
              </button>
            </div>
          </div>
        )}

        {phase === 'loading' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center" role="status">
            <div className="w-full max-w-60 space-y-3">
              <Loader2 className="mx-auto size-7 motion-safe:animate-spin" aria-hidden="true" />
              <p className="text-sm">{tx('نجهّز التجربة…', 'Getting the try-on ready…')}</p>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label={tx('تحميل أداة التجربة', 'Loading the try-on tool')}>
                <div className="h-full rounded-full bg-white transition-[width] motion-reduce:transition-none" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
            </div>
          </div>
        )}

        {(phase === 'error' || phase === 'paused') && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center" role={phase === 'error' ? 'alert' : 'status'}>
            {phase === 'paused' ? <CameraOff className="size-8 text-white/70" aria-hidden="true" /> : <Info className="size-8 text-amber-300" aria-hidden="true" />}
            <p className="max-w-sm text-sm leading-relaxed">{phase === 'paused'
              ? pauseWhy === 'idle' ? tx('طفّينا الكاميرا لحماية خصوصيتك لأنها ما استُخدمت فترة.', 'We turned the camera off to protect your privacy after a quiet spell.')
                : pauseWhy === 'hidden' ? tx('طفّينا الكاميرا لما انتقلت لتبويب ثاني.', 'We turned the camera off when you switched tabs.')
                : tx('الكاميرا مطفية.', 'The camera is off.')
              : errText(camErr)}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {camErr !== 'none' && camErr !== 'photo' && canUseCamera() && <button type="button" onClick={startCamera} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-neutral-900 hover:bg-white/90"><RefreshCw className="size-4" aria-hidden="true" />{phase === 'paused' ? tx(g('شغّليها من جديد', 'شغّلها من جديد'), 'Turn it back on') : tx('حاول مرة ثانية', 'Try again')}</button>}
              <button type="button" onClick={() => fileIn.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/30 px-4 text-sm font-semibold hover:bg-white/10"><ImageUp className="size-4" aria-hidden="true" />{tx(g('ارفعي صورة', 'ارفع صورة'), 'Upload a photo')}</button>
            </div>
          </div>
        )}

        {showing && (
          <>
            <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-medium backdrop-blur">
                {phase === 'live' ? <><span className="size-2 rounded-full bg-red-500" aria-hidden="true" />{tx('الكاميرا شغّالة · على جهازك فقط', 'Camera on · on your device only')}</> : tx('صورتك · على جهازك فقط', 'Your photo · on your device only')}
              </span>
              {approx && <span className="rounded-full bg-amber-400/90 px-3 py-1 text-xs font-semibold text-neutral-900" data-tryon-approx="">{tx('تقريب للشكل', 'Shape approximation')}</span>}
            </div>
            {status !== 'ok' && <p role="status" aria-live="polite" data-tryon-status={status} className="absolute inset-x-3 bottom-14 mx-auto max-w-md rounded-xl bg-black/70 px-3 py-2 text-center text-[13px] leading-snug backdrop-blur">{statusText[status]}</p>}
            {split !== null && (
              <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-xs backdrop-blur">
                <span>{tx('قبل', 'Before')}</span>
                <input type="range" min={0} max={100} value={Math.round(split * 100)} onChange={(e) => setSplit(Number(e.target.value) / 100)} className="h-6 min-w-0 flex-1 accent-white" aria-label={tx('حرّك للمقارنة بين قبل وبعد', 'Slide to compare before and after')} />
                <span>{tx('بعد', 'After')}</span>
              </div>
            )}
          </>
        )}
      </div>
      <input ref={fileIn} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadPhoto(f); e.target.value = ''; }} data-tryon-file="" />

      {/* Controls */}
      <div className={cn('min-w-0 space-y-3', !compact && 'lg:w-80 lg:shrink-0')}>
        {shades.length > 0 && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-fg">{isEyewear(kind) ? tx('لون الإطار', 'Frame colour') : kind === 'lenses' ? tx('لون العدسة', 'Lens colour') : tx('الدرجة', 'Shade')}{shade && <span className="font-normal text-muted"> · <bdi>{shade.label}</bdi></span>}</legend>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 pt-0.5 lg:flex-wrap lg:overflow-visible" data-tryon-shades="">
              {shades.map((s) => (
                <label key={s.id} title={s.label} className="relative grid size-11 shrink-0 cursor-pointer place-items-center rounded-full ring-1 ring-border transition-shadow has-[:checked]:ring-2 has-[:checked]:ring-fg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-500">
                  <input type="radio" name="tryon-shade" className="sr-only" checked={s.id === value} onChange={() => { touch(); onChange(s.id); }} data-tryon-shade={s.id} />
                  <span aria-hidden="true" className="size-8 rounded-full ring-1 ring-black/10 dark:ring-white/20" style={{ background: s.hex }} />
                  {s.soldOut && <span aria-hidden="true" className="absolute h-px w-9 -rotate-45 bg-fg/70" />}
                  <span className="sr-only">{s.label}{s.soldOut ? tx(' – نفدت', ' – sold out') : ''}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="flex flex-wrap gap-2">
          {showing && <button type="button" onClick={() => setSplit((x) => (x === null ? 0.5 : null))} aria-pressed={split !== null} data-tryon-split=""
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold text-fg hover:bg-surface-2 aria-pressed:border-fg"><Columns2 className="size-4" aria-hidden="true" />{tx('قبل وبعد', 'Before / after')}</button>}
          {showing && <button type="button" onClick={snapshot} data-tryon-snap=""
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold text-fg hover:bg-surface-2"><Download className="size-4" aria-hidden="true" />{tx('التقط صورة', 'Take a picture')}</button>}
          {phase === 'live' && <button type="button" onClick={() => pause('user')} data-tryon-stop=""
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold text-fg hover:bg-surface-2"><CameraOff className="size-4" aria-hidden="true" />{tx('أطفئ الكاميرا', 'Camera off')}</button>}
          {phase === 'photo' && canUseCamera() && <button type="button" onClick={startCamera}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold text-fg hover:bg-surface-2"><Camera className="size-4" aria-hidden="true" />{tx('الكاميرا', 'Camera')}</button>}
          {showing && <button type="button" onClick={() => fileIn.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-semibold text-fg hover:bg-surface-2"><ImageUp className="size-4" aria-hidden="true" />{phase === 'photo' ? tx('صورة ثانية', 'Another photo') : tx('صورة', 'Photo')}</button>}
        </div>
        {footer}
        <p className="text-xs leading-relaxed text-muted">
          {approx ? tx('الإطار مرسوم من مقاساته ليعطيك فكرة عن الشكل والحجم، وليس صورة الإطار الحقيقي. ', 'The frame is drawn from its measurements to show the shape and size; it is not a picture of the real frame. ') : ''}
          {tx('الألوان على الشاشة تقريبية وتختلف حسب الإضاءة والشاشة.', 'On-screen colours are approximate and vary with light and screen.')}
          {demo ? tx(' متجر تجريبي.', ' Demo store.') : ''}
        </p>
      </div>
    </div>
  );
}
