// «محمصة»: pure helpers (no React). Which option values a card shows, the merchant's brew guide and origin label
// parsed from plain text, and the roast level named in that text. Unit-tested in coffee.test.ts.
import type { ProductCardProps, ThemeMeta } from '../contract';

type Product = ProductCardProps['product'];
type L = ThemeMeta['name'];

export interface ChipValue { v: string; label: L; out: boolean }
export interface CardOptions {
  /** The option shown as tappable chips (weight first when there is one): its query key and values. */
  chips: { key: string; name: L; values: ChipValue[] } | null;
  /** The other options, summarised as words («حبوب · مطحون»). */
  rest: { name: L; values: L[] }[];
}

const WEIGHT = /وزن|الحجم|حجم|كمية|weight|size|grams?|kg|\bg\b/i;
/** True for an option that reads as a weight or pack size. */
export const isWeightName = (n: L) => WEIGHT.test(n.ar) || WEIGHT.test(n.en);

/** What a coffee card shows of a product's choices. Free options win; colour × size products show their sizes. */
export function cardOptions(p: Product): CardOptions {
  if (p.x?.type === 'booking') return { chips: null, rest: [] }; // its «sizes» are appointment slots, chosen on the product page
  const opts = p.options ?? [];
  if (opts.length) {
    const wi = Math.max(0, opts.findIndex((o) => isWeightName(o.name)));
    const o = opts[wi];
    const soldOut = (v: string) => {
      const vs = p.variants.filter((x) => x.opts?.[wi] === v);
      return !vs.length || vs.every((x) => x.stock <= 0);
    };
    return {
      chips: o.values.length > 1 ? { key: `o${wi}`, name: o.name, values: o.values.map((x) => ({ v: x.v, label: x.label, out: soldOut(x.v) })) } : null,
      rest: opts.filter((_, i) => i !== wi || o.values.length <= 1).map((x) => ({ name: x.name, values: x.values.map((y) => y.label) })),
    };
  }
  if (p.sizes.length > 1) {
    const soldOut = (s: string) => p.variants.filter((x) => x.size === s).every((x) => x.stock <= 0);
    return { chips: { key: 'size', name: { ar: 'المقاس', en: 'Size' }, values: p.sizes.map((s) => ({ v: s, label: { ar: s, en: s }, out: soldOut(s) })) }, rest: [] };
  }
  return { chips: null, rest: [] };
}

/** Strip list markers people type: "1.", "١-", "2)", "-", "•", "*". */
const MARK = /^\s*(?:[0-9٠-٩]+\s*[.)\-–:]|[-–•*·])\s*/;
const SPLIT = /^([^:：]{1,28})[:：]\s*(.+)$/;

export interface Step { title?: string; text: string }
/** The merchant's brew guide: one step per line; "Title: text" gives the step a title. */
export function brewSteps(body: string | undefined): Step[] {
  return (body ?? '').split(/\r?\n/).map((x) => x.replace(MARK, '').trim()).filter(Boolean).slice(0, 8).map((line) => {
    const m = line.match(SPLIT);
    return m ? { title: m[1].trim(), text: m[2].trim() } : { text: line };
  });
}

export interface Label { facts: { k: string; v: string }[]; prose: string[] }
/** Origin text: short "Key: value" lines become label facts, anything else stays prose. */
export function labelOf(body: string | undefined): Label {
  const out: Label = { facts: [], prose: [] };
  for (const raw of (body ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(SPLIT);
    if (m && m[1].trim().split(/\s+/).length <= 3 && out.facts.length < 8) out.facts.push({ k: m[1].trim(), v: m[2].trim() });
    else out.prose.push(line);
  }
  return out;
}

const ROAST_KEY = /تحميص|التحميص|roast/i;
/** Roast level 1 (light) … 5 (dark) from a value the merchant wrote, or null when it names none. */
export function roastLevel(v: string): 1 | 2 | 3 | 4 | 5 | null {
  const s = v.toLowerCase();
  const light = /فاتح|شقر|light|blonde|cinnamon/.test(s);
  const dark = /داكن|غامق|dark|french|italian|espresso roast/.test(s);
  const medium = /متوسط|وسط|medium|city/.test(s);
  if (medium && light) return 2;
  if (medium && dark) return 4;
  if (medium) return 3;
  if (light) return 1;
  if (dark) return 5;
  return null;
}
/** The roast fact of a label, with its level, when the merchant wrote one. */
export function roastOf(l: Label): { k: string; v: string; level: 1 | 2 | 3 | 4 | 5 } | null {
  for (const f of l.facts) {
    if (!ROAST_KEY.test(f.k)) continue;
    const level = roastLevel(f.v);
    if (level) return { ...f, level };
  }
  return null;
}
