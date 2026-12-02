// Recently viewed in the online store (free app «recent», only when installed and on). The list lives only in the
// visitor's browser (localStorage, guarded: blocked storage = no row). Product pages record a view; home and product
// pages show the row, newest first, with a clear button that empties it on this device.
import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { cn, useTx } from '../../../../ds/ui';
import { useCatalog } from '../../../storefront/data';
import { H2, WRAP } from '../../../storefront/kit';
import { inStock } from '../../../storefront/domain';
import { ProductCard } from '../../../storefront/pages/Listing';
import { freeAppsStore, isOn } from './registry';
import { RECENT_DEFAULTS, pushSeen, readSeen, recentRow, writeSeen, type RecentSettings, type Seen } from './recent-model';
import { countShown, settingsOf } from './store-runtime';
import { bump } from './product-runtime';

const EVT = 'lak-recent-change';
export function useRecent(): RecentSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'recent') ? settingsOf(apps, 'recent', RECENT_DEFAULTS) : null;
}
/** The device's list, refreshed when another part of the page changes it. */
function useSeen(): Seen[] {
  const [list, setList] = useState<Seen[]>(() => readSeen());
  useEffect(() => {
    const on = () => setList(readSeen());
    window.addEventListener(EVT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EVT, on); window.removeEventListener('storage', on); };
  }, []);
  return list;
}
const changed = () => { try { window.dispatchEvent(new Event(EVT)); } catch { /* ignore */ } };

/** Product page: remember this view on the device (only while the app is on). */
export function StoreRecentTrack({ id }: { id: string }) {
  const s = useRecent();
  useEffect(() => {
    if (!s) return;
    if (writeSeen(pushSeen(readSeen(), id, Date.now()))) changed();
  }, [id, !!s]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** The row. `exclude` = the product on screen. */
export function StoreRecentRow({ where, exclude, className }: { where: 'home' | 'product'; exclude?: string; className?: string }) {
  const tx = useTx();
  const s = useRecent();
  const products = useCatalog();
  const seen = useSeen();
  const row = s && s[where] ? recentRow(seen, products, s, { exclude, inStock }) : [];
  useEffect(() => { if (row.length) countShown('recent', `rec:${where}:${location.hash.split('?')[0]}`); }, [row.length, where]);
  if (!row.length) return null;
  return (
    <section aria-labelledby={`sf-recent-${where}`} className={cn(WRAP, 'pt-16 sm:pt-20', className)} data-free-app="recent">
      <div className="mb-6 flex items-baseline justify-between gap-3">
        <h2 id={`sf-recent-${where}`} className={cn(H2, 'flex items-center gap-2')}><History className="size-5 text-muted" aria-hidden="true" />{tx('شاهدته مؤخرًا', 'Recently viewed')}</h2>
        <button type="button" className="text-sm font-semibold text-muted underline-offset-4 hover:text-fg hover:underline" onClick={() => { if (writeSeen([])) { changed(); bump('recent', 'clear'); } }}>{tx('امسح القائمة', 'Clear list')}</button>
      </div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:gap-5 sm:px-0" onClickCapture={(e) => { if ((e.target as HTMLElement).closest('a')) bump('recent', 'click'); }}>
        {row.map((p) => <li key={p.id} className="w-40 shrink-0 snap-start sm:w-52"><ProductCard p={p} /></li>)}
      </ul>
      <p className="mt-2 text-xs text-muted">{tx('محفوظة في جهازك فقط.', 'Saved on this device only.')}</p>
    </section>
  );
}
