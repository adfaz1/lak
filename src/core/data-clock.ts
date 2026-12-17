// The preview's data clock. All demo data (orders, payouts, coupons, merchants) is a snapshot taken on this day, so
// every period preset — «today», «this month», «last 30 days» — is counted from it, never from the device clock.
// Web QA 17 Dec: on 16 Dec «هذا الشهر» showed 1–24 Nov without saying why; screens now name this date wherever a
// period is chosen. Times of actions taken in this session (audit log, "computed at") keep the real time.

/** «Today» in the preview data (Riyadh). It is incomplete, so reports end the day before. */
export const DATA_TODAY = '2026-11-24';
/** The last complete day of the preview data. */
export const DATA_YESTERDAY = '2026-11-23';
/** The moment the demo snapshot was taken (Riyadh). */
export const DATA_AS_OF = '2026-11-24T09:30:00+03:00';

const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** «24 نوفمبر 2026» / «24 November 2026» (Western digits, as the rest of the dashboard). */
export function dataDateLabel(lang: 'ar' | 'en', d = DATA_TODAY): string {
  const [y, m, day] = d.split('-').map(Number);
  return lang === 'ar' ? `${day} ${AR_MONTHS[m - 1]} ${y}` : `${day} ${EN_MONTHS[m - 1]} ${y}`;
}
