// Product feeds per ad platform (Ads → Product feed): language, currency and out-of-stock policy per feed, a pre-check
// that lists every product a platform will reject and why (each with the field to fix), and the feed file itself
// (Google RSS 2.0 with the g: namespace, which Google, Meta, TikTok and Snapchat catalogues all accept).
// Pure rules, no React. The rules are LAK's simplified reading of each platform's catalogue requirements; the platform
// still has the final word after it fetches the file. Real: products, prices, stock, photos and brands. Simulated:
// any platform fetching the file.
import type { L } from '../../merchant/domain';
import type { Product } from '../../merchant/catalog';
import type { AdPlatform, Feed } from '../../merchant/ads';
import { validGtin } from '../apps/free/google-model';
import { approx, parseRate, shownCurrencies, type CurrencySettings, type Gcc } from '../apps/free/currency-model';

export type FeedLang = 'ar' | 'en';
export type FeedCurrency = 'SAR' | Gcc;
/** skip: out-of-stock products leave the file; mark: they stay with availability "out of stock" (ads stop by themselves). */
export type OosPolicy = 'skip' | 'mark';
export interface FeedPrefs { lang: FeedLang; currency: FeedCurrency; oos: OosPolicy }
export const DEFAULT_PREFS: FeedPrefs = { lang: 'ar', currency: 'SAR', oos: 'skip' };
export const prefsOf = (all: Partial<Record<AdPlatform, FeedPrefs>> | undefined, p: AdPlatform): FeedPrefs => ({ ...DEFAULT_PREFS, ...(all?.[p] ?? {}) });

/** What each platform needs, simplified: longest title it accepts and which product identifier it insists on. */
export const FEED_RULES: Record<AdPlatform, { titleMax: number; ids: 'gtinOrBrand' | 'brand' | 'none' }> = {
  google: { titleMax: 150, ids: 'gtinOrBrand' },
  meta: { titleMax: 200, ids: 'gtinOrBrand' },
  tiktok: { titleMax: 150, ids: 'brand' },
  snap: { titleMax: 150, ids: 'none' },
  x: { titleMax: 150, ids: 'gtinOrBrand' },
};
/** The four platforms the feed screen leads with; X stays available below them. */
export const FEED_PLATFORMS: AdPlatform[] = ['google', 'meta', 'tiktok', 'snap', 'x'];
export const DESC_MIN = 20;

/** Problems that make the platform reject the item. */
export type FeedProblem = 'noImage' | 'price0' | 'noIds' | 'noBrand' | 'badGtin' | 'titleLong' | 'noDesc';
/** Reasons an item is left out of the file on purpose (not a rejection). */
export type FeedSkip = 'inactive' | 'offline' | 'digital' | 'outOfStock';
/** Field to open in the product editor (`?focus=`) for each problem. */
export const PROBLEM_FOCUS: Record<FeedProblem, string> = { noImage: 'media', price0: 'price', noIds: 'barcode', noBrand: 'brand', badGtin: 'barcode', titleLong: 'nameAr', noDesc: 'descAr' };

export interface FeedInput { p: Product; photo: string | undefined; stock: number | null; brand: L | null }
export interface FeedRow extends FeedInput { status: 'ok' | 'rejected' | 'skipped'; problems: FeedProblem[]; skip: FeedSkip | null; title: string }

/** One product checked against one platform with this feed's language and stock policy. */
export function checkItem(x: FeedInput, platform: AdPlatform, prefs: FeedPrefs): FeedRow {
  const { p } = x;
  const title = (p.name[prefs.lang] || p.name[prefs.lang === 'ar' ? 'en' : 'ar']).trim();
  const base = { ...x, title };
  const skip: FeedSkip | null = p.status !== 'active' ? 'inactive' : !p.channels.online ? 'offline' : ['digital', 'code', 'service', 'booking'].includes(p.type) ? 'digital'
    : prefs.oos === 'skip' && x.stock !== null && x.stock <= 0 ? 'outOfStock' : null;
  if (skip) return { ...base, status: 'skipped', problems: [], skip };
  const rule = FEED_RULES[platform];
  const problems: FeedProblem[] = [];
  if (!x.photo) problems.push('noImage');
  if (!(p.price > 0)) problems.push('price0');
  const code = p.barcode.trim();
  if (code && !validGtin(code)) problems.push('badGtin');
  if (rule.ids === 'gtinOrBrand' && !x.brand && !(code && validGtin(code))) problems.push('noIds');
  if (rule.ids === 'brand' && !x.brand) problems.push('noBrand');
  if ([...title].length > rule.titleMax) problems.push('titleLong');
  const desc = (p.desc[prefs.lang] || p.desc.ar || p.desc.en).trim();
  if (desc.length < DESC_MIN) problems.push('noDesc');
  return { ...base, status: problems.length ? 'rejected' : 'ok', problems, skip: null };
}

export function checkFeed(items: FeedInput[], platform: AdPlatform, prefs: FeedPrefs) {
  const rows = items.map((x) => checkItem(x, platform, prefs));
  const by = (s: FeedRow['status']) => rows.filter((r) => r.status === s);
  const count = (k: FeedProblem) => rows.filter((r) => r.problems.includes(k)).length;
  return { rows, ok: by('ok'), rejected: by('rejected'), skipped: by('skipped'), counts: Object.fromEntries((Object.keys(PROBLEM_FOCUS) as FeedProblem[]).map((k) => [k, count(k)])) as Record<FeedProblem, number> };
}

