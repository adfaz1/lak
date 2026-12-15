// Pure helpers for «مدار»: the drop countdown. Dates are the merchant's section dates (yyyy-mm-dd, Riyadh day,
// inclusive), never invented. No date, a bad date or a past window = no countdown.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Start of a Riyadh day (UTC+3, no daylight saving), epoch ms; NaN when not a valid date. */
export const riyadhStart = (d?: string) => (d && DAY.test(d) ? Date.parse(`${d}T00:00:00+03:00`) : NaN);
/** End of a Riyadh day (the last millisecond), epoch ms. */
export const riyadhEnd = (d?: string) => riyadhStart(d) + 86_400_000 - 1;

export type Drop = { phase: 'soon'; at: number } | { phase: 'live'; at: number } | { phase: 'over' } | { phase: 'none' };

/** soon = before the start date (count to the launch); live = inside the window with an end (count to the end). */
export function dropState(start: string | undefined, end: string | undefined, now: number): Drop {
  const s = riyadhStart(start), e = riyadhEnd(end);
  const hasS = !Number.isNaN(s), hasE = !Number.isNaN(e);
  if (hasS && hasE && e < s) return { phase: 'none' };
  if (hasS && now < s) return { phase: 'soon', at: s };
  if (hasE) return now <= e ? { phase: 'live', at: e } : { phase: 'over' };
  return { phase: 'none' };
}

/** Days, hours, minutes and seconds left until `at` (never negative). */
export function timeLeft(at: number, now: number): { d: number; h: number; m: number; s: number } {
  let x = Math.max(0, Math.floor((at - now) / 1000));
  const d = Math.floor(x / 86_400); x -= d * 86_400;
  const h = Math.floor(x / 3_600); x -= h * 3_600;
  const m = Math.floor(x / 60);
  return { d, h, m, s: x - m * 60 };
}

/** Marquee words: the merchant's line split on «·» or new lines, else the given fallbacks; empty items dropped. */
export function stripWords(body: string | undefined, fallback: string[]): string[] {
  const own = (body ?? '').split(/[\n·•|]+/).map((w) => w.trim()).filter(Boolean);
  return (own.length ? own : fallback.map((w) => w.trim()).filter(Boolean)).slice(0, 12);
}
