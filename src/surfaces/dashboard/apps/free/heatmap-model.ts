// Visitor behaviour free app (heatmap): pure rules. What is recorded (a click's page, position as a share of the page
// width/height, a short label of the clicked element — never typed values), how rage and dead clicks are told apart,
// sampling and excluded pages, the caps that keep the session store small, and every aggregation the screen shows.
// Recording happens in heatmap-runtime.ts from real clicks and scrolls in this browser's store visits.

export type PageKind = 'home' | 'listing' | 'product' | 'cart' | 'checkout' | 'account' | 'order' | 'content' | 'other';
export const PAGE_KINDS: PageKind[] = ['home', 'listing', 'product', 'cart', 'checkout', 'account', 'order', 'content', 'other'];
export type Device = 'phone' | 'desktop';

export interface HeatmapSettings extends Record<string, unknown> {
  /** Share of visitor sessions recorded, in percent. */
  sample: 100 | 50 | 25 | 10;
  /** Page kinds never recorded. */
  exclude: PageKind[];
}
export const HEATMAP_DEFAULTS: HeatmapSettings = { sample: 100, exclude: [] };
export const SAMPLES: HeatmapSettings['sample'][] = [100, 50, 25, 10];

export interface HmClick {
  id: string;
  sid: string;
  view: string;
  page: string;
  /** Position as a share (0–1) of the page's full width and height, from the physical left/top. */
  x: number;
  y: number;
  device: Device;
  /** Short label of the clicked element (its text, aria-label or kind), never a typed value. */
  label: string;
  rage?: boolean;
  dead?: boolean;
  at: number;
}
export interface HmView {
  id: string;
  sid: string;
  page: string;
  device: Device;
  at: number;
  /** Last activity on this page view (ms). */
  last: number;
  /** Deepest point seen, as a share (0–1) of the page height. */
  depth: number;
}
export interface HmData { clicks: HmClick[]; views: HmView[] }
export const EMPTY_HM: HmData = { clicks: [], views: [] };
/** Caps: oldest records drop first. */
export const MAX_CLICKS = 3000;
export const MAX_VIEWS = 800;

