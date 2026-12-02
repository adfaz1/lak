// SEO checker free app: pure rules. Scans what search engines read from the store — live products, served pages and
// published blog articles — for missing or too-long titles and descriptions, images without alt text, titles used
// twice, and custom URLs that are broken, chained or looping. Proposes fixes the merchant reviews (and may edit)
// before anything is written. Limits follow the store SEO page (60 title / 160 description characters).
import type { L } from '../../../merchant/domain';
import type { Product } from '../../../merchant/catalog';
import { DESC_MAX, TITLE_MAX } from '../../storefront/content';

export type ItemKind = 'product' | 'page' | 'post';
export type IssueKind = 'noTitle' | 'longTitle' | 'noDesc' | 'longDesc' | 'noAlt' | 'dupTitle' | 'redirect';
export const ISSUE_KINDS: IssueKind[] = ['noTitle', 'longTitle', 'noDesc', 'longDesc', 'noAlt', 'dupTitle', 'redirect'];
/** Rough weight of each problem on search visibility; drives the order of the list and the score. */
export const IMPACT: Record<IssueKind, number> = { noTitle: 5, dupTitle: 4, redirect: 4, noDesc: 3, longTitle: 2, noAlt: 2, longDesc: 1 };

/** The field a fix writes. `lang` is set for pages and posts (bilingual SEO); `media` for an image's alt text. */
export type FixField = { f: 'title' | 'desc'; lang?: 'ar' | 'en' } | { f: 'alt'; media: string };
export interface Issue {
  key: string;
  kind: IssueKind;
  item: ItemKind;
  id: string;
  name: L;
  /** What is there now (the current value or the redirect path). */
  current: string;
  field?: FixField;
  /** A suggested value; absent when the merchant must decide (duplicates, broken redirects). */
  proposal?: string;
  /** For redirect problems: the redirect id and its state. */
  redirect?: { id: string; health: 'broken' | 'chain' | 'loop' };
}

export interface SeoPageIn { id: string; slug: string; served: boolean; title: L; seo: { title: L; desc: L }; body: L }
export interface SeoPostIn { id: string; slug: string; served: boolean; title: L; seo: { title: L; desc: L }; excerpt: L; body: L }
export interface SeoRedirectIn { id: string; from: string; health: 'ok' | 'loop' | 'chain' | 'broken' | 'off' }
export interface SeoInput {
  products: Pick<Product, 'id' | 'name' | 'desc' | 'status' | 'channels' | 'seo' | 'media'>[];
  pages: SeoPageIn[];
  posts: SeoPostIn[];
  redirects: SeoRedirectIn[];
  storeName: string;
  /** Store languages; SEO for a switched-off language is not checked. */
  langs: { ar: boolean; en: boolean };
}

