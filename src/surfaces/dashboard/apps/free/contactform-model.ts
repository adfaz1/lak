// Contact forms (free app «contactform»): rules only. The merchant builds the form on the store's existing «Contact
// us» page: fields (text, email, Saudi mobile, list, long text, order number, one attachment ≤ 5 MB), which are
// required, topics that decide where a message goes (case type, team member, and whether an order number is linked
// when it matches the sender's mobile), a consent line and the thank-you text. Each message opens a REAL case in the
// after-sale inbox (merchant/inbox.ts); the shopper gets the case number as a reference. Spam guard: a hidden
// honeypot field, a minimum time to fill the form and a per-session limit.
import type { L, Order } from '../../../merchant/domain';
import type { Customer } from '../../../merchant/workspace';
import { nextCaseId, suggestPriority, type Case, type CaseType } from '../../../merchant/inbox';
import { mobileKey, validEmail } from './livechat-model';

export type CfKind = 'text' | 'email' | 'mobile' | 'select' | 'textarea' | 'order' | 'file';
export const CF_KINDS: CfKind[] = ['text', 'email', 'mobile', 'select', 'textarea', 'order', 'file'];
export interface CfField {
  id: string;
  kind: CfKind;
  label: L;
  required: boolean;
  /** Choices of a list field. */
  options: L[];
  /** Fields every message needs (name, mobile, message): they stay required and cannot be removed. */
  core?: boolean;
}
export type CfCaseType = Extract<CaseType, 'question' | 'complaint' | 'message' | 'shipping' | 'return'>;
export const CF_CASE_TYPES: CfCaseType[] = ['question', 'complaint', 'shipping', 'return', 'message'];
export interface CfTopic {
  id: string;
  label: L;
  /** The inbox case type this topic opens. */
  type: CfCaseType;
  /** Ask for the order number and link the order when it matches the sender's mobile. */
  linkOrder: boolean;
  /** Team member the case is assigned to; empty = unassigned. */
  assignee: string;
}
export interface CfSettings {
  fields: CfField[];
  topics: CfTopic[];
  /** Consent line shown above the send button; empty = none. Ticking it is required when present. */
  consent: L;
  /** What the shopper reads after sending (the reference number is added below it). */
  success: L;
  /** Seconds a person needs at least to fill the form; faster sends are treated as automated. */
  minSeconds: number;
  /** Messages one browser session may send per hour. */
  maxPerHour: number;
}

const l = (ar: string, en: string): L => ({ ar, en });
export const CF_DEFAULTS: CfSettings = {
  fields: [
    { id: 'name', kind: 'text', label: l('الاسم', 'Name'), required: true, options: [], core: true },
    { id: 'mobile', kind: 'mobile', label: l('رقم الجوال', 'Mobile number'), required: true, options: [], core: true },
    { id: 'email', kind: 'email', label: l('البريد الإلكتروني', 'Email'), required: false, options: [] },
    { id: 'order', kind: 'order', label: l('رقم الطلب', 'Order number'), required: false, options: [] },
    { id: 'message', kind: 'textarea', label: l('رسالتك', 'Your message'), required: true, options: [], core: true },
    { id: 'file', kind: 'file', label: l('مرفق (صورة أو PDF)', 'Attachment (image or PDF)'), required: false, options: [] },
  ],
  topics: [
    { id: 'order', label: l('استفسار عن طلب', 'A question about an order'), type: 'question', linkOrder: true, assignee: '' },
    { id: 'complaint', label: l('شكوى', 'A complaint'), type: 'complaint', linkOrder: true, assignee: '' },
    { id: 'product', label: l('سؤال عن منتج', 'A question about a product'), type: 'question', linkOrder: false, assignee: '' },
    { id: 'business', label: l('تعاون وطلبات الجملة', 'Partnerships & wholesale'), type: 'message', linkOrder: false, assignee: '' },
  ],
  consent: l('أوافق على استخدام بياناتي للرد على رسالتي فقط.', 'I agree my details are used only to answer this message.'),
  success: l('وصلتنا رسالتك، وسنرد عليك خلال يوم عمل.', 'We got your message and will reply within one working day.'),
  minSeconds: 3,
  maxPerHour: 3,
};

/* ---------- The merchant's form ---------- */

export const MAX_FIELDS = 12;
export const MAX_TOPICS = 8;
export type CfIssue =
  | { code: 'label' | 'options'; id: string }
  | { code: 'topicLabel'; id: string }
  | { code: 'tooMany' | 'twoOrders' | 'twoFiles' | 'noTopic' | 'tooManyTopics' | 'success' | 'minSeconds' | 'maxPerHour' };
