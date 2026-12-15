// «مرح» pure helpers: age and safety facts read from the merchant's own product fields (never guessed), and the
// grouping behind the «shop by age» tiles. No React here, so it is unit-tested (logic.test.ts).
type L = { ar: string; en: string };
/** The product facts these helpers read: its custom fields with a value (catalog extras). */
export type Facts = { id: string; x?: { attrs: { id: string; label: L; value: L }[] } };

const AGE_LABEL = /(\bage\b|\bages\b|age range|suitable for|recommended age|العمر|عمر|السن|الفئة العمرية|مناسب ل)/i;
const SAFETY_LABEL = /(safety|warning|caution|certif|standard|سلامة|أمان|تحذير|تنبيه|شهادة|مطابق|معتمد)/i;

/** Western digits for Arabic-Indic and Persian ones, so "٣+" sorts like "3+". */
export const westernDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

const field = (p: Facts, re: RegExp) => p.x?.attrs.find((a) => re.test(a.label.en) || re.test(a.label.ar));

/** The age the merchant wrote for this product (a custom field labelled age / العمر …), or null. */
export function ageOf(p: Facts): { id: string; value: L } | null {
  const a = field(p, AGE_LABEL);
  return a && (a.value.ar.trim() || a.value.en.trim()) ? { id: a.id, value: a.value } : null;
}

/** A safety note the merchant wrote (a field labelled safety / warning / تحذير …), or null. */
export function safetyOf(p: Facts): { label: L; value: L } | null {
  const a = field(p, SAFETY_LABEL);
  return a && (a.value.ar.trim() || a.value.en.trim()) ? { label: a.label, value: a.value } : null;
}

/** The first number in an age text ("3+ years" → 3, "٦–٨ سنوات" → 6, "18 شهرًا" → 1.5), for ordering tiles. */
export function ageStart(text: string): number {
  const s = westernDigits(text);
  const m = s.match(/\d+(?:[.,]\d+)?/);
  if (!m) return Number.POSITIVE_INFINITY;
  const n = parseFloat(m[0].replace(',', '.'));
  return /(month|months|mo\b|شهر|أشهر|شهور|شهرًا|شهرا)/i.test(s) ? n / 12 : n;
}

export interface AgeGroup { key: string; label: L; ids: string[] }
/** Products grouped by the age text the merchant wrote, youngest first; products without an age are left out. */
export function ageGroups(products: Facts[]): AgeGroup[] {
  const by = new Map<string, AgeGroup>();
  for (const p of products) {
    const a = ageOf(p);
    if (!a) continue;
    const key = westernDigits(a.value.en || a.value.ar).trim().toLowerCase().replace(/\s+/g, ' ');
    const g = by.get(key);
    if (g) g.ids.push(p.id); else by.set(key, { key, label: a.value, ids: [p.id] });
  }
  return [...by.values()].sort((a, b) => ageStart(a.label.en || a.label.ar) - ageStart(b.label.en || b.label.ar) || a.key.localeCompare(b.key));
}

/** The candy tone a tile or card uses: cycles through the four theme tones. */
export const TONES = ['sun', 'sky', 'mint', 'berry'] as const;
export type Tone = (typeof TONES)[number];
export const toneAt = (i: number): Tone => TONES[((i % TONES.length) + TONES.length) % TONES.length];
