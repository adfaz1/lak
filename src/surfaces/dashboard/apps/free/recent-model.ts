// Recently viewed (free app «recent»): rules only. The list lives in the visitor's own browser (localStorage) and
// nowhere else: no server, no customer record, nothing the merchant can read per person. Reading and writing are
// guarded, so a private window or blocked storage simply shows nothing.
export interface RecentSettings {
  /** How many products the row shows (4–12). */
  max: number;
  home: boolean;
  product: boolean;
  /** Leave out products that are sold out. */
  hideOut: boolean;
}
export const RECENT_DEFAULTS: RecentSettings = { max: 8, home: true, product: true, hideOut: false };
export const RECENT_KEY = 'lak.store.recent.v1';
/** Kept on the device: at most this many ids, each for at most 30 days. */
export const KEEP = 20;
export const KEEP_DAYS = 30;

export type RecentError = 'max' | 'where';
export function recentProblems(s: RecentSettings): RecentError[] {
  const out: RecentError[] = [];
  if (!Number.isInteger(s.max) || s.max < 4 || s.max > 12) out.push('max');
  if (!s.home && !s.product) out.push('where');
  return out;
}

export interface Seen { id: string; at: number }
/** Put a view at the front, drop the older view of the same product, keep the newest KEEP within KEEP_DAYS. */
export function pushSeen(list: Seen[], id: string, now: number): Seen[] {
  return [{ id, at: now }, ...list.filter((x) => x.id !== id)].filter((x) => now - x.at <= KEEP_DAYS * 86_400_000).slice(0, KEEP);
}
/** Parse what was stored; anything malformed reads as an empty list. */
export function parseSeen(raw: string | null): Seen[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? v.filter((x): x is Seen => !!x && typeof (x as Seen).id === 'string' && typeof (x as Seen).at === 'number') : [];
  } catch { return []; }
}
/** The row to show: products still in the store, not the current one, sold-out ones left out when asked. */
export function recentRow<P extends { id: string }>(list: Seen[], products: P[], s: Pick<RecentSettings, 'max' | 'hideOut'>, opts: { exclude?: string; inStock?: (p: P) => boolean } = {}): P[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  return list.flatMap((x) => { const p = byId.get(x.id); return p && x.id !== opts.exclude && (!s.hideOut || !opts.inStock || opts.inStock(p)) ? [p] : []; }).slice(0, s.max);
}

/** Guarded device storage (localStorage only). Returns [] / false when storage is unavailable. */
export function readSeen(storage: Pick<Storage, 'getItem'> | undefined = safeLocal()): Seen[] {
  try { return parseSeen(storage?.getItem(RECENT_KEY) ?? null); } catch { return []; }
}
export function writeSeen(list: Seen[], storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = safeLocal()): boolean {
  try {
    if (!storage) return false;
    if (list.length) storage.setItem(RECENT_KEY, JSON.stringify(list)); else storage.removeItem(RECENT_KEY);
    return true;
  } catch { return false; }
}
function safeLocal(): Storage | undefined {
  try { return typeof window === 'undefined' ? undefined : window.localStorage; } catch { return undefined; }
}
