// Cash-on-delivery confirmation (free app «codconfirm»): rules only. A COD order (above an optional amount) waits for
// the shopper to confirm it from a link before it may be fulfilled. The merchant chooses whether an unconfirmed order
// is cancelled automatically after N hours; otherwise it stays held until someone acts. Every change is logged.
export interface CodSettings {
  /** Hours the shopper has to confirm. */
  hours: number;
  /** Cancel automatically when the hours pass without an answer. */
  autoCancel: boolean;
  /** Only COD orders of at least this total (halalas) need confirming; 0 = every COD order. */
  above: number;
}
export const COD_DEFAULTS: CodSettings = { hours: 24, autoCancel: true, above: 0 };

export type CodError = 'hours' | 'above';
export function codProblems(s: CodSettings): CodError[] {
  const out: CodError[] = [];
  if (!Number.isInteger(s.hours) || s.hours < 1 || s.hours > 168) out.push('hours');
  if (!Number.isInteger(s.above) || s.above < 0 || s.above > 10_000_000) out.push('above');
  return out;
}

export type CodState = 'pending' | 'confirmed' | 'declined' | 'expired';
export interface CodRec {
  state: CodState;
  /** Simulated message with the link (no real SMS or WhatsApp is sent). */
  sentAt: number;
  deadline: number;
  /** Whether this order is cancelled when the deadline passes (the setting at the time it was placed). */
  autoCancel: boolean;
  token: string;
  at?: number;
  by?: string;
}

export const needsConfirm = (s: CodSettings, method: string | undefined, total: number) => method === 'cod' && total >= s.above;

export function startCod(s: CodSettings, now: number, token: string): CodRec {
  return { state: 'pending', sentAt: now, deadline: now + s.hours * 3_600_000, autoCancel: s.autoCancel, token };
}

/** Pending past its deadline with automatic cancel on. */
export const isDue = (r: CodRec | undefined, now: number) => !!r && r.state === 'pending' && r.autoCancel && now >= r.deadline;

/** The shopper answers from the link: only a pending request with the right token changes. */
export function answer(r: CodRec, token: string, yes: boolean, now: number): CodRec | null {
  if (r.state !== 'pending' || r.token !== token) return null;
  return { ...r, state: yes ? 'confirmed' : 'declined', at: now, by: 'customer' };
}

export interface CodStats { sent: number; pending: number; confirmed: number; declined: number; expired: number; rate: number | null }
export function codStats(recs: CodRec[]): CodStats {
  const n = (s: CodState) => recs.filter((r) => r.state === s).length;
  const answered = n('confirmed') + n('declined') + n('expired');
  return { sent: recs.length, pending: n('pending'), confirmed: n('confirmed'), declined: n('declined'), expired: n('expired'), rate: answered ? n('confirmed') / answered : null };
}

/** Hours and minutes left before the deadline (0 when passed). */
export function leftOf(r: CodRec, now: number): { h: number; m: number } {
  const ms = Math.max(0, r.deadline - now);
  return { h: Math.floor(ms / 3_600_000), m: Math.floor((ms % 3_600_000) / 60_000) };
}
