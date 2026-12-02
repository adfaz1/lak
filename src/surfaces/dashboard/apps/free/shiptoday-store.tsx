// «Order now, ships today» in the online store (free app «shiptoday», only when installed and on): a countdown on the
// product page to the merchant's dispatch cut-off (Settings → Shipping → Delivery promises), hidden after the cut-off,
// on Friday and Saturday, and for items that don't ship now. The merchant must have confirmed the promise.
import { useEffect, useState } from 'react';
import { Timer } from 'lucide-react';
import { useTx } from '../../../../ds/ui';
import { settingsStore } from '../../../merchant/stores';
import { setupOf } from '../../settings/shipping-model';
import { freeAppsStore, isOn } from './registry';
import { SHIPTODAY_DEFAULTS, shipTodayState, type ShipTodaySettings } from './shiptoday-model';
import { countShown, settingsOf } from './store-runtime';

export function useShipToday(): ShipTodaySettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'shiptoday') ? settingsOf(apps, 'shiptoday', SHIPTODAY_DEFAULTS) : null;
}
export function useNow(stepMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), stepMs); return () => window.clearInterval(t); }, [stepMs]);
  return now;
}

/** The line itself (store and dashboard preview). */
export function ShipTodayLine({ left }: { left: { h: number; m: number } }) {
  const tx = useTx();
  const time = left.h > 0 ? tx(`${left.h} س ${left.m} د`, `${left.h}h ${left.m}m`) : tx(`${left.m} دقيقة`, `${left.m} min`);
  return (
    <p className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[13px] text-emerald-900 dark:text-emerald-200" data-free-app="shiptoday">
      <Timer className="size-4 shrink-0" aria-hidden="true" />
      <span>{tx('اطلب خلال ', 'Order within ')}<bdi className="font-semibold tabular-nums">{time}</bdi>{tx(' ويُشحن طلبك اليوم', ' and it ships today')}</span>
    </p>
  );
}

/** Product page. `ships` = a physical item that ships now (not pre-order, download, service, booking). */
export function StoreShipToday({ ships, inStock }: { ships: boolean; inStock: boolean }) {
  const s = useShipToday();
  const cutoff = setupOf(settingsStore.use().shipping).sameDayCutoff;
  const now = useNow();
  const st = s ? shipTodayState(now, cutoff, s, { ships, inStock }) : null;
  useEffect(() => { if (st?.kind === 'show') countShown('shiptoday', `st:${location.hash.split('?')[0]}`); }, [st?.kind]);
  return st?.kind === 'show' ? <ShipTodayLine left={st.left} /> : null;
}
