// Pure maths for the LAK charts: a readable value axis, short axis labels in both languages, and a line that never
// swings past the real values (monotone cubic, Fritsch–Carlson). No React; tested in chart-math.test.ts.

/** «Nice» axis ticks from 0 to at least `max`: steps of 1, 2, 2.5 or 5 × 10ⁿ, `count` intervals at most. */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s * count >= max) ?? 10 * mag;
  const n = Math.max(1, Math.ceil(max / step - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => Math.round(i * step * 1e6) / 1e6);
}

const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, ''));

/**
 * Short axis label: 5k / 10k / 1.2M in English; «5 آلاف» / «15 ألف» / «1.2 مليون» in Arabic. Latin digits in both
 * languages, like every other number on the dashboard.
 */
export function compactNumber(v: number, lang: 'ar' | 'en'): string {
  const a = Math.abs(v), sign = v < 0 ? '−' : '';
  if (a < 1000) return sign + trim(Math.round(a * 10) / 10);
  if (lang === 'en') return sign + (a < 1e6 ? `${trim(Math.round(a / 100) / 10)}k` : `${trim(Math.round(a / 1e5) / 10)}M`);
  const big = a >= 1e6;
  const n = big ? Math.round(a / 1e5) / 10 : Math.round(a / 100) / 10;
  if (!big) {
    if (n === 1) return `${sign}ألف`;
    if (n === 2) return `${sign}ألفان`;
    return `${sign}${trim(n)} ${Number.isInteger(n) && n >= 3 && n <= 10 ? 'آلاف' : 'ألف'}`;
  }
  if (n === 1) return `${sign}مليون`;
  return `${sign}${trim(n)} ${Number.isInteger(n) && n >= 3 && n <= 10 ? 'ملايين' : 'مليون'}`;
}

type Pt = readonly [number, number];

/**
 * SVG path through the points with a monotone cubic (Fritsch–Carlson): between two neighbours the curve stays inside
 * their value range, so it never dips below a real low or peaks above a real high the way a plain smooth curve does.
 */
export function monotonePath(pts: Pt[]): string {
  const n = pts.length;
  if (!n) return '';
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx = pts.slice(1).map((p, i) => p[0] - pts[i][0]);
  const s = pts.slice(1).map((p, i) => (dx[i] ? (p[1] - pts[i][1]) / dx[i] : 0));
  const m = pts.map((_, i) => (i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : (s[i - 1] + s[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (s[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / s[i], b = m[i + 1] / s[i];
    const h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * s[i]; m[i + 1] = t * b * s[i]; }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3;
    d += ` C${x0 + h},${y0 + m[i] * h} ${x1 - h},${y1 - m[i + 1] * h} ${x1},${y1}`;
  }
  return d;
}

/** Control points of a path made by monotonePath, for tests: [c1y, c2y] per segment. */
export function controlYs(d: string): [number, number][] {
  return [...d.matchAll(/C[\d.e-]+,([\d.e-]+) [\d.e-]+,([\d.e-]+)/g)].map((x) => [Number(x[1]), Number(x[2])]);
}

/** Change in percent with one decimal; null when there is nothing fair to compare with. */
export function changePct(cur: number | null | undefined, prev: number | null | undefined): number | null {
  if (cur == null || prev == null || prev === 0) return null;
  return Math.round(((cur - prev) * 1000) / prev) / 10;
}
