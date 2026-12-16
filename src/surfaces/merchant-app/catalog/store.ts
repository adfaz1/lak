// Session state of the catalog section. The scan history is this session only (in memory); a count in progress is kept
// across reloads (same storage as every demo store, cleared by "Reset data") so a long count is never lost.
import { createStore } from '../../../core/store';
import type { AdjReason } from '../../merchant/inventory';
import type { LocId } from '../../merchant/domain';
import { emptyCount, type CountSession, type ScanEntry } from './model';

export const scanHistory = createStore<ScanEntry[]>(() => []);
export const countStore = createStore.key('mapp.catalog.count')<CountSession>(emptyCount);
/** Last reason and location the merchant used for a quick adjustment (shown pre-selected, always visible). */
export const quickPrefs = createStore<{ reasonUp: AdjReason | ''; reasonDown: AdjReason | ''; loc: LocId | '' }>(() => ({ reasonUp: '', reasonDown: '', loc: '' }));
