// Smart search free app: pure rules. Arabic-aware normalisation (alef/ya/ta-marbuta/hamza forms, diacritics, tatweel,
// Arabic and Persian digits, Persian letters), a typo allowance that grows with word length, the merchant's synonym
// groups, an index over name, category, tags, SKU/barcode, brand and option values, ranking (exact > prefix > inside >
// typo, optional in-stock first, pinned products on top for a term), suggestions while typing, «did you mean» from the
// store's own words, and the report built from this session's real searches and clicks.
import type { L } from '../../../merchant/domain';

export interface SynGroup { id: string; words: string[] }
export interface Pin { id: string; term: string; ids: string[] }
export interface SmartSearchSettings {
  synonyms: SynGroup[];
  pins: Pin[];
  /** Typo tolerance (edit distance scaled by word length). */
  typos: boolean;
  /** Products with stock before sold-out ones (after pins). */
  inStockFirst: boolean;
  /** Dropdown of products and categories while typing. */
  suggest: boolean;
  /** «Did you mean …» when a search finds nothing. */
  didYouMean: boolean;
}

/** Starter groups for words shoppers in Saudi stores use for the same thing (the merchant edits or deletes them). */
export const SMARTSEARCH_DEFAULTS: SmartSearchSettings = {
  synonyms: [
    { id: 'g1', words: ['حقيبة', 'شنطة', 'bag'] },
    { id: 'g2', words: ['عطر', 'perfume', 'fragrance'] },
    { id: 'g3', words: ['بخور', 'bakhoor', 'incense'] },
    { id: 'g4', words: ['عباية', 'abaya'] },
    { id: 'g5', words: ['جوال', 'موبايل', 'هاتف', 'mobile', 'phone'] },
  ],
  pins: [],
  typos: true,
  inStockFirst: true,
  suggest: true,
  didYouMean: true,
};

/* ───────────── Normalisation ───────────── */

/** Lower-case, Arabic letter forms folded, marks and tatweel removed, Arabic/Persian digits to 0-9, punctuation to spaces. */
export function normalizeAr(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[ً-ٰٟۖ-ۭـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ئىی]/g, 'ي')
    .replace(/ء/g, '')
    .replace(/ة/g, 'ه')
    .replace(/ک/g, 'ك')
    .replace(/گ/g, 'ك')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** A word without the Arabic article «ال» / «وال» / «بال» (kept when the rest would be too short). */
export function stem(w: string): string {
  for (const p of ['وال', 'بال', 'فال', 'كال', 'ال']) if (w.startsWith(p) && w.length - p.length >= 2) return w.slice(p.length);
  return w;
}

/** Normalised words of a text, article removed. */
export const words = (s: string): string[] => normalizeAr(s).split(' ').filter(Boolean).map(stem);
/** The canonical form of a search term (what pins and the report group by). */
export const canon = (s: string): string => words(s).join(' ');

/* ───────────── Typo tolerance ───────────── */

/** Edit distance with adjacent swaps (optimal string alignment); stops early above `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const A = [...a], B = [...b];
  let prev2: number[] = [];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= B.length; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[B.length];
}

/** Typos allowed for a word: none up to 3 letters, 1 up to 6, 2 above. */
export const allowance = (len: number): number => (len <= 3 ? 0 : len <= 6 ? 1 : 2);

/* ───────────── Synonyms ───────────── */

/** Word → every word of its group (canonical forms). */
export function synonymMap(groups: SynGroup[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const g of groups) {
    const ws = g.words.map(canon).filter(Boolean);
    for (const w of ws) {
      const set = m.get(w) ?? new Set<string>();
      ws.forEach((x) => set.add(x));
      m.set(w, set);
    }
  }
  return m;
}

/** Alternatives for a query word: itself plus its synonyms (a near-miss of a synonym word counts when typos are on). */
export function expand(w: string, syn: Map<string, Set<string>>, typos: boolean): string[] {
  const exact = syn.get(w);
  if (exact) return [...exact];
  if (typos && allowance(w.length) > 0) {
    for (const [k, set] of syn) if (editDistance(w, k, allowance(w.length)) <= allowance(w.length)) return [w, ...set];
  }
  return [w];
}

