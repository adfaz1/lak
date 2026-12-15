// Tags & site verification free app: pure rules. The five real ownership meta tags (Google Search Console, Bing
// Webmaster, Yandex Webmaster, Pinterest, Meta domain verification) with their exact `name` and code format; pasting
// either the bare code or the whole `<meta>` tag; a Google Ads conversion (AW-ID/label, also pulled from a pasted gtag
// snippet) and a Google Tag Manager container ID; and the purchase conversion payload built from a real order.
import type { L } from '../../../merchant/domain';

export type VerifyKey = 'google' | 'bing' | 'yandex' | 'pinterest' | 'facebook';
export const VERIFY_KEYS: VerifyKey[] = ['google', 'bing', 'yandex', 'pinterest', 'facebook'];

export interface VerifySpec { meta: string; label: L; where: L; re: RegExp; example: string }
export const VERIFY: Record<VerifyKey, VerifySpec> = {
  google: { meta: 'google-site-verification', label: { ar: 'Google Search Console', en: 'Google Search Console' }, where: { ar: 'Search Console ← إضافة موقع ← بادئة عنوان URL ← وسم HTML', en: 'Search Console → Add property → URL prefix → HTML tag' }, re: /^[A-Za-z0-9_-]{20,100}$/, example: 'm0WIkN7c1mV6_hC6tqH2s1xg8kEo5mJm8eLwQXo3fbc' },
  bing: { meta: 'msvalidate.01', label: { ar: 'Bing Webmaster Tools', en: 'Bing Webmaster Tools' }, where: { ar: 'Bing Webmaster ← إضافة موقع ← وسم HTML Meta', en: 'Bing Webmaster → Add site → HTML Meta Tag' }, re: /^[A-Fa-f0-9]{32}$/, example: '6E1A3B5C7D9F0A2B4C6D8E0F1A3B5C7D' },
  yandex: { meta: 'yandex-verification', label: { ar: 'Yandex Webmaster', en: 'Yandex Webmaster' }, where: { ar: 'Yandex Webmaster ← إضافة موقع ← وسم Meta', en: 'Yandex Webmaster → Add site → Meta tag' }, re: /^[a-f0-9]{16}$/i, example: '3a9b1c2d4e5f6071' },
  pinterest: { meta: 'p:domain_verify', label: { ar: 'Pinterest', en: 'Pinterest' }, where: { ar: 'Pinterest ← الإعدادات ← المطالبة بالموقع ← وسم HTML', en: 'Pinterest → Settings → Claimed accounts → HTML tag' }, re: /^[a-f0-9]{32}$/i, example: '0f1e2d3c4b5a69788796a5b4c3d2e1f0' },
  facebook: { meta: 'facebook-domain-verification', label: { ar: 'Meta (التحقق من النطاق)', en: 'Meta domain verification' }, where: { ar: 'مدير أعمال Meta ← أمان العلامة التجارية ← النطاقات ← وسم Meta', en: 'Meta Business Manager → Brand safety → Domains → Meta tag' }, re: /^[a-z0-9]{20,40}$/, example: 'k3j9x0q2w8e7r6t5y4u1i0o9p8a7s6' },
};

const toLatin = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((x) => x !== undefined);

export type CodeError = 'format' | 'other_meta' | 'not_meta' | 'many';
export interface Parsed { code: string; error?: CodeError; /** For `other_meta`: whose tag it is, when it is one we know. */ belongs?: VerifyKey; meta?: string }

/** Which of our services a meta `name` belongs to. */
export const keyForMeta = (name: string): VerifyKey | undefined => VERIFY_KEYS.find((k) => VERIFY[k].meta.toLowerCase() === name.trim().toLowerCase());

/**
 * Read what the merchant pasted for one service: a bare code, or the whole `<meta name=… content=…>` tag (the code is
 * taken from `content`). Empty input is valid (the tag is simply not added).
 */
