// «حجز» pure rules: service length, places, a booking's open slots by day and a month calendar. Store data only:
// a booking product's options are its open slots (variant `size` = "YYYY-MM-DD HH:MM", stock = places left).
import type { ProductCardProps } from '../contract';

type P = ProductCardProps['product'];
type Lang = 'ar' | 'en';

export const isService = (p: P) => p.x?.type === 'service' || p.x?.type === 'booking';
export const isBooking = (p: P) => p.x?.type === 'booking';

/** "90" → "ساعة و30 دقيقة" / "1 h 30 min". Empty for nothing. */
export function durationText(min: number | undefined, lang: Lang): string {
  if (!min || min <= 0) return '';
  const h = Math.floor(min / 60), m = min % 60;
  if (lang === 'en') return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
  const hs = h === 0 ? '' : h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const ms = m ? `${m} دقيقة` : '';
  return hs && ms ? `${hs} و${ms}` : hs || ms;
}

export function whereText(where: 'store' | 'online' | 'customer' | undefined, lang: Lang): string {
  if (!where) return '';
  const t = { store: ['في المتجر', 'At the store'], online: ['عن بُعد (أونلاين)', 'Online'], customer: ['في موقعك', 'At your place'] }[where];
  return lang === 'ar' ? t[0] : t[1];
}

export interface OpenSlot { id: string; size: string; date: string; time: string; left: number }
const SLOT = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/;
/** A booking's slots (full ones included, so the calendar can say «full»), in time order. */
export function slotsOf(p: P): OpenSlot[] {
  if (!isBooking(p)) return [];
  return p.variants.flatMap((v) => {
    const m = SLOT.exec(v.size ?? '');
    return m ? [{ id: v.id, size: v.size!, date: m[1], time: m[2], left: Math.max(0, v.stock) }] : [];
  }).sort((a, b) => a.size.localeCompare(b.size));
}
export const nextOpen = (p: P): OpenSlot | undefined => slotsOf(p).find((s) => s.left > 0);

export function byDay(slots: OpenSlot[]): Map<string, OpenSlot[]> {
  const m = new Map<string, OpenSlot[]>();
  for (const s of slots) m.set(s.date, [...(m.get(s.date) ?? []), s]);
  return m;
}
/** Months ("YYYY-MM") that have slots, in order. */
export const monthsOf = (slots: OpenSlot[]) => [...new Set(slots.map((s) => s.date.slice(0, 7)))].sort();

/**
 * The cells of a month grid: leading blanks (null) so the first day falls under its weekday, then every date.
 * `weekStart` 0 = Sunday (the Saudi working week), 6 = Saturday. Always whole weeks.
 */
export function monthCells(ym: string, weekStart = 0): (string | null)[] {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() - weekStart + 7) % 7;
  const out: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= days; d++) out.push(`${ym}-${String(d).padStart(2, '0')}`);
  while (out.length % 7) out.push(null);
  return out;
}
/** Weekday indexes in display order (0 = Sunday). */
export const weekOrder = (weekStart = 0) => Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);

/** The earliest open slots across every booking product, for the home page. */
export function upcoming(products: P[], n: number): { p: P; s: OpenSlot }[] {
  return products.flatMap((p) => slotsOf(p).filter((s) => s.left > 0).map((s) => ({ p, s })))
    .sort((a, b) => a.s.size.localeCompare(b.s.size)).slice(0, n);
}

/** Services grouped by their category, in catalogue order. */
export function menuGroups(products: P[]): { cat: string; name: P['catName']; items: P[] }[] {
  const out: { cat: string; name: P['catName']; items: P[] }[] = [];
  for (const p of products) {
    if (!isService(p)) continue;
    const g = out.find((x) => x.cat === p.cat);
    if (g) g.items.push(p); else out.push({ cat: p.cat, name: p.catName, items: [p] });
  }
  return out;
}

/** The `size` query of a hash route ("#/store/p/x?size=2026-12-18%2017%3A00&…"), or undefined. */
export function sizeFromHash(hash: string): string | undefined {
  const q = hash.indexOf('?');
  if (q < 0) return undefined;
  return new URLSearchParams(hash.slice(q + 1)).get('size') ?? undefined;
}