export interface SynProblem { gid: string; code: 'few' | 'phrase' | 'dupe' | 'clash'; word?: string }
/** A group needs two words; each entry is one word; a word belongs to one group only. */
export function synonymProblems(groups: SynGroup[]): SynProblem[] {
  const out: SynProblem[] = [];
  const owner = new Map<string, string>();
  for (const g of groups) {
    const ws = g.words.map((w) => w.trim()).filter(Boolean);
    if (new Set(ws.map(canon)).size < 2) out.push({ gid: g.id, code: 'few' });
    const seen = new Set<string>();
    for (const w of ws) {
      const c = canon(w);
      if (!c) continue;
      if (c.includes(' ')) out.push({ gid: g.id, code: 'phrase', word: w });
      if (seen.has(c)) out.push({ gid: g.id, code: 'dupe', word: w });
      seen.add(c);
      const o = owner.get(c);
      if (o && o !== g.id) out.push({ gid: g.id, code: 'clash', word: w });
      else owner.set(c, g.id);
    }
  }
  return out;
}

/** Add a word to a group (or start a new group with `with`). Returns the same list when the word is already there. */
export function addSynonym(groups: SynGroup[], word: string, target: { gid: string } | { with: string; id: string }): SynGroup[] {
  const w = word.trim();
  if (!w) return groups;
  if ('gid' in target) {
    return groups.map((g) => (g.id === target.gid && !g.words.some((x) => canon(x) === canon(w)) ? { ...g, words: [...g.words, w] } : g));
  }
  return [...groups, { id: target.id, words: [target.with.trim(), w] }];
}

/* ───────────── Pins ───────────── */

export interface PinProblem { pid: string; code: 'term' | 'none' | 'dupe' }
export function pinProblems(pins: Pin[]): PinProblem[] {
  const out: PinProblem[] = [];
  const seen = new Set<string>();
  for (const p of pins) {
    const c = canon(p.term);
    if (!c) out.push({ pid: p.id, code: 'term' });
    else if (seen.has(c)) out.push({ pid: p.id, code: 'dupe' });
    seen.add(c);
    if (!p.ids.length) out.push({ pid: p.id, code: 'none' });
  }
  return out;
}

/** The pin for a query: same canonical term, or a one-word query in the same synonym group as a one-word pin. */
export function pinFor(q: string, pins: Pin[], syn: Map<string, Set<string>>): Pin | undefined {
  const c = canon(q);
  if (!c) return undefined;
  const direct = pins.find((p) => canon(p.term) === c);
  if (direct) return direct;
  if (c.includes(' ')) return undefined;
  const group = syn.get(c);
  return group ? pins.find((p) => group.has(canon(p.term))) : undefined;
}

/* ───────────── Index and ranking ───────────── */

export interface DocInput {
  id: string;
  name: L;
  cat: L;
  catId?: string;
  tags?: string[];
  skus?: string[];
  brand?: string;
  /** Option values (colour names in both languages, sizes). */
  values?: string[];
  blurb?: L;
  inStock: boolean;
  rank: number;
}
interface Field { w: number; words: string[]; loose: boolean }
export interface Doc { id: string; fields: Field[]; name: string; inStock: boolean; rank: number }

const compact = (s: string) => normalizeAr(s).replace(/ /g, '');

export function buildDoc(d: DocInput): Doc {
  const skuWords = (d.skus ?? []).flatMap((s) => [...words(s), compact(s)]).filter(Boolean);
  return {
    id: d.id,
    name: canon(`${d.name.ar} ${d.name.en}`),
    inStock: d.inStock,
    rank: d.rank,
    fields: [
      { w: 5, words: [...words(d.name.ar), ...words(d.name.en)], loose: true },
      { w: 3, words: [...words(d.cat.ar), ...words(d.cat.en)], loose: true },
      { w: 3, words: (d.tags ?? []).flatMap(words), loose: true },
      { w: 3, words: skuWords, loose: false },
      { w: 3, words: d.brand ? words(d.brand) : [], loose: true },
      { w: 2, words: (d.values ?? []).flatMap(words), loose: true },
      // The description counts only for whole words or starts of words (typos there add noise).
      { w: 1, words: d.blurb ? [...words(d.blurb.ar), ...words(d.blurb.en)] : [], loose: false },
    ],
  };
}

