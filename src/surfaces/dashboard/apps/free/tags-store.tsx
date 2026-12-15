// Tags & site verification (free app «tags») at work in the online store. While installed and on:
// - the verification codes become real `<meta name=… content=…>` elements in the document head on store pages
//   (removed when the app is paused or removed, or when leaving the store);
// - with a Tag Manager ID, the store pushes real `page_view` and `purchase` entries to `window.dataLayer` (the container
//   script itself is not loaded in this preview);
// - when a store order is confirmed (paid, or cash on delivery placed), the Google Ads conversion and the data-layer
//   purchase are recorded in the app's log with their payload instead of being sent (simulated: no Google request).
// The log reaches other open tabs of this browser over a BroadcastChannel.
import { useEffect } from 'react';
import { createStore } from '../../../../core/store';
import { ordersStore } from '../../../storefront/state';
import { isSettled, type Order } from '../../../storefront/domain';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { TAGS_DEFAULTS, activeMetas, addFired, parseGtm, purchaseTags, type Fired, type TagsSettings } from './tags-model';

export const firedStore = createStore.key('dashboard.freeApps.tags.fired')<Fired[]>(() => []);
const channel: BroadcastChannel | null = (() => { try { return typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('lak-tags'); } catch { return null; } })();
const post = (f: Fired[] | 'clear') => { try { channel?.postMessage(f); } catch { /* other tabs see it after reload */ } };

let seq = 0;
const fid = () => `tg_${Date.now().toString(36)}${(seq++).toString(36)}`;

export function useTags(): TagsSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'tags') ? settingsOf<TagsSettings>(apps, 'tags', TAGS_DEFAULTS) : null;
}

/** Record the purchase tags for an order (deduplicated per order unless `test`). Returns what was recorded. */
export function firePurchase(o: Pick<Order, 'ref' | 'totals' | 'lines'>, s: TagsSettings, test = false): Fired[] {
  const at = Date.now();
  const next: Fired[] = purchaseTags(s, o).map((t) => ({ id: fid(), at, tag: t.tag, event: 'purchase' as const, ref: o.ref, payload: t.payload, ...(test ? { test: true } : {}) }));
  if (!next.length) return [];
  const before = firedStore.get();
  const after = addFired(before, next);
  if (after === before) return [];
  const added = after.filter((f) => !before.includes(f));
  firedStore.set(after);
  post(added);
  // The real data layer gets the purchase too, as a Tag Manager container would read it.
  const gtm = added.find((f) => f.tag === 'gtm');
  if (gtm && !test) pushLayer(gtm.payload);
  return added;
}
export function clearFired(): void { firedStore.set([]); post('clear'); }

function pushLayer(entry: Record<string, unknown>): void {
  const w = window as unknown as { dataLayer?: unknown[] };
  (w.dataLayer = w.dataLayer ?? []).push(entry);
}

type G = typeof globalThis & { __lakTags?: boolean };
if (!(globalThis as G).__lakTags) {
  (globalThis as G).__lakTags = true;
  if (channel) channel.onmessage = (e: MessageEvent<Fired[] | 'clear'>) => {
    if (e.data === 'clear') firedStore.set([]);
    else if (Array.isArray(e.data)) firedStore.set((l) => addFired(l, e.data as Fired[]));
  };
  // A store order that becomes confirmed (paid, or COD placed) is a purchase.
  const write = ordersStore.set;
  ordersStore.set = (next) => {
    const before = ordersStore.get();
    write(next);
    const after = ordersStore.get();
    if (after === before) return;
    try {
      const apps = freeAppsStore.get();
      if (!isOn(apps, 'tags')) return;
      const s = settingsOf<TagsSettings>(apps, 'tags', TAGS_DEFAULTS);
      for (const o of after) {
        if (!isSettled(o.pay.state)) continue;
        const was = before.find((x) => x.ref === o.ref);
        if (was && isSettled(was.pay.state)) continue;
        firePurchase(o, s);
      }
    } catch { /* never break the checkout */ }
  };
}

/** Head tags for store pages + a data-layer page view per page. Renders nothing. */
export function StoreTags({ path }: { path: string }) {
  const s = useTags();
  const metas = s ? activeMetas(s) : [];
  const key = metas.map((m) => `${m.name}=${m.content}`).join('|');
  useEffect(() => {
    const els = metas.map((m) => {
      const el = document.createElement('meta');
      el.name = m.name; el.content = m.content; el.dataset.lakTags = '1';
      document.head.appendChild(el);
      return el;
    });
    return () => els.forEach((el) => el.remove());
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const gtm = s ? parseGtm(s.gtm) : null;
  const gid = gtm && !gtm.error ? gtm.id : '';
  useEffect(() => {
    if (!gid) return;
    // After the page has its title; a mount undone at once (development double render) pushes nothing.
    const t = window.setTimeout(() => pushLayer({ event: 'page_view', container: gid, page_path: `/store${path}`, page_title: document.title }), 0);
    return () => window.clearTimeout(t);
  }, [gid, path]);
  return null;
}
