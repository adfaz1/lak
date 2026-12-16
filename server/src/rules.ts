// Pure rules the server enforces: phone numbers, roles and what each role may change in a synced document.
// They mirror the app's own checks (src/surfaces/merchant/perms.ts) so the UI and the server agree.

export type Role = 'owner' | 'fulfilment' | 'finance' | 'marketing';
export const ROLES: Role[] = ['owner', 'fulfilment', 'finance', 'marketing'];
export const isRole = (r: unknown): r is Role => typeof r === 'string' && (ROLES as string[]).includes(r);

/** Saudi mobile number in E.164 (+9665XXXXXXXX), from the ways people type it (incl. Arabic-Indic digits). */
export function normalizePhone(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const latin = input.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  let d = latin.replace(/[\s\-()+]/g, '');
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith('00966')) d = d.slice(5);
  else if (d.startsWith('966')) d = d.slice(3);
  else if (d.startsWith('0')) d = d.slice(1);
  return /^5\d{8}$/.test(d) ? `+966${d}` : null;
}
/** +9665XXXXXXXX → 05X XXX XXXX for messages. */
export const displayPhone = (e164: string) => `0${e164.slice(4, 6)} ${e164.slice(6, 9)} ${e164.slice(9)}`;

/** Collections the app syncs, and who may write each. */
export const COLLECTIONS = ['orders', 'orderApps'] as const;
export type Coll = (typeof COLLECTIONS)[number];
export const isColl = (c: unknown): c is Coll => typeof c === 'string' && (COLLECTIONS as readonly string[]).includes(c);
const WRITERS: Record<Coll, Role[]> = { orders: ['owner', 'fulfilment', 'finance'], orderApps: ['owner', 'fulfilment', 'finance'] };
/** Marketing has no orders page in the app, so it does not read orders either. */
const READERS: Record<Coll, Role[]> = { orders: ['owner', 'fulfilment', 'finance'], orderApps: ['owner', 'fulfilment', 'finance'] };
export const canRead = (role: Role, coll: Coll) => READERS[coll].includes(role);
export const canWrite = (role: Role, coll: Coll) => WRITERS[coll].includes(role);

/** Sees amounts: owner and finance (the app's `seesMoney`). */
export const seesMoney = (role: Role) => role === 'owner' || role === 'finance';

type J = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const itemsMoney = (o: J) => (Array.isArray(o.items) ? o.items : []).map((i: J) => ({ sku: i?.sku, qty: i?.qty, unit: i?.unit }));

/** Order fields by capability. Fields not listed (log, activity, notes, tags…) are open to every writer. */
const MONEY_FIELDS = ['fee', 'discount', 'coupon', 'offers', 'refunds', 'payment', 'settled'] as const;
const FULFIL_FIELDS = ['ful', 'ship', 'fulfilments', 'slips', 'returns'] as const;
const OWNER_ONLY = ['ref', 'customer', 'customerId', 'channel', 'placedAt'] as const;

/**
 * Which protected order fields `role` changed between `before` and `after` (empty = allowed).
 * Fulfilment: picking, packing, shipping, confirming — not money. Finance: refunds and payments — not fulfilment.
 */
export function forbiddenOrderChanges(role: Role, before: J | null, after: J): string[] {
  if (role === 'owner') return [];
  if (!before) return []; // a new order (the checkout made it); creation itself is checked by canWrite
  const out: string[] = [];
  const check = (f: string) => { if (!same(before[f], after[f])) out.push(f); };
  OWNER_ONLY.forEach(check);
  if (!same(itemsMoney(before), itemsMoney(after))) out.push('items');
  if (role === 'fulfilment') MONEY_FIELDS.forEach(check);
  if (role === 'finance') FULFIL_FIELDS.forEach(check);
  return out;
}

/**
 * Fields every phone relies on to show an order. A copy without them would break the order book on every device
 * of the store (a missing `hoursAgo` made an invalid date), so the server refuses it. Empty = fine.
 */
export function orderShapeErrors(o: J, key: string): string[] {
  const bad: string[] = [];
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  const label = (v: unknown) => !!v && typeof v === 'object' && typeof (v as J).ar === 'string' && typeof (v as J).en === 'string';
  if (o.ref !== key) bad.push('ref');
  if (!label(o.customer)) bad.push('customer');
  if (!label(o.city)) bad.push('city');
  if (!num(o.hoursAgo)) bad.push('hoursAgo');
  if (!num(o.fee)) bad.push('fee');
  for (const f of ['pay', 'ful', 'ship', 'channel'] as const) if (typeof o[f] !== 'string') bad.push(f);
  for (const f of ['log', 'fulfilments', 'refunds'] as const) if (!Array.isArray(o[f])) bad.push(f);
  if (!Array.isArray(o.items) || !(o.items as unknown[]).every((i) => !!i && typeof i === 'object' && num((i as J).qty) && num((i as J).unit) && label((i as J).name))) bad.push('items');
  if (o.placedAt !== undefined && !num(o.placedAt)) bad.push('placedAt');
  if (o.discount !== undefined && !num(o.discount)) bad.push('discount');
  return bad;
}

/** Amount of an order in riyals (data in halalas), as the app computes `total`. */
export function orderTotal(o: J): number | null {
  if (!Array.isArray(o.items)) return null;
  const sub = (o.items as J[]).reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.unit) || 0), 0);
  return (sub - (Number(o.discount) || 0) + (Number(o.fee) || 0)) / 100;
}

const L = (v: unknown, lang: 'ar' | 'en'): string => (v && typeof v === 'object' ? String((v as J)[lang] ?? '') : typeof v === 'string' ? v : '');

/** The system notification for a new order, as each role may see it (no amounts for fulfilment). */
export function newOrderNotice(o: J, role: Role, lang: 'ar' | 'en' = 'ar') {
  const ref = String(o.ref ?? '');
  const cod = (o.payment as J | undefined)?.method === 'cod' || (o.manual as J | undefined)?.pay === 'cod';
  const amount = orderTotal(o);
  const money = seesMoney(role) && amount !== null ? (lang === 'ar' ? ` · ${amount.toFixed(2)} ر.س` : ` · SAR ${amount.toFixed(2)}`) : '';
  const who = L(o.customer, lang); const city = L(o.city, lang);
  const title = lang === 'ar' ? `طلب جديد #${ref}${cod ? ' · دفع عند الاستلام' : ''}` : `New order #${ref}${cod ? ' · cash on delivery' : ''}`;
  const tail = cod ? (lang === 'ar' ? ' — أكّده قبل التجهيز' : ' — confirm before fulfilling') : '';
  const body = `${[who, city].filter(Boolean).join(' · ')}${money}${tail}`;
  const href = `#/m/orders/${encodeURIComponent(ref)}`;
  const actions = cod && role !== 'marketing'
    ? [{ id: 'confirm', title: lang === 'ar' ? 'أكّد' : 'Confirm', href: `${href}?act=confirm` }, { id: 'open', title: lang === 'ar' ? 'افتح' : 'Open', href }]
    : [{ id: 'open', title: lang === 'ar' ? 'افتح' : 'Open', href }];
  return { title, body, href, actions, tag: `order-${ref}` };
}