/** How a query word meets a product word: 4 exact, 3 start of word, 2 inside a word, 1 typo, 0 none. */
export function matchKind(q: string, w: string, typos: boolean, loose = true): number {
  if (q === w) return 4;
  if (q.length >= 2 && w.startsWith(q)) return 3;
  if (!loose) return 0;
  if (q.length >= 3 && w.includes(q)) return 2;
  if (!typos) return 0;
  const a = allowance(q.length);
  if (!a) return 0;
  if (editDistance(q, w, a) <= a) return 1;
  // A typo in the part typed so far («عبيا» while typing «عباية»).
  if (w.length > q.length && editDistance(q, w.slice(0, q.length), a) <= a && q.length >= 4) return 1;
  return 0;
}

/** Score of one query word in a document (0 = not found). Synonyms count a little below the word itself. */
function wordScore(alts: string[], doc: Doc, typos: boolean): number {
  let best = 0;
  alts.forEach((alt, i) => {
    for (const f of doc.fields) {
      for (const w of f.words) {
        const k = matchKind(alt, w, typos, f.loose);
        if (!k) continue;
        const s = (k - (i > 0 ? 0.5 : 0)) * 10 + f.w;
        if (s > best) best = s;
      }
    }
  });
  return best;
}

export interface Hit { id: string; score: number; inStock: boolean; rank: number; pinned: boolean; matched: number }
export interface SearchResult { hits: Hit[]; partial: boolean; pin?: Pin; words: string[] }

/**
 * Rank the catalogue for a query. Every word must be found (in any field, via a synonym or within the typo allowance);
 * when no product has them all and the query has several words, products with the most words found come back as
 * `partial`. Order: pinned (pin order), then in stock first when chosen, then score, then the store's own order.
 */
export function search(docs: Doc[], q: string, s: Pick<SmartSearchSettings, 'synonyms' | 'pins' | 'typos' | 'inStockFirst'>): SearchResult {
  const ws = words(q).slice(0, 12);
  if (!ws.length) return { hits: [], partial: false, words: [] };
  const syn = synonymMap(s.synonyms);
  const alts = ws.map((w) => expand(w, syn, s.typos));
  const qc = ws.join(' ');
  const scored: Hit[] = [];
  for (const d of docs) {
    let score = 0, matched = 0;
    for (const a of alts) { const x = wordScore(a, d, s.typos); if (x > 0) { score += x; matched++; } }
    if (!matched) continue;
    if (d.name === qc) score += 50; else if (d.name.startsWith(qc)) score += 20;
    scored.push({ id: d.id, score, inStock: d.inStock, rank: d.rank, pinned: false, matched });
  }
  let hits = scored.filter((h) => h.matched === ws.length);
  let partial = false;
  if (!hits.length && ws.length > 1 && scored.length) {
    const most = Math.max(...scored.map((h) => h.matched));
    hits = scored.filter((h) => h.matched === most);
    partial = true;
  }
  const pin = pinFor(q, s.pins, syn);
  const order = new Map((pin?.ids ?? []).map((id, i) => [id, i]));
  for (const id of order.keys()) {
    if (hits.some((h) => h.id === id)) continue;
    const d = docs.find((x) => x.id === id);
    if (d) hits.push({ id, score: 0, inStock: d.inStock, rank: d.rank, pinned: true, matched: 0 });
  }
  hits = hits.map((h) => ({ ...h, pinned: order.has(h.id) }));
  hits.sort((a, b) =>
    (a.pinned && b.pinned ? order.get(a.id)! - order.get(b.id)! : Number(b.pinned) - Number(a.pinned))
    || (s.inStockFirst ? Number(b.inStock) - Number(a.inStock) : 0)
    || b.score - a.score
    || a.rank - b.rank);
  return { hits, partial: partial && !pin, pin, words: ws };
}

/* ───────────── Suggestions and «did you mean» ───────────── */

