// «بيت» pure logic: room hotspots written by the merchant in the lookbook text, and the size/material facts a
// product already carries (custom fields, detail lines, shipping weight). Nothing here invents a value.

export interface Text { ar: string; en: string }
export interface Hotspot { id: string; x: number; y: number }

const DIGITS = '٠١٢٣٤٥٦٧٨٩';
const westernDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d)));
const NUM = '(\\d{1,3}(?:\\.\\d+)?)';
/** "@p6 40,62", "@p6 40% 62%", "@p6: 40 ، 62". x from the picture's left edge, y from its top, in percent. */
const SPOT = new RegExp(`^@([A-Za-z0-9_-]+)(?:\\s*[:=]\\s*|\\s+)${NUM}\\s*%?\\s*[,،\\s]\\s*${NUM}\\s*%?$`);
export const MAX_SPOTS = 12;

const clamp = (n: number) => Math.min(97, Math.max(3, Math.round(n * 10) / 10));

/**
 * Splits a lookbook text into hotspot lines and the caption. Each hotspot line is `@<productId> x,y`; every other
 * non-empty line is caption text. Duplicate products keep their first spot; at most MAX_SPOTS spots.
 */
export function parseHotspots(body?: string): { spots: Hotspot[]; text: string } {
  const spots: Hotspot[] = [];
  const text: string[] = [];
  for (const raw of (body ?? '').split(/\r?\n/)) {
    const line = westernDigits(raw.trim());
    if (!line) continue;
    const m = line.match(SPOT);
    if (!m) { text.push(raw.trim()); continue; }
    const [, id, x, y] = m;
    if (spots.length < MAX_SPOTS && !spots.some((s) => s.id === id)) spots.push({ id, x: clamp(+x), y: clamp(+y) });
  }
  return { spots, text: text.join('\n') };
}

/* ───────────── Size and material facts ───────────── */

export interface SpecRow { label: Text; value: Text }
export interface Specs { size: SpecRow[]; make: SpecRow[] }
interface SpecSource { details: Text[]; weight?: number; x?: { attrs: { label: Text; value: Text; kind: string }[] } }

const SIZE_LABEL = /dimension|measure|size|width|height|depth|length|diameter|capacity|مقاس|قياس|أبعاد|ابعاد|عرض|ارتفاع|عمق|طول|قطر|سعة|حجم/i;
const MAKE_LABEL = /material|fabric|wood|finish|made of|upholster|frame|top|خامة|مادة|خامات|قماش|خشب|تشطيب|هيكل|سطح|تنجيد|صنع من/i;
const DIMS = /\d+(?:[.,]\d+)?\s*[×xX*]\s*\d+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s*(?:cm|mm|ml|سم|مم|مل)\b|\d+\s*(?:سم|مم|مل)/;
const MATERIALS = /\b(?:wood|oak|walnut|teak|pine|beech|linen|cotton|wool|silk|velvet|leather|brass|copper|ceramic|porcelain|stoneware|glass|marble|metal|steel|iron|aluminium|aluminum|rattan|bamboo|clay|jute|stone)\b|خشب|بلوط|جوز|ساج|صنوبر|زان|كتان|قطن|صوف|حرير|مخمل|جلد|نحاس|خزف|فخار|بورسلين|زجاج|رخام|معدن|فولاذ|حديد|ألمنيوم|خيزران|بامبو|طين|جوت|حجر/i;

const SIZE: Text = { ar: 'المقاس', en: 'Size' };
const MAKE: Text = { ar: 'الخامة', en: 'Material' };
const WEIGHT: Text = { ar: 'الوزن', en: 'Weight' };

/** "1800" grams → 1.8 kg / 650 g in both languages. */
export function weightText(grams: number): Text {
  if (grams >= 1000) { const kg = Math.round(grams / 100) / 10; return { ar: `${kg} كغ`, en: `${kg} kg` }; }
  return { ar: `${Math.round(grams)} غ`, en: `${Math.round(grams)} g` };
}

/** Splits "Material: solid oak" into a label and a value; null when the line has no label. */
function labelled(d: Text): { label: Text; value: Text } | null {
  const cut = (s: string) => { const i = s.search(/[:：]/); return i > 0 && i < 30 ? [s.slice(0, i).trim(), s.slice(i + 1).trim()] : null; };
  const a = cut(d.ar), e = cut(d.en);
  if (!a && !e) return null;
  return { label: { ar: a?.[0] ?? e![0], en: e?.[0] ?? a![0] }, value: { ar: a?.[1] ?? e![1], en: e?.[1] ?? a![1] } };
}

/** The size and material facts a product already has, for the product page and the card's size line. */
export function specsOf(p: SpecSource): Specs {
  const out: Specs = { size: [], make: [] };
  const push = (k: keyof Specs, row: SpecRow) => {
    if (!row.value.ar.trim() && !row.value.en.trim()) return;
    if (out[k].some((r) => r.value.en === row.value.en && r.value.ar === row.value.ar)) return;
    out[k].push(row);
  };
  for (const a of p.x?.attrs ?? []) {
    if (a.kind === 'file') continue;
    const lbl = `${a.label.en} ${a.label.ar}`;
    if (SIZE_LABEL.test(lbl)) push('size', a);
    else if (MAKE_LABEL.test(lbl)) push('make', a);
  }
  for (const d of p.details) {
    const both = `${d.en} ${d.ar}`;
    const l = labelled(d);
    if (l && SIZE_LABEL.test(`${l.label.en} ${l.label.ar}`)) push('size', l);
    else if (l && MAKE_LABEL.test(`${l.label.en} ${l.label.ar}`)) push('make', l);
    else if (DIMS.test(both)) push('size', { label: SIZE, value: d });
    else if (MATERIALS.test(both)) push('make', { label: MAKE, value: d });
  }
  if (p.weight && p.weight > 0) push('size', { label: WEIGHT, value: weightText(p.weight) });
  return out;
}

/** One short size line for a card: the first real dimension (never the weight alone). */
export function sizeLine(p: SpecSource): Text | null {
  const r = specsOf(p).size.find((x) => x.label !== WEIGHT);
  return r ? r.value : null;
}
