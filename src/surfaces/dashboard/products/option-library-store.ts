// The store's options library (reusable option sets), kept for the session like the other catalogue stores.
import { createStore } from '../../../core/store';
import { optionSetFixtures, type OptionSet } from '../../merchant/variant-options';

export const optionSetsStore = createStore.key('dash.optionSetsStore')<OptionSet[]>(optionSetFixtures);
