// Pure helpers for «أتيليه» (no React): which real products complete a look, the size chosen in the URL, colour dots.

interface Piece { id: string; cat: string }

/**
 * Pieces that complete a look around `anchor`: in stock, never the anchor itself, one per category first (categories
 * other than the anchor's before its own), photographed pieces before the rest, keeping the pool's order otherwise.
 */
export function lookPieces<T extends Piece>(anchor: Piece | undefined, pool: T[], n: number, opts: { hasPhoto: (id: string) => boolean; soldOut: (p: T) => boolean }): T[] {
  if (n <= 0) return [];
  const cands = pool.filter((p) => p.id !== anchor?.id && !opts.soldOut(p));
  const ranked = cands
    .map((p, i) => ({ p, i, other: anchor && p.cat === anchor.cat ? 1 : 0, photo: opts.hasPhoto(p.id) ? 0 : 1 }))
    .sort((a, b) => a.other - b.other || a.photo - b.photo || a.i - b.i);
  const out: T[] = [];
  const seen = new Set<string>();
  for (const r of ranked) if (out.length < n && !seen.has(r.p.cat)) { out.push(r.p); seen.add(r.p.cat); }
  for (const r of ranked) if (out.length < n && !out.includes(r.p)) out.push(r.p);
  return out;
}

/** The `size` the shopper picked, read from a hash route such as "#/store/p/p1?color=black&size=M". */
export function sizeFromHash(hash: string): string | undefined {
  const q = hash.split('?')[1];
  if (!q) return undefined;
  const v = new URLSearchParams(q).get('size');
  return v?.trim() || undefined;
}

/** Same size label, ignoring case and spaces ("xl" = "XL "). */
export const sameSize = (a: string | undefined, b: string) => !!a && a.trim().toUpperCase() === b.trim().toUpperCase();

/** Colour dots for a card: at most `max` shown, the rest counted. */
export function dots<T>(colors: T[], max = 4): { shown: T[]; more: number } {
  const m = Math.max(0, max);
  return { shown: colors.slice(0, m), more: Math.max(0, colors.length - m) };
}
