// What the product-page free apps (volume, gift, compare, recently viewed, sticky buy, size advisor, badges, ships
// today) count while shoppers browse this session: simulated traffic, counted only from what really happened in this
// tab (a click, an add, a suggestion), never invented. Shown counts use store-runtime's countShown.
import { createStore } from '../../../../core/store';
import type { FreeAppId } from './registry';

export type ProductEvent = 'add' | 'open' | 'click' | 'suggest' | 'clear' | 'full';
export const productAppsLog = createStore.key('dashboard.freeApps.productLog')<Partial<Record<FreeAppId, Partial<Record<ProductEvent, number>>>>>(() => ({}));
export const bump = (app: FreeAppId, e: ProductEvent) => productAppsLog.set((l) => ({ ...l, [app]: { ...l[app], [e]: (l[app]?.[e] ?? 0) + 1 } }));
export const countOf = (l: ReturnType<typeof productAppsLog.get>, app: FreeAppId, e: ProductEvent) => l[app]?.[e] ?? 0;
