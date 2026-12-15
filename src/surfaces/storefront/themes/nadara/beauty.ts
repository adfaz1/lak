// Pure helpers for «نضارة»: ingredients, how to use, skin types, shades and routine steps, read only from the
// merchant's own data (custom fields, the description, options and colours). Nothing here is invented.
type Lang = 'ar' | 'en';
interface L { ar: string; en: string }
export interface BeautySource {
  name: L; catName: L; blurb: L;
  x?: { attrs: { label: L; value: L }[] };
}

const ING = /ingredient|inci|مكونات|مكوّنات/i;
const USE = /how to use|usage|directions|طريقة الاستخدام|طريقة الاستعمال|الاستخدام|الاستعمال/i;
const SKIN = /skin|بشرة|البشرة/i;

/** "a, b / c" → ["a", "b", "c"]: trimmed, no duplicates, at most `max`. */
export function splitList(v: string, max = 12): string[] {
  const out: string[] = [];
  for (const raw of v.split(/[،,؛;/|+]|\s+and\s+|\s+&\s+/i)) {
    const x = raw.replace(/^[\s\-–•*]+|[\s.。]+$/g, '').trim();
    if (x && x.length <= 48 && !out.some((o) => o.toLowerCase() === x.toLowerCase())) out.push(x);
  }
  return out.slice(0, max);
}

/** "Label: value" lines of a description (new lines separate them; a sentence end too when no new line is used). */
export function labelledLines(text: string): { label: string; value: string }[] {
  const lines = text.includes('\n') ? text.split(/\r?\n/) : text.split(/[.؛;](?=\s|$)/);
  return lines.map((line) => line.trim().replace(/^[\-–•*]\s*/, ''))
    .map((line) => { const m = line.match(/^([^:：]{1,32})[:：]\s*(.+)$/); return m ? { label: m[1].trim(), value: m[2].trim() } : null; })
    .filter((x): x is { label: string; value: string } => !!x && !!x.value);
}

/** The first value a custom field or a description line gives under a label matching `re`. */
export function fieldValue(p: BeautySource, lang: Lang, re: RegExp): string | null {
  const a = p.x?.attrs.find((f) => re.test(f.label[lang] || f.label.ar) || re.test(`${f.label.ar} ${f.label.en}`));
  const v = a ? (a.value[lang] || a.value.ar).trim() : '';
  if (v) return v;
  return labelledLines(p.blurb[lang] || p.blurb.ar || '').find((l) => re.test(l.label))?.value ?? null;
}

export const ingredients = (p: BeautySource, lang: Lang): string[] => splitList(fieldValue(p, lang, ING) ?? '', 16);
export const skinTypes = (p: BeautySource, lang: Lang): string[] => splitList(fieldValue(p, lang, SKIN) ?? '', 6);

/** How-to-use steps: numbered or separate lines/sentences of the merchant's text (at most 5). */
export function howToUse(p: BeautySource, lang: Lang): string[] {
  const v = fieldValue(p, lang, USE);
  if (!v) return [];
  return v.split(/\s*(?:\d+[.)-]\s+|[.؛;](?=\s|$)|\s+ثم\s+|\s+then\s+)\s*/i).map((s) => s.trim()).filter((s) => s.length > 1).slice(0, 5);
}

/** Skin-type chips across products, most used first (ties keep first-seen order). Empty when no product has one. */
export function skinChips(products: BeautySource[], lang: Lang): { label: string; count: number }[] {
  const m = new Map<string, { label: string; count: number; at: number }>();
  products.forEach((p) => { for (const t of skinTypes(p, lang)) { const k = t.toLowerCase(); const e = m.get(k); if (e) e.count++; else m.set(k, { label: t, count: 1, at: m.size }); } });
  return [...m.values()].sort((a, b) => b.count - a.count || a.at - b.at).map(({ label, count }) => ({ label, count }));
}
export const hasSkin = (p: BeautySource, lang: Lang, label: string) => skinTypes(p, lang).some((t) => t.toLowerCase() === label.toLowerCase());

export interface Shade { key: string; name: string; hex: string }
interface ShadeSource { options?: { display: string; values: { v: string; label: L; hex?: string }[] }[] }
/** Shades to draw as dots: a swatch option with colours, else the product's colours (from the kit). */
export function shades(p: ShadeSource, lang: Lang, colors: { id: string; name: string; hex: string }[]): Shade[] {
  const sw = p.options?.find((o) => o.display === 'swatch' && o.values.some((v) => v.hex));
  if (sw) return sw.values.filter((v) => v.hex).map((v) => ({ key: v.v, name: v.label[lang] || v.label.ar, hex: v.hex! }));
  return colors.map((c) => ({ key: c.id, name: c.name, hex: c.hex }));
}

/** Routine steps from the merchant's text: one per line, list markers removed, at most 5. */
export function routineSteps(body: string | undefined): string[] {
  return (body ?? '').split(/\r?\n/).map((s) => s.replace(/^\s*(?:\d+[.)-]|[\-–•*])\s*/, '').trim()).filter(Boolean).slice(0, 5);
}

const words = (s: string) => s.toLowerCase().split(/[\s,،/]+/).map((w) => w.replace(/^ال(?=\S{3,})/, '')).filter((w) => w.length >= 3);
/** The first product (in-stock first) whose name, category or description mentions a word of the step. */
export function matchStep<T extends BeautySource>(step: string, products: T[], soldOut: (p: T) => boolean = () => false): T | undefined {
  const ws = words(step);
  if (!ws.length) return undefined;
  const hit = (p: T) => { const text = `${p.name.ar} ${p.name.en} ${p.catName.ar} ${p.catName.en} ${p.blurb.ar} ${p.blurb.en}`.toLowerCase(); return ws.some((w) => text.includes(w)); };
  return products.find((p) => !soldOut(p) && hit(p)) ?? products.find(hit);
}
