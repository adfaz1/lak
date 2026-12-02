// Custom requests & quotes (free app «customorder»): rules only. A shopper describes something special on the store's
// request page; it lands in the service inbox as a case. The merchant answers with a quote (unit price, quantity,
// details, valid until, how it is paid); once the quote is accepted it becomes a manual order through the orders
// section's own createManual (dashboard/orders/model.ts), so stock, customer and timeline behave like any manual order.
import { CITIES, type L } from '../../../merchant/domain';
import { emptyManual, validPhone, type ManualDraft, type SkuOption } from '../../orders/model';

export interface CustomSettings {
  /** One line at the top of the request page. */
  intro: string;
  askBudget: boolean;
  askDate: boolean;
  /** Days a quote stays valid by default. */
  validDays: number;
}
export const CUSTOM_DEFAULTS: CustomSettings = { intro: 'صف ما تريده وسنرد عليك بعرض سعر خلال يوم عمل.', askBudget: true, askDate: true, validDays: 7 };
export type CustomSetError = 'intro' | 'days';
export function customProblems(s: CustomSettings): CustomSetError[] {
  const out: CustomSetError[] = [];
  if (s.intro.trim().length > 160) out.push('intro');
  if (!Number.isInteger(s.validDays) || s.validDays < 1 || s.validDays > 60) out.push('days');
  return out;
}

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace('٫', '.').trim();
export const intOf = (s: string) => (/^\d+$/.test(digits(s)) ? Number(digits(s)) : NaN);
/** Riyals as typed (Arabic digits, up to 2 decimals) → halalas, or null. */
export const moneyOf = (s: string): number | null => { const t = digits(s).replace(/[,،\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null; };

export interface RequestForm { name: string; phone: string; email: string; city: string; text: string; qty: string; budget: string; needBy: string }
export const emptyRequest = (): RequestForm => ({ name: '', phone: '', email: '', city: '', text: '', qty: '1', budget: '', needBy: '' });
export type ReqError = 'name' | 'phone' | 'email' | 'city' | 'text' | 'long' | 'qty' | 'budget' | 'date';
export const TEXT_MAX = 1000;
export function requestProblems(f: RequestForm, s: CustomSettings, today: string): ReqError[] {
  const out: ReqError[] = [];
  if (!f.name.trim()) out.push('name');
  if (!validPhone(f.phone)) out.push('phone');
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) out.push('email');
  if (!CITIES.some((c) => c.en === f.city)) out.push('city');
  if (f.text.trim().length < 10) out.push('text');
  else if (f.text.trim().length > TEXT_MAX) out.push('long');
  const q = intOf(f.qty);
  if (!Number.isInteger(q) || q < 1 || q > 999) out.push('qty');
  if (s.askBudget && f.budget.trim() && moneyOf(f.budget) === null) out.push('budget');
  if (s.askDate && f.needBy && f.needBy < today) out.push('date');
  return out;
}

export type ReqStatus = 'new' | 'quoted' | 'accepted' | 'declined' | 'ordered' | 'closed';
export interface Quote { unit: number; qty: number; details: string; validUntil: string; pay: 'link' | 'cod'; freeShipping: boolean; at: number; by: string }
export interface CustomRequest {
  id: string; at: number; name: string; phone: string; email?: string; city: L; text: string; qty: number;
  budget?: number; needBy?: string; caseId: string; customerId: string;
  status: ReqStatus; quote?: Quote;
  /** Street and district the shopper gave when accepting. */
  address?: string;
  orderRef?: string;
  log: { what: string; by: string; at: number }[];
}
export const nextRequestId = (list: { id: string }[]) => `RQ-${list.reduce((m, r) => Math.max(m, Number(r.id.replace(/\D/g, '')) || 0), 1000) + 1}`;

export interface QuoteForm { unit: string; qty: string; details: string; days: string; pay: 'link' | 'cod'; freeShipping: boolean }
export type QuoteError = 'unit' | 'qty' | 'details' | 'days';
export function quoteProblems(q: QuoteForm): QuoteError[] {
  const out: QuoteError[] = [];
  const u = moneyOf(q.unit);
  if (u === null || u <= 0) out.push('unit');
  const n = intOf(q.qty);
  if (!Number.isInteger(n) || n < 1 || n > 999) out.push('qty');
  if (!q.details.trim() || q.details.trim().length > 500) out.push('details');
  const d = intOf(q.days);
  if (!Number.isInteger(d) || d < 1 || d > 60) out.push('days');
  return out;
}
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export function makeQuote(q: QuoteForm, today: string, by: string, now: number): Quote {
  return { unit: moneyOf(q.unit)!, qty: intOf(q.qty), details: q.details.trim(), validUntil: addDays(today, intOf(q.days)), pay: q.pay, freeShipping: q.freeShipping, at: now, by };
}

/** What the shopper can do with the request now. A quote past its date can no longer be accepted. */
export function viewState(r: CustomRequest, today: string): ReqStatus | 'expired' {
  if (r.status === 'quoted' && r.quote && r.quote.validUntil < today) return 'expired';
  return r.status;
}
export const quoteTotal = (q: Pick<Quote, 'unit' | 'qty'>) => q.unit * q.qty;

/** The special item as a catalogue choice for createManual: made to order, so no stock limit and no warehouse hold. */
export function customOption(r: CustomRequest): SkuOption {
  const q = r.quote!;
  const name: L = { ar: `طلب خاص ${r.id}: ${q.details.slice(0, 60)}`, en: `Custom request ${r.id}: ${q.details.slice(0, 60)}` };
  return { productId: `custom-${r.id}`, sku: `CUSTOM-${r.id}`, name, unit: q.unit, weight: 0, avail: {}, total: Number.POSITIVE_INFINITY, unlimited: true };
}

/** The manual-order draft an accepted quote becomes: the request's customer, city and address, one line, the quote's payment. */
export function toManualDraft(r: CustomRequest): ManualDraft {
  const q = r.quote!;
  return {
    ...emptyManual(), customerId: r.customerId, city: r.city.en, address: r.address?.trim() || r.city.ar,
    customerNote: `${r.id} · ${r.text.trim().slice(0, 200)}`, lines: [{ sku: `CUSTOM-${r.id}`, qty: String(q.qty) }],
    freeShipping: q.freeShipping, pay: q.pay,
  };
}

export function requestStats(list: CustomRequest[], orderTotal: (ref: string) => number | null): { requests: number; open: number; quoted: number; ordered: number; value: number; rate: number | null } {
  const quoted = list.filter((r) => r.quote).length;
  const ordered = list.filter((r) => r.orderRef);
  return {
    requests: list.length, open: list.filter((r) => r.status === 'new').length, quoted, ordered: ordered.length,
    value: ordered.reduce((s, r) => s + (orderTotal(r.orderRef!) ?? 0), 0), rate: quoted ? ordered.length / quoted : null,
  };
}
