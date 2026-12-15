// «هدايا» pure helpers: price bands, the gift finder's facets (occasion / recipient from the merchant's own product
// fields, category, budget) and gift-card detection. No React, unit-tested in logic.test.ts.

type L = { ar: string; en: string };
/** What these helpers read from a product (a structural subset of the storefront Product). */
export interface GiftFacts {
  id: string; cat: string; name: L;
  x?: { type?: string; attrs: { id: string; label: L; value: L }[] };
}

/* ───────────── Price bands (halalas, VAT included) ───────────── */

export type BandId = 'u100' | '100-300' | 'o300';
export const BANDS: { id: BandId; min: number; max: number }[] = [
  { id: 'u100', min: 0, max: 9_999 },
  { id: '100-300', min: 10_000, max: 30_000 },
  { id: 'o300', min: 30_001, max: Number.POSITIVE_INFINITY },
];
export const bandOf = (price: number): BandId => (price < 10_000 ? 'u100' : price <= 30_000 ? '100-300' : 'o300');

export interface BandSummary { id: BandId; ids: string[]; low: number; high: number }
/** Bands that hold at least one product, cheapest first, with the real lowest and highest price in each. */
export function bandSummary<P extends GiftFacts>(products: P[], priceOf: (p: P) => number): BandSummary[] {
  return BANDS.map((b) => {
    const ps = products.filter((p) => bandOf(priceOf(p)) === b.id);
    const prices = ps.map(priceOf);
    return { id: b.id, ids: ps.map((p) => p.id), low: Math.min(...prices), high: Math.max(...prices) };
  }).filter((b) => b.ids.length > 0);
}

/* ───────────── Finder facets ───────────── */

const OCCASION = /(occasion|celebration|المناسبة|مناسبة|المناسبات)/i;
const RECIPIENT = /(recipient|for whom|gift for|suitable for|(?:^|\s)لمن(?:\s|$|[؟?:])|المهدى|المُهدى|الهدية لـ?|مناسب\s+لـ?)/i;
export type FacetKind = 'occasion' | 'recipient';
const RE: Record<FacetKind, RegExp> = { occasion: OCCASION, recipient: RECIPIENT };

const split = (s: string) => s.split(/[,،؛;/|]+/).map((x) => x.trim()).filter(Boolean);
const keyOf = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** The values a product carries for a facet (a field labelled occasion / لمن …; "Eid, Graduation" → two values). */
export function facetValues(p: GiftFacts, kind: FacetKind): L[] {
  const a = p.x?.attrs.find((f) => RE[kind].test(f.label.en) || RE[kind].test(f.label.ar));
  if (!a) return [];
  const ar = split(a.value.ar), en = split(a.value.en);
  const n = Math.max(ar.length, en.length);
  return Array.from({ length: n }, (_, i) => ({ ar: ar[i] ?? en[i] ?? '', en: en[i] ?? ar[i] ?? '' }));
}

export interface Facet { key: string; label: L; ids: string[] }
/** Every value of a facet across the catalogue, most-used first; empty when no product has the field. */
export function facetsOf(products: GiftFacts[], kind: FacetKind): Facet[] {
  const by = new Map<string, Facet>();
  for (const p of products) {
    for (const v of facetValues(p, kind)) {
      const key = keyOf(v.en || v.ar);
      const f = by.get(key);
      if (f) { if (!f.ids.includes(p.id)) f.ids.push(p.id); } else by.set(key, { key, label: v, ids: [p.id] });
    }
  }
  return [...by.values()].sort((a, b) => b.ids.length - a.ids.length || a.key.localeCompare(b.key));
}

export interface Pick { occasion?: string; recipient?: string; cat?: string; band?: BandId }
/** Products matching every chosen facet, in the order given, in-stock ones first. */
export function findGifts<P extends GiftFacts>(products: P[], pick: Pick, priceOf: (p: P) => number, soldOut: (p: P) => boolean = () => false): P[] {
  const has = (p: P, kind: FacetKind, key?: string) => !key || facetValues(p, kind).some((v) => keyOf(v.en || v.ar) === key);
  const hits = products.filter((p) => (!pick.cat || p.cat === pick.cat) && (!pick.band || bandOf(priceOf(p)) === pick.band) && has(p, 'occasion', pick.occasion) && has(p, 'recipient', pick.recipient));
  return [...hits.filter((p) => !soldOut(p)), ...hits.filter(soldOut)];
}

/* ───────────── Gift cards ───────────── */

const GIFT_CARD = /(gift ?card|e-?gift|gift voucher|voucher|بطاقة هدي|بطاقة إهداء|بطاقة اهداء|قسيمة|كرت هدي|بطاقة شراء)/i;
/** A digital or code product named as a gift card / voucher by the merchant. */
export const isGiftCard = (p: GiftFacts) => (p.x?.type === 'digital' || p.x?.type === 'code') && (GIFT_CARD.test(p.name.ar) || GIFT_CARD.test(p.name.en));

/** "100.00 ر.س" → "100 ر.س" for round amounts in short labels. */
export const roundMoney = (s: string) => s.replace(/([0-9\u0660-\u0669])[.,\u066B](?:00|\u0660\u0660)(?![0-9\u0660-\u0669])/g, '$1');
