// «خزف» pure logic: an honest stock line from the product's real stock, and the journal excerpt.

export interface Text { ar: string; en: string }
/** Pieces left at or below this count are called out. Above it, nothing is said. */
export const FEW = 3;

export type StockNote =
  | { kind: 'out' }
  | { kind: 'one' }
  | { kind: 'few'; n: number }
  | { kind: 'some-options' }
  | null;

/**
 * What the shopper is told about stock, from real numbers only:
 * - every variant at 0 → out;
 * - one piece left in total → one; 2..FEW in total → few (the real count);
 * - plenty overall, but some options already gone → some-options;
 * - otherwise nothing (no invented urgency).
 */
export function stockNote(p: { variants: { stock: number }[] }): StockNote {
  const vs = p.variants;
  if (!vs.length) return null;
  const left = vs.reduce((n, v) => n + Math.max(0, v.stock), 0);
  if (left <= 0) return { kind: 'out' };
  if (left === 1) return { kind: 'one' };
  if (left <= FEW) return { kind: 'few', n: left };
  if (vs.length > 1 && vs.some((v) => v.stock <= 0)) return { kind: 'some-options' };
  return null;
}

export function stockText(n: StockNote): Text | null {
  if (!n) return null;
  switch (n.kind) {
    case 'out': return { ar: 'نفدت هذه القطعة', en: 'This piece is gone' };
    case 'one': return { ar: 'بقيت قطعة واحدة', en: 'One piece left' };
    case 'few': return { ar: `بقيت ${n.n} قطع`, en: `${n.n} pieces left` };
    case 'some-options': return { ar: 'بعض الخيارات نفدت', en: 'Some options are gone' };
  }
}

/** A short excerpt: whole words up to `max` characters, with an ellipsis when cut. */
export function excerpt(s: string | undefined, max = 220): string {
  const t = (s ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const i = cut.lastIndexOf(' ');
  return `${(i > max * 0.6 ? cut.slice(0, i) : cut).replace(/[\s،,.;:–-]+$/, '')}…`;
}
