// Review requests free app: pure rules. After delivery (plus the delay the merchant sets) the customer gets one message
// with a link to a quick review page. The optional reward (wallet credit or a single-use coupon) is the same whatever
// the rating, so it never buys good reviews. Reviews land in the existing reviews list for moderation.
import type { L, Order } from '../../../merchant/domain';
import type { Coupon, Review } from '../../../merchant/growth';
import { addDays } from '../../../merchant/wallet';
import { hashOf } from '../../../merchant/growth';

export type AskChannel = 'email' | 'sms';
export type RewardKind = 'none' | 'wallet' | 'coupon';
export interface ReviewAskSettings extends Record<string, unknown> {
  delayDays: number;
  channel: AskChannel;
  text: L;
  reward: { kind: RewardKind; amount: number; pct: number; validDays: number };
}
export const ASK_VARS = ['customer', 'store', 'order', 'link'] as const;
export const ASK_DEFAULTS: ReviewAskSettings = {
  delayDays: 3, channel: 'email',
  text: { ar: 'أهلًا {customer}، وصلك طلبك {order} من {store}. شاركنا رأيك في دقيقة: {link}', en: 'Hi {customer}, your order {order} from {store} arrived. Tell us what you think in a minute: {link}' },
  reward: { kind: 'none', amount: 1000, pct: 10, validDays: 30 },
};

export type AskError = 'textAr' | 'textEn' | 'link' | 'vars' | 'amount' | 'pct' | 'valid' | 'walletOff';
export function askErrors(s: ReviewAskSettings, walletOn: boolean): AskError[] {
  const out: AskError[] = [];
  if (!s.text.ar.trim()) out.push('textAr');
  if (!s.text.en.trim()) out.push('textEn');
  if ((s.text.ar.trim() && !s.text.ar.includes('{link}')) || (s.text.en.trim() && !s.text.en.includes('{link}'))) out.push('link');
  const unknown = (t: string) => [...t.matchAll(/\{([^{}\s]+)\}/g)].some((m) => !(ASK_VARS as readonly string[]).includes(m[1]));
  if (unknown(s.text.ar) || unknown(s.text.en)) out.push('vars');
  if (s.reward.kind === 'wallet') {
    if (!Number.isInteger(s.reward.amount) || s.reward.amount < 100 || s.reward.amount > 50_000) out.push('amount');
    if (!walletOn) out.push('walletOff');
  }
  if (s.reward.kind === 'coupon' && (!Number.isInteger(s.reward.pct) || s.reward.pct < 1 || s.reward.pct > 50)) out.push('pct');
  if (s.reward.kind !== 'none' && (!Number.isInteger(s.reward.validDays) || s.reward.validDays < 7 || s.reward.validDays > 365)) out.push('valid');
  return out;
}
export const fillAsk = (t: string, v: Record<(typeof ASK_VARS)[number], string>) => t.replace(/\{(customer|store|order|link)\}/g, (_, k: keyof typeof v) => v[k]);

export interface ReviewAsk {
  token: string; orderRef: string; customerId: string; channel: AskChannel; at: number; status: 'sent' | 'failed' | 'skipped';
  reason?: 'noContact';
  /** Filled when the customer answers. */
  answeredAt?: number; reviewIds?: string[]; rating?: number;
  reward?: { kind: 'wallet' | 'coupon'; ref: string; amount: number };
}

/** Products on an order the customer can review (one entry per product, priced lines only). */
export function reviewable(o: Order, productIdOf: (sku: string) => string | undefined): { productId: string; name: L }[] {
  const out: { productId: string; name: L }[] = [];
  for (const i of o.items) {
    if (!i.unit) continue;
    const pid = productIdOf(i.sku);
    if (pid && !out.some((x) => x.productId === pid)) out.push({ productId: pid, name: i.name });
  }
  return out;
}

export type AnswerError = 'rating' | 'text' | 'long' | 'done';
export function answerErrors(a: { ratings: Record<string, number>; text: string }, ask: ReviewAsk): AnswerError[] {
  const out: AnswerError[] = [];
  if (ask.answeredAt) out.push('done');
  const rs = Object.values(a.ratings);
  if (!rs.length || rs.some((r) => !Number.isInteger(r) || r < 1 || r > 5)) out.push('rating');
  if (a.text.trim().length > 0 && a.text.trim().length < 3) out.push('text');
  if (a.text.length > 1000) out.push('long');
  return out;
}

/** Reviews from one answer: verified (bought on this order), pending moderation like every review. */
export function reviewsFrom(ask: ReviewAsk, a: { ratings: Record<string, number>; text: string }, author: L, existing: Review[], today: string): Review[] {
  let n = existing.reduce((m, r) => Math.max(m, r.kind === 'review' ? Number(r.id.replace(/\D/g, '')) || 0 : 0), 0);
  return Object.entries(a.ratings).map(([productId, rating]) => ({
    id: `RV-${++n}`, kind: 'review', productId, customerId: ask.customerId, author, rating, text: a.text.trim(), at: today, status: 'pending', verified: true, log: [],
  }));
}

/** Single-use reward coupon for one customer: percent off their next order. */
export function rewardCoupon(ask: ReviewAsk, s: ReviewAskSettings, taken: string[], today: string): Coupon {
  let i = 0; let code = '';
  do code = `THANKS${(hashOf(`${ask.token}:${i++}`) % 46_656).toString(36).toUpperCase().padStart(3, '0')}`; while (taken.includes(code));
  return { code, type: 'percent', value: s.reward.pct, minSpend: 0, limitTotal: 1, limitPerCustomer: 1, used: 0, starts: today, ends: addDays(today, s.reward.validDays), status: 'active', origin: 'review' };
}

export function askResults(list: ReviewAsk[]) {
  const sent = list.filter((x) => x.status === 'sent');
  const answered = sent.filter((x) => x.answeredAt);
  const rated = answered.filter((x) => typeof x.rating === 'number');
  return {
    sent: sent.length, failed: list.filter((x) => x.status === 'failed').length, skipped: list.filter((x) => x.status === 'skipped').length,
    answered: answered.length, rate: sent.length ? Math.round((answered.length * 100) / sent.length) : null,
    avg: rated.length ? Math.round((rated.reduce((s, x) => s + (x.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
    rewards: answered.reduce((s, x) => s + (x.reward?.kind === 'wallet' ? x.reward.amount : 0), 0),
    coupons: answered.filter((x) => x.reward?.kind === 'coupon').length,
  };
}
