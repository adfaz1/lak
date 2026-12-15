// Notification centre behind the top-bar bell: the work queue for the viewer's role plus reviews awaiting moderation,
// in tabs, with the unread count on the bell. Each notification opens the exact place that fixes it; «تم» and «أجّل»
// share the work centre's queue state and log (who and when).
import { lazy, useEffect, useMemo, useState } from 'react';
import { Bell } from 'lucide-react';
import { createStore } from '../../../core/store';
import { reviewsStore } from '../../merchant/stores';
import { IconButton, useTx } from '../../../ds/ui';
import { useDashState } from '../review';
import { canWork, rank } from './model';
import { feed, reviewItem, type Seen } from './notify';
import { queueStore, useWork } from './state';

/** The panel itself is loaded on first use (prefetched when the pointer reaches the bell or the page is idle). */
const loadPanel = () => import('./bell-panel');
export const NotificationCentre = lazy(loadPanel);
export const preloadBellPanel = () => { void loadPanel(); };

/** What the viewer has already seen in the bell (session, cleared by "Reset data" like the queue itself). */
export const seenStore = createStore.key('dashboard.notifySeen')<Seen>(() => ({}));

/** Items for the bell and the counts on it. Re-evaluated every minute so a snooze that ends shows up again. */
export function useNotifications() {
  const state = useDashState();
  const empty = state === 'empty';
  const { mine, role } = useWork(empty);
  const reviews = reviewsStore.use();
  const rv = useMemo(() => (empty ? null : reviewItem(reviews)), [empty, reviews]);
  const items = useMemo(() => rank([...mine, ...(rv && canWork(role, rv) ? [rv] : [])]), [mine, rv, role]);
  const qs = queueStore.use();
  const seen = seenStore.use();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(t); }, []);
  const f = useMemo(() => feed(items, qs, seen, now), [items, qs, seen, now]);
  return { state, feed: f, seen };
}

/**
 * The bell in the top bar. Its count is worked out once the page is idle, so the first paint of a section never waits
 * for the whole queue; until then it is a plain bell.
 */
export function BellButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const tx = useTx();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) { const id = w.requestIdleCallback(() => setReady(true), { timeout: 1200 }); return () => w.cancelIdleCallback?.(id); }
    const id = window.setTimeout(() => setReady(true), 300);
    return () => window.clearTimeout(id);
  }, []);
  if (!ready && !open) return <IconButton label={tx('الإشعارات', 'Notifications')} onClick={onToggle} onPointerEnter={preloadBellPanel} onFocus={preloadBellPanel} aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="G N" data-bell><Bell className="size-5" aria-hidden="true" /></IconButton>;
  return <CountedBell open={open} onToggle={onToggle} />;
}

function CountedBell({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const tx = useTx();
  const { feed: n } = useNotifications();
  const label = n.unread ? tx(`الإشعارات: ${n.unread} غير مقروءة`, `Notifications: ${n.unread} unread`) : n.open.length ? tx(`الإشعارات: ${n.open.length} مفتوحة، لا جديد`, `Notifications: ${n.open.length} open, nothing new`) : tx('الإشعارات: لا شيء يحتاجك', 'Notifications: nothing needs you');
  return (
    <IconButton label={label} onClick={onToggle} onPointerEnter={preloadBellPanel} onFocus={preloadBellPanel} aria-haspopup="dialog" aria-expanded={open} aria-keyshortcuts="G N" className="relative" data-bell>
      <Bell className="size-5" aria-hidden="true" />
      {n.unread > 0 && <span className="absolute top-1 end-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-surface" aria-hidden="true">{n.unread > 9 ? '9+' : n.unread}</span>}
    </IconButton>
  );
}

