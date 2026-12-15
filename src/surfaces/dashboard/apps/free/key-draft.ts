// A session draft over SOME of a free app's saved settings (e.g. the pricing rule), for apps whose lists (suppliers,
// branches) are saved item by item. Saving writes only the draft's keys, so a list changed meanwhile is never
// overwritten by a stale copy. Leaving and returning restores the draft; leave protection via useUnsaved.
import { createStore } from '../../../../core/store';
import { useTx } from '../../../../ds/ui';
import { useToast } from '../../../../ds/kit';
import { logAction } from '../../../merchant/stores';
import { useUnsaved } from '../../unsaved';
import { freeAppById, freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';

const keyDrafts = createStore.key('dashboard.freeApps.keyDrafts')<Record<string, Record<string, unknown>>>(() => ({}));
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function useKeyDraft<T extends object>(id: FreeAppId, scope: string, defaults: T, problems: (d: T) => string[]) {
  const tx = useTx();
  const toast = useToast();
  const all = settingsOf(freeAppsStore.use(), id, defaults);
  const saved = Object.fromEntries(Object.keys(defaults).map((k) => [k, (all as Record<string, unknown>)[k]])) as T;
  const k = `${id}:${scope}`;
  const stored = keyDrafts.use()[k] as Partial<T> | undefined;
  const draft: T = stored ? { ...saved, ...stored } : saved;
  const dirty = !!stored && !same(draft, saved);
  const app = freeAppById(id)!;
  useUnsaved(dirty, { ar: `إعدادات «${app.name.ar}»`, en: `“${app.name.en}” settings` });
  const set = (patch: Partial<T>) => keyDrafts.set((x) => ({ ...x, [k]: { ...draft, ...patch } }));
  const discard = () => keyDrafts.set((x) => { const n = { ...x }; delete n[k]; return n; });
  const errs = problems(draft);
  const save = () => {
    if (errs.length) return false;
    saveAppSettings(id, draft as Record<string, unknown>);
    discard();
    logAction('apps', { ar: `حفظ إعدادات «${app.name.ar}»`, en: `Saved “${app.name.en}” settings` }, { target: id });
    toast({ tone: 'ok', text: tx('حُفظت الإعدادات.', 'Settings saved.') });
    return true;
  };
  return { saved, draft, set, dirty, discard, save, errs };
}
