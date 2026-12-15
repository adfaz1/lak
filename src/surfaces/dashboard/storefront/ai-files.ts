// Files the store serves to crawlers and AI assistants (Online store → SEO):
// - llms.txt: a short Markdown map of the store (llmstxt.org layout) generated from the merchant's real data — about
//   page, categories, published policies and best sellers by units sold — editable, with restore-to-generated.
// - robots.txt: editable, with a syntax check that blocks dangerous mistakes (blocking the whole store or product
//   pages for every crawler) before saving.
// Pure rules, no React. In this preview the storefront serves both at `#/store/llms.txt` and `#/store/robots.txt`;
// a real deployment must serve them as text/plain at the domain root (`/llms.txt`, `/robots.txt`).
import type { L } from '../../merchant/domain';
import type { Order } from '../../merchant/domain';
import type { Product } from '../../merchant/catalog';
import { isServed, plainText, type StorePage } from './content';

/* ---------- Units sold (real orders) ---------- */

/** Units sold per product id from paid, not-cancelled orders; lines match a product by its SKU or a variant SKU. */
export function unitsSold(orders: Order[], products: Pick<Product, 'id' | 'sku' | 'variants'>[]): Record<string, number> {
  const bySku = new Map<string, string>();
  for (const p of products) { if (p.sku) bySku.set(p.sku, p.id); for (const v of p.variants) if (v.sku) bySku.set(v.sku, p.id); }
  const out: Record<string, number> = {};
  for (const o of orders) {
    if (o.cancelled || (o.pay !== 'paid' && o.pay !== 'partially_refunded')) continue;
    for (const it of o.items) { const id = bySku.get(it.sku); if (id) out[id] = (out[id] ?? 0) + it.qty; }
  }
  return out;
}

/* ---------- llms.txt ---------- */

export const LLMS_TOP = 10;
export const LLMS_MAX = 20_000;
export interface LlmsInput {
  name: string; base: string; lang: 'ar' | 'en';
  summary: string;
  pages: StorePage[];
  categories: { id: string; name: L }[];
  policies: { id: string; name: L; live: boolean }[];
  /** Live products with units sold (price in halalas); the best sellers lead, ties keep the given order. */
  products: { slug: string; name: L; price: number; sold: number }[];
  contact: { email: string; phone: string };
}
const oneLine = (s: string, max = 160) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };

/** The generated llms.txt in one language (the store's first language). Only published content is used. */
export function llmsTxt(i: LlmsInput): string {
  const b = i.base.replace(/\/$/, '');
  const l = i.lang;
  const T = l === 'ar'
    ? { about: 'عن المتجر', cats: 'التصنيفات', pol: 'السياسات', top: 'الأكثر مبيعًا', contact: 'التواصل', sar: 'ر.س', email: 'البريد', phone: 'الجوال' }
    : { about: 'About', cats: 'Categories', pol: 'Policies', top: 'Best sellers', contact: 'Contact', sar: 'SAR', email: 'Email', phone: 'Phone' };
  const about = i.pages.find((p) => p.kind === 'about' && isServed(p));
  const out: string[] = [`# ${i.name}`, ''];
  if (i.summary.trim()) out.push(`> ${oneLine(i.summary, 300)}`, '');
  if (about?.live) out.push(`## ${T.about}`, '', `- [${about.live.title[l] || about.live.title.ar}](${b}/page/${about.slug}): ${oneLine(plainText(about.live.body[l] || about.live.body.ar))}`, '');
  if (i.categories.length) out.push(`## ${T.cats}`, '', ...i.categories.map((c) => `- [${c.name[l]}](${b}/c/${c.id})`), '');
  const pol = i.policies.filter((p) => p.live);
  if (pol.length) out.push(`## ${T.pol}`, '', ...pol.map((p) => `- [${p.name[l]}](${b}/page/${p.id})`), '');
  const top = [...i.products].map((p, k) => ({ p, k })).sort((a, z) => z.p.sold - a.p.sold || a.k - z.k).slice(0, LLMS_TOP).map((x) => x.p);
  if (top.length) out.push(`## ${T.top}`, '', ...top.map((p) => `- [${p.name[l] || p.name.ar}](${b}/p/${p.slug}): ${(p.price / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${T.sar}`), '');
  const c = [i.contact.email && `${T.email}: ${i.contact.email}`, i.contact.phone && !/x/i.test(i.contact.phone) && `${T.phone}: ${i.contact.phone}`].filter(Boolean) as string[];
  if (c.length) out.push(`## ${T.contact}`, '', ...c.map((x) => `- ${x}`), '');
  return out.join('\n').trimEnd() + '\n';
}

export type LlmsIssue = 'empty' | 'title' | 'long';
/** llms.txt must start with a "# " title line; empty or oversized files are refused. */
export function llmsIssue(text: string): LlmsIssue | null {
  const t = text.trim();
  if (!t) return 'empty';
  if (t.length > LLMS_MAX) return 'long';
  return /^# \S/.test(t) ? null : 'title';
}

