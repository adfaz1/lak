// Hours & holidays free app: pure rules. Weekly working hours (Riyadh time), holiday ranges with a shopper message, and
// whether orders keep coming in (prepared after the holiday) or pause. Gives the storefront what to show: the holiday
// bar, whether ordering is paused, and the first day an order placed now is prepared.
import type { L } from '../../../merchant/domain';

export interface DayHours { open: boolean; from: string; to: string }
/** Index 0 = Sunday … 6 = Saturday. */
export type Week = DayHours[];
export type HolidayMode = 'accept' | 'pause';
export interface Holiday { id: string; name: string; from: string; to: string; message: L; mode: HolidayMode }
export interface HoursSettings extends Record<string, unknown> {
  week: Week;
  holidays: Holiday[];
  /** Show the «we're away» bar in the store during a holiday. */
  bar: boolean;
  /** Show «prepared on …» at checkout when an order placed now waits for the next working day. */
  dispatchNote: boolean;
}
const d = (open: boolean, from = '09:00', to = '17:00'): DayHours => ({ open, from, to });
export const HOURS_DEFAULTS: HoursSettings = { week: [d(true), d(true), d(true), d(true), d(true), d(false), d(true, '10:00', '14:00')], holidays: [], bar: true, dispatchNote: true };
export const DAY_NAMES: L[] = [
  { ar: 'الأحد', en: 'Sunday' }, { ar: 'الاثنين', en: 'Monday' }, { ar: 'الثلاثاء', en: 'Tuesday' }, { ar: 'الأربعاء', en: 'Wednesday' },
  { ar: 'الخميس', en: 'Thursday' }, { ar: 'الجمعة', en: 'Friday' }, { ar: 'السبت', en: 'Saturday' },
];

const RIYADH = 3 * 3_600_000;
const DAY = 86_400_000;
export const riyadhDay = (ms: number) => new Date(ms + RIYADH).toISOString().slice(0, 10);
const riyadhMinutes = (ms: number) => { const t = new Date(ms + RIYADH); return t.getUTCHours() * 60 + t.getUTCMinutes(); };
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
const mins = (hhmm: string) => { const m = /^(\d{2}):(\d{2})$/.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN; };

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Days whose hours are invalid (bad format or closing not after opening); and whether no day is open at all. */
export function weekErrors(w: Week): { days: number[]; none: boolean } {
  return { days: w.map((x, i) => (x.open && (!TIME_RE.test(x.from) || !TIME_RE.test(x.to) || mins(x.to) <= mins(x.from)) ? i : -1)).filter((i) => i >= 0), none: !w.some((x) => x.open) };
}

export type HolidayError = 'name' | 'dates' | 'order' | 'past' | 'long' | 'overlap' | 'message' | 'messageLong';
export const MAX_HOLIDAY_DAYS = 60;
export const MESSAGE_MAX = 140;
export function holidayErrors(h: Holiday, all: Holiday[], today: string): HolidayError[] {
  const e: HolidayError[] = [];
  if (!h.name.trim()) e.push('name');
  if (!DATE_RE.test(h.from) || !DATE_RE.test(h.to)) { e.push('dates'); return e; }
  if (h.to < h.from) e.push('order');
  else if (h.to < today) e.push('past');
  else if ((Date.parse(h.to) - Date.parse(h.from)) / DAY + 1 > MAX_HOLIDAY_DAYS) e.push('long');
  if (all.some((x) => x.id !== h.id && x.from <= h.to && h.from <= x.to)) e.push('overlap');
  if (!h.message.ar.trim() && !h.message.en.trim()) e.push('message');
  if (h.message.ar.length > MESSAGE_MAX || h.message.en.length > MESSAGE_MAX) e.push('messageLong');
  return e;
}
export const nextHolidayId = (all: Holiday[]) => `H${Math.max(0, ...all.map((h) => Number(h.id.slice(1)) || 0)) + 1}`;

/** The holiday covering today (Riyadh), if any. */
export const activeHoliday = (s: Pick<HoursSettings, 'holidays'>, now: number) => { const t = riyadhDay(now); return s.holidays.find((h) => h.from <= t && t <= h.to) ?? null; };
const inHoliday = (s: Pick<HoursSettings, 'holidays'>, day: string) => s.holidays.some((h) => h.from <= day && day <= h.to);

/**
 * The first day an order placed at `now` is prepared: today if it is a working day, not a holiday and before closing
 * time; otherwise the next open, non-holiday day. Null when no day is ever open.
 */
export function dispatchDay(s: Pick<HoursSettings, 'week' | 'holidays'>, now: number): string | null {
  if (!s.week.some((x) => x.open)) return null;
  const today = riyadhDay(now);
  for (let i = 0; i < 400; i++) {
    const day = addDays(today, i);
    const h = s.week[weekday(day)];
    if (!h.open || inHoliday(s, day)) continue;
    if (i === 0 && riyadhMinutes(now) >= mins(h.to)) continue;
    return day;
  }
  return null;
}

export interface StoreState {
  holiday: Holiday | null;
  /** Ordering is closed now (holiday in «pause» mode). */
  paused: boolean;
  /** First preparation day for an order placed now; null when it is today. */
  laterDay: string | null;
  /** The day shoppers can order again when paused. */
  reopens: string | null;
}
export function storeState(s: HoursSettings, now: number): StoreState {
  const holiday = activeHoliday(s, now);
  const paused = holiday?.mode === 'pause';
  const day = dispatchDay(s, now);
  return { holiday, paused, laterDay: day && day !== riyadhDay(now) ? day : null, reopens: paused && holiday ? addDays(holiday.to, 1) : null };
}
