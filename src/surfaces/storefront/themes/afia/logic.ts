// Pure helpers for «عافية» (unit-tested in logic.test.ts). They only sort the merchant's own data; no health text.
import type { ProductCardProps } from '../contract';

type Product = ProductCardProps['product'];
type Attr = NonNullable<Product['x']>['attrs'][number];
type L = Attr['label'];

export type LeafletKey = 'usage' | 'warnings' | 'storage';
export const LEAFLET_KEYS: LeafletKey[] = ['usage', 'warnings', 'storage'];

// Matched against the merchant's field label in both languages (e.g. «طريقة الاستخدام» / "How to use").
const LEAFLET_RE: Record<LeafletKey, RegExp> = {
  usage: /usage|how to use|directions|dosage|dose|استخدام|استعمال|الجرعة|جرعة/i,
  warnings: /warning|caution|precaution|contraindicat|side effect|تحذير|تحذيرات|احتياط|موانع|تنبيه|أعراض جانبية/i,
  storage: /storage|how to store|keep (it )?(in|at|away)|تخزين|الحفظ|طريقة الحفظ|يحفظ|يُحفظ/i,
};

/** The product's usage, warnings and storage fields (text fields with a value only), each at most once. */
export function leafletOf(attrs: readonly Attr[] | undefined): Partial<Record<LeafletKey, { label: L; value: L }>> {
  const out: Partial<Record<LeafletKey, { label: L; value: L }>> = {};
  for (const a of attrs ?? []) {
    if (a.kind === 'file' || !(a.value.ar.trim() || a.value.en.trim())) continue;
    const text = `${a.label.ar} ${a.label.en}`;
    const key = LEAFLET_KEYS.find((k) => !out[k] && LEAFLET_RE[k].test(text));
    if (key) out[key] = { label: a.label, value: a.value };
  }
  return out;
}

export type NeedIcon = 'pill' | 'skin' | 'baby' | 'sport' | 'hair' | 'tooth' | 'eye' | 'device' | 'leaf' | 'gift' | 'home' | 'bag' | 'scent' | 'food' | 'plus';
const NEED_RE: [NeedIcon, RegExp][] = [
  ['pill', /vitamin|supplement|medic|pharma|pill|capsule|فيتامين|مكمل|مكمّل|دواء|أدوية|صيدل|كبسول/i],
  ['skin', /skin|derma|sunscreen|cream|lotion|beauty|بشرة|واقي|كريم|تجميل|عناية/i],
  ['baby', /baby|kid|child|mother|mom|infant|طفل|أطفال|رضّع|رضع|أمومة/i],
  ['sport', /sport|fitness|protein|gym|رياض|لياقة|بروتين/i],
  ['hair', /hair|شعر/i],
  ['tooth', /oral|dental|tooth|teeth|الفم|أسنان|اسنان/i],
  ['eye', /eye|vision|lens|العين|عيون|عدسات|نظارات|نظّارات/i],
  ['device', /device|monitor|thermo|equipment|أجهزة|جهاز|مقياس|ميزان/i],
  ['leaf', /herb|natural|organic|أعشاب|طبيعي|عضوي/i],
  ['scent', /fragrance|perfume|scent|عطر|عطور|عود|بخور/i],
  ['gift', /gift|هدية|هدايا/i],
  ['home', /home|house|منزل|بيت/i],
  ['bag', /bag|wallet|حقيبة|حقائب|محفظ/i],
  ['food', /food|snack|diet|nutrition|غذاء|أغذية|طعام|حمية|تغذية/i],
];

/** A neutral icon for a category, from its name in either language; a plus sign when nothing fits. */
export function needIcon(name: L): NeedIcon {
  const text = `${name.ar} ${name.en}`;
  return NEED_RE.find(([, re]) => re.test(text))?.[0] ?? 'plus';
}

/** «3 sizes» style count of the real choices on a card, or null for a single-choice product. */
export const choiceCount = (p: Pick<Product, 'variants' | 'x'>) => (p.x?.type === 'booking' || p.variants.length < 2 ? null : p.variants.length);
