// Delivery slots (free app «slots»): rules only. The merchant sets delivery windows with a capacity each, the days
// ahead shoppers can book, a lead time and closed weekdays. A window is offered while it has places left and starts
// after the lead time; full windows are shown disabled. Capacity counts orders that stand (placed, not cancelled).
const RIYADH = 3 * 3_600_000;
const DAY = 86_400_000;

export interface SlotWindow { id: string; from: string; to: string; cap: number }
export interface SlotSettings {
  /** Days ahead a shopper can choose, today included. */
  days: number;
  /** Hours between ordering and the start of the earliest window. */
  lead: number;
  /** Weekdays without delivery (0 = Sunday … 6 = Saturday). */
  closed: number[];
  windows: SlotWindow[];
  /** A slot must be chosen to place an order that is delivered. */
  required: boolean;
}
export const SLOT_DEFAULTS: SlotSettings = {
  days: 5, lead: 4, closed: [5], required: true,
  windows: [{ id: 'w1', from: '09:00', to: '13:00', cap: 10 }, { id: 'w2', from: '13:00', to: '17:00', cap: 10 }, { id: 'w3', from: '17:00', to: '21:00', cap: 8 }],
};

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export type SlotError = 'days' | 'lead' | 'none' | 'time' | 'order' | 'cap' | 'overlap' | 'allClosed';
/** Problems by kind; `win` lists the window ids with a time, order or capacity problem. */
export function slotProblems(s: SlotSettings): { errs: SlotError[]; win: Record<string, SlotError> } {
  const errs = new Set<SlotError>();
  const win: Record<string, SlotError> = {};
  if (!Number.isInteger(s.days) || s.days < 1 || s.days > 14) errs.add('days');
  if (!Number.isInteger(s.lead) || s.lead < 0 || s.lead > 72) errs.add('lead');
  if (!s.windows.length) errs.add('none');
  if (s.closed.length >= 7) errs.add('allClosed');
  for (const w of s.windows) {
    const e: SlotError | null = !HM.test(w.from) || !HM.test(w.to) ? 'time' : w.from >= w.to ? 'order' : !Number.isInteger(w.cap) || w.cap < 1 || w.cap > 500 ? 'cap' : null;
    if (e) { win[w.id] = e; errs.add(e); }
  }
  const sorted = s.windows.filter((w) => !win[w.id]).sort((a, b) => a.from.localeCompare(b.from));
  for (let i = 1; i < sorted.length; i++) if (sorted[i].from < sorted[i - 1].to) { win[sorted[i].id] = 'overlap'; errs.add('overlap'); }
  return { errs: [...errs], win };
}

export const slotKey = (date: string, win: string) => `${date}|${win}`;
export const parseKey = (key: string): { date: string; win: string } | null => { const [date, win] = key.split('|'); return date && win ? { date, win } : null; };
export const riyadhDay = (now: number) => new Date(now + RIYADH).toISOString().slice(0, 10);
/** Epoch ms when a window starts in Riyadh. */
export const windowStart = (date: string, hm: string) => Date.parse(`${date}T${hm}:00+03:00`);
export const weekday = (date: string) => new Date(`${date}T12:00:00+03:00`).getUTCDay();

export interface OpenWindow extends SlotWindow { key: string; booked: number; left: number; full: boolean; tooSoon: boolean }
export interface OpenDay { date: string; windows: OpenWindow[] }

/**
 * Days and windows a shopper sees now. `booked` counts standing orders per slot key. Closed days are skipped. `earliest`
 * (epoch ms) is the delivery method's first possible day: slots start there, never before what the method promises.
 */
export function openDays(s: SlotSettings, now: number, booked: Record<string, number>, earliest?: number): OpenDay[] {
  const out: OpenDay[] = [];
  const first = Date.parse(`${riyadhDay(Math.max(now, earliest ?? now))}T12:00:00+03:00`);
  const windows = [...s.windows].sort((a, b) => a.from.localeCompare(b.from));
  for (let i = 0; i < s.days; i++) {
    const date = riyadhDay(first + i * DAY);
    if (s.closed.includes(weekday(date))) continue;
    const ws = windows.map((w) => {
      const key = slotKey(date, w.id);
      const n = booked[key] ?? 0;
      return { ...w, key, booked: n, left: Math.max(0, w.cap - n), full: n >= w.cap, tooSoon: windowStart(date, w.from) < now + s.lead * 3_600_000 };
    });
    // A day whose windows have all passed the lead time is not offered at all.
    if (ws.some((w) => !w.tooSoon)) out.push({ date, windows: ws.filter((w) => !w.tooSoon) });
  }
  return out;
}

/** Whether a chosen key can still be booked: open, not full, not past the lead time. */
export function choiceState(s: SlotSettings, key: string | undefined, now: number, booked: Record<string, number>, earliest?: number): 'ok' | 'none' | 'full' | 'gone' {
  if (!key) return 'none';
  const w = openDays(s, now, booked, earliest).flatMap((d) => d.windows).find((x) => x.key === key);
  if (!w) return 'gone';
  return w.full ? 'full' : 'ok';
}

/** Standing bookings per slot key. `isLive(ref)` = the order exists and is not cancelled. */
export function bookedCounts(recs: { ref: string; slot?: { key: string } }[], isLive: (ref: string) => boolean): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of recs) if (r.slot && isLive(r.ref)) out[r.slot.key] = (out[r.slot.key] ?? 0) + 1;
  return out;
}

/** Fill of the offered days: places booked and offered (windows past the lead time are left out). */
export function fillStats(days: OpenDay[]): { booked: number; capacity: number; fullWindows: number; windows: number } {
  const ws = days.flatMap((d) => d.windows);
  return { booked: ws.reduce((a, w) => a + Math.min(w.booked, w.cap), 0), capacity: ws.reduce((a, w) => a + w.cap, 0), fullWindows: ws.filter((w) => w.full).length, windows: ws.length };
}

/** "Sun 30 Nov · 09:00–13:00" parts for display. */
export function slotLabel(key: string, s: Pick<SlotSettings, 'windows'>, saved?: { from: string; to: string }): { date: string; from: string; to: string } | null {
  const p = parseKey(key);
  if (!p) return null;
  const w = saved ?? s.windows.find((x) => x.id === p.win);
  return w ? { date: p.date, from: w.from, to: w.to } : null;
}
