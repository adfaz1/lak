// «تقنية» light compare: the shopper's picks for this browsing session (used only while the «compare» free app is
// not active; the app's own toggle and tray take over when it is). Kept in sessionStorage when the browser allows.
import { useSyncExternalStore } from 'react';
import { COMPARE_MAX, togglePick, type Product } from './specs';

const KEY = 'lak.theme.tiqniya.compare';
let picks: Product[] = read();
const subs = new Set<() => void>();

function read(): Product[] {
  try { const raw = sessionStorage.getItem(KEY); const v = raw ? JSON.parse(raw) : []; return Array.isArray(v) ? v.slice(0, COMPARE_MAX) : []; } catch { return []; }
}
function write(next: Product[]) {
  picks = next;
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  subs.forEach((f) => f());
}

export function usePicks(): Product[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => picks, () => picks);
}
/** Toggle a product; false when the list is full. */
export function pick(p: Product): boolean {
  const r = togglePick(picks.map((x) => x.id), p.id);
  if (r.full) return false;
  write(r.list.map((id) => (id === p.id ? p : picks.find((x) => x.id === id)!)));
  return true;
}
export const unpick = (id: string) => write(picks.filter((x) => x.id !== id));
export const clearPicks = () => write([]);
