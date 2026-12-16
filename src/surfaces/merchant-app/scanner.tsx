// Camera barcode/QR scanner shared by every screen of the merchant app (orders, packing, stock, products).
// Uses the browser's BarcodeDetector where it exists (Android Chrome), else the ZXing decoder (Apache-2.0), loaded
// only when the camera starts. Frames never leave the device. Always offers typing the code by hand.
import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Keyboard, Zap } from 'lucide-react';
import { cn, useTx } from '../../ds/ui';
import { BigButton } from './kit';

type Phase = 'idle' | 'starting' | 'live' | 'denied' | 'nocamera' | 'error';
interface Detector { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }

async function makeDecoder(): Promise<(c: HTMLCanvasElement) => Promise<string | null>> {
  const BD = (globalThis as unknown as { BarcodeDetector?: new (o?: { formats: string[] }) => Detector }).BarcodeDetector;
  if (BD) {
    try {
      const d = new BD({ formats: ['code_128', 'ean_13', 'ean_8', 'upc_a', 'qr_code', 'code_39'] });
      return async (c) => (await d.detect(c))[0]?.rawValue ?? null;
    } catch { /* fall through to ZXing */ }
  }
  const Z = await import('@zxing/library');
  const hints = new Map(); hints.set(Z.DecodeHintType.TRY_HARDER, true);
  const reader = new Z.MultiFormatReader(); reader.setHints(hints);
  return async (c) => {
    const ctx = c.getContext('2d', { willReadFrequently: true }); if (!ctx) return null;
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const lum = new Z.RGBLuminanceSource(new Int32Array(img.data.buffer), c.width, c.height);
    try { return reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(lum))).getText(); } catch { return null; }
  };
}

/** Decodes a code from an image file (photo of a label) with the same decoders. */
export async function decodeImage(file: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas'); const s = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return (await makeDecoder())(c);
}

/**
 * The scanner. `onCode` gets each distinct code (the same code is ignored for 2s so one label isn't read twice).
 * `autoStart` opens the camera at once (the browser still asks permission the first time).
 */
export function Scanner({ onCode, autoStart = false, hint, className }: { onCode: (code: string) => void; autoStart?: boolean; hint?: string; className?: string }) {
  const tx = useTx();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [manual, setManual] = useState('');
  const [torch, setTorch] = useState<boolean | null>(null);
  const last = useRef<{ code: string; at: number } | null>(null);
  const cb = useRef(onCode); cb.current = onCode;

  const emit = (code: string) => {
    const now = Date.now();
    if (last.current && last.current.code === code && now - last.current.at < 2000) return;
    last.current = { code, at: now };
    try { if ((navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false) navigator.vibrate?.(40); } catch { /* optional */ }
    cb.current(code);
  };
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setTorch(null); };
  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setPhase('nocamera'); return; }
    setPhase('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      const v = video.current; if (!v) { stop(); return; }
      v.srcObject = s; await v.play().catch(() => {});
      const caps = (s.getVideoTracks()[0]?.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(caps.torch ? false : null);
      setPhase('live');
    } catch (e) {
      const n = (e as DOMException)?.name;
      setPhase(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocamera' : 'error');
    }
  };

  // Decode loop: a few frames a second is plenty and keeps the phone cool.
  useEffect(() => {
    if (phase !== 'live') return;
    let alive = true; let decode: ((c: HTMLCanvasElement) => Promise<string | null>) | null = null;
    const c = document.createElement('canvas');
    const tick = async () => {
      if (!alive) return;
      const v = video.current;
      if (v && v.videoWidth) {
        decode ??= await makeDecoder();
        const s = Math.min(1, 960 / v.videoWidth); c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s);
        c.getContext('2d', { willReadFrequently: true })!.drawImage(v, 0, 0, c.width, c.height);
        const code = await decode(c).catch(() => null);
        if (code && alive) emit(code);
      }
      if (alive) setTimeout(tick, 220);
    };
    tick();
    return () => { alive = false; };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (autoStart) start(); return stop; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Release the camera when the app goes to the background.
  useEffect(() => {
    const vis = () => { if (document.hidden && stream.current) { stop(); setPhase('idle'); } };
    document.addEventListener('visibilitychange', vis); return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  const toggleTorch = async () => {
    const t = stream.current?.getVideoTracks()[0]; if (!t || torch === null) return;
    try { await t.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); }
  };
  const msg: Partial<Record<Phase, string>> = {
    denied: tx('لم يُسمح بالكاميرا. اسمح بها من إعدادات المتصفح، أو اكتب الرمز.', 'Camera not allowed. Allow it in your browser settings, or type the code.'),
    nocamera: tx('لا توجد كاميرا متاحة على هذا الجهاز. اكتب الرمز بدلًا منها.', 'No camera on this device. Type the code instead.'),
    error: tx('تعذّر تشغيل الكاميرا. حاول مرة أخرى أو اكتب الرمز.', 'Could not start the camera. Try again or type the code.'),
  };
  return (
    <div className={cn('space-y-3', className)} data-m-scanner={phase}>
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-black">
        <video ref={video} playsInline muted className={cn('size-full object-cover', phase !== 'live' && 'opacity-0')} />
        {phase === 'live' && <div className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[38%] -translate-y-1/2 rounded-2xl border-2 border-white/90 shadow-[0_0_0_999px_rgba(0,0,0,.35)]" aria-hidden="true"><div className="absolute inset-x-3 top-1/2 h-0.5 bg-red-500/80" /></div>}
        {phase !== 'live' && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
            <div className="space-y-3">
              {msg[phase] ? <p className="text-sm">{msg[phase]}</p> : <p className="text-sm text-white/80">{hint ?? tx('وجّه الكاميرا إلى الباركود أو رمز QR', 'Point the camera at a barcode or QR code')}</p>}
              <button type="button" onClick={start} disabled={phase === 'starting'} data-m-scan-start className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-black disabled:opacity-60">
                <Camera className="size-4" aria-hidden="true" />{phase === 'starting' ? tx('جارٍ التشغيل…', 'Starting…') : tx('شغّل الكاميرا', 'Start camera')}
              </button>
            </div>
          </div>
        )}
        {phase === 'live' && (
          <div className="absolute inset-x-0 bottom-0 flex justify-between p-3">
            <button type="button" onClick={() => { stop(); setPhase('idle'); }} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-black/60 px-4 text-sm font-semibold text-white"><CameraOff className="size-4" aria-hidden="true" />{tx('أطفئ', 'Stop')}</button>
            {torch !== null && <button type="button" onClick={toggleTorch} aria-pressed={torch} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-black/60 px-4 text-sm font-semibold text-white"><Zap className="size-4" aria-hidden="true" />{tx('الفلاش', 'Torch')}</button>}
          </div>
        )}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = manual.trim(); if (v) { last.current = null; emit(v); setManual(''); } }}>
        <label className="sr-only" htmlFor="m-manual-code">{tx('اكتب الرمز', 'Type the code')}</label>
        <div className="relative flex-1">
          <Keyboard className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="m-manual-code" data-m-manual value={manual} onChange={(e) => setManual(e.target.value)} inputMode="text" autoComplete="off" dir="ltr"
            placeholder={tx('أو اكتب الرمز/رقم الطلب', 'Or type the code / order number')} className="h-12 w-full rounded-2xl border border-border bg-surface ps-9 pe-3 text-[15px] text-fg placeholder:text-subtle" />
        </div>
        <BigButton type="submit" className="flex-none px-5">{tx('تم', 'Go')}</BigButton>
      </form>
    </div>
  );
}
