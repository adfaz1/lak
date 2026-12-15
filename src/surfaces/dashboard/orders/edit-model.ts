// Edit an order after it was created, and repeat an order. Business rules only (no React), unit-tested in
// edit-model.test.ts. The merchant domain stays the single source of truth: an edit changes the order's lines,
// shipping, discount and address, moves stock holds by the difference only, and records what the money difference
// means (collect by a simulated payment link, or give back through the refund flow).
import {
  CITIES, refundedTotal, total, subtotal, vatIncluded, type L, type LocId, type Order, type OrderEdit, type Refund,
} from '../../merchant/domain';
import { act, collected, payView, type Actor } from '../../merchant/ops';
import type { Level } from '../../merchant/inventory';
import type { Customer, Zone } from '../../merchant/workspace';
import { reserve, zoneFor } from '../../storefront/bridge';
import { shippingQuote } from '../settings/model';
import { emptyManual, validPhone, type ManualDraft, type SkuOption } from './model';

/* ---------- When an edit makes sense ---------- */

export type EditBlock = 'cancelled' | 'shipped' | 'labelled' | 'digital' | 'returns' | 'refunds' | 'verifying' | 'cancelRequest' | 'pos' | 'wholesale';

/**
 * Why this order cannot be edited, or null. Once anything left the warehouse (a label, a parcel, a digital delivery)
 * the lines are history: changes go through a return. Refunds and returns tie money to lines, so they block too;
 * only the overpayment refunds an edit itself created are allowed.
 */
export function editBlock(o: Order): EditBlock | null {
  if (o.cancelled) return 'cancelled';
  if (o.channel === 'pos') return 'pos';
  if (o.channel === 'wholesale') return 'wholesale';
  if (o.ship === 'transit' || o.ship === 'delivered') return 'shipped';
  if (o.ship === 'label' || o.fulfilments.some((f) => !f.voided) || o.ful === 'partial') return 'labelled';
  if (o.ful === 'done') return 'digital';
  if ((o.returns ?? []).length) return 'returns';
  if (o.refunds.some((r) => r.status !== 'failed' && !r.edit)) return 'refunds';
  if (payView(o) === 'verifying') return 'verifying';
  if (o.cancelRequest?.state === 'open') return 'cancelRequest';
  return null;
}

/** Lines an edit keeps as they are: gift wrap, downloads/codes/services/bookings (already promised) and bundles. */
export function lockedLine(o: Pick<Order, 'items'>, i: number): boolean {
  const it = o.items[i];
  if (!it) return true;
  const part = (x?: Order['items'][number]) => !!x && x.unit === 0 && !!x.variant?.en.startsWith('Part of');
  return it.sku === 'GIFT-WRAP' || !!it.noShip || part(it) || part(o.items[i + 1]);
}

/* ---------- Money difference after an edit ---------- */

/** Overpayment refunds an edit created (requested or confirmed). */
export const editRefunded = (o: Order) => o.refunds.filter((r) => r.edit && r.status !== 'failed').reduce((s, r) => s + r.amount, 0);

/**
 * What an edited, paid order still needs: positive = the customer owes the difference, negative = the store owes
 * it back, 0 = even. Orders never edited after payment are always 0 (their refunds are ordinary refunds).
 */
export function balanceOf(o: Order): number {
  if (o.paidAmount === undefined || o.cancelled || !collected(o)) return 0;
  return total(o) - (o.paidAmount - editRefunded(o));
}
/** The order reads «awaiting the difference» while a difference link is open. */
export const awaitingDiff = (o: Order) => !!o.diffLink && balanceOf(o) > 0;
/** The customer is owed money back from an edit that no refund covers yet. */
export const owedBack = (o: Order) => Math.max(0, -balanceOf(o));

/* ---------- The edit draft ---------- */

export type ShipMode = 'keep' | 'zone' | 'free' | 'custom';
export interface EditLine { /** Index in the order's items for a line the order already had. */ idx?: number; sku: string; qty: string }
export interface EditDraft {
  ref: string;
  /** Fingerprint of the order when editing started; a different one means the order changed meanwhile. */
  base: string;
  lines: EditLine[];
  ship: ShipMode; shipFee: string; discount: string;
  city: string; address: string; addressNote: string; reason: string;
}

