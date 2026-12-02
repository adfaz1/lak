// Order now, ships today (free app «shiptoday»): rules only. The cut-off is the merchant's own dispatch cut-off in
// Settings → Shipping → Delivery promises (`sameDayCutoff`, Riyadh hour). The countdown shows only on working days
// (Sunday–Thursday, the same week the delivery promises use), only before the cut-off, only for an item in stock that
// ships now (not a pre-order, download, service or booking), and only once the merchant confirms that orders placed
// before the cut-off really leave the same day.
export interface ShipTodaySettings {
  /** Show the countdown only in the last N hours before the cut-off (1–12); 0 = all working day. */
  fromHours: number;
  /** The merchant confirmed orders before the cut-off are handed to the carrier the same day. */
  confirmed: boolean;
}
export const SHIPTODAY_DEFAULTS: ShipTodaySettings = { fromHours: 0, confirmed: false };

export type ShipTodayError = 'confirm' | 'hours';
export function shipTodayProblems(s: ShipTodaySettings): ShipTodayError[] {
  const out: ShipTodayError[] = [];
  if (!s.confirmed) out.push('confirm');
  if (!Number.isInteger(s.fromHours) || s.fromHours < 0 || s.fromHours > 12) out.push('hours');
  return out;
}

const RIYADH = 3 * 3_600_000;
/** Friday and Saturday off (Saudi working week, as in the delivery promises). */
export const isWorkingDay = (now: number) => { const d = new Date(now + RIYADH).getUTCDay(); return d !== 5 && d !== 6; };
/** Today's cut-off as a timestamp (Riyadh hour `hour`:00). */
export function cutoffAt(now: number, hour: number): number {
  const day = new Date(now + RIYADH).toISOString().slice(0, 10);
  return Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+03:00`);
}

export type ShipTodayState =
  | { kind: 'show'; ends: number; left: { h: number; m: number } }
  | { kind: 'hidden'; why: 'off' | 'weekend' | 'after' | 'early' | 'item' };
/** Whether to show the countdown now, and until when. */
export function shipTodayState(now: number, cutoffHour: number, s: ShipTodaySettings, item: { ships: boolean; inStock: boolean }): ShipTodayState {
  if (!s.confirmed) return { kind: 'hidden', why: 'off' };
  if (!item.ships || !item.inStock) return { kind: 'hidden', why: 'item' };
  if (!isWorkingDay(now)) return { kind: 'hidden', why: 'weekend' };
  const ends = cutoffAt(now, cutoffHour);
  if (now >= ends) return { kind: 'hidden', why: 'after' };
  const ms = ends - now;
  if (s.fromHours > 0 && ms > s.fromHours * 3_600_000) return { kind: 'hidden', why: 'early' };
  const min = Math.ceil(ms / 60_000);
  return { kind: 'show', ends, left: { h: Math.floor(min / 60), m: min % 60 } };
}

/** The next working day's cut-off, for the settings screen («next countdown starts …»). */
export function nextWindow(now: number, cutoffHour: number): number {
  let t = now;
  for (let i = 0; i < 8; i++) {
    const c = cutoffAt(t, cutoffHour);
    if (isWorkingDay(t) && now < c) return c;
    t += 86_400_000;
  }
  return cutoffAt(now, cutoffHour);
}