export interface CatInput { id: string; name: L }
/** Categories whose name (or a synonym) starts with, contains or nearly matches every typed word. */
export function suggestCategories(cats: CatInput[], q: string, s: Pick<SmartSearchSettings, 'synonyms' | 'typos'>, limit = 3): string[] {
  const ws = words(q);
  if (!ws.length) return [];
  const syn = synonymMap(s.synonyms);
  return cats.filter((c) => {
    const cw = [...words(c.name.ar), ...words(c.name.en)];
    return ws.every((w) => expand(w, syn, s.typos).some((a) => cw.some((x) => matchKind(a, x, s.typos) > 0)));
  }).slice(0, limit).map((c) => c.id);
}

/** The store's own vocabulary: normalised word → how it is written (product names, categories, synonym words). */
export function vocabulary(products: { name: L; cat: L }[], groups: SynGroup[]): Map<string, string> {
  const m = new Map<string, string>();
  const add = (text: string) => {
    for (const raw of text.split(/[\s،,()\-–/]+/)) {
      const c = canon(raw);
      if (c && !c.includes(' ') && c.length >= 2 && !m.has(c)) m.set(c, raw.replace(/[^\p{L}\p{N}]/gu, ''));
    }
  };
  for (const p of products) { add(p.name.ar); add(p.name.en); add(p.cat.ar); add(p.cat.en); }
  for (const g of groups) g.words.forEach(add);
  return m;
}

/**
 * «Did you mean»: each word replaced by the nearest store word (one typo more than search allows, at least one);
 * returned only when it differs from the query and `finds` says it finds something.
 */
export function didYouMean(q: string, vocab: Map<string, string>, finds: (term: string) => boolean): string | undefined {
  const ws = words(q);
  if (!ws.length || ws.length > 6) return undefined;
  let changed = false;
  const out = ws.map((w) => {
    if (vocab.has(w)) return vocab.get(w)!;
    const max = Math.max(1, allowance(w.length) + 1);
    let best: { d: number; word: string } | undefined;
    for (const [k, shown] of vocab) {
      if (Math.abs(k.length - w.length) > max) continue;
      const d = editDistance(w, k, max);
      if (d <= max && (!best || d < best.d)) best = { d, word: shown };
    }
    if (best) { changed = true; return best.word; }
    return w;
  });
  const term = out.join(' ');
  return changed && canon(term) !== canon(q) && finds(term) ? term : undefined;
}

/* ───────────── Report (this session's real searches) ───────────── */

export interface SearchLike { id: string; term: string; raw: string; results: number; seed?: boolean }
export interface SearchClick { id: string; searchId?: string; term: string; productId: string; via: 'results' | 'suggest'; at: number }

export interface TermRow { term: string; raw: string; n: number; results: number; clicks: number }
export interface SearchReport { searches: number; withResults: number; zero: number; clicks: number; ctr: number | null; top: TermRow[]; zeroTerms: TermRow[] }

/** Seeded history is left out: only searches shoppers made in this session count. CTR = searches with results that led to a product opened. */
export function report(events: SearchLike[], clicks: SearchClick[], limit = 8): SearchReport {
  const live = events.filter((e) => !e.seed);
  const by = new Map<string, TermRow>();
  for (const e of live) {
    const r = by.get(e.term) ?? { term: e.term, raw: e.raw, n: 0, results: e.results, clicks: 0 };
    r.n++; r.results = e.results; r.raw = e.raw;
    by.set(e.term, r);
  }
  for (const c of clicks) { const r = by.get(c.term); if (r) r.clicks++; }
  const withResults = live.filter((e) => e.results > 0);
  const clickedIds = new Set(clicks.map((c) => c.searchId).filter(Boolean));
  const led = withResults.filter((e) => clickedIds.has(e.id)).length;
  const rows = [...by.values()].sort((a, b) => b.n - a.n || a.term.localeCompare(b.term));
  return {
    searches: live.length,
    withResults: withResults.length,
    zero: live.length - withResults.length,
    clicks: clicks.length,
    ctr: withResults.length ? led / withResults.length : null,
    top: rows.filter((r) => r.results > 0).slice(0, limit),
    zeroTerms: rows.filter((r) => r.results === 0).slice(0, limit),
  };
}