/** Currencies a feed may use: SAR, plus Gulf currencies with a manual rate in the Gulf currencies app. */
export const feedCurrencies = (cur: CurrencySettings | null): FeedCurrency[] => ['SAR', ...(cur ? shownCurrencies(cur) : [])];
/** A feed currency that lost its rate falls back to SAR rather than sending wrong prices. */
export const effectiveCurrency = (prefs: FeedPrefs, cur: CurrencySettings | null): FeedCurrency => (feedCurrencies(cur).includes(prefs.currency) ? prefs.currency : 'SAR');
/** "290.00 SAR" from a price in halalas, converted with the merchant's own rate; null when the rate is missing. */
export function feedPrice(halalas: number, currency: FeedCurrency, cur: CurrencySettings | null): string | null {
  if (currency === 'SAR') return `${(halalas / 100).toFixed(2)} SAR`;
  if (!cur || parseRate(cur.rates[currency].rate) === null) return null;
  const v = approx(Math.round(halalas), currency, { ...cur, rounding: 'exact' });
  return v === null ? null : `${v.toFixed(currency === 'AED' || currency === 'QAR' ? 2 : 3)} ${currency}`;
}

/** Address of the feed inside this preview (`#/store/feed/<platform>.xml?...`): served by the storefront route. */
export const previewFeedUrl = (origin: string, platform: AdPlatform, f: Feed, prefs: FeedPrefs) =>
  `${origin}#/store/feed/${platform}.xml?key=${f.token}&lang=${prefs.lang}&cur=${prefs.currency}&oos=${prefs.oos}`;

export type FeedAccess = 'ok' | 'off' | 'key' | 'platform';
/** Whether a request for a feed file is answered: the feed must be on and the key must be the current token. */
export function feedAccess(f: Feed, platform: string, key: string | null): FeedAccess {
  if (!FEED_PLATFORMS.includes(platform as AdPlatform)) return 'platform';
  if (!f.on) return 'off';
  return key && key === f.token ? 'ok' : 'key';
}
export function parseFeedQuery(q: URLSearchParams): FeedPrefs {
  const lang = q.get('lang') === 'en' ? 'en' : 'ar';
  const c = (q.get('cur') ?? 'SAR').toUpperCase();
  const currency = (['SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR'].includes(c) ? c : 'SAR') as FeedCurrency;
  return { lang, currency, oos: q.get('oos') === 'mark' ? 'mark' : 'skip' };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The feed file: only items that pass the pre-check (rejected ones would only bounce at the platform). */
export function feedXml(o: { store: string; base: string; platform: AdPlatform; prefs: FeedPrefs; rows: FeedRow[]; cur: CurrencySettings | null; imageBase: string }): string {
  const currency = effectiveCurrency(o.prefs, o.cur);
  const items = o.rows.filter((r) => r.status === 'ok').flatMap((r) => {
    const price = feedPrice(r.p.price, currency, o.cur);
    if (!price) return [];
    const sale = r.p.compareAt && r.p.compareAt > r.p.price ? feedPrice(r.p.compareAt, currency, o.cur) : null;
    const img = r.photo!.startsWith('http') || r.photo!.startsWith('data:') ? r.photo! : `${o.imageBase}${r.photo!.startsWith('/') ? '' : '/'}${r.photo}`;
    const desc = (r.p.desc[o.prefs.lang] || r.p.desc.ar || r.p.desc.en).trim();
    const lines = [
      `    <g:id>${esc(r.p.sku || r.p.id)}</g:id>`,
      `    <g:title>${esc(r.title)}</g:title>`,
      `    <g:description>${esc(desc)}</g:description>`,
      `    <g:link>${esc(`${o.base}/p/${r.p.seo.slug || r.p.id}`)}</g:link>`,
      `    <g:image_link>${esc(img.startsWith('data:') ? `${o.base}/media/${r.p.id}.jpg` : img)}</g:image_link>`,
      `    <g:availability>${r.stock !== null && r.stock <= 0 ? 'out_of_stock' : 'in_stock'}</g:availability>`,
      sale ? `    <g:price>${sale}</g:price>\n    <g:sale_price>${price}</g:sale_price>` : `    <g:price>${price}</g:price>`,
      '    <g:condition>new</g:condition>',
      r.brand ? `    <g:brand>${esc(r.brand[o.prefs.lang] || r.brand.en)}</g:brand>` : '',
      r.p.barcode.trim() && validGtin(r.p.barcode.trim()) ? `    <g:gtin>${esc(r.p.barcode.trim())}</g:gtin>` : '    <g:identifier_exists>no</g:identifier_exists>',
      `    <g:product_type>${esc(r.p.category[o.prefs.lang])}</g:product_type>`,
    ].filter(Boolean);
    return [`  <item>\n${lines.join('\n')}\n  </item>`];
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    '<channel>',
    `  <title>${esc(o.store)}</title>`,
    `  <link>${esc(o.base)}</link>`,
    `  <description>${esc(`${o.store} · ${o.platform} · ${o.prefs.lang} · ${currency}`)}</description>`,
    ...items,
    '</channel>',
    '</rss>',
  ].join('\n');
}
