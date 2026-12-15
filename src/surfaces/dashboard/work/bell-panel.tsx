// The notification panel opened from the bell (loaded on first use). See bell.tsx for the counts on the bell.
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { AlertTriangle, BellOff, Boxes, Check, CheckCircle2, CreditCard, ArrowLeft, MessageSquareWarning, PlugZap, RotateCw, ShoppingBag, Star, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { navigate } from '../../../core/router';
import { Button, LinkButton, Money, Skeleton, cn, useTx } from '../../../ds/ui';
import { useToast } from '../../../ds/kit';
import { setDashState } from '../review';
import { dhref } from '../shell';
import { SNOOZES, markDone, snooze, snoozeUntil, type SnoozeFor, type WorkItem } from './model';
import { NOTIFY_TABS, isUnread, markSeen, tabOf, type NotifyTab } from './notify';
import { itemHref, useAgo, useImpact, useWorkText, TINT } from './parts';
import { queueStore, useWho } from './state';
import { seenStore, useNotifications } from './bell';

const TAB_ICON: Record<NotifyTab, ComponentType<{ className?: string }>> = {
  orders: ShoppingBag, payments: CreditCard, stock: Boxes, reviews: Star, messages: MessageSquareWarning, system: PlugZap,
};

export default function NotificationCentre({ onClose }: { onClose: () => void }) {
  const tx = useTx();
  const { state, feed: f, seen } = useNotifications();
  const [tab, setTab] = useState<NotifyTab | 'all'>('all');
  // What was unread when the panel opened keeps its «new» mark while the panel stays open.
  const [fresh] = useState(() => new Set(f.open.filter((x) => isUnread(seen, x)).map((x) => x.id)));
  const panel = useRef<HTMLDivElement>(null);
  // Everything shown while the panel is open counts as seen, including items that change meanwhile.
  const openKey = f.open.map((x) => `${x.id}:${x.fingerprint}`).join('|');
  useEffect(() => { if (f.open.some((x) => isUnread(seenStore.get(), x)) || Object.keys(seenStore.get()).length !== f.open.length) seenStore.set(markSeen(f.open)); }, [openKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); back?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const label: Record<NotifyTab | 'all', string> = {
    all: tx('الكل', 'All'), orders: tx('الطلبات', 'Orders'), payments: tx('المدفوعات', 'Payments'), stock: tx('المخزون', 'Stock'),
    reviews: tx('التقييمات', 'Reviews'), messages: tx('الرسائل', 'Messages'), system: tx('النظام', 'System'),
  };
  const shown = f.open.filter((x) => tab === 'all' || tabOf(x) === tab);
  const go = (href: string) => { onClose(); navigate(href); };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30 sm:bg-transparent" onMouseDown={onClose} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="notify-h"
        className="fixed inset-x-2 top-[68px] z-40 flex max-h-[calc(100dvh-76px-var(--lak-bb,0px))] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-pop sm:inset-x-auto sm:end-4 sm:max-h-[min(640px,calc(100dvh-88px))] sm:w-[420px] lg:end-6">
        <div className="flex shrink-0 items-center gap-2 px-4 pt-4">
          <div className="min-w-0 flex-1">
            <h2 id="notify-h" className="text-[15px] font-bold text-fg">{tx('الإشعارات', 'Notifications')}</h2>
            <p className="text-xs text-muted">{state === 'live' || state === 'empty' ? (f.open.length ? tx(`${f.open.length} تحتاج إجراءً لدورك`, `${f.open.length} need action for your role`) : tx('لا شيء مفتوح لدورك', 'Nothing open for your role')) : ' '}</p>
          </div>
          <button type="button" data-autofocus onClick={onClose} aria-label={tx('إغلاق الإشعارات', 'Close notifications')} className="grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2"><X className="size-5" aria-hidden="true" /></button>
        </div>

        {state === 'loading' ? (
          <div className="space-y-4 p-4" role="status" aria-label={tx('جارٍ التحميل', 'Loading')}>{[0, 1, 2].map((i) => <div key={i} className="flex gap-3"><Skeleton className="size-10 rounded-xl" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-full" /></div></div>)}</div>
        ) : state === 'error' ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400"><AlertTriangle className="size-6" aria-hidden="true" /></span>
            <h3 className="mt-4 text-[15px] font-semibold text-fg">{tx('تعذّر تحميل الإشعارات', 'Notifications could not load')}</h3>
            <p className="mt-1.5 max-w-xs text-sm text-muted">{tx('لم يتغير شيء في طلباتك. افتح مركز العمل أو أعد المحاولة. المرجع SIM-NOTIFY-503.', 'Nothing changed in your orders. Open the work centre or try again. Ref SIM-NOTIFY-503.')}</p>
            <div className="mt-4 flex gap-2"><Button size="sm" variant="secondary" onClick={() => setDashState('live')}><RotateCw className="size-3.5" aria-hidden="true" />{tx('أعد المحاولة', 'Try again')}</Button><Button size="sm" variant="ghost" onClick={() => go(dhref('work'))}>{tx('مركز العمل', 'Work centre')}</Button></div>
          </div>
        ) : (
          <>
            <div role="tablist" aria-label={tx('أنواع الإشعارات', 'Notification types')} className="scrollbar-thin mt-3 flex shrink-0 gap-1.5 overflow-x-auto border-b border-border px-4 pb-3">
              {(['all', ...NOTIFY_TABS] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                  className={cn('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
                    tab === t ? 'border-brand-500/40 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-border text-muted hover:text-fg', t !== 'all' && f.count[t] === 0 && tab !== t && 'opacity-60')}>
                  {label[t]}<span className="tabular-nums text-[11px]">{f.count[t]}</span>
                </button>
              ))}
            </div>
            <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto" role="tabpanel" aria-label={label[tab]}>
              {shown.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-10 text-center">
                  <span className="grid size-12 place-items-center rounded-2xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="size-6" aria-hidden="true" /></span>
                  <h3 className="mt-4 text-[15px] font-semibold text-fg">{tab === 'all' ? tx('لا شيء يحتاجك الآن', 'Nothing needs you right now') : tx(`لا إشعارات في «${label[tab]}»`, `Nothing in “${label[tab]}”`)}</h3>
                  <p className="mt-1.5 max-w-xs text-sm text-muted">{state === 'empty' ? tx('تظهر هنا الطلبات والمدفوعات والمخزون التي تحتاجك بعد أول طلب.', 'Orders, payments and stock that need you appear here after your first order.') : tab === 'all' ? tx('كل ما يخص دورك منجز أو مؤجل. يعود أي بند تلقائيًا إن تغيّر وضعه.', 'Everything for your role is done or snoozed. Any item comes back by itself if its situation changes.') : tx('جرّب «الكل».', 'Try “All”.')}</p>
                </div>
              ) : (
                <ul className="divide-y divide-border">{shown.map((x) => <Entry key={x.id} x={x} fresh={fresh.has(x.id)} go={go} />)}</ul>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-surface-2/40 px-4 py-3 text-[13px]">
              <a href={dhref('work')} onClick={(e) => { e.preventDefault(); go(dhref('work')); }} className="font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('افتح مركز العمل', 'Open the work centre')}</a>
              {f.snoozed.length > 0 && <a href={dhref('work', { show: 'snoozed' })} onClick={(e) => { e.preventDefault(); go(dhref('work', { show: 'snoozed' })); }} className="text-muted hover:text-fg hover:underline">{tx(`المؤجلة (${f.snoozed.length})`, `Snoozed (${f.snoozed.length})`)}</a>}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Entry({ x, fresh, go }: { x: WorkItem; fresh: boolean; go: (href: string) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const who = useWho();
  const text = useWorkText()(x);
  const impact = useImpact()(x);
  const ago = useAgo();
  const [menu, setMenu] = useState(false);
  const tab = tabOf(x);
  const Icon = TAB_ICON[tab];
  const tone = x.severity === 3 ? TINT.red : x.severity === 2 ? TINT.amber : TINT.sky;
  const act = (fn: () => void, msg: string) => {
    const before = queueStore.get();
    fn();
    toast({ tone: 'ok', text: msg, action: { label: tx('تراجع', 'Undo'), run: () => queueStore.set(before) } });
  };
  const until: Record<SnoozeFor, string> = { '1h': tx('ساعة', '1 hour'), '4h': tx('4 ساعات', '4 hours'), tomorrow: tx('غدًا 8 صباحًا', 'Tomorrow 8:00') };
  const doSnooze = (c: SnoozeFor) => {
    const t = snoozeUntil(c, new Date());
    const when = new Date(t).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    setMenu(false);
    act(() => queueStore.set((s) => snooze(s, x, t, who, Date.now())), tx(`أُجّل «${text.title}» حتى ${when}`, `Snoozed “${text.title}” until ${when}`));
  };
  const meta = [impact, x.oldestHours !== null ? ago(x.oldestHours) : ''].filter(Boolean).join(' · ');
  return (
    <li className={cn('px-4 py-3.5', fresh && 'bg-brand-500/[0.04]')} data-notify={x.id}>
      <div className="flex gap-3">
        <span className={cn('relative grid size-10 shrink-0 place-items-center rounded-xl', tone)} aria-hidden="true">
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-start gap-2 text-sm font-semibold text-fg">
            <span className="min-w-0 flex-1">{text.title}</span>
            {fresh && <span className="mt-0.5 inline-flex h-5 shrink-0 items-center rounded-full bg-brand-600 px-2 text-[11px] font-bold text-white">{tx('جديد', 'New')}</span>}
          </p>
          <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{text.why}</p>
          {(meta || x.money > 0) && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-subtle">
              {meta && <span>{meta}</span>}
              {x.money > 0 && <span className="inline-flex items-center gap-1">{text.money && <span>{text.money}:</span>}<Money v={x.money} className="font-semibold text-muted" /></span>}
            </p>
          )}
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <LinkButton href={itemHref(x)} size="sm" onClick={(e) => { e.preventDefault(); go(itemHref(x)); }}>
              {text.cta}<ArrowLeft className="size-3.5 ltr:rotate-180" aria-hidden="true" />
            </LinkButton>
            <Button variant="ghost" size="sm" onClick={() => act(() => queueStore.set((s) => markDone(s, x, who, Date.now())), tx(`«${text.title}» منجز. يعود إن تغيّر شيء.`, `“${text.title}” done. It comes back if anything changes.`))}>
              <Check className="size-3.5" aria-hidden="true" />{tx('تم', 'Done')}
            </Button>
            <Button variant="ghost" size="sm" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <BellOff className="size-3.5" aria-hidden="true" />{tx('أجّل حتى…', 'Snooze until…')}
            </Button>
          </div>
          {menu && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-surface-2/70 p-2" role="group" aria-label={tx('مدة التأجيل', 'Snooze for')}>
              {SNOOZES.map((c) => <Button key={c} variant="secondary" size="sm" onClick={() => doSnooze(c)}>{until[c]}</Button>)}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