export const orderFingerprint = (o: Order) => JSON.stringify([o.items.map((i) => [i.sku, i.qty, i.unit]), o.fee, o.discount ?? 0, o.address?.line, o.city.en, o.pay, o.ship, o.ful, o.refunds.length, o.paidAmount]);
const halalasText = (h: number) => (h ? (h / 100).toFixed(2).replace(/\.00$/, '') : '');

export function draftFrom(o: Order): EditDraft {
  return {
    ref: o.ref, base: orderFingerprint(o),
    lines: o.items.map((it, idx) => ({ idx, sku: it.sku, qty: String(it.qty) })),
    ship: 'keep', shipFee: halalasText(o.fee), discount: halalasText(o.discount ?? 0),
    city: (o.address?.city ?? o.city).en, address: o.address?.line ?? '', addressNote: o.address?.notes ?? '', reason: '',
  };
}

const normDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
export const intOf = (s: string) => (/^\d+$/.test(normDigits(s.trim())) ? Number(normDigits(s.trim())) : NaN);
export const moneyOf = (s: string): number | null => {
  const t = normDigits(s.trim()).replace(/[,،\s]/g, '').replace('٫', '.');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
};

export type EditError = 'qty' | 'stock' | 'unavailable' | 'lines' | 'discount' | 'shipFee' | 'city' | 'zone' | 'address' | 'locked';
export interface EditQuoteLine {
  idx?: number; sku: string; name: L; variant?: L; unit: number; from: number; to: number; amount: number;
  locked: boolean; error: 'qty' | 'stock' | 'unavailable' | null;
  /** Units the store can still sell (for increases); null when not checked. */
  avail: number | null;
}
export interface Totals { subtotal: number; discount: number; shipping: number; total: number; vat: number }
export interface EditQuote {
  lines: EditQuoteLine[]; removed: EditQuoteLine[];
  before: Totals; after: Totals;
  /** Changes, for the diff and the log. */
  changedLines: { sku: string; name: L; from: number; to: number }[];
  fields: OrderEdit['fields'];
  changed: boolean;
  /** Money: `collect` (positive balance), `refund` (store owes), `even`, or `unpaid` (nothing collected yet: the new total is what is asked). */
  money: 'collect' | 'refund' | 'even' | 'unpaid';
  /** Signed balance after the edit (paid orders): positive = customer owes, negative = store owes. */
  balance: number;
  /** What the store holds for this order now (collected minus edit refunds). */
  held: number;
  ships: boolean; zone?: Zone; errors: EditError[];
}

const totalsOf = (o: Order): Totals => ({ subtotal: subtotal(o), discount: o.discount ?? 0, shipping: o.fee, total: total(o), vat: vatIncluded(o) });

/**
 * Totals, the before/after diff and errors for an edit. Kept lines keep the price the customer paid; new lines take
 * today's price. Stock is checked only for the extra units (the order's own holds are already its own).
 * `options` are today's sellable SKUs (manual-order choices), `zones` the merchant's shipping zones.
 */
