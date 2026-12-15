// Pure helpers for «عود»: scent notes, concentration, sizes and gift sets, read only from the merchant's own product
// data (custom fields and the description). Nothing here invents a note, a size or a saving.

export type Tier = 'top' | 'heart' | 'base';
export interface NoteTier { tier: Tier; notes: string[] }
type Lang = 'ar' | 'en';

const TIER_RE: Record<Tier, RegExp> = {
  top: /\b(top|head|opening)\b|مقدم|افتتاح|الرأس|العليا|النفحات الأولى/i,
  heart: /\b(heart|middle|mid)\b|قلب|الوسط/i,
  base: /\b(base|bottom|dry ?down)\b|قاعد|الخاتمة/i,
};
const TIERS: Tier[] = ['top', 'heart', 'base'];

/** The tier a label names ("Top notes", «المقدمة», «قاعدة العطر»), or null. Labels longer than 32 characters are prose. */
export function tierOf(label: string): Tier | null {
  const s = label.trim();
  if (!s || s.length > 32) return null;
  return TIERS.find((t) => TIER_RE[t].test(s)) ?? null;
}

/** "bergamot, pink pepper / rose" → ["bergamot", "pink pepper", "rose"] (at most 8, trimmed, no duplicates). */
export function splitList(v: string): string[] {
  const out: string[] = [];
  for (const raw of v.split(/[،,؛;/+|]|\s+and\s+|\s+&\s+/i)) {
    const x = raw.replace(/^[\s\-–•*]+|[\s.。]+$/g, '').trim();
    if (x && x.length <= 40 && !out.includes(x)) out.push(x);
  }
  return out.slice(0, 8);
}

/** "Label: value" lines of a free text (new lines and sentence ends separate them). */
export function labelledLines(text: string): { label: string; value: string }[] {
  return text.split(/\r?\n|[.؛;](?=\s|$)/).map((line) => line.trim().replace(/^[\-–•*]\s*/, ''))
    .map((line) => { const m = line.match(/^([^:：]{1,32})[:：]\s*(.+)$/); return m ? { label: m[1].trim(), value: m[2].trim() } : null; })
    .filter((x): x is { label: string; value: string } => !!x && !!x.value);
}

interface NotesSource { blurb: { ar: string; en: string }; x?: { attrs: { label: { ar: string; en: string }; value: { ar: string; en: string } }[] } }

/**
 * Scent notes by tier, in top → heart → base order. Custom fields come first (their label names the tier), then
 * "Top notes: …" lines in the description. Empty when the merchant wrote none.
 */
export function scentNotes(p: NotesSource, lang: Lang): NoteTier[] {
  const found = new Map<Tier, string[]>();
  const add = (label: string, value: string) => {
    const t = tierOf(label);
    if (!t || found.has(t)) return;
    const notes = splitList(value);
    if (notes.length) found.set(t, notes);
  };
  for (const a of p.x?.attrs ?? []) add(a.label[lang] || a.label.ar, a.value[lang] || a.value.ar);
  for (const l of labelledLines(p.blurb[lang] || p.blurb.ar || '')) add(l.label, l.value);
  return TIERS.filter((t) => found.has(t)).map((t) => ({ tier: t, notes: found.get(t)! }));
}

/** The «Concentration» custom field (Eau de parfum, Extrait, oil…), when the merchant filled it. */
export function concentration(p: NotesSource, lang: Lang): string | null {
  const a = p.x?.attrs.find((f) => /concentration|التركيز|تركيز/i.test(`${f.label.ar} ${f.label.en}`));
  return a ? (a.value[lang] || a.value.ar).trim() || null : null;
}

interface SizeSource { sizes: string[]; options?: { name: { ar: string; en: string }; values: { label: { ar: string; en: string } }[] }[] }
const VOLUME = /\d\s*(ml|مل|g|غ|غرام|gram|tola|تولة|oz)\b/i;
/** Bottle sizes from a «Volume / Size» option or from sizes that read like volumes ("50 ml"). */
export function volumes(p: SizeSource, lang: Lang): string[] {
  const opt = p.options?.find((o) => /volume|size|الحجم|السعة|الوزن|weight/i.test(`${o.name.ar} ${o.name.en}`));
  if (opt) return opt.values.map((v) => v.label[lang] || v.label.ar).filter(Boolean);
  return p.sizes.length && p.sizes.every((s) => VOLUME.test(s)) ? [...p.sizes] : [];
}

interface GiftSource { catName: { ar: string; en: string }; name: { ar: string; en: string }; x?: { type?: string; bundle?: unknown[] } }
const GIFT_CAT = /gift|هدي|هدا/i;
const SET_NAME = /\b(set|box|kit|coffret|collection|duo|trio)\b|طقم|علبة|مجموعة|بكج|باقة/i;
/** A set or a gift: a bundle product, a product in a gifts category, or one whose name says it is a set or box. */
export function isGiftSet(p: GiftSource): boolean {
  return p.x?.type === 'bundle' || !!p.x?.bundle?.length || GIFT_CAT.test(`${p.catName.ar} ${p.catName.en}`) || SET_NAME.test(`${p.name.ar} ${p.name.en}`);
}
/** Bundles first, then gift-category products, then named sets (stable within each group). */
export function giftRank(p: GiftSource): number {
  return p.x?.type === 'bundle' || p.x?.bundle?.length ? 0 : GIFT_CAT.test(`${p.catName.ar} ${p.catName.en}`) ? 1 : 2;
}
/** What buying the set saves against its pieces bought apart (halalas), only when every piece is priced. */
export function setSaving(partsSum: number | undefined, price: number): number | null {
  return typeof partsSum === 'number' && partsSum > price ? partsSum - price : null;
}
