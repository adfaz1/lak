// The store's try-on panel: a dialog over the page (full screen on phones), with the studio, the product's shades and
// «choose this shade», which opens the product page with that shade picked. Keyboard: focus stays inside while it is
// open, Escape closes it, and focus returns to the button that opened it. Closing it stops the camera (the studio
// unmounts). Loaded on demand, so the store's main bundle never carries the face tracker.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { navigate } from '../../../core/router';
import { cn, useTx } from '../../../ds/ui';
import type { Product } from '../domain';
import { KIND_NAMES, type ProductTryOn } from './config';
import { shadesFor, variantQuery } from './shades';
import Studio from './Studio';

export interface PanelProps {
  p: Product;
  cfg: ProductTryOn;
  /** Variant to start on (the shopper's current pick on the product page). */
  variantId?: string;
  idleMinutes: number;
  /** Uploaded frame pictures by id (data URLs). */
  frames: Record<string, { src: string }>;
  productHref: (id: string, q?: Record<string, string | undefined>) => string;
  demo?: boolean;
  onClose: () => void;
  onShade?: () => void;
}

export default function TryOnPanel({ p, cfg, variantId, idleMinutes, frames, productHref, demo, onClose, onShade }: PanelProps) {
  const tx = useTx();
  const { lang } = useLang();
  const l = (x: { ar: string; en: string }) => x[lang];
  const shades = useMemo(() => shadesFor(p, cfg), [p, cfg]);
  const picked = p.variants.find((v) => v.id === variantId);
  const si = Math.max(0, p.options?.findIndex((o) => o.display === 'swatch') ?? 0);
  const sameShade = (a: Product['variants'][number], b: Product['variants'][number]) => (a.opts && b.opts ? a.opts[si] === b.opts[si] : !!a.color && a.color === b.color);
  const start = shades.find((s) => s.id === variantId) ?? (picked && shades.find((s) => sameShade(s.variant, picked))) ?? shades.find((s) => !s.soldOut) ?? shades[0];
  const [value, setValue] = useState(start?.id ?? '');
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  const cur = shades.find((s) => s.id === value) ?? shades[0];

  // Focus: into the dialog on open, trapped while open, back to the opener on close. The page behind stops scrolling.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => box.current?.querySelector<HTMLElement>('[data-tryon-start="camera"], button')?.focus(), 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const f = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([tabindex="-1"]),select,[tabindex="0"]')].filter((x) => x.offsetParent !== null || x.getClientRects().length);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (!box.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); document.body.style.overflow = prevOverflow; opener?.focus?.(); };
  }, []);

  const dark = typeof document !== 'undefined' && !!document.querySelector('.lak.dark');
  const title = tx(`جرّب ${l(p.name)}`, `Try on ${l(p.name)}`);
  const choose = cur && (
    <a href={productHref(p.id, variantQuery(p, cur.variant))} data-tryon-choose=""
      onClick={(e) => { e.preventDefault(); navigate(productHref(p.id, variantQuery(p, cur.variant))); onClose(); }}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
      <Check className="size-4" aria-hidden="true" />
      {shades.length > 1 ? tx(cfg.kind === 'glasses' || cfg.kind === 'sunglasses' ? 'اختر هذا اللون' : 'اختاري هذه الدرجة', cfg.kind === 'glasses' || cfg.kind === 'sunglasses' ? 'Choose this colour' : 'Choose this shade') : tx('ارجع لصفحة المنتج', 'Back to the product')}
    </a>
  );

  return createPortal(
    <div className={cn('lak', dark && 'dark')} dir={lang === 'ar' ? 'rtl' : 'ltr'} style={{ minHeight: 0 }}>
      <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} data-free-app="tryon">
        <div ref={box} role="dialog" aria-modal="true" aria-label={title} data-tryon-panel=""
          className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-surface text-fg shadow-pop sm:max-h-[94dvh] sm:max-w-5xl sm:rounded-2xl">
          <div className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-bold">{l(p.name)}</h2>
              <p className="truncate text-xs text-muted">{tx(`تجربة ${KIND_NAMES[cfg.kind].ar} على وجهك`, `${KIND_NAMES[cfg.kind].en} try-on`)}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={tx('إغلاق التجربة', 'Close try-on')} data-tryon-close=""
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"><X className="size-5" aria-hidden="true" /></button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            <Studio productName={l(p.name)} kind={cfg.kind} value={value} onChange={(id) => { setValue(id); onShade?.(); }} idleMinutes={idleMinutes} demo={demo}
              shades={shades.map((s) => ({ id: s.id, label: l(s.label), hex: s.hex, look: s.look, soldOut: s.soldOut, frameSrc: s.frameImage ? frames[s.frameImage]?.src : undefined }))}
              footer={choose} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
