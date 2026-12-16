// Links and tabs of the merchant mobile app (`#/m`). Every screen state that must survive Back, reload and a
// notification tap lives in the URL.
import { link } from '../../core/router';
import type { L } from '../../core/lang';

export const mhref = (path = '', q?: Record<string, string | undefined>) => link(`/m${path ? `/${path}` : ''}`, q);

export type TabId = 'home' | 'orders' | 'scan' | 'chat' | 'more';
export const TABS: { id: TabId; label: L }[] = [
  { id: 'home', label: { ar: 'يحتاجك', en: 'Needs you' } },
  { id: 'orders', label: { ar: 'الطلبات', en: 'Orders' } },
  { id: 'scan', label: { ar: 'امسح', en: 'Scan' } },
  { id: 'chat', label: { ar: 'المحادثات', en: 'Chats' } },
  { id: 'more', label: { ar: 'المزيد', en: 'More' } },
];
/** Which tab a path belongs to (catalog screens live under «المزيد» and the scanner). */
export function tabOf(path: string[]): TabId {
  const k = path[0] ?? '';
  if (k === '' || k === 'home' || k === 'alerts' || k === 'live') return 'home';
  if (k === 'orders') return 'orders';
  if (k === 'scan') return 'scan';
  if (k === 'chat') return 'chat';
  return 'more';
}
