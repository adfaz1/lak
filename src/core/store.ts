import { useSyncExternalStore } from 'react';

/**
 * In-memory fixture store. Simulated state only: it is not a ledger or a permission system.
 * A store created with a key is mirrored to sessionStorage and to localStorage (shared by tabs, one build),
 * so a reload, a deep link or the store opened in another tab keeps the work done. "Reset data" clears it.
 */
export interface Store<T> {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  reset: () => void;
  use: () => T;
}

const all: Store<unknown>[] = [];
const PREFIX = 'lak.fx.';

// The demo is one merchant: work done in one tab (publishing a theme, adding a product) must show in a store opened
// in another tab («زيارة المتجر»). Keyed stores are therefore also mirrored to localStorage, shared by every tab of
// this origin and kept in sync live. The shared copy belongs to one build: a new deploy starts from the fixtures.
declare const __LAK_BUILD__: string | undefined;
const BUILD = typeof __LAK_BUILD__ === 'string' ? __LAK_BUILD__ : 'dev';
const BUILD_KEY = PREFIX + '__build';
function shared(): Storage | null {
  try {
    const ls = localStorage;
    if (ls.getItem(BUILD_KEY) !== BUILD) {
      for (let i = ls.length - 1; i >= 0; i--) { const k = ls.key(i); if (k?.startsWith(PREFIX)) ls.removeItem(k); }
      ls.setItem(BUILD_KEY, BUILD);
    }
    return ls;
  } catch { return null; }
}

function load<T>(key: string | undefined): { ok: true; value: T } | { ok: false } {
  if (!key) return { ok: false };
  try {
    const raw = sessionStorage.getItem(PREFIX + key) ?? shared()?.getItem(PREFIX + key) ?? null;
    return raw === null ? { ok: false } : { ok: true, value: JSON.parse(raw) as T };
  } catch { return { ok: false }; }
}

function save(key: string | undefined, value: unknown): void {
  if (!key) return;
  const raw = JSON.stringify(value);
  try { sessionStorage.setItem(PREFIX + key, raw); } catch { /* quota or private mode: stay in memory */ }
  try { shared()?.setItem(PREFIX + key, raw); } catch { /* quota: this tab still works */ }
}

export function createStore<T>(init: () => T, key?: string): Store<T> {
  const saved = load<T>(key);
  let state = saved.ok ? saved.value : init();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  const store: Store<T> = {
    get: () => state,
    set: (next) => { state = typeof next === 'function' ? (next as (p: T) => T)(state) : next; save(key, state); emit(); },
    reset: () => {
      state = init();
      if (key) try { sessionStorage.removeItem(PREFIX + key); shared()?.removeItem(PREFIX + key); } catch { /* ignore */ }
      emit();
    },
    use: () => useSyncExternalStore(subscribe, () => state),
  };
  all.push(store as Store<unknown>);
  // Another tab changed this store: take its value, so the dashboard and the storefront stay one merchant.
  if (key && typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== PREFIX + key) return;
      try {
        if (e.newValue === null) state = init(); else state = JSON.parse(e.newValue) as T;
        try { if (e.newValue === null) sessionStorage.removeItem(PREFIX + key); else sessionStorage.setItem(PREFIX + key, e.newValue); } catch { /* ignore */ }
        emit();
      } catch { /* a malformed value from another tab is ignored */ }
    });
  }
  return store;
}

/** `createStore.key('surface.name')(init)`: a store that survives reloads within the tab session. */
createStore.key = (key: string) => <T,>(init: () => T): Store<T> => createStore(init, key);

/** Restore every surface's fixtures to their initial state, including stores not yet loaded. */
export function resetAll(): void {
  all.forEach((s) => s.reset());
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k?.startsWith(PREFIX)) sessionStorage.removeItem(k);
    }
    const ls = shared();
    if (ls) for (let i = ls.length - 1; i >= 0; i--) { const k = ls.key(i); if (k?.startsWith(PREFIX) && k !== BUILD_KEY) ls.removeItem(k); }
  } catch { /* ignore */ }
}