export function editQuote(o: Order, d: EditDraft, options: SkuOption[], zones: Zone[]): EditQuote {
  const errors: EditError[] = [];
  const opt = (sku: string) => options.find((x) => x.sku === sku);
  const need = new Map<string, number>();
  const lines: EditQuoteLine[] = d.lines.map((l) => {
    const it = l.idx !== undefined ? o.items[l.idx] : undefined;
    const op = opt(l.sku);
    const locked = l.idx !== undefined && lockedLine(o, l.idx);
    const q = locked && it ? it.qty : intOf(l.qty);
    const from = it?.qty ?? 0;
    const to = Number.isInteger(q) ? q : 0;
    const unit = it ? it.unit : op?.unit ?? 0;
    let error: EditQuoteLine['error'] = !Number.isInteger(q) || q < 1 ? 'qty' : null;
    if (!error && !locked && to > from) {
      if (!op) error = 'unavailable';
      else need.set(l.sku, (need.get(l.sku) ?? 0) + (to - from));
    }
    return { idx: l.idx, sku: l.sku, name: it?.name ?? op?.name ?? { ar: l.sku, en: l.sku }, variant: it?.variant ?? op?.variant, unit, from, to, amount: unit * to, locked, error, avail: op && !op.unlimited ? op.total : null };
  });
  for (const ln of lines) {
    if (ln.error || ln.locked) continue;
    const n = need.get(ln.sku) ?? 0;
    const op = opt(ln.sku);
    if (n > 0 && op && !op.unlimited && n > op.total) ln.error = 'stock';
  }
  const kept = new Set(d.lines.map((l) => l.idx).filter((i): i is number => i !== undefined));
  const removed: EditQuoteLine[] = o.items.map((it, idx) => ({ it, idx })).filter(({ idx }) => !kept.has(idx)).map(({ it, idx }) => ({
    idx, sku: it.sku, name: it.name, variant: it.variant, unit: it.unit, from: it.qty, to: 0, amount: 0, locked: lockedLine(o, idx), error: null, avail: null,
  }));
  if (removed.some((r) => r.locked)) errors.push('locked');
  if (!lines.length) errors.push('lines');
  if (lines.some((l) => l.error === 'qty')) errors.push('qty');
  if (lines.some((l) => l.error === 'stock')) errors.push('stock');
  if (lines.some((l) => l.error === 'unavailable')) errors.push('unavailable');

  const ships = lines.some((l) => { const it = l.idx !== undefined ? o.items[l.idx] : undefined; return !(it?.noShip ?? opt(l.sku)?.noShip); });
  const sub = lines.reduce((s, l) => s + l.amount, 0);
  const disc = d.discount.trim() ? moneyOf(d.discount) : 0;
  if (disc === null || (disc ?? 0) > sub) errors.push('discount');
  const discount = disc ?? 0;
  const addrBefore = [(o.address?.city ?? o.city).en, o.address?.line ?? '', o.address?.notes ?? ''];
  const addrChanged = ships && JSON.stringify([d.city, d.address.trim(), d.addressNote.trim()]) !== JSON.stringify(addrBefore);
  // Older orders may name a city outside the list: kept as is unless the merchant changes the address.
  const city = CITIES.find((c) => c.en === d.city) ?? (!addrChanged ? o.address?.city ?? o.city : undefined);
  const zone = city ? zoneFor(zones, city) : undefined;
  const weightKg = lines.reduce((s, l) => s + l.to * (opt(l.sku)?.weight ?? 0), 0) / 1000;
  let shipping = o.fee;
  if (!ships) shipping = 0;
  else if (d.ship === 'free') shipping = 0;
  else if (d.ship === 'zone') { if (zone) shipping = shippingQuote(zone, Math.max(0, sub - discount), weightKg); else errors.push('zone'); }
  else if (d.ship === 'custom') { const f = moneyOf(d.shipFee); if (f === null) errors.push('shipFee'); else shipping = f; }
  if (addrChanged) {
    if (!city) errors.push('city');
    if (!d.address.trim()) errors.push('address');
  }
  const t = Math.max(0, sub - discount) + shipping;
  const after: Totals = { subtotal: sub, discount, shipping, total: t, vat: Math.round((t * 15) / 115) };
  const before = totalsOf(o);

  const changedLines = [
    ...lines.filter((l) => l.to !== l.from).map((l) => ({ sku: l.sku, name: l.name, from: l.from, to: l.to })),
    ...removed.map((l) => ({ sku: l.sku, name: l.name, from: l.from, to: 0 })),
  ];
  const fields: OrderEdit['fields'] = [];
  if (after.shipping !== before.shipping) fields.push('shipping');
  if (after.discount !== before.discount) fields.push('discount');
  if (addrChanged) fields.push('address');
  const changed = changedLines.length > 0 || fields.length > 0;

  const paid = collected(o) > 0;
  const held = paid ? (o.paidAmount ?? total(o)) - editRefunded(o) : 0;
  const balance = paid ? t - held : 0;
  const money = !paid ? 'unpaid' : balance > 0 ? 'collect' : balance < 0 ? 'refund' : 'even';
  return { lines, removed, before, after, changedLines, fields, changed, money, balance, held, ships, zone, errors };
}

/* ---------- Apply ---------- */

/** Release up to `n` units of a line's holds, last location first. Returns the new holds and the per-location releases. */
function release(held: Partial<Record<LocId, number>> | undefined, n: number): { held?: Partial<Record<LocId, number>>; out: [LocId, number][] } {
  if (!held) return { out: [] };
  const next = { ...held };
  const out: [LocId, number][] = [];
  let left = n;
  for (const loc of Object.keys(next).reverse()) {
    if (left <= 0) break;
    const take = Math.min(left, next[loc] ?? 0);
    if (take > 0) { next[loc] = (next[loc] ?? 0) - take; out.push([loc, take]); left -= take; }
  }
  return { held: next, out };
}
const withReserved = (levels: Level[], sku: string, loc: LocId, delta: number) =>
  levels.map((l) => (l.sku === sku && l.loc === loc ? { ...l, reserved: Math.max(0, l.reserved + delta), version: l.version + 1 } : l));

