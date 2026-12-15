// Store side of «فروعنا ونقاط الاستلام» (free app «locator»), only when installed and on: the `#/store/branches` page
// (open-now from Riyadh time, directions, call, nearest branch from the shopper's location with their permission) and
// a footer link. Pickup is not duplicated: a branch shows «استلام عند الدفع» only when it is the location of an
// active pickup method in the store's checkout (Settings → Shipping).
import { useEffect, useState, type ReactNode } from 'react';
import { Clock, LocateFixed, MapPin, Navigation, Phone, Store } from 'lucide-react';
import { Button, LinkButton, cn, useTx } from '../../../../ds/ui';
import { locationsStore, settingsStore } from '../../../merchant/stores';
import { setupOf } from '../../settings/shipping-model';
import { H1, PANEL, WRAP, to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { countShown, settingsOf } from './store-runtime';
import { LOCATOR_DEFAULTS, byDistance, checkoutPickupLocs, directionsUrl, openState, storeBranches, telHref, type Branch } from './locator-model';

const DAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Locations an active pickup method in checkout collects from (and that allow pickup). */
export function usePickupLocs(): Set<string> {
  const shipping = settingsStore.use().shipping;
  const locs = locationsStore.use();
  return checkoutPickupLocs(setupOf(shipping).methods, locs);
}

function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(t); }, []);
  return now;
}

