// Line drawings for «إطار»: a front-view outline per frame shape (for the finder, the guide and the cards) and the
// width scale on the product page. Plain SVG in currentColor; decorative unless a label is given.
import type { Face, Shape } from './optics';
import { BAND_MAX } from './optics';

// The left lens of each shape in a 64×26 box; the right lens is its mirror image.
const LENS: Record<Shape, string> = {
  round: 'M15.5 4.5a8.6 8.6 0 1 1 0 17.2a8.6 8.6 0 1 1 0-17.2Z',
  oval: 'M15.5 6c6.6 0 11.4 2.8 11.4 7s-4.8 7.4-11.4 7.4S4.1 17.2 4.1 13 8.9 6 15.5 6Z',
  square: 'M7 4.5h17a3 3 0 0 1 3 3v11a3.5 3.5 0 0 1-3.5 3.5h-16A3.5 3.5 0 0 1 4 18.5v-11a3 3 0 0 1 3-3Z',
  rectangle: 'M6.5 7.5h18a3 3 0 0 1 3 3v6.5a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 17v-6.5a3 3 0 0 1 3-3Z',
  'cat-eye': 'M3 7.5C9 4.2 19 4.4 27.5 7.8c.2 6.6-3.4 12.7-10.2 12.7C9.3 20.5 5 15 3 7.5Z',
  aviator: 'M4 6.2h23c.6 7.8-3 15.8-10.4 15.8C9 22 3.4 15.6 4 6.2Z',
  browline: 'M4 8.5h23.5c.4 7-3.6 12.5-11.7 12.5S3.6 15.5 4 8.5Z',
};
const BRIDGE: Record<Shape, string> = {
  round: 'M24 10.5q8-4 16 0', oval: 'M26.8 11q5.2-3.4 10.4 0', square: 'M27 9.5q5-3.2 10 0', rectangle: 'M27.5 11q4.5-3 9 0',
  'cat-eye': 'M27.5 9.5q4.5-2.6 9 0', aviator: 'M27 7h10M27 10q5-2.4 10 0', browline: 'M27.5 9q4.5-2.6 9 0',
};

export function FrameGlyph({ shape, className, label }: { shape: Shape; className?: string; label?: string }) {
  return (
    <svg viewBox="0 0 64 26" className={className} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" strokeLinecap="round"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <path d={LENS[shape]} />
      <path d={LENS[shape]} transform="matrix(-1 0 0 1 64 0)" />
      <path d={BRIDGE[shape]} />
      {shape === 'browline' && <path d="M3.5 8.5h57" strokeWidth={3.4} />}
      <path d="M3.4 8.6 1 7.4M60.6 8.6 63 7.4" />
    </svg>
  );
}

/** A 110–160 mm scale with the three width bands and a pin at this frame's width. */
export function WidthScale({ mm, lang }: { mm: number; lang: 'ar' | 'en' }) {
  const lo = 110, hi = 160;
  const x = (v: number) => ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100;
  const ticks = Array.from({ length: (hi - lo) / 2 + 1 }, (_, i) => lo + i * 2);
  // The scale reads left to right in millimetres in both languages, like a ruler.
  return (
    <div dir="ltr" className="relative select-none pt-7" aria-hidden="true">
      <div className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-sm bg-fg px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-bg" style={{ left: `${x(mm)}%` }}>
        {mm} {lang === 'ar' ? 'مم' : 'mm'}
      </div>
      <div className="absolute top-[22px] h-2 w-px -translate-x-1/2 bg-fg" style={{ left: `${x(mm)}%` }} />
      <div className="relative flex h-2 overflow-hidden rounded-sm">
        <span className="h-full bg-brand-100 dark:bg-brand-900/60" style={{ width: `${x(BAND_MAX.narrow + 0.5)}%` }} />
        <span className="h-full bg-brand-200 dark:bg-brand-800/70" style={{ width: `${x(BAND_MAX.medium + 0.5) - x(BAND_MAX.narrow + 0.5)}%` }} />
        <span className="h-full flex-1 bg-brand-300 dark:bg-brand-700/70" />
      </div>
      <div className="relative h-2">
        {ticks.map((t) => <span key={t} className={`absolute top-0 w-px bg-border ${t % 10 === 0 ? 'h-2 bg-muted' : 'h-1'}`} style={{ left: `${x(t)}%` }} />)}
      </div>
      <div className="relative h-4 text-[10px] tabular-nums text-muted">
        {[110, 120, 130, 140, 150, 160].map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${x(t)}%` }}>{t}</span>)}
      </div>
    </div>
  );
}

const FACE: Record<Face, string> = {
  round: 'M12 3.5c5.2 0 9 4.6 9 10.8S17.6 26.5 12 26.5 3 20.6 3 14.3 6.8 3.5 12 3.5Z',
  oval: 'M12 2.5c4.6 0 7.6 5 7.6 11.4S16.4 27.5 12 27.5 4.4 20.4 4.4 13.9 7.4 2.5 12 2.5Z',
  square: 'M6.5 3.5h11a3 3 0 0 1 3 3v12c0 4.4-4 8-8.5 8s-8.5-3.6-8.5-8v-12a3 3 0 0 1 3-3Z',
  heart: 'M4 4.5c3.2-1.6 6-.6 8 1.2 2-1.8 4.8-2.8 8-1.2.6 6-.6 12-3.2 16.2-1.4 2.4-3 4.8-4.8 4.8s-3.4-2.4-4.8-4.8C4.6 16.5 3.4 10.5 4 4.5Z',
  long: 'M12 1.5c3.8 0 6.6 4.6 6.6 10.4v6.2c0 5.8-2.8 10.4-6.6 10.4s-6.6-4.6-6.6-10.4v-6.2C5.4 6.1 8.2 1.5 12 1.5Z',
};
export function FaceGlyph({ face, className }: { face: Face; className?: string }) {
  return (
    <svg viewBox="0 0 24 30" className={className} fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
      <path d={FACE[face]} />
      <path d="M8.5 13.5h2M13.5 13.5h2M10.5 21q1.5 1 3 0" strokeLinecap="round" />
    </svg>
  );
}
