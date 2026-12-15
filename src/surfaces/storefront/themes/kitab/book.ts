// Pure helpers for «كتاب»: a book's bibliographic facts read from the merchant's product fields (by label), series
// grouping from a real «series» field, and the merchant's reading sample split into paragraphs. Nothing is invented.

export interface Txt { ar: string; en: string }
export interface Attr { id: string; label: Txt; value: Txt; kind?: string }
export type BookKey = 'author' | 'translator' | 'illustrator' | 'publisher' | 'edition' | 'year' | 'pages' | 'format' | 'language' | 'isbn' | 'volume' | 'series' | 'age';
export interface BookFact { key: BookKey; label: Txt; value: Txt }

/** Label patterns, checked in this order: «series number» is a volume before it is a series, a translator is not an author. */
const RULES: [BookKey, RegExp][] = [
  ['translator', /translat|ترجم/i],
  ['illustrator', /illustrat|رسوم|الرسام/i],
  ['volume', /volume|\bvol\b|\bpart\b|book (?:no|number)|series (?:no|number|#)|الجزء|المجلد|رقم الكتاب|ترتيب/i],
  ['series', /series|سلسلة|السلسلة/i],
  ['author', /author|writer|written by|المؤلف|مؤلف|الكاتب|تأليف/i],
  ['publisher', /publisher|imprint|الناشر|دار النشر|ناشر/i],
  ['isbn', /isbn|ردمك/i],
  ['pages', /pages|page count|الصفحات|صفحات/i],
  ['edition', /edition|الطبعة|طبعة/i],
  ['year', /year|published|سنة|تاريخ النشر/i],
  ['format', /format|binding|cover type|الغلاف|التجليد|نوع النسخة/i],
  ['language', /language|اللغة|لغة/i],
  ['age', /\bage\b|reading level|العمر|الفئة العمرية/i],
];

export function bookKey(label: Txt): BookKey | null {
  const text = `${label.en} ${label.ar}`;
  return RULES.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** Facts by key (the first field per key wins). File fields and empty values are skipped. */
export function bookFacts(attrs: readonly Attr[] | undefined): Partial<Record<BookKey, BookFact>> {
  const out: Partial<Record<BookKey, BookFact>> = {};
  for (const a of attrs ?? []) {
    if (a.kind === 'file' || !(a.value.ar.trim() || a.value.en.trim())) continue;
    const k = bookKey(a.label);
    if (k && !out[k]) out[k] = { key: k, label: a.label, value: a.value };
  }
  return out;
}

const pick = (v: Txt, lang: 'ar' | 'en') => (v[lang] || v.ar || v.en).trim();
const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/٫/g, '.');

/** "320 صفحة" / "320 pages"; a value that is not a bare number is shown as written. */
export function pagesText(v: Txt, lang: 'ar' | 'en'): string {
  const s = pick(v, lang);
  const n = Number(toLatin(s).replace(/[,\s]/g, ''));
  if (!s || !Number.isFinite(n) || n <= 0 || !/^[\d٠-٩,\s]+$/.test(s)) return s;
  if (lang === 'en') return `${n.toLocaleString('en-US')} page${n === 1 ? '' : 's'}`;
  return `${s} ${n >= 3 && n <= 10 ? 'صفحات' : 'صفحة'}`;
}

/** The byline under a title: author (and translator), or '' when the fields have none. */
export function byline(f: Partial<Record<BookKey, BookFact>>, lang: 'ar' | 'en'): string {
  const parts = [f.author && pick(f.author.value, lang), f.translator && (lang === 'ar' ? `ترجمة ${pick(f.translator.value, lang)}` : `tr. ${pick(f.translator.value, lang)}`)];
  return parts.filter(Boolean).join(' · ');
}

/** The imprint line in a list row: publisher · pages · format/language, the ones that exist. */
export function imprint(f: Partial<Record<BookKey, BookFact>>, lang: 'ar' | 'en'): string {
  return [f.publisher && pick(f.publisher.value, lang), f.pages && pagesText(f.pages.value, lang), f.format && pick(f.format.value, lang), f.language && pick(f.language.value, lang)]
    .filter(Boolean).join(' · ');
}

/** A volume number from a field value ("3", "٣", "الجزء 2", "Vol. 4"), or null. */
export function volumeOf(f: Partial<Record<BookKey, BookFact>>): number | null {
  if (!f.volume) return null;
  const m = toLatin(`${f.volume.value.en} ${f.volume.value.ar}`).match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

export interface SeriesGroup<T> { name: Txt | null; items: { item: T; volume: number | null }[] }
/**
 * Books grouped by their real «series» field (groups of two or more, in volume order, then the merchant's order);
 * everything else is one unnamed group at the end, in the order given.
 */
export function groupSeries<T>(items: readonly T[], attrsOf: (t: T) => readonly Attr[] | undefined): SeriesGroup<T>[] {
  type Row = { item: T; volume: number | null; i: number };
  const named = new Map<string, { name: Txt; rows: Row[] }>();
  const loose: Row[] = [];
  items.forEach((item, i) => {
    const f = bookFacts(attrsOf(item));
    const row = { item, volume: volumeOf(f), i };
    const key = f.series ? (f.series.value.en || f.series.value.ar).trim().toLowerCase() : '';
    if (!key) { loose.push(row); return; }
    const g = named.get(key) ?? { name: f.series!.value, rows: [] };
    g.rows.push(row);
    named.set(key, g);
  });
  const strip = (r: Row) => ({ item: r.item, volume: r.volume });
  const groups: SeriesGroup<T>[] = [];
  for (const g of named.values()) {
    if (g.rows.length < 2) { loose.push(...g.rows); continue; }
    groups.push({ name: g.name, items: [...g.rows].sort((a, b) => (a.volume ?? Infinity) - (b.volume ?? Infinity) || a.i - b.i).map(strip) });
  }
  if (loose.length) groups.push({ name: null, items: loose.sort((a, b) => a.i - b.i).map(strip) });
  return groups;
}

/** The merchant's excerpt as paragraphs (blank lines or single line breaks). */
export function paragraphs(body: string | undefined): string[] {
  return (body ?? '').split(/\r?\n+/).map((s) => s.trim()).filter(Boolean);
}

/** A stable spine height (in steps 0–3) and tone index for a category, from its id: decoration only. */
export function spineOf(id: string): { step: number; tone: number } {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { step: h % 4, tone: (h >>> 2) % 4 };
}
