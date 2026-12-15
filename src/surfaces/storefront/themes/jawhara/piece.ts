// Pure helpers for «جوهرة»: what a jewellery piece's own product fields say (metal, karat, weight, stone, watch
// details), read by their label, and the merchant's size-guide text split into steps. Nothing here invents a value.

export interface Txt { ar: string; en: string }
export interface Attr { id: string; label: Txt; value: Txt; kind?: string }
export type PieceKey = 'karat' | 'metal' | 'weight' | 'stone' | 'movement' | 'case' | 'water';
export interface PieceFact { key: PieceKey; label: Txt; value: Txt }

/** Label patterns per fact, checked in this order (the first field that matches a key wins). */
const RULES: [PieceKey, RegExp][] = [
  ['karat', /karat|carat|fineness|purity|عيار|قيراط|نقاوة|النقاء/i],
  ['weight', /weight|grams?\b|الوزن|وزن/i],
  ['water', /water|الماء/i],
  ['movement', /movement|calib(?:re|er)|الحركة|الماكينة/i],
  ['case', /diameter|case size|dial|قطر|العلبة|المينا/i],
  ['stone', /stone|gem|diamond|pearl|حجر|أحجار|الفص|فصوص|ألماس|لؤلؤ/i],
  ['metal', /metal|material|المعدن|معدن|الخامة|المادة/i],
];

/** Reading order on the card and in the details card. */
const ORDER: PieceKey[] = ['karat', 'metal', 'stone', 'weight', 'case', 'movement', 'water'];

export function keyOf(label: Txt): PieceKey | null {
  const text = `${label.en} ${label.ar}`;
  return RULES.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** The piece's facts from its product fields, one per key, in a fixed reading order. File fields are skipped. */
export function pieceFacts(attrs: readonly Attr[] | undefined): PieceFact[] {
  const found = new Map<PieceKey, PieceFact>();
  for (const a of attrs ?? []) {
    if (a.kind === 'file' || !(a.value.ar.trim() || a.value.en.trim())) continue;
    const k = keyOf(a.label);
    if (k && !found.has(k)) found.set(k, { key: k, label: a.label, value: a.value });
  }
  return ORDER.map((k) => found.get(k)).filter((x): x is PieceFact => !!x);
}

const NUM = /^[\d٠-٩.,٫]+$/;
/** One fact as a short phrase: a bare number gets its unit ("21" karat → "عيار 21" / "21k", "4.2" g → "4.2 غ"). */
export function factPhrase(f: PieceFact, lang: 'ar' | 'en'): string {
  const v = (f.value[lang] || f.value.ar || f.value.en).trim();
  if (!NUM.test(v)) return v;
  if (f.key === 'karat') return lang === 'ar' ? `عيار ${v}` : `${v}k`;
  if (f.key === 'weight') return lang === 'ar' ? `${v} غ` : `${v} g`;
  if (f.key === 'case') return lang === 'ar' ? `${v} مم` : `${v} mm`;
  return v;
}

/** The card's one-line caption: at most two facts, karat and metal first. Empty when the piece has none. */
export function pieceLine(attrs: readonly Attr[] | undefined, lang: 'ar' | 'en', max = 2): string {
  return pieceFacts(attrs).slice(0, max).map((f) => factPhrase(f, lang)).join(' · ');
}

/** The merchant's guide text as steps: one per non-empty line, without the bullets or numbers they typed. */
export function guideSteps(body: string | undefined): string[] {
  return (body ?? '').split(/\r?\n/).map((s) => s.replace(/^\s*(?:[-•*·–]|[\d٠-٩]+[.)\-–]|[(][\d٠-٩]+[)])\s*/, '').trim()).filter(Boolean);
}