/** One branch: status, address, hours, actions. Shared by the store page and the dashboard preview. */
export function BranchCard({ b, now, km, pickupInCheckout, preview }: { b: Branch; now: number; km?: number; pickupInCheckout: boolean; preview?: boolean }) {
  const tx = useTx();
  const { lang } = useS();
  const st = openState(b.hours, now);
  const days = lang === 'ar' ? DAY_AR : DAY_EN;
  const kmText = km === undefined ? null : km < 1 ? tx(`${Math.round(km * 1000)} م`, `${Math.round(km * 1000)} m`) : tx(`${km.toFixed(km < 10 ? 1 : 0)} كم`, `${km.toFixed(km < 10 ? 1 : 0)} km`);
  return (
    <article className={cn(PANEL, 'flex min-w-0 flex-col gap-3 p-4')} data-branch={b.id}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-fg">{b.name}</h2>
          <p className="text-[13px] text-muted">{[b.district, b.city].filter(Boolean).join('، ')}</p>
        </div>
        <span className={cn('inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold', st.open ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300' : 'bg-surface-2 text-muted')} data-open={st.open}>
          <Clock className="size-3.5" aria-hidden="true" />
          {st.open ? tx(`مفتوح الآن · يغلق ${st.closesAt}`, `Open now · closes ${st.closesAt}`) : st.opensAt ? tx(`مغلق · يفتح ${st.opensAt.day === new Date(now + 3 * 3_600_000).getUTCDay() ? '' : `${days[st.opensAt.day]} `}${st.opensAt.time}`, `Closed · opens ${st.opensAt.day === new Date(now + 3 * 3_600_000).getUTCDay() ? '' : `${days[st.opensAt.day]} `}${st.opensAt.time}`) : tx('مغلق', 'Closed')}
        </span>
      </div>
      {b.address && <p className="flex items-start gap-2 text-sm text-fg"><MapPin className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><span className="min-w-0 break-words">{b.address}</span></p>}
      <div className="flex flex-wrap gap-2 text-xs">
        {kmText && <span className="rounded-full bg-brand-500/10 px-2.5 py-1 font-semibold text-brand-800 dark:text-brand-200">{tx(`يبعد ${kmText} تقريبًا`, `About ${kmText} away`)}</span>}
        {b.pickup && pickupInCheckout && <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 font-medium text-fg"><Store className="size-3.5" aria-hidden="true" />{tx('استلام طلبك من هنا: اختره عند الدفع', 'Collect your order here: choose it at checkout')}</span>}
      </div>
      <details className="text-[13px]">
        <summary className="cursor-pointer text-muted">{tx('أوقات العمل', 'Opening hours')}</summary>
        <ul className="mt-2 space-y-1">
          {b.hours.map((d, i) => <li key={i} className="flex justify-between gap-3"><span className="text-muted">{days[i]}</span><bdi dir="ltr" className="tabular-nums text-fg">{d.length ? d.map((s) => `${s.open}–${s.close}`).join(' · ') : tx('مغلق', 'Closed')}</bdi></li>)}
        </ul>
      </details>
      <div className="mt-auto flex flex-wrap gap-2">
        <LinkButton size="sm" href={directionsUrl(b)} target="_blank" rel="noopener" tabIndex={preview ? -1 : undefined}><Navigation className="size-4" aria-hidden="true" />{tx('الاتجاهات', 'Directions')}</LinkButton>
        {b.phone.trim() && <LinkButton size="sm" variant="secondary" href={telHref(b.phone)} tabIndex={preview ? -1 : undefined}><Phone className="size-4" aria-hidden="true" /><bdi dir="ltr">{b.phone}</bdi></LinkButton>}
      </div>
    </article>
  );
}

type Geo = 'idle' | 'asking' | 'ok' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

/** `#/store/branches`. */
export function BranchesPage({ fallback }: { fallback: ReactNode }) {
  const apps = freeAppsStore.use();
  const pickupLocs = usePickupLocs();
  if (!isOn(apps, 'locator')) return <>{fallback}</>;
  const s = settingsOf(apps, 'locator', LOCATOR_DEFAULTS);
  return <Page title={s.title} list={storeBranches(s)} pickupLocs={pickupLocs} />;
}

function Page({ title, list, pickupLocs }: { title: { ar: string; en: string }; list: Branch[]; pickupLocs: Set<string> }) {
  const tx = useTx();
  const { l } = useS();
  const now = useMinute();
  const [geo, setGeo] = useState<Geo>('idle');
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => { countShown('locator', `locator:page:${Date.now() >> 14}`); }, []);
  const locate = () => {
    if (!('geolocation' in navigator)) { setGeo('unsupported'); return; }
    setGeo('asking');
    navigator.geolocation.getCurrentPosition(
      (p) => { setMe({ lat: p.coords.latitude, lng: p.coords.longitude }); setGeo('ok'); countShown('locator', `locator:near:${Date.now()}`); },
      (e) => setGeo(e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable'),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };
  const near = me ? byDistance(list, me) : [];
  const noCoords = me ? list.filter((b) => b.lat === null || b.lng === null) : [];
  const shown: { b: Branch; km?: number }[] = me ? [...near.map((b) => ({ b, km: b.km })), ...noCoords.map((b) => ({ b }))] : list.map((b) => ({ b }));
  const geoMsg: Partial<Record<Geo, string>> = {
    denied: tx('لم تسمح بمعرفة موقعك. يمكنك السماح من إعدادات المتصفح، أو تصفّح الفروع حسب المدينة.', 'You didn’t allow your location. Allow it in your browser settings, or browse the branches by city.'),
    unavailable: tx('تعذّر تحديد موقعك الآن. جرّب مرة أخرى أو تصفّح الفروع حسب المدينة.', 'Your location isn’t available right now. Try again or browse by city.'),
    timeout: tx('استغرق تحديد موقعك وقتًا طويلًا. جرّب مرة أخرى.', 'Finding your location took too long. Try again.'),
    unsupported: tx('متصفحك لا يدعم تحديد الموقع.', 'Your browser doesn’t support location.'),
  };
  return (
    <div className={cn(WRAP, 'py-10')} data-free-app="locator">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className={H1}>{l(title)}</h1>
          <p className="mt-1 text-sm text-muted">{tx('الأوقات بتوقيت الرياض.', 'Times are Riyadh time.')}</p>
        </div>
        {list.length > 1 && (
          <Button variant="secondary" onClick={locate} disabled={geo === 'asking'}><LocateFixed className="size-4" aria-hidden="true" />{geo === 'asking' ? tx('جارٍ تحديد موقعك…', 'Finding you…') : tx('أقرب فرع لي', 'Nearest branch to me')}</Button>
        )}
      </div>
      {geoMsg[geo] && <p role="status" className="mt-4 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">{geoMsg[geo]}</p>}
      {geo === 'ok' && near[0] && <p role="status" className="mt-4 text-sm text-fg">{tx(`أقرب فرع لك: ${near[0].name}`, `Nearest to you: ${near[0].name}`)} <span className="text-muted">{tx('(نستخدم موقعك على جهازك فقط ولا نحفظه)', '(your location stays on your device; we don’t keep it)')}</span></p>}
      {list.length === 0 ? <p className="mt-8 text-muted">{tx('لا فروع منشورة بعد.', 'No branches published yet.')}</p> : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map(({ b, km }) => <BranchCard key={b.id} b={b} km={km} now={now} pickupInCheckout={!!b.loc && pickupLocs.has(b.loc)} />)}
        </div>
      )}
    </div>
  );
}

/** Footer link (only when installed, on, the link is wanted and a branch is published). */
export function BranchesLink({ className }: { className?: string }) {
  const apps = freeAppsStore.use();
  const { l } = useS();
  if (!isOn(apps, 'locator')) return null;
  const s = settingsOf(apps, 'locator', LOCATOR_DEFAULTS);
  if (!s.footer || !storeBranches(s).length) return null;
  return <li><a href={to('/branches')} className={className} data-free-app="locator">{l(s.title)}</a></li>;
}