/* ---------- robots.txt ---------- */

export type RobotsCode =
  | 'blocksAll' | 'blocksProducts' | 'blocksCategories' | 'syntax' | 'unknown' | 'noAgent' | 'badPath' | 'empty' | 'long'
  | 'cartOpen' | 'noSitemap' | 'badSitemap' | 'crawlDelay';
export interface RobotsIssue { code: RobotsCode; line: number; level: 'block' | 'warn'; text?: string }
export const ROBOTS_MAX = 8_000;
const DIRECTIVES = ['user-agent', 'allow', 'disallow', 'sitemap', 'crawl-delay', 'host'];

/** Does a robots path rule match this store path? Supports * and the $ end anchor, as Google and Bing do. */
export function ruleMatches(rule: string, path: string): boolean {
  if (!rule) return false;
  const re = new RegExp('^' + rule.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*').replace(/\\\$$/, '$'));
  return re.test(path);
}

/**
 * Check a robots.txt before saving. Blocking (save refused): syntax errors, rules outside a User-agent group, and any
 * rule that hides the whole store or product/category pages from every crawler ("*"). Warnings: cart/checkout left
 * open, no or bad Sitemap line, Crawl-delay (ignored by Google).
 */
export function checkRobots(text: string, base: string): RobotsIssue[] {
  const out: RobotsIssue[] = [];
  if (!text.trim()) return [{ code: 'empty', line: 0, level: 'block' }];
  if (text.length > ROBOTS_MAX) out.push({ code: 'long', line: 0, level: 'block' });
  const lines = text.split(/\r?\n/);
  let agents: string[] = [];
  let inRules = false;
  const groups: { agents: string[]; allow: string[]; disallow: { rule: string; line: number }[] }[] = [];
  let sitemap = false;
  lines.forEach((raw, k) => {
    const n = k + 1;
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) return;
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) { out.push({ code: 'syntax', line: n, level: 'block', text: raw.trim() }); return; }
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (!DIRECTIVES.includes(key)) { out.push({ code: 'unknown', line: n, level: 'block', text: m[1] }); return; }
    if (key === 'user-agent') {
      if (inRules) { agents = []; inRules = false; }
      if (!val) { out.push({ code: 'syntax', line: n, level: 'block', text: raw.trim() }); return; }
      agents.push(val.toLowerCase());
      if (agents.length === 1) groups.push({ agents, allow: [], disallow: [] }); else groups[groups.length - 1].agents = agents;
      return;
    }
    if (key === 'sitemap') {
      sitemap = true;
      if (!/^https:\/\/[^\s]+\.[^\s]+$/i.test(val)) out.push({ code: 'badSitemap', line: n, level: 'warn', text: val });
      return;
    }
    if (key === 'host') return;
    if (!agents.length) { out.push({ code: 'noAgent', line: n, level: 'block', text: raw.trim() }); return; }
    inRules = true;
    const g = groups[groups.length - 1];
    if (key === 'crawl-delay') { out.push({ code: 'crawlDelay', line: n, level: 'warn' }); return; }
    if (val && !/^[/*]/.test(val)) { out.push({ code: 'badPath', line: n, level: 'block', text: val }); return; }
    if (key === 'allow') { if (val) g.allow.push(val); } else if (val) g.disallow.push({ rule: val, line: n });
  });
  // Dangerous rules: judged for the group that applies to every crawler, with Allow rules taken into account
  // (the longest matching rule wins, Allow on a tie).
  const star = groups.find((g) => g.agents.includes('*'));
  const blocked = (g: (typeof groups)[number], path: string) => {
    const d = g.disallow.filter((x) => ruleMatches(x.rule, path)).sort((a, z) => z.rule.length - a.rule.length)[0];
    if (!d) return null;
    const a = g.allow.filter((x) => ruleMatches(x, path)).sort((x, z) => z.length - x.length)[0];
    return a && a.length >= d.rule.length ? null : d;
  };
  if (star) {
    const home = blocked(star, '/');
    const prod = blocked(star, '/p/sample-product');
    const cat = blocked(star, '/c/sample');
    if (home) out.push({ code: 'blocksAll', line: home.line, level: 'block', text: home.rule });
    else {
      if (prod) out.push({ code: 'blocksProducts', line: prod.line, level: 'block', text: prod.rule });
      if (cat) out.push({ code: 'blocksCategories', line: cat.line, level: 'block', text: cat.rule });
    }
    if (!blocked(star, '/checkout') || !blocked(star, '/cart')) out.push({ code: 'cartOpen', line: 0, level: 'warn' });
  }
  if (!sitemap) out.push({ code: 'noSitemap', line: 0, level: 'warn', text: `${base.replace(/\/$/, '')}/sitemap.xml` });
  return out.sort((a, z) => (a.level === z.level ? a.line - z.line : a.level === 'block' ? -1 : 1));
}
export const robotsBlocked = (issues: RobotsIssue[]) => issues.some((i) => i.level === 'block');
