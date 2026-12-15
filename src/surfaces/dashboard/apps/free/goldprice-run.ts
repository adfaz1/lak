// Daily gold pricing runtime (free app «goldprice»): the price history the merchant types, and applying piece
// prices to the real catalogue (productsStore) with a log line. No live price feed is reachable from this preview,
// so every price is typed by the merchant. Session data.
import { createStore } from '../../../../core/store';
import { currentActor, logAction, productsStore } from '../../../merchant/stores';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { GOLD_DEFAULTS, applyPrices, planApply, type ApplyLog, type GoldSettings, type PriceEntry } from './goldprice-model';

export interface GoldData { prices: PriceEntry[]; applies: ApplyLog[] }
export const goldStore = createStore.key('dashboard.freeApps.gold')<GoldData>(() => ({ prices: [], applies: [] }));

export const goldSettings = (apps = freeAppsStore.get()): GoldSettings => settingsOf(apps, 'goldprice', GOLD_DEFAULTS);
export const goldOn = (apps = freeAppsStore.get()) => isOn(apps, 'goldprice');

const sar = (h: number) => (h / 100).toFixed(2);

/** Record today's price (newest first). */
export function savePrice(e: Omit<PriceEntry, 'at' | 'by'>): PriceEntry {
  const entry: PriceEntry = { ...e, at: Date.now(), by: currentActor().name };
  goldStore.set((d) => ({ ...d, prices: [entry, ...d.prices].slice(0, 60) }));
  logAction('apps', { ar: `سجّل سعر غرام الذهب عيار ٢٤: ${sar(e.k24)} ر.س`, en: `Recorded the 24k gram price: SAR ${sar(e.k24)}` }, { target: 'goldprice', after: sar(e.k24) });
  return entry;
}

/** Write the piece prices to the catalogue. Returns what changed and what was skipped. */
export function applyGold(s: GoldSettings, entry: PriceEntry): { changed: number; skipped: number } {
  const products = productsStore.get();
  const rows = planApply(s.pieces, products, entry, s.rounding);
  const r = applyPrices(products, rows);
  if (r.changed) productsStore.set(r.products);
  const skipped = rows.filter((x) => x.skip).length;
  const at = Date.now();
  goldStore.set((d) => ({ ...d, applies: [{ at, by: currentActor().name, k24: entry.k24, pieces: r.changed, skipped, entry }, ...d.applies].slice(0, 60) }));
  const moved = rows.filter((x) => !x.skip && x.before !== x.after);
  logAction('products', { ar: `حدّث أسعار ${r.changed} قطعة ذهب بسعر عيار ٢٤ ${sar(entry.k24)} ر.س`, en: `Repriced ${r.changed} gold pieces at 24k SAR ${sar(entry.k24)}` }, {
    target: 'goldprice', before: moved.map((x) => `${x.productId}:${sar(x.before)}`).join(', '), after: moved.map((x) => `${x.productId}:${sar(x.after)}`).join(', '),
  });
  return { changed: r.changed, skipped };
}