const clean = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/[#*_>`]/g, '').replace(/\s+/g, ' ').trim();
/** Cut at a word boundary within `max` characters, without an ellipsis (it is a value, not a snippet). */
export function cutAt(s: string, max: number): string {
  const t = clean(s);
  if (t.length <= max) return t;
  const head = t.slice(0, max + 1);
  const sp = head.lastIndexOf(' ');
  return (sp > max * 0.6 ? head.slice(0, sp) : t.slice(0, max)).replace(/[\s,،.؛:-]+$/, '');
}
/** A title: the item's name, then the store name when it fits. */
export function titleFrom(name: string, store: string): string {
  const n = clean(name);
  if (!n) return '';
  const withStore = `${n} | ${store}`;
  return withStore.length <= TITLE_MAX ? withStore : cutAt(n, TITLE_MAX);
}
/** A description from the item's own text (never invented); '' when it has none. */
export const descFrom = (text: string) => cutAt(text, DESC_MAX - 5);
const norm = (s: string) => clean(s).toLowerCase();

/** Every problem found, highest impact first. Archived, draft or offline products and unserved pages are skipped. */
export function scan(input: SeoInput): Issue[] {
  const out: Issue[] = [];
  const titles: { key: string; t: string; item: ItemKind; id: string; name: L; field: FixField }[] = [];
  const push = (i: Omit<Issue, 'key'>) => out.push({ ...i, key: `${i.item}:${i.id}:${i.kind}:${i.field ? JSON.stringify(i.field) : i.redirect?.id ?? ''}` });

  for (const p of input.products.filter((x) => x.status === 'active' && x.channels.online)) {
    const fT: FixField = { f: 'title' }; const fD: FixField = { f: 'desc' };
    const t = p.seo.title.trim();
    if (!t) push({ kind: 'noTitle', item: 'product', id: p.id, name: p.name, current: '', field: fT, proposal: titleFrom(p.name.ar || p.name.en, input.storeName) });
    else if (t.length > TITLE_MAX) push({ kind: 'longTitle', item: 'product', id: p.id, name: p.name, current: t, field: fT, proposal: cutAt(t, TITLE_MAX) });
    if (t) titles.push({ key: `product:${p.id}`, t, item: 'product', id: p.id, name: p.name, field: fT });
    const d = p.seo.desc.trim();
    const src = p.desc.ar || p.desc.en;
    if (!d) push({ kind: 'noDesc', item: 'product', id: p.id, name: p.name, current: '', field: fD, proposal: descFrom(src) || undefined });
    else if (d.length > DESC_MAX) push({ kind: 'longDesc', item: 'product', id: p.id, name: p.name, current: d, field: fD, proposal: cutAt(d, DESC_MAX) });
    for (const m of p.media) {
      if (m.alt.trim()) continue;
      push({ kind: 'noAlt', item: 'product', id: p.id, name: p.name, current: m.label.ar || m.label.en, field: { f: 'alt', media: m.id }, proposal: cutAt(`${p.name.ar || p.name.en} — ${m.label.ar || m.label.en}`, 125) });
    }
  }

  const bilingual = (item: 'page' | 'post', x: SeoPageIn | SeoPostIn, text: L) => {
    for (const lang of (['ar', 'en'] as const).filter((l) => input.langs[l])) {
      const fT: FixField = { f: 'title', lang }; const fD: FixField = { f: 'desc', lang };
      const t = x.seo.title[lang].trim();
      if (!t) push({ kind: 'noTitle', item, id: x.id, name: x.title, current: lang, field: fT, proposal: x.title[lang] ? titleFrom(x.title[lang], input.storeName) : undefined });
      else if (t.length > TITLE_MAX) push({ kind: 'longTitle', item, id: x.id, name: x.title, current: t, field: fT, proposal: cutAt(t, TITLE_MAX) });
      titles.push({ key: `${item}:${x.id}:${lang}`, t: t || (x.title[lang] ? titleFrom(x.title[lang], input.storeName) : ''), item, id: x.id, name: x.title, field: fT });
      const d = x.seo.desc[lang].trim();
      if (!d) push({ kind: 'noDesc', item, id: x.id, name: x.title, current: lang, field: fD, proposal: descFrom(text[lang]) || undefined });
      else if (d.length > DESC_MAX) push({ kind: 'longDesc', item, id: x.id, name: x.title, current: d, field: fD, proposal: cutAt(d, DESC_MAX) });
    }
  };
  for (const pg of input.pages.filter((x) => x.served)) bilingual('page', pg, pg.body);
  for (const po of input.posts.filter((x) => x.served)) bilingual('post', po, { ar: po.excerpt.ar || po.body.ar, en: po.excerpt.en || po.body.en });

  // Titles used by more than one item (case and spacing ignored). Each holder after the first is flagged.
  const groups = new Map<string, typeof titles>();
  for (const t of titles) { if (!t.t) continue; const k = norm(t.t); groups.set(k, [...(groups.get(k) ?? []), t]); }
  for (const g of groups.values()) {
    const owners = new Set(g.map((x) => `${x.item}:${x.id}`));
    if (owners.size < 2) continue;
    for (const x of g) push({ kind: 'dupTitle', item: x.item, id: x.id, name: x.name, current: x.t, field: x.field });
  }

  for (const r of input.redirects) {
    if (r.health === 'ok' || r.health === 'off') continue;
    push({ kind: 'redirect', item: 'page', id: r.id, name: { ar: r.from, en: r.from }, current: r.from, redirect: { id: r.id, health: r.health } });
  }
  return out.sort((a, b) => IMPACT[b.kind] - IMPACT[a.kind] || a.key.localeCompare(b.key));
}

/** Share of scanned items (products, pages, posts) with no problem at all, 0–100. 100 when there is nothing to scan. */
export function score(input: SeoInput, issues: Issue[]): number {
  const items = input.products.filter((x) => x.status === 'active' && x.channels.online).length + input.pages.filter((x) => x.served).length + input.posts.filter((x) => x.served).length;
  if (!items) return 100;
  const bad = new Set(issues.filter((i) => i.kind !== 'redirect').map((i) => `${i.item}:${i.id}`)).size;
  return Math.round(((items - bad) / items) * 100);
}

export const fixable = (i: Issue) => !!i.field && !!i.proposal && i.kind !== 'dupTitle';
/** A proposed value is usable when it is non-empty and within the limit for its field. */
export function proposalError(i: Issue, value: string): 'empty' | 'long' | null {
  const v = value.trim();
  if (!v) return 'empty';
  const max = i.field?.f === 'title' ? TITLE_MAX : i.field?.f === 'desc' ? DESC_MAX : 125;
  return v.length > max ? 'long' : null;
}

/** Apply accepted fixes to products. Bumps `version` on each product touched. */
export function applyToProducts<P extends Pick<Product, 'id' | 'seo' | 'media' | 'version'>>(products: P[], fixes: { issue: Issue; value: string }[]): P[] {
  const mine = fixes.filter((x) => x.issue.item === 'product');
  if (!mine.length) return products;
  return products.map((p) => {
    const fs = mine.filter((x) => x.issue.id === p.id);
    if (!fs.length) return p;
    let n = { ...p, seo: { ...p.seo }, media: p.media.map((m) => ({ ...m })) };
    for (const { issue, value } of fs) {
      const fl = issue.field!;
      if (fl.f === 'title') n.seo.title = value.trim();
      else if (fl.f === 'desc') n.seo.desc = value.trim();
      else if (fl.f === 'alt') { const mid = fl.media; n = { ...n, media: n.media.map((m) => (m.id === mid ? { ...m, alt: value.trim() } : m)) }; }
    }
    return { ...n, version: p.version + 1 };
  });
}
/** Apply accepted fixes to pages or posts (bilingual `seo`). */
export function applyToSeoL<T extends { id: string; seo: { title: L; desc: L } }>(list: T[], item: 'page' | 'post', fixes: { issue: Issue; value: string }[]): T[] {
  const mine = fixes.filter((x) => x.issue.item === item && x.issue.kind !== 'redirect');
  if (!mine.length) return list;
  return list.map((x) => {
    const fs = mine.filter((f) => f.issue.id === x.id);
    if (!fs.length) return x;
    const seo = { title: { ...x.seo.title }, desc: { ...x.seo.desc } };
    for (const { issue, value } of fs) {
      const fl = issue.field!;
      if ((fl.f === 'title' || fl.f === 'desc') && fl.lang) seo[fl.f][fl.lang] = value.trim();
    }
    return { ...x, seo };
  });
}

export interface FixRecord { at: string; by: string; count: number; kinds: Partial<Record<IssueKind, number>> }
export interface SeoSettings extends Record<string, unknown> { history: FixRecord[]; scans: { at: string; score: number; issues: number }[] }
export const SEO_DEFAULTS: SeoSettings = { history: [], scans: [] };