/** Store path (after `/store`) → its kind. */
export function pageKind(path: string): PageKind {
  const [a] = path.replace(/^\/+/, '').split(/[/?#]/);
  switch (a) {
    case '': case undefined: return 'home';
    case 'c': case 'search': return 'listing';
    case 'p': return 'product';
    case 'cart': return 'cart';
    case 'checkout': return 'checkout';
    case 'account': return 'account';
    case 'order': case 'track': case 'returns': case 'confirm': return 'order';
    case 'page': case 'blog': case 'lp': return 'content';
    default: return 'other';
  }
}
/** The page key recorded: path only (no query, so no codes or search terms), lower-cased, no trailing slash. */
export function pageKey(path: string): string {
  const p = `/${path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '')}`.toLowerCase();
  return pageKind(p) === 'listing' && p.startsWith('/search') ? '/search' : p;
}
export const isExcluded = (path: string, s: Pick<HeatmapSettings, 'exclude'>) => s.exclude.includes(pageKind(path));

/** Stable per-session decision: the same session is either always recorded or never. */
export function sampled(sid: string, rate: number): boolean {
  if (rate >= 100) return true;
  if (rate <= 0) return false;
  let h = 2166136261;
  for (let i = 0; i < sid.length; i++) { h ^= sid.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 100) < rate;
}

export const deviceFor = (viewportWidth: number): Device => (viewportWidth < 768 ? 'phone' : 'desktop');

/**
 * Clean an element's label: collapse spaces, keep at most 60 characters, and mask any run of 6+ digits (a phone,
 * card or order number shown on the page) so no personal number is stored.
 */
export function cleanLabel(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim().replace(/[0-9٠-٩][0-9٠-٩ -]{4,}[0-9٠-٩]/g, (m) => (m.replace(/[^0-9٠-٩]/g, '').length >= 6 ? '••••' : m));
  return t.length > 60 ? `${t.slice(0, 59)}…` : t;
}

export interface Tap { t: number; x: number; y: number }
/** A rage click: this click and at least `min - 1` earlier ones within `ms` and within `radius` px of it. */
export function isRage(recent: Tap[], c: Tap, ms = 700, radius = 30, min = 3): boolean {
  const near = recent.filter((r) => c.t - r.t >= 0 && c.t - r.t <= ms && Math.hypot(r.x - c.x, r.y - c.y) <= radius);
  return near.length + 1 >= min;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
/** Share of the page at (x, y) px, given the page's full size. */
export const share = (px: number, total: number) => clamp01(total > 0 ? px / total : 0);

export function addClick(d: HmData, c: HmClick): HmData {
  return { ...d, clicks: [...d.clicks, { ...c, x: clamp01(c.x), y: clamp01(c.y) }].slice(-MAX_CLICKS) };
}
export function addView(d: HmData, v: HmView): HmData {
  if (d.views.some((x) => x.id === v.id)) return d;
  return { ...d, views: [...d.views, { ...v, depth: clamp01(v.depth) }].slice(-MAX_VIEWS) };
}
/** Raise a view's depth (never lowers it) and its last activity. */
export function touchView(d: HmData, id: string, depth: number, now: number): HmData {
  const v = d.views.find((x) => x.id === id);
  if (!v) return d;
  const nd = Math.max(v.depth, clamp01(depth));
  if (nd === v.depth && now - v.last < 1000) return d;
  return { ...d, views: d.views.map((x) => (x.id === id ? { ...x, depth: nd, last: Math.max(x.last, now) } : x)) };
}
/** Merge records from another tab (same ids are kept once, newest wins for views). */
export function merge(a: HmData, b: HmData): HmData {
  const ids = new Set(a.clicks.map((c) => c.id));
  const clicks = [...a.clicks, ...b.clicks.filter((c) => !ids.has(c.id))].sort((x, y) => x.at - y.at).slice(-MAX_CLICKS);
  const vm = new Map(a.views.map((v) => [v.id, v]));
  for (const v of b.views) { const o = vm.get(v.id); vm.set(v.id, o ? { ...o, depth: Math.max(o.depth, v.depth), last: Math.max(o.last, v.last) } : v); }
  const views = [...vm.values()].sort((x, y) => x.at - y.at).slice(-MAX_VIEWS);
  return { clicks, views };
}

// ---- Aggregations for the screen ----

export interface PageRow { page: string; views: number; clicks: number; rage: number; dead: number }
/** Every recorded page with its counts, most viewed first. */
export function pages(d: HmData): PageRow[] {
  const m = new Map<string, PageRow>();
  const row = (p: string) => m.get(p) ?? (m.set(p, { page: p, views: 0, clicks: 0, rage: 0, dead: 0 }), m.get(p)!);
  for (const v of d.views) row(v.page).views++;
  for (const c of d.clicks) { const r = row(c.page); r.clicks++; if (c.rage) r.rage++; if (c.dead) r.dead++; }
  return [...m.values()].sort((a, b) => b.views - a.views || b.clicks - a.clicks || a.page.localeCompare(b.page));
}

const pick = <T extends { page: string; device: Device }>(xs: T[], page: string, device?: Device) => xs.filter((x) => x.page === page && (!device || x.device === device));

/** Click density on a cols × rows grid over the page (counts per cell, row-major from the top-left). */
export function clickGrid(d: HmData, page: string, device: Device | undefined, cols = 12, rows = 24): { cells: number[]; max: number; n: number } {
  const cells = new Array<number>(cols * rows).fill(0);
  const cs = pick(d.clicks, page, device);
  for (const c of cs) {
    const i = Math.min(rows - 1, Math.floor(c.y * rows)) * cols + Math.min(cols - 1, Math.floor(c.x * cols));
    cells[i]++;
  }
  return { cells, max: Math.max(0, ...cells), n: cs.length };
}

export const DEPTHS = [25, 50, 75, 100] as const;
/** Share of page views (0–1) that reached each depth. 100% counts views that reached 95% or more (page footers). */
export function scrollReach(d: HmData, page: string, device?: Device): { at: (typeof DEPTHS)[number]; n: number; share: number }[] {
  const vs = pick(d.views, page, device);
  return DEPTHS.map((at) => {
    const need = at === 100 ? 0.95 : at / 100;
    const n = vs.filter((v) => v.depth >= need - 1e-9).length;
    return { at, n, share: vs.length ? n / vs.length : 0 };
  });
}
export const viewsOf = (d: HmData, page: string, device?: Device) => pick(d.views, page, device).length;

/** Most clicked elements on a page, by label. */
export function topElements(d: HmData, page: string, device?: Device, n = 8): { label: string; clicks: number; share: number }[] {
  const cs = pick(d.clicks, page, device);
  const m = new Map<string, number>();
  for (const c of cs) m.set(c.label, (m.get(c.label) ?? 0) + 1);
  return [...m.entries()].map(([label, clicks]) => ({ label, clicks, share: cs.length ? clicks / cs.length : 0 }))
    .sort((a, b) => b.clicks - a.clicks || a.label.localeCompare(b.label)).slice(0, n);
}

export interface Problem { kind: 'rage' | 'dead'; page: string; label: string; count: number; sessions: number; last: number }
/** Rage and dead clicks grouped by page and element, worst first. A click both rage and dead counts as rage. */
export function problems(d: HmData, page?: string): Problem[] {
  const m = new Map<string, Problem & { sids: Set<string> }>();
  for (const c of d.clicks) {
    if (page && c.page !== page) continue;
    const kind = c.rage ? 'rage' : c.dead ? 'dead' : null;
    if (!kind) continue;
    const k = `${kind}|${c.page}|${c.label}`;
    const p = m.get(k) ?? { kind, page: c.page, label: c.label, count: 0, sessions: 0, last: 0, sids: new Set<string>() };
    p.count++; p.sids.add(c.sid); p.last = Math.max(p.last, c.at);
    m.set(k, p);
  }
  return [...m.values()].map(({ sids, ...p }) => ({ ...p, sessions: sids.size }))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'rage' ? -1 : 1) || b.count - a.count || b.last - a.last);
}

export interface Trail { sid: string; steps: string[]; start: number; end: number; ms: number; clicks: number; problems: number; device: Device }
/** Each session's page sequence (consecutive repeats kept: a reload is a step), newest session first. */
export function trails(d: HmData): Trail[] {
  const m = new Map<string, HmView[]>();
  for (const v of d.views) (m.get(v.sid) ?? (m.set(v.sid, []), m.get(v.sid)!)).push(v);
  return [...m.entries()].map(([sid, vs]) => {
    vs.sort((a, b) => a.at - b.at);
    const cs = d.clicks.filter((c) => c.sid === sid);
    const start = vs[0].at;
    const end = Math.max(...vs.map((v) => v.last), ...cs.map((c) => c.at));
    return { sid, steps: vs.map((v) => v.page), start, end, ms: Math.max(0, end - start), clicks: cs.length, problems: cs.filter((c) => c.rage || c.dead).length, device: vs[vs.length - 1].device };
  }).sort((a, b) => b.start - a.start);
}

/** Headline counts. */
export function totals(d: HmData) {
  return {
    views: d.views.length,
    clicks: d.clicks.length,
    rage: d.clicks.filter((c) => c.rage).length,
    dead: d.clicks.filter((c) => c.dead && !c.rage).length,
    sessions: new Set(d.views.map((v) => v.sid)).size,
  };
}

/** Duration as m:ss. */
export const dur = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
