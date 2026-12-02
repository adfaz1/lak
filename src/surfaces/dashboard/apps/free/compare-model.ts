// Compare products (free app «compare»): rules only. Shoppers pick up to the merchant's maximum (2–4) and see them
// side by side on /store/compare, row by row from the real catalogue: price, availability, options, brand, the
// merchant's own product fields, weight and returns. Rows where every product is the same can be hidden.
import type { L } from '../../../merchant/domain';

export type CompareRow = 'price' | 'stock' | 'colors' | 'sizes' | 'brand' | 'attrs' | 'weight' | 'returns';
export const COMPARE_ROWS: CompareRow[] = ['price', 'stock', 'colors', 'sizes', 'brand', 'attrs', 'weight', 'returns'];
export interface CompareSettings {
  max: number;
  rows: CompareRow[];
  /** Hide rows where every compared product has the same value. */
  onlyDiff: boolean;
  /** Show the «Compare» button on product cards in lists (the product page always has it). */
  cards: boolean;
}
export const COMPARE_DEFAULTS: CompareSettings = { max: 4, rows: ['price', 'stock', 'colors', 'sizes', 'brand', 'attrs', 'weight', 'returns'], onlyDiff: false, cards: true };

export type CompareError = 'max' | 'rows';
export function compareProblems(s: CompareSettings): CompareError[] {
  const out: CompareError[] = [];
  if (!Number.isInteger(s.max) || s.max < 2 || s.max > 4) out.push('max');
  if (!s.rows.length) out.push('rows');
  return out;
}

/** Add or remove a product. Adding past the maximum does nothing and says so. */
export function toggleCompare(list: string[], id: string, max: number): { list: string[]; full: boolean } {
  if (list.includes(id)) return { list: list.filter((x) => x !== id), full: false };
  if (list.length >= max) return { list, full: true };
  return { list: [...list, id], full: false };
}

/** The minimal product shape the table reads (a store product). */
export interface CompareProduct {
  id: string; name: L; compareAt?: number; colors: string[]; sizes: string[]; weight?: number; returnable?: boolean; digital?: boolean;
  variants: { price: number; stock: number }[];
  x?: { brand?: { name: L }; attrs: { id: string; label: L; value: L }[] };
}
export type Cell = { kind: 'price'; from: number; to: number; compareAt?: number } | { kind: 'text'; value: L | null } | { kind: 'list'; of: 'colors' | 'sizes'; values: string[] } | { kind: 'stock'; state: 'in' | 'low' | 'out' } | { kind: 'bool'; value: boolean | null }
export interface TableRow { id: string; label: L; cells: Cell[]; same: boolean }

const k = (ar: string, en: string): L => ({ ar, en });
const stockState = (p: CompareProduct): 'in' | 'low' | 'out' => {
  const n = p.variants.reduce((a, v) => a + Math.max(0, v.stock), 0);
  return n <= 0 ? 'out' : n <= 3 ? 'low' : 'in';
};
const key = (c: Cell) => JSON.stringify(c);

/** Table rows for the chosen products, in the merchant's order; custom fields become one row each. */
export function compareTable(ps: CompareProduct[], s: Pick<CompareSettings, 'rows' | 'onlyDiff'>): TableRow[] {
  const rows: TableRow[] = [];
  const push = (id: string, label: L, cells: Cell[]) => rows.push({ id, label, cells, same: ps.length > 1 && cells.every((c) => key(c) === key(cells[0])) });
  for (const r of s.rows) {
    if (r === 'price') push(r, k('السعر', 'Price'), ps.map((p) => { const pr = p.variants.map((v) => v.price); return { kind: 'price', from: Math.min(...pr), to: Math.max(...pr), compareAt: p.compareAt }; }));
    if (r === 'stock') push(r, k('التوفر', 'Availability'), ps.map((p) => ({ kind: 'stock', state: stockState(p) })));
    if (r === 'colors' && ps.some((p) => p.colors.length)) push(r, k('الألوان', 'Colours'), ps.map((p) => ({ kind: 'list', of: 'colors', values: p.colors })));
    if (r === 'sizes' && ps.some((p) => p.sizes.length)) push(r, k('المقاسات', 'Sizes'), ps.map((p) => ({ kind: 'list', of: 'sizes', values: p.sizes })));
    if (r === 'brand' && ps.some((p) => p.x?.brand)) push(r, k('العلامة التجارية', 'Brand'), ps.map((p) => ({ kind: 'text', value: p.x?.brand?.name ?? null })));
    if (r === 'weight' && ps.some((p) => p.weight && !p.digital)) push(r, k('الوزن', 'Weight'), ps.map((p) => ({ kind: 'text', value: p.weight && !p.digital ? { ar: `${(p.weight / 1000).toLocaleString('en-US')} كجم`, en: `${(p.weight / 1000).toLocaleString('en-US')} kg` } : null })));
    if (r === 'returns') push(r, k('قابل للإرجاع', 'Returnable'), ps.map((p) => ({ kind: 'bool', value: p.returnable === undefined ? null : p.returnable })));
    if (r === 'attrs') {
      const fields = new Map<string, L>();
      for (const p of ps) for (const a of p.x?.attrs ?? []) if (!fields.has(a.id)) fields.set(a.id, a.label);
      for (const [id, label] of fields) push(`attr:${id}`, label, ps.map((p) => ({ kind: 'text', value: p.x?.attrs.find((a) => a.id === id)?.value ?? null })));
    }
  }
  return s.onlyDiff && ps.length > 1 ? rows.filter((r) => !r.same) : rows;
}

/** Drop ids no longer in the store (archived, hidden) so the list never points at nothing. */
export const liveIds = (list: string[], ids: Set<string>) => list.filter((x) => ids.has(x));