export function parseVerify(key: VerifyKey, raw: string): Parsed {
  const t = toLatin(raw).trim();
  if (!t) return { code: '' };
  if (/<\s*meta\b/i.test(t)) {
    const tags = t.match(/<\s*meta\b[^>]*>/gi) ?? [];
    if (tags.length > 1) return { code: '', error: 'many' };
    const tag = tags[0] ?? t;
    const name = attr(tag, 'name') ?? attr(tag, 'property') ?? '';
    const content = (attr(tag, 'content') ?? '').trim();
    if (name.toLowerCase() !== VERIFY[key].meta.toLowerCase()) return { code: content, error: 'other_meta', belongs: keyForMeta(name), meta: name };
    return VERIFY[key].re.test(content) ? { code: content } : { code: content, error: 'format' };
  }
  if (/[<>]/.test(t)) return { code: '', error: 'not_meta' };
  const code = t.replace(/^["']|["']$/g, '').trim();
  return VERIFY[key].re.test(code) ? { code } : { code, error: 'format' };
}

/** The exact element added to the head of store pages. */
export const metaHtml = (key: VerifyKey, code: string) => `<meta name="${VERIFY[key].meta}" content="${code.replace(/"/g, '&quot;')}" />`;

// ---- Google Ads conversion & Tag Manager ----

export interface AdsParsed { id: string; label: string; error?: 'id' | 'label' }
/**
 * A Google Ads conversion: `AW-123456789/AbC-dEfG_hI` (the «send_to» value), or a pasted event snippet that contains
 * it. A bare ID without a label is accepted only to say the label is missing.
 */
export function parseAds(raw: string): AdsParsed {
  const t = toLatin(raw).trim();
  if (!t) return { id: '', label: '' };
  const m = t.match(/AW-(\d+)(?:\s*\/\s*([A-Za-z0-9_-]+))?/i);
  if (!m) return { id: '', label: '', error: 'id' };
  const id = `AW-${m[1]}`;
  const label = m[2] ?? '';
  if (!/^\d{9,11}$/.test(m[1])) return { id, label, error: 'id' };
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(label)) return { id, label, error: 'label' };
  return { id, label };
}
export const sendTo = (a: { id: string; label: string }) => `${a.id}/${a.label}`;

/** A Tag Manager container ID (`GTM-XXXXXXX`); case-insensitive in, upper-case out. */
export function parseGtm(raw: string): { id: string; error?: 'format' } {
  const t = toLatin(raw).trim().toUpperCase();
  if (!t) return { id: '' };
  const m = t.match(/GTM-[A-Z0-9]{4,10}/);
  if (!m) return { id: '', error: 'format' };
  return { id: m[0] };
}

export interface TagsSettings extends Record<string, unknown> {
  verify: Record<VerifyKey, string>;
  /** Google Ads conversion as pasted (normalised on save). */
  ads: string;
  /** Which order amount is reported as the conversion value. */
  value: 'total' | 'net';
  gtm: string;
}
export const TAGS_DEFAULTS: TagsSettings = { verify: { google: '', bing: '', yandex: '', pinterest: '', facebook: '' }, ads: '', value: 'total', gtm: '' };

/** Every problem that blocks the save, by field. */
export function tagsProblems(s: TagsSettings): Partial<Record<VerifyKey | 'ads' | 'gtm', string>> {
  const out: Partial<Record<VerifyKey | 'ads' | 'gtm', string>> = {};
  for (const k of VERIFY_KEYS) { const p = parseVerify(k, s.verify[k] ?? ''); if (p.error) out[k] = p.error; }
  const a = parseAds(s.ads); if (a.error) out.ads = a.error;
  const g = parseGtm(s.gtm); if (g.error) out.gtm = g.error;
  return out;
}

/** The meta tags the store adds (only valid, filled codes). */
export function activeMetas(s: TagsSettings): { key: VerifyKey; name: string; content: string }[] {
  return VERIFY_KEYS.flatMap((k) => { const p = parseVerify(k, s.verify?.[k] ?? ''); return p.code && !p.error ? [{ key: k, name: VERIFY[k].meta, content: p.code }] : []; });
}

export interface OrderTotals { subtotal: number; discount: number; shipping: number; codFee: number; total: number; vat: number; wrap?: number; donation?: number }
/** Order amounts are in halalas (minor units); tags report riyals with two decimals. */
export const riyals = (halalas: number) => Math.round(halalas) / 100;
/** Conversion value in riyals: `total` = what the shopper paid less any donation; `net` = also less VAT, delivery and COD fee. */
export function conversionValue(t: OrderTotals, mode: TagsSettings['value']): number {
  const paid = t.total - (t.donation ?? 0);
  const v = mode === 'net' ? paid - t.vat - t.shipping - t.codFee : paid;
  return riyals(Math.max(0, v));
}

export type FiredTag = 'google_ads' | 'gtm';
export interface Fired { id: string; at: number; tag: FiredTag; event: 'purchase'; ref: string; test?: boolean; payload: Record<string, unknown> }
export const MAX_FIRED = 100;

/** What fires for a purchase, given the saved settings; empty when nothing is configured. */
export function purchaseTags(s: TagsSettings, order: { ref: string; totals: OrderTotals; lines: { productId: string; qty: number; unit?: number }[] }, currency = 'SAR'): { tag: FiredTag; payload: Record<string, unknown> }[] {
  const value = conversionValue(order.totals, s.value);
  const out: { tag: FiredTag; payload: Record<string, unknown> }[] = [];
  const a = parseAds(s.ads);
  if (a.id && !a.error) out.push({ tag: 'google_ads', payload: { event: 'conversion', send_to: sendTo(a), value, currency, transaction_id: order.ref } });
  const g = parseGtm(s.gtm);
  if (g.id && !g.error) out.push({ tag: 'gtm', payload: { event: 'purchase', container: g.id, ecommerce: { transaction_id: order.ref, value, currency, tax: riyals(order.totals.vat), shipping: riyals(order.totals.shipping), items: order.lines.map((l) => ({ item_id: l.productId, quantity: l.qty, ...(l.unit !== undefined ? { price: riyals(l.unit) } : {}) })) } } });
  return out;
}

/** One conversion per order and tag: the same transaction never fires twice (reloads, payment retries). */
export function addFired(log: Fired[], next: Fired[]): Fired[] {
  const seen = new Set(log.filter((f) => !f.test).map((f) => `${f.tag}|${f.ref}`));
  const fresh = next.filter((f) => f.test || !seen.has(`${f.tag}|${f.ref}`));
  return fresh.length ? [...fresh, ...log].slice(0, MAX_FIRED) : log;
}
