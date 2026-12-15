// Shoppable videos & stories (free app «videoshop»): rules only. The merchant uploads short clips (checked here for
// type, size, length and shape), tags each with up to 4 of their products, orders them, and chooses where they show:
// a stories strip on the home page, «Watch it» on the product pages of tagged products, and a strip on category pages.
// A TikTok or Instagram link is only kept as an outbound «view on …» button: nothing is imported from those platforms.
// Player navigation (next/previous, swipe, keys) and the results tally are pure so they can be tested.

export type Placement = 'home' | 'product' | 'listing';
export type Social = 'tiktok' | 'instagram';

export interface VideoFile { name: string; type: string; bytes: number; w: number; h: number; duration: number }
export interface ShopVideo {
  id: string;
  /** Short caption shown under the story circle; optional. */
  title: string;
  file: VideoFile;
  /** A small JPEG data URL captured from the clip, or '' = none. */
  cover: string;
  /** Tagged products in the order the cards show (0–4). */
  products: string[];
  /** Outbound link to the same clip on TikTok or Instagram; '' = none. */
  link: string;
  /** Hidden videos stay in the list but do not show in the store. */
  on: boolean;
  added: number;
}
export interface VideoSettings {
  videos: ShopVideo[];
  home: boolean;
  product: boolean;
  listing: boolean;
  /** Go on to the next story when one ends. */
  autoNext: boolean;
  /** Start with sound off (browsers block autoplay with sound anyway). */
  muted: boolean;
}
export const VIDEO_DEFAULTS: VideoSettings = { videos: [], home: true, product: true, listing: false, autoNext: true, muted: true };

export const MAX_PRODUCTS = 4;
export const MAX_SECONDS = 90;
export const MAX_MB = 40;
export const MAX_BYTES = MAX_MB * 1024 * 1024;
/** Everything uploaded for this store together (kept in the browser in this preview). */
export const MAX_TOTAL_MB = 250;
export const MAX_VIDEOS = 30;
export const ACCEPT = ['video/mp4', 'video/webm', 'video/quicktime'];
const EXT = /\.(mp4|m4v|webm|mov)$/i;

export type FileProblem = 'type' | 'size' | 'total' | 'count';
/** A picked file before it is read: format (by MIME type, or extension when the browser gives none), size, room left. */
export function fileProblem(f: { name: string; type: string; size: number }, used: { bytes: number; count: number }): FileProblem | null {
  const okType = f.type ? ACCEPT.includes(f.type) : EXT.test(f.name);
  if (!okType) return 'type';
  if (f.size > MAX_BYTES) return 'size';
  if (used.count >= MAX_VIDEOS) return 'count';
  if (used.bytes + f.size > MAX_TOTAL_MB * 1024 * 1024) return 'total';
  return null;
}

export type ClipProblem = 'unreadable' | 'long';
/** After the browser reads the clip: a length it could not read (or 0) is unreadable; over 90 seconds is too long. */
export function clipProblem(duration: number, w: number, h: number): ClipProblem | null {
  if (!Number.isFinite(duration) || duration <= 0 || !w || !h) return 'unreadable';
  if (duration > MAX_SECONDS + 0.5) return 'long';
  return null;
}

export type Shape = 'vertical' | 'square' | 'horizontal';
/** Stories are watched full-screen on phones: vertical (taller than 5:4) is best; wide clips get black bars. */
export function shapeOf(w: number, h: number): Shape {
  if (!w || !h) return 'square';
  const r = h / w;
  if (r >= 1.25) return 'vertical';
  if (r > 0.8) return 'square';
  return 'horizontal';
}

/** Where to grab the cover frame: about a tenth into the clip, at least half a second, never past the end. */
export const coverTime = (duration: number) => (Number.isFinite(duration) && duration > 0 ? Math.min(Math.max(0.5, duration * 0.1), Math.max(0, duration - 0.1)) : 0);

/** A TikTok or Instagram link to the same clip, normalised; null when it is not one. */
export function socialLink(raw: string): { kind: Social; url: string } | null {
  const s = raw.trim();
  if (!s) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  const path = u.pathname.replace(/\/+$/, '');
  if ((host === 'tiktok.com' && /^\/@[^/]+\/video\/\d+$/.test(path)) || ((host === 'vm.tiktok.com' || host === 'vt.tiktok.com') && /^\/[A-Za-z0-9]+$/.test(path))) return { kind: 'tiktok', url: `https://${host === 'tiktok.com' ? 'www.tiktok.com' : host}${path}` };
  if (host === 'instagram.com' && /^\/(reel|reels|p|tv)\/[A-Za-z0-9_-]+$/.test(path)) return { kind: 'instagram', url: `https://www.instagram.com${path}/` };
  return null;
}

export type VideoIssue = 'too-many' | 'no-products' | 'gone' | 'bad-link' | 'missing-file';
/** What to tell the merchant about one video. `too-many` and `bad-link` block saving; the rest are warnings. */
export function videoIssues(v: ShopVideo, productExists: (id: string) => boolean, fileExists: (id: string) => boolean): VideoIssue[] {
  const out: VideoIssue[] = [];
  if (v.products.length > MAX_PRODUCTS) out.push('too-many');
  if (!v.products.length) out.push('no-products');
  if (v.products.some((p) => !productExists(p))) out.push('gone');
  if (v.link && !socialLink(v.link)) out.push('bad-link');
  if (!fileExists(v.id)) out.push('missing-file');
  return out;
}
export const BLOCKING: VideoIssue[] = ['too-many', 'bad-link'];

