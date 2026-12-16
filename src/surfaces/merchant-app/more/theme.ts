// Light / dark for the merchant app, on the same preference the dashboard, site and store use (`lak.theme` in
// localStorage, read by dashboard/shell.tsx). The app shell calls `useAppTheme()` and puts `dark` on its root from
// `themePref`; the settings screen changes it with `setThemePref`.
import { useEffect } from 'react';
import { createStore } from '../../../core/store';

export type ThemePref = 'light' | 'dark';
const KEY = 'lak.theme';
const read = (): ThemePref => { try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; } };

/** Session mirror of the preference so every screen re-renders when it changes. */
export const themePref = createStore<ThemePref>(read);

export function setThemePref(t: ThemePref) {
  try { localStorage.setItem(KEY, t); } catch { /* preference only */ }
  themePref.set(t);
  applyTheme(t);
}

/** Put the DS `dark` class on the app root (`[data-m-app]`) and on <html> while the app is open. */
export function applyTheme(t: ThemePref = read()) {
  if (typeof document === 'undefined') return;
  const root = document.querySelector('div[data-m-app]');
  root?.classList.toggle('dark', t === 'dark');
  document.documentElement.classList.toggle('dark', t === 'dark');
  document.documentElement.style.colorScheme = t;
}

/** Keep the app root in step with the preference (also after a reload or a change made in another tab). */
export function useAppTheme() {
  const t = themePref.use();
  useEffect(() => {
    applyTheme(t);
    const on = (e: StorageEvent) => { if (e.key === KEY) themePref.set(read()); };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, [t]);
  // Leaving the app (e.g. to the dashboard, which manages its own theme) clears the page-level class.
  useEffect(() => () => {
    if (!location.hash.startsWith('#/m')) { document.documentElement.classList.remove('dark'); document.documentElement.style.colorScheme = ''; }
  }, []);
}