export function cfProblems(s: CfSettings): CfIssue[] {
  const out: CfIssue[] = [];
  if (s.fields.length > MAX_FIELDS) out.push({ code: 'tooMany' });
  for (const f of s.fields) {
    if (!f.label.ar.trim() || f.label.ar.trim().length > 60 || f.label.en.length > 60) out.push({ code: 'label', id: f.id });
    if (f.kind === 'select' && f.options.filter((o) => o.ar.trim()).length < 2) out.push({ code: 'options', id: f.id });
  }
  if (s.fields.filter((f) => f.kind === 'order').length > 1) out.push({ code: 'twoOrders' });
  if (s.fields.filter((f) => f.kind === 'file').length > 1) out.push({ code: 'twoFiles' });
  if (!s.topics.length) out.push({ code: 'noTopic' });
  if (s.topics.length > MAX_TOPICS) out.push({ code: 'tooManyTopics' });
  for (const t of s.topics) if (!t.label.ar.trim() || t.label.ar.trim().length > 60) out.push({ code: 'topicLabel', id: t.id });
  if (!s.success.ar.trim()) out.push({ code: 'success' });
  if (!Number.isInteger(s.minSeconds) || s.minSeconds < 0 || s.minSeconds > 60) out.push({ code: 'minSeconds' });
  if (!Number.isInteger(s.maxPerHour) || s.maxPerHour < 1 || s.maxPerHour > 50) out.push({ code: 'maxPerHour' });
  return out;
}
export const nextFieldId = (s: CfSettings) => `f${s.fields.reduce((m, f) => Math.max(m, Number(f.id.replace(/\D/g, '')) || 0), 0) + 1}`;
export const nextTopicId = (s: CfSettings) => `t${s.topics.reduce((m, t) => Math.max(m, Number(t.id.replace(/\D/g, '')) || 0), 0) + 1}`;
export function moveItem<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const out = [...list];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/* ---------- The shopper's message ---------- */

export const MAX_FILE = 5 * 1024 * 1024;
export const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const FILE_EXT = /\.(jpe?g|png|webp|pdf)$/i;
export interface FileMeta { name: string; size: number; type: string }
export type CfError = 'required' | 'email' | 'mobile' | 'order' | 'option' | 'long' | 'fileSize' | 'fileType' | 'topic' | 'consent';

