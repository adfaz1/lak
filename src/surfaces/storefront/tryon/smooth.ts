// Landmark smoothing: the One Euro filter (Casiez, Roussel & Vogel, CHI 2012). Slow head movement is smoothed hard
// (no jitter on a still face); fast movement lowers the smoothing so the make-up keeps up instead of lagging.

const alpha = (cutoff: number, dt: number) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); };

export interface OneEuroOptions { minCutoff: number; beta: number; dCutoff: number }
export const ONE_EURO_DEFAULTS: OneEuroOptions = { minCutoff: 1.2, beta: 8, dCutoff: 1 };

/** One scalar signal. `filter(value, tSeconds)`. */
export class OneEuro {
  private x: number | null = null;
  private dx = 0;
  private t = 0;
  constructor(private o: OneEuroOptions = ONE_EURO_DEFAULTS) {}
  reset() { this.x = null; this.dx = 0; }
  filter(v: number, t: number): number {
    if (this.x === null || t <= this.t) { this.x = v; this.t = t; this.dx = 0; return v; }
    const dt = t - this.t;
    this.t = t;
    const d = (v - this.x) / dt;
    this.dx += alpha(this.o.dCutoff, dt) * (d - this.dx);
    const cutoff = this.o.minCutoff + this.o.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (v - this.x);
    return this.x;
  }
}

/**
 * A whole face: one filter per coordinate. Landmarks are normalised (0–1), so `beta` is scaled up to react to
 * movements measured in image fractions. A jump larger than `jump` (a new face, a cut) resets the filters.
 */
export class LandmarkSmoother {
  private fs: OneEuro[] = [];
  private last: { x: number; y: number }[] | null = null;
  constructor(private o: OneEuroOptions = ONE_EURO_DEFAULTS, private jump = 0.12) {}
  reset() { this.fs = []; this.last = null; }
  apply<T extends { x: number; y: number; z?: number }>(pts: T[], tMs: number): T[] {
    const t = tMs / 1000;
    if (this.last && this.last.length === pts.length) {
      const moved = Math.hypot(pts[1].x - this.last[1].x, pts[1].y - this.last[1].y);
      if (moved > this.jump) this.reset();
    }
    if (this.fs.length !== pts.length * 3) this.fs = Array.from({ length: pts.length * 3 }, () => new OneEuro(this.o));
    const out = pts.map((p, i) => ({ ...p, x: this.fs[i * 3].filter(p.x, t), y: this.fs[i * 3 + 1].filter(p.y, t), z: this.fs[i * 3 + 2].filter(p.z ?? 0, t) }));
    this.last = out.map((p) => ({ x: p.x, y: p.y }));
    return out;
  }
}