export type SettingsError = 'where' | 'video';
export function videoProblems(s: VideoSettings, productExists: (id: string) => boolean, fileExists: (id: string) => boolean): SettingsError[] {
  const out: SettingsError[] = [];
  if (!s.home && !s.product && !s.listing) out.push('where');
  if (s.videos.some((v) => videoIssues(v, productExists, fileExists).some((i) => BLOCKING.includes(i)))) out.push('video');
  return out;
}

/** Move a video up (-1) or down (+1) in the order; out of range = unchanged. */
export function moveVideo<T>(list: T[], i: number, dir: -1 | 1): T[] {
  const j = i + dir;
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return list;
  const n = [...list];
  [n[i], n[j]] = [n[j], n[i]];
  return n;
}

/** Tag or untag a product (max 4; a fifth is refused). */
export function toggleProduct(tags: string[], id: string): string[] {
  if (tags.includes(id)) return tags.filter((x) => x !== id);
  return tags.length >= MAX_PRODUCTS ? tags : [...tags, id];
}

/**
 * The videos a placement shows, in the merchant's order: switched on, file available, placement chosen. The product
 * page shows only videos tagged with that product. Tagged products the store no longer sells are dropped from each.
 */
export function videosFor(s: VideoSettings, where: Placement, opts: { productId?: string; sells: (id: string) => boolean; hasFile: (id: string) => boolean }): ShopVideo[] {
  if (!s[where]) return [];
  return (s.videos ?? [])
    .filter((v) => v.on && opts.hasFile(v.id))
    .map((v) => ({ ...v, products: v.products.filter(opts.sells) }))
    .filter((v) => where !== 'product' || (!!opts.productId && v.products.includes(opts.productId)));
}

/* ───────────── Player navigation ───────────── */

/** Next (+1) or previous (-1) story; null past the last = close the player. Before the first stays on the first. */
export function step(i: number, n: number, dir: 1 | -1): number | null {
  if (n <= 0) return null;
  const j = i + dir;
  if (j >= n) return null;
  return Math.max(0, j);
}

export type NavAction = 'next' | 'prev' | 'close' | null;
/**
 * A swipe on the player. Horizontal: towards the reading end goes forward (left in English, right in Arabic, like
 * turning a page). A clear downward swipe closes. Short or diagonal moves do nothing (taps are handled apart).
 */
export function swipeAction(dx: number, dy: number, rtl: boolean, min = 50): NavAction {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ay > min * 1.5 && ay > ax * 1.5 && dy > 0) return 'close';
  if (ax < min || ax < ay * 1.2) return null;
  const forward = rtl ? dx > 0 : dx < 0;
  return forward ? 'next' : 'prev';
}
/** A tap on the player's start or end third (in reading direction) goes back or forward; the middle pauses. */
export function tapAction(x: number, width: number, rtl: boolean): 'next' | 'prev' | 'toggle' {
  if (width <= 0) return 'toggle';
  const f = x / width;
  const startSide = rtl ? f > 2 / 3 : f < 1 / 3;
  const endSide = rtl ? f < 1 / 3 : f > 2 / 3;
  return startSide ? 'prev' : endSide ? 'next' : 'toggle';
}
/** Keys in the player. Arrows follow the screen direction (in Arabic the left arrow is forward). */
export function keyAction(key: string, rtl: boolean): NavAction | 'toggle' | 'mute' {
  if (key === 'Escape') return 'close';
  if (key === 'ArrowRight') return rtl ? 'prev' : 'next';
  if (key === 'ArrowLeft') return rtl ? 'next' : 'prev';
  if (key === ' ' || key === 'k') return 'toggle';
  if (key === 'm') return 'mute';
  return null;
}
/** Progress 0–100 of the current clip. */
export const progressPct = (t: number, duration: number) => (duration > 0 && Number.isFinite(t) ? Math.min(100, Math.max(0, (t / duration) * 100)) : 0);
/** Counts as watched to the end at 95% (players often stop a frame short). */
export const completed = (t: number, duration: number) => duration > 0 && t / duration >= 0.95;

/* ───────────── Results ───────────── */

export interface VideoLog { plays: Record<string, number>; completes: Record<string, number>; adds: Record<string, number> }
export const EMPTY_LOG: VideoLog = { plays: {}, completes: {}, adds: {} };
export type VideoEvent = 'plays' | 'completes' | 'adds';
export const logEvent = (l: VideoLog, e: VideoEvent, videoId: string): VideoLog => ({ ...l, [e]: { ...l[e], [videoId]: (l[e][videoId] ?? 0) + 1 } });

export interface VideoStat { id: string; plays: number; completes: number; adds: number; completion: number | null }
/** Per video and in total; completion rate is null until a video was played. */
export function videoStats(l: VideoLog, videos: { id: string }[]): { rows: VideoStat[]; plays: number; completes: number; adds: number; completion: number | null } {
  const rows = videos.map((v) => {
    const plays = l.plays[v.id] ?? 0, completes = l.completes[v.id] ?? 0, adds = l.adds[v.id] ?? 0;
    return { id: v.id, plays, completes, adds, completion: plays ? Math.min(1, completes / plays) : null };
  });
  const plays = rows.reduce((s, r) => s + r.plays, 0), completes = rows.reduce((s, r) => s + r.completes, 0), adds = rows.reduce((s, r) => s + r.adds, 0);
  return { rows, plays, completes, adds, completion: plays ? Math.min(1, completes / plays) : null };
}

/** "0:42" / "1:05". */
export const clock = (sec: number) => { const s = Math.max(0, Math.round(sec)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** "3.4 MB". */
export const mb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`);