const latin = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
/** An order number as typed («#10482», «١٠٤٨٢») → digits, or null. */
export function orderNo(s: string): string | null {
  const t = latin(s).trim().replace(/^#/, '').replace(/\s/g, '');
  return /^\d{3,10}$/.test(t) ? t : null;
}
/** The order field is required for topics that link an order. */
export const isRequired = (f: CfField, topic: CfTopic | undefined) => f.required || !!f.core || (f.kind === 'order' && !!topic?.linkOrder);

/** Problems per field id, plus 'topic' and 'consent'. Empty = the message can be sent. */
export function validateMessage(s: CfSettings, p: { topicId: string; values: Record<string, string>; file: FileMeta | null; consented: boolean }): Record<string, CfError> {
  const out: Record<string, CfError> = {};
  const topic = s.topics.find((t) => t.id === p.topicId);
  if (s.topics.length && !topic) out.topic = 'topic';
  for (const f of s.fields) {
    if (f.kind === 'file') {
      if (!p.file) { if (isRequired(f, topic)) out[f.id] = 'required'; continue; }
      if (!FILE_TYPES.includes(p.file.type) || !FILE_EXT.test(p.file.name)) out[f.id] = 'fileType';
      else if (p.file.size > MAX_FILE || p.file.size <= 0) out[f.id] = 'fileSize';
      continue;
    }
    const v = (p.values[f.id] ?? '').trim();
    if (!v) { if (isRequired(f, topic)) out[f.id] = 'required'; continue; }
    if (f.kind === 'email' && !validEmail(v)) out[f.id] = 'email';
    else if (f.kind === 'mobile' && !mobileKey(v)) out[f.id] = 'mobile';
    else if (f.kind === 'order' && !orderNo(v)) out[f.id] = 'order';
    else if (f.kind === 'select' && !f.options.some((o) => o.ar === v || o.en === v)) out[f.id] = 'option';
    else if (v.length > (f.kind === 'textarea' ? 1000 : 120)) out[f.id] = 'long';
    else if (f.kind === 'textarea' && f.core && v.length < 5) out[f.id] = 'required';
  }
  if (s.consent.ar.trim() && !p.consented) out.consent = 'consent';
  return out;
}

/* ---------- Spam guard ---------- */

export type SpamWhy = 'honeypot' | 'tooFast' | 'rate';
/**
 * Automated or repeated sends: the hidden field was filled, the form was sent faster than a person can fill it, or
 * this session already sent the hourly maximum. `sent` = this session's send times.
 */
export function spamCheck(s: Pick<CfSettings, 'minSeconds' | 'maxPerHour'>, p: { honeypot: string; startedAt: number; now: number; sent: number[] }): SpamWhy | null {
  if (p.honeypot.trim()) return 'honeypot';
  if (p.now - p.startedAt < s.minSeconds * 1000) return 'tooFast';
  if (p.sent.filter((t) => p.now - t < 3_600_000).length >= s.maxPerHour) return 'rate';
  return null;
}

/* ---------- Linking the order ---------- */

/** The mobile on the order, or on its customer record. */
export function orderMobile(o: Order, customers: Customer[]): string | null {
  const c = customers.find((x) => x.id === o.customerId) ?? customers.find((x) => x.name.en === o.customer.en);
  return mobileKey(o.contact?.phone ?? '') ?? mobileKey(c?.phone ?? '');
}
/** The order the shopper named, only when its mobile matches theirs (otherwise nothing is revealed or linked). */
export function matchOrder(orders: Order[], customers: Customer[], ref: string, mobile: string): Order | null {
  const no = orderNo(ref);
  const key = mobileKey(mobile);
  if (!no || !key) return null;
  const o = orders.find((x) => x.ref === no);
  return o && orderMobile(o, customers) === key ? o : null;
}

/* ---------- The inbox case ---------- */

export const CONTACT_MARK = 'contact';
export const isContact = (c: Case) => c.source === 'store' && !!c.sourceId?.startsWith(`${CONTACT_MARK}:`);
export const topicOfCase = (c: Case) => c.sourceId?.split(':')[1] ?? '';

/** The message as the merchant reads it: each answered field on its own line, the message last. */
/** A chosen option written in the message language (the form stores the Arabic value). */
function optionText(f: CfField, v: string, lang: 'ar' | 'en'): string {
  const o = f.options.find((x) => x.ar === v || x.en === v);
  return o ? (lang === 'en' ? o.en || o.ar : o.ar) : v;
}

export function messageText(s: CfSettings, values: Record<string, string>, file: FileMeta | null, lang: 'ar' | 'en'): string {
  const lines: string[] = [];
  let body = '';
  for (const f of s.fields) {
    if (f.kind === 'file') { if (file) lines.push(`${f.label[lang] || f.label.ar}: ${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`); continue; }
    const v = (values[f.id] ?? '').trim();
    if (!v) continue;
    if (f.id === 'message' || (f.core && f.kind === 'textarea')) { body = v; continue; }
    lines.push(`${f.label[lang] || f.label.ar}: ${f.kind === 'mobile' ? `+966${mobileKey(v)}` : f.kind === 'order' ? `#${orderNo(v)}` : f.kind === 'select' ? optionText(f, v, lang) : v}`);
  }
  return [...lines, '', body].join('\n').trim();
}

/** A new inbox case from the form. A matched order is linked; an order number that did not match is noted internally. */
export function contactCase(list: Case[], p: { s: CfSettings; topic: CfTopic; values: Record<string, string>; file: FileMeta | null; order: Order | null; customerId?: string; lang: 'ar' | 'en' }, now: number): Case {
  const id = nextCaseId(list);
  const name = (p.values.name ?? '').trim() || (p.lang === 'ar' ? 'زائر' : 'Visitor');
  const asked = p.s.fields.find((f) => f.kind === 'order');
  const typed = asked ? orderNo(p.values[asked.id] ?? '') : null;
  const notes = typed && !p.order
    ? [{ id: `${id}-N1`, text: `ذكر المرسل الطلب #${typed} لكن جواله لا يطابق جوال الطلب، فلم يُربط. تحقق قبل مشاركة أي تفاصيل.`, by: 'system', at: now }]
    : [];
  return {
    id, type: p.topic.type, status: 'new', priority: suggestPriority(p.topic.type), subject: { ar: `نموذج التواصل: ${p.topic.label.ar}`, en: `Contact form: ${p.topic.label.en || p.topic.label.ar}` },
    source: 'store', sourceId: `${CONTACT_MARK}:${p.topic.id}`, orderRef: p.order?.ref, customerId: p.order?.customerId ?? p.customerId,
    customer: p.order?.customer ?? { ar: name, en: name }, lang: p.lang, openedAt: now, updatedAt: now, waitingSince: now,
    assignee: p.topic.assignee || undefined,
    messages: [{ id: `${id}-M1`, from: 'customer', text: messageText(p.s, p.values, p.file, p.lang), lang: p.lang, at: now, channel: 'store' }],
    notes, actions: [], log: [{ what: 'opened', by: 'customer', at: now, detail: 'contact-form' }],
  };
}

/* ---------- Results ---------- */

export interface CfStats { total: number; week: number; open: number; linked: number; byTopic: Record<string, number> }
export function cfStats(cases: Case[], now: number): CfStats {
  const mine = cases.filter(isContact);
  const byTopic: Record<string, number> = {};
  for (const c of mine) byTopic[topicOfCase(c)] = (byTopic[topicOfCase(c)] ?? 0) + 1;
  return {
    total: mine.length, week: mine.filter((c) => now - c.openedAt < 7 * 86_400_000).length,
    open: mine.filter((c) => c.status !== 'resolved').length, linked: mine.filter((c) => !!c.orderRef).length, byTopic,
  };
}
