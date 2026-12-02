// Hours & holidays in the online store (free app «hours», only when installed and on): the «we're away» bar during a
// holiday, ordering paused when the merchant chose to pause, and «prepared on …» at checkout when an order placed now
// waits for the next working day.
import { useEffect, useState } from 'react';
import { CalendarClock, Palmtree } from 'lucide-react';
import { useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { HOURS_DEFAULTS, storeState, type HoursSettings, type StoreState } from './hours-model';
import { countShown, settingsOf } from './store-runtime';

/** A Riyadh day ("YYYY-MM-DD") as noon Riyadh time, for date formatting in the shopper's language. */
export const dayMs = (day: string) => Date.parse(`${day}T09:00:00Z`);

function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60_000); return () => window.clearInterval(t); }, []);
  return now;
}
export function useHoursState(): (StoreState & { s: HoursSettings }) | null {
  const apps = freeAppsStore.use();
  const now = useMinute();
  if (!isOn(apps, 'hours')) return null;
  const s = settingsOf<HoursSettings>(apps, 'hours', HOURS_DEFAULTS);
  return { ...storeState(s, now), s };
}
/** True while a holiday in «pause» mode closes ordering. Always call it (it is a hook). */
export function useHolidayPause(): boolean {
  return !!useHoursState()?.paused;
}

/** Strip under the header during a holiday. */
export function StoreHoursBar() {
  const st = useHoursState();
  const { lang, dl } = useS();
  useEffect(() => { if (st?.holiday && st.s.bar) countShown('hours', `hours:bar:${location.hash.split('?')[0]}`); });
  if (!st?.holiday || !st.s.bar) return null;
  const h = st.holiday;
  const msg = h.message[lang].trim() || h.message[lang === 'ar' ? 'en' : 'ar'].trim();
  const until = dl(dayMs(h.to));
  return (
    <div className="border-b border-border bg-amber-500/12 px-4 py-2 text-center text-[13px] text-amber-950 dark:text-amber-100" role="status" data-free-app="hours">
      <span className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
        <Palmtree className="size-4 shrink-0" aria-hidden="true" />
        <span className="font-semibold">{lang === 'ar' ? `نحن في إجازة حتى ${until}` : `We’re away until ${until}`}</span>
        {msg && <span>· {msg}</span>}
        <span className="opacity-80">· {st.paused
          ? (lang === 'ar' ? `نستقبل الطلبات من ${dl(dayMs(st.reopens!))}` : `Ordering reopens ${dl(dayMs(st.reopens!))}`)
          : st.laterDay ? (lang === 'ar' ? `اطلب الآن ويُجهَّز طلبك ${dl(dayMs(st.laterDay))}` : `Order now; it’s prepared ${dl(dayMs(st.laterDay))}`) : ''}</span>
      </span>
    </div>
  );
}

/** Checkout / bag: when an order placed now is prepared later (holiday or outside working hours). */
export function StoreDispatchNote() {
  const st = useHoursState();
  const { lang, dl } = useS();
  if (!st || st.paused || !st.s.dispatchNote || !st.laterDay) return null;
  return (
    <p className="flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px]" data-free-app="hours">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
      <span>{st.holiday
        ? (lang === 'ar' ? `نحن في إجازة؛ يُجهَّز طلبك ابتداءً من ${dl(dayMs(st.laterDay))}.` : `We’re on holiday; your order is prepared from ${dl(dayMs(st.laterDay))}.`)
        : (lang === 'ar' ? `خارج ساعات العمل؛ يُجهَّز طلبك ${dl(dayMs(st.laterDay))}.` : `Outside working hours; your order is prepared ${dl(dayMs(st.laterDay))}.`)}</span>
    </p>
  );
}