export interface EditResult {
  order: Order; levels: Level[]; edit?: OrderEdit;
  /** Units newly held and released, for the stock log line. */
  held: number; released: number;
  errors: EditError[] | ['blocked', EditBlock] | ['changed'] | ['nothing'];
}

/**
 * Apply an edit. Re-checks that the order can still be edited and has not changed since the draft began, then:
 * holds only the extra units (whole line from one warehouse where possible), releases what was removed, keeps paid
 * prices on kept lines, records what was collected (first edit after payment), opens a simulated link for a
 * difference to collect (voiding an older one), and appends the edit to the order's history and activity log.
 */
export function applyEdit(o: Order, d: EditDraft, options: SkuOption[], zones: Zone[], levels: Level[], who: Actor, now: number): EditResult {
  const block = editBlock(o);
  if (block) return { order: o, levels, held: 0, released: 0, errors: ['blocked', block] };
  if (orderFingerprint(o) !== d.base) return { order: o, levels, held: 0, released: 0, errors: ['changed'] };
  const q = editQuote(o, d, options, zones);
  if (q.errors.length) return { order: o, levels, held: 0, released: 0, errors: q.errors };
  if (!q.changed) return { order: o, levels, held: 0, released: 0, errors: ['nothing'] };

  let lv = levels;
  let held = 0;
  let released = 0;
  const items = q.lines.map((l, k) => {
    const src = d.lines[k];
    const it = src.idx !== undefined ? o.items[src.idx] : undefined;
    if (it) {
      if (l.locked || l.to === l.from) return it;
      if (l.to > l.from) {
        const r = reserve(lv, it.sku, l.to - l.from);
        lv = r.levels;
        held += l.to - l.from - r.short;
        const merged: Partial<Record<LocId, number>> = { ...(it.reserved ?? {}) };
        for (const [loc, n] of Object.entries(r.picks)) merged[loc] = (merged[loc] ?? 0) + (n ?? 0);
        return { ...it, qty: l.to, reserved: merged };
      }
      const rel = release(it.reserved, l.from - l.to);
      for (const [loc, n] of rel.out) { lv = withReserved(lv, it.sku, loc, -n); released += n; }
      return { ...it, qty: l.to, ...(rel.held ? { reserved: rel.held } : {}) };
    }
    const op = options.find((x) => x.sku === l.sku)!;
    const r = reserve(lv, op.sku, l.to);
    lv = r.levels;
    held += l.to - r.short;
    return { name: op.name, variant: op.variant, qty: l.to, unit: op.unit, sku: op.sku, reserved: r.picks };
  });
  for (const rm of q.removed) {
    const it = o.items[rm.idx!];
    const rel = release(it.reserved, it.qty);
    for (const [loc, n] of rel.out) { lv = withReserved(lv, it.sku, loc, -n); released += n; }
  }

  const city = CITIES.find((c) => c.en === d.city) ?? o.city;
  const n = (o.edits?.length ?? 0) + 1;
  const id = `ED-${o.ref}-${n}`;
  const paid = collected(o) > 0;
  const edit: OrderEdit = {
    id, at: now, by: who.name, role: who.role, reason: d.reason.trim() || undefined,
    before: { subtotal: q.before.subtotal, discount: q.before.discount, shipping: q.before.shipping, total: q.before.total },
    after: { subtotal: q.after.subtotal, discount: q.after.discount, shipping: q.after.shipping, total: q.after.total },
    lines: q.changedLines, fields: q.fields, balance: q.balance,
  };
  let next: Order = {
    ...o, items, fee: q.after.shipping, discount: q.after.discount || undefined,
    coupon: q.after.discount === q.before.discount ? o.coupon : undefined,
    ...(q.ships && q.fields.includes('address') ? { city, address: { ...(o.address ?? {}), line: d.address.trim(), city, notes: d.addressNote.trim() || undefined } } : {}),
    ...(paid && o.paidAmount === undefined ? { paidAmount: o.paidAmount ?? total(o) } : {}),
    edits: [...(o.edits ?? []), edit],
  };
  next = act(next, 'orderEdited', who, now, { ref: id, amount: q.after.total, text: d.reason.trim() || undefined });
  if (held) next = act(next, 'stockReserved', who, now, { units: held });
  if (released) next = act(next, 'stockReleased', who, now, { units: released });
  // The difference link: a new one when the customer owes more; an older open one is voided either way.
  if (o.diffLink) { next = act({ ...next, diffLink: undefined }, 'diffLinkVoided', who, now, { ref: o.diffLink.id, amount: o.diffLink.amount }); }
  if (q.money === 'collect') {
    const lid = `PL-${o.ref}-${n}`;
    next = act({ ...next, diffLink: { id: lid, amount: q.balance, at: now, url: `https://pay.example/SIM-${lid}`, edit: id } }, 'diffLinkCreated', who, now, { ref: lid, amount: q.balance });
  }
  return { order: next, levels: lv, edit, held, released, errors: [] };
}

