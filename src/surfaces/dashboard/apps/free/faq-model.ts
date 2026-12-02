// FAQ free app: pure rules. Store questions show on `/store/faq`; questions tied to a product show on its page.
// Answered shopper questions (reviews, kind 'question') can be copied into the FAQ; nothing is invented.
import type { L } from '../../../merchant/domain';
import type { Review } from '../../../merchant/growth';

export interface FaqItem { id: string; q: L; a: L; productId?: string; on: boolean; from?: string }
export interface FaqSettings extends Record<string, unknown> { items: FaqItem[]; page: boolean; product: boolean; title: L }
export const FAQ_DEFAULTS: FaqSettings = { items: [], page: true, product: true, title: { ar: 'الأسئلة الشائعة', en: 'Frequently asked questions' } };
export const FAQ_MAX = 60;
export const Q_MAX = 160;
export const A_MAX = 1200;

export const nextFaqId = (items: FaqItem[]) => `FQ-${items.reduce((m, x) => Math.max(m, Number(x.id.replace(/\D/g, '')) || 0), 0) + 1}`;

export type FaqError = 'qAr' | 'qEn' | 'aAr' | 'aEn' | 'long' | 'dup';
/** Problems with one question; `others` = the rest of the list (for duplicates in the same place). */
export function faqItemErrors(x: FaqItem, others: FaqItem[]): FaqError[] {
  const out: FaqError[] = [];
  if (!x.q.ar.trim()) out.push('qAr');
  if (!x.q.en.trim()) out.push('qEn');
  if (!x.a.ar.trim()) out.push('aAr');
  if (!x.a.en.trim()) out.push('aEn');
  if ([...x.q.ar].length > Q_MAX || [...x.q.en].length > Q_MAX || [...x.a.ar].length > A_MAX || [...x.a.en].length > A_MAX) out.push('long');
  const norm = (s: string) => s.trim().toLowerCase().replace(/[؟?!.،,\s]+/g, ' ');
  if (x.q.ar.trim() && others.some((o) => o.id !== x.id && (o.productId ?? '') === (x.productId ?? '') && norm(o.q.ar) === norm(x.q.ar))) out.push('dup');
  return out;
}
export type FaqSettingsError = 'title' | 'items' | 'tooMany';
export function faqErrors(s: FaqSettings): FaqSettingsError[] {
  const out: FaqSettingsError[] = [];
  if (!s.title.ar.trim() || !s.title.en.trim()) out.push('title');
  if (s.items.some((x) => faqItemErrors(x, s.items).length)) out.push('items');
  if (s.items.length > FAQ_MAX) out.push('tooMany');
  return out;
}

export const storeFaqs = (s: Pick<FaqSettings, 'items'>) => s.items.filter((x) => x.on && !x.productId);
export const productFaqs = (s: Pick<FaqSettings, 'items'>, productId: string) => s.items.filter((x) => x.on && x.productId === productId);

/** Arabic search: ignores case, diacritics, tatweel and alef/ya/ta-marbuta forms. */
export const foldAr = (s: string) => s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
export function searchFaq(items: FaqItem[], q: string, lang: 'ar' | 'en'): FaqItem[] {
  const words = foldAr(q).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return items;
  return items.filter((x) => { const hay = foldAr(`${x.q[lang]} ${x.a[lang]} ${x.q.ar} ${x.q.en}`); return words.every((w) => hay.includes(w)); });
}

/** Answered, published shopper questions not yet in the FAQ: a starting point the merchant can copy. */
export const importable = (reviews: Review[], items: FaqItem[]) =>
  reviews.filter((r) => r.kind === 'question' && r.status === 'published' && r.reply && !items.some((x) => x.from === r.id));
/** A FAQ entry from a shopper question; the other language is left for the merchant to write. */
export function fromQuestion(r: Review, id: string): FaqItem {
  const ar = /[؀-ۿ]/.test(r.text);
  const replyAr = /[؀-ۿ]/.test(r.reply?.text ?? '');
  return { id, productId: r.productId, on: false, from: r.id, q: { ar: ar ? r.text : '', en: ar ? '' : r.text }, a: { ar: replyAr ? r.reply!.text : '', en: replyAr ? '' : r.reply?.text ?? '' } };
}
