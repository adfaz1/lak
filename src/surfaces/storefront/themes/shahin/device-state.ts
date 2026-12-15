// «شاحن»: the device the shopper picked («لجهاز…»), for this browsing session. Kept in sessionStorage when allowed.
import { useSyncExternalStore } from 'react';

export interface Picked { key: string; label: { ar: string; en: string } }
const KEY = 'lak.theme.shahin.device';
let cur: Picked | null = read();
const subs = new Set<() => void>();
function read(): Picked | null {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return v && typeof v.key === 'string' && v.label ? v : null; } catch { return null; }
}
export function setDevice(d: Picked | null) {
  cur = d;
  try { if (d) sessionStorage.setItem(KEY, JSON.stringify(d)); else sessionStorage.removeItem(KEY); } catch { /* memory only */ }
  subs.forEach((f) => f());
}
export function useDevice(): Picked | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => cur, () => cur);
}