/** The customer paid the difference link (simulated provider confirmation): collected goes up, the link closes. */
export function markDiffPaid(o: Order, who: Actor, now: number): Order {
  const l = o.diffLink;
  if (!l || o.cancelled) return o;
  return act({ ...o, diffLink: undefined, paidAmount: (o.paidAmount ?? total(o)) + l.amount }, 'diffPaid', who, now, { ref: l.id, amount: l.amount });
}

/**
 * Request the refund an edit left owing (pending at the provider, as every refund). Money only: no lines and no
 * restock (stock was already released by the edit). Never more than is owed or than can be refunded.
 */
export function requestEditRefund(o: Order, amount: number, reason: string, who: Actor, now: number): Order {
  const owed = owedBack(o);
  const can = (o.paidAmount ?? total(o)) - refundedTotal(o);
  const amt = Math.min(amount, owed, can);
  if (amt <= 0) return o;
  const edit = [...(o.edits ?? [])].reverse().find((e) => e.balance < 0)?.id ?? o.edits?.at(-1)?.id ?? 'edit';
  const id = `RF-${o.ref}-${o.refunds.length + 1}`;
  const refund: Refund = { id, amount: amt, qty: o.items.map(() => 0), shipping: 0, restock: o.items.map(() => 0), loc: 'ryd', reason: reason.trim() || edit, status: 'pending', edit };
  return { ...o, refunds: [...o.refunds, refund], log: [...o.log, { when: 'now', who: 'you', kind: 'refundRequested', ref: id, amount: amt, actor: who.name, role: who.role, at: now }] };
}

/* ---------- Repeat an order ---------- */

export type RepeatSkip = 'unavailable' | 'service';
export interface RepeatResult { draft: ManualDraft; lines: number; skipped: { sku: string; name: L; why: RepeatSkip }[] }

/**
 * A manual-order draft with the same customer, address and items at today's prices. Lines no longer sold are left
 * out (and listed); gift wrap and bundle parts are not lines of their own. Stock is re-checked by the manual-order
 * quote itself, so a line short of stock shows its error there. Payment defaults to a payment link (nothing is paid yet).
 */
export function repeatDraft(o: Order, options: SkuOption[], customers: Customer[]): RepeatResult {
  const known = customers.find((c) => c.id === o.customerId) ?? customers.find((c) => c.name.en === o.customer.en);
  const phone = o.contact?.phone ?? known?.phone ?? '';
  const city = CITIES.find((c) => c.en === (o.address?.city ?? o.city).en)?.en ?? '';
  const skipped: RepeatResult['skipped'] = [];
  const lines: ManualDraft['lines'] = [];
  o.items.forEach((it, i) => {
    if (it.sku === 'GIFT-WRAP' || (it.unit === 0 && it.variant?.en.startsWith('Part of'))) return;
    const op = options.find((x) => x.sku === it.sku);
    if (!op) { skipped.push({ sku: it.sku, name: it.name, why: 'unavailable' }); return; }
    if (op.slots && it.noShip === 'booking') { lines.push({ sku: it.sku, qty: String(it.qty) }); return; }
    const same = lines.find((l) => l.sku === it.sku);
    if (same) same.qty = String(Number(same.qty) + it.qty); else lines.push({ sku: it.sku, qty: String(it.qty) });
    void i;
  });
  const draft: ManualDraft = {
    ...emptyManual(),
    ...(known ? { customerId: known.id } : { newName: o.customer.ar, newPhone: validPhone(phone) ? phone : '', newEmail: o.contact?.email ?? '' }),
    city, address: o.address?.line ?? '', addressNote: o.address?.notes ?? '',
    lines, pay: 'link', repeatOf: o.ref,
  };
  return { draft, lines: lines.length, skipped };
}
