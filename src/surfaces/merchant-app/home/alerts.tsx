// Notification centre (`#/m/alerts`): every notice the app recorded, unread first, filterable by kind (`?kind=`),
// each opening its screen, with its quick actions. Settings: which kinds also raise a system notification, and the
// permission itself, with an honest word on what each outcome means on this device.
import { useEffect, useMemo, useState } from 'react';
import { BellOff, BellRing, CheckCheck, Settings2 } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { navigate, replace, type Route } from '../../../core/router';
import { cn, useTx } from '../../../ds/ui';
import { Alert, Switch, useToast } from '../../../ds/kit';
import { testStore } from '../../merchant/stores';
import { BarButton, BigButton, Page, Section, Sheet, TopBar } from '../kit';
import { mhref } from '../nav';
import { askNotifications, isIOS, isStandalone, noticesLog, notifPermission, notifPrefs, type MNotice } from '../pwa';
import { isNative, nativeCheckPermission } from '../native';
import { filterNotices, markAllRead, markRead, noticeVisible, NOTICE_KINDS, parseKind, type NoticeKind } from './model';
import { DemoOrderButton, KIND_ICON, KIND_TINT, useAgo, useKindLabel } from './parts';

export default function Alerts({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const role = testStore.use().role;
  const all = noticesLog.use().filter((n) => noticeVisible(role, n));
  const kind = parseKind(route.query.get('kind'));
  const unreadOnly = route.query.get('unread') === '1';
  const shown = useMemo(() => filterNotices(all, kind, unreadOnly), [all, kind, unreadOnly]);
  const unread = all.filter((n) => !n.read).length;
  const label = useKindLabel();
  const ago = useAgo();
  const [settings, setSettings] = useState(route.query.get('settings') === '1');
  const href = (p: { kind?: NoticeKind | 'all'; unread?: boolean }) => mhref('alerts', { kind: (p.kind ?? kind) === 'all' ? undefined : (p.kind ?? kind), unread: (p.unread ?? unreadOnly) ? '1' : undefined });
  const present = NOTICE_KINDS.filter((k) => all.some((n) => n.kind === k));
  const open = (n: MNotice, to: string) => { noticesLog.set((l) => markRead(l, n.id)); navigate(to); };
  const readAll = () => {
    const before = noticesLog.get();
    noticesLog.set((l) => markAllRead(l, kind));
    toast({ tone: 'ok', text: tx('عُلّمت كلها مقروءة', 'All marked read'), action: { label: tx('تراجع', 'Undo'), run: () => noticesLog.set(before) } });
  };

  const chip = (to: string, on: boolean, text: string, n?: number, key?: string) => (
    <a key={key ?? text} href={to} aria-current={on ? 'true' : undefined} data-m-filter={key}
      className={cn('inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold no-underline', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg')}>
      {text}{n ? <bdi dir="ltr" className={cn('text-xs', on ? 'text-white/80' : 'text-muted')}>{n}</bdi> : null}
    </a>
  );

  return (
    <>
      <TopBar title={tx('الإشعارات', 'Notifications')} sub={unread ? tx(`${unread} غير مقروء`, `${unread} unread`) : tx('كلها مقروءة', 'All read')}
        back={{ href: mhref(), label: tx('رجوع', 'Back') }}
        actions={<>
          <BarButton label={tx('علّم الكل مقروءًا', 'Mark all read')} onClick={readAll} disabled={!shown.some((n) => !n.read)} className="disabled:opacity-40" data-m-readall><CheckCheck className="size-6" aria-hidden="true" /></BarButton>
          <BarButton label={tx('إعدادات الإشعارات', 'Notification settings')} onClick={() => setSettings(true)} data-m-settings><Settings2 className="size-6" aria-hidden="true" /></BarButton>
        </>} />
      <Page>
        <PermissionHint onOpen={() => setSettings(true)} />
        <div className="-mb-1 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="navigation" aria-label={tx('تصفية حسب النوع', 'Filter by kind')}>
          {chip(href({ kind: 'all' }), kind === 'all', tx('الكل', 'All'), all.length, 'all')}
          {present.map((k) => chip(href({ kind: k }), kind === k, label(k), all.filter((n) => n.kind === k).length, k))}
          {chip(href({ unread: !unreadOnly }), unreadOnly, tx('غير المقروء فقط', 'Unread only'), undefined, 'unread')}
        </div>

        <Section>
          {shown.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface px-5 py-8 text-center" data-m-alerts-empty>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-surface-2 text-muted"><BellOff className="size-7" aria-hidden="true" /></span>
              <p className="mt-3 text-base font-bold text-fg">{all.length ? tx('لا إشعارات بهذا التصفية', 'No notices for this filter') : tx('لا إشعارات بعد', 'No notices yet')}</p>
              <p className="mt-1 text-sm text-muted">{all.length
                ? <a href={href({ kind: 'all', unread: false })} className="font-semibold text-brand-700 dark:text-brand-300">{tx('اعرض الكل', 'Show all')}</a>
                : tx('الطلبات الجديدة والمحادثات وتنبيهات المخزون تُسجَّل هنا دائمًا، حتى لو لم يظهر إشعار النظام.', 'New orders, chats and stock alerts are always kept here, even if the system notification didn’t show.')}</p>
            </div>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {shown.map((n) => (
                <li key={n.id} data-m-notice={n.id} data-read={n.read ? '1' : '0'} className={cn('px-4 py-3', !n.read && 'bg-brand-500/[0.04]')}>
                  <button type="button" className="flex w-full items-start gap-3 text-start" onClick={() => open(n, n.href)}>
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', KIND_TINT[n.kind])} aria-hidden="true">{KIND_ICON[n.kind]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-2">
                        <span className={cn('min-w-0 flex-1 text-[15px] leading-snug text-fg', n.read ? 'font-medium' : 'font-bold')}>{n.title[lang]}</span>
                        {!n.read && <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-brand-600" aria-label={tx('غير مقروء', 'Unread')} />}
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-muted">{n.body[lang]}</span>
                      <span className="mt-1 block text-[11px] text-subtle">{label(n.kind)} · {ago(n.at)}</span>
                    </span>
                  </button>
                  {(!!n.actions?.length || !n.read) && (
                    <div className="mt-2 flex flex-wrap gap-2 ps-[52px]">
                      {n.actions?.map((a, i) => (
                        <button key={a.id} type="button" data-m-notice-act={a.id} onClick={() => open(n, a.href)}
                          className={cn('min-h-11 rounded-xl px-4 text-sm font-bold', i === 0 ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-border text-fg hover:bg-surface-2')}>{a.label[lang]}</button>
                      ))}
                      {!n.read && <button type="button" data-m-mark onClick={() => noticesLog.set((l) => markRead(l, n.id))} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-surface-2">{tx('علّمه مقروءًا', 'Mark read')}</button>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section><DemoOrderButton compact /></Section>
      </Page>
      {settings && <SettingsSheet onClose={() => { setSettings(false); if (route.query.get('settings')) replace(href({})); }} />}
    </>
  );
}

/** A one-line nudge while system notifications are not on. */
function PermissionHint({ onOpen }: { onOpen: () => void }) {
  const tx = useTx();
  const [perm, setPerm] = useState(notifPermission);
  useEffect(() => { const t = setInterval(() => setPerm(notifPermission()), 2000); return () => clearInterval(t); }, []);
  if (perm === 'granted') return null;
  return (
    <Section>
      <button type="button" onClick={onOpen} data-m-permhint className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/8 px-4 py-3 text-start">
        <BellRing className="size-5 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-sm text-fg">{perm === 'denied' ? tx('إشعارات الجوال مرفوضة لهذا الموقع. السجل هنا يعمل؛ اضغط لتعرف كيف تفعّلها.', 'Phone notifications are blocked for this site. This log still works; tap to see how to turn them on.') : perm === 'unsupported' ? tx('هذا المتصفح لا يعرض إشعارات النظام. السجل هنا يعمل دائمًا.', 'This browser shows no system notifications. This log always works.') : tx('فعّل إشعارات الجوال لتعرف الطلب الجديد فورًا.', 'Turn on phone notifications to know about new orders at once.')}</span>
      </button>
    </Section>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const tx = useTx();
  const prefs = notifPrefs.use();
  const label = useKindLabel();
  const [perm, setPerm] = useState(notifPermission);
  const [asking, setAsking] = useState(false);
  const native = isNative();
  useEffect(() => { if (native) void nativeCheckPermission().then(setPerm).catch(() => undefined); }, [native]);
  const iosBrowser = isIOS() && !isStandalone();
  const ask = async () => {
    setAsking(true);
    try { setPerm(await askNotifications()); } catch { setPerm(notifPermission()); }
    setAsking(false);
  };
  const outcome = perm === 'granted'
    ? <Alert tone="ok" title={tx('الإشعارات مفعّلة على هذا الجهاز', 'Notifications are on for this device')}>{tx('يظهر إشعار النظام بأزراره (أكّد، افتح) للأنواع المفعّلة أدناه. في المعاينة لا يوجد خادم إرسال بعد، فالإشعار يصدر من هذا الجهاز والتطبيق مفتوح أو في الخلفية؛ الإرسال والجوال مقفل يأتي مع الخادم.', 'A system notification with its buttons (Confirm, Open) shows for the kinds turned on below. The preview has no push server yet, so notifications come from this device while the app is open or in the background; delivery to a locked phone comes with the server.')}</Alert>
    : perm === 'denied'
      ? native ? <Alert tone="warn" title={tx('رفضت الإشعارات لهذا التطبيق', 'You blocked notifications for this app')}>{tx('الجوال لا يسمح للتطبيق أن يسأل مرة ثانية. فعّلها من إعدادات الجوال ← التطبيقات ← «لك التاجر» ← الإشعارات، ثم ارجع هنا. السجل داخل التطبيق يبقى يعمل.', 'The phone won’t let the app ask again. Turn them on in Settings → Apps → “LAK Merchant” → Notifications, then come back. The in-app log keeps working.')}</Alert>
      : <Alert tone="warn" title={tx('رفضت الإشعارات لهذا الموقع', 'You blocked notifications for this site')}>{tx('المتصفح لا يسمح للتطبيق أن يسأل مرة ثانية. فعّلها من إعدادات الموقع في المتصفح (رمز القفل بجانب العنوان ← الإشعارات ← سماح)، ثم ارجع هنا. السجل داخل التطبيق والتنبيه أعلى الشاشة يبقيان يعملان.', 'The browser won’t let the app ask again. Allow them in the browser’s site settings (the lock icon by the address → Notifications → Allow), then come back. The in-app log and the banner keep working.')}</Alert>
      : perm === 'unsupported'
        ? <Alert tone="warn" title={tx('هذا المتصفح لا يدعم إشعارات النظام', 'This browser does not support system notifications')}>{iosBrowser ? tx('على آيفون، إشعارات تطبيقات الويب تعمل فقط بعد إضافة التطبيق إلى الشاشة الرئيسية (زر المشاركة ← «إضافة إلى الشاشة الرئيسية») وفتحه من أيقونته، ثم تفعيلها من هنا.', 'On iPhone, web-app notifications only work after you add the app to the Home Screen (Share → “Add to Home Screen”) and open it from its icon; then turn them on here.') : tx('السجل داخل التطبيق والتنبيه أعلى الشاشة يبقيان يعملان.', 'The in-app log and the banner keep working.')}</Alert>
        : <Alert tone="info" title={tx('لم تُفعَّل بعد', 'Not turned on yet')}>{iosBrowser ? tx('على آيفون، أضف التطبيق إلى الشاشة الرئيسية أولًا وافتحه من أيقونته؛ من سفاري مباشرة لا تصل إشعارات تطبيقات الويب.', 'On iPhone, add the app to the Home Screen first and open it from its icon; web-app notifications don’t arrive from Safari directly.') : tx('سيسألك المتصفح مرة واحدة. لو رفضت، تفعّلها لاحقًا من إعدادات الموقع فقط.', 'The browser asks once. If you decline, you can only turn them on later from the site settings.')}</Alert>;
  return (
    <Sheet title={tx('إعدادات الإشعارات', 'Notification settings')} onClose={onClose} footer={<BigButton tone="secondary" onClick={onClose}>{tx('تم', 'Done')}</BigButton>}>
      <div className="space-y-4" data-m-perm={perm}>
        {outcome}
        {perm !== 'granted' && perm !== 'unsupported' && perm !== 'denied' && (
          <BigButton className="w-full" onClick={ask} disabled={asking} data-m-ask><BellRing className="size-5" aria-hidden="true" />{asking ? tx('بانتظار ردك…', 'Waiting for you…') : tx('فعّل إشعارات الجوال', 'Turn on phone notifications')}</BigButton>
        )}
        <div>
          <p className="mb-1 text-sm font-bold text-fg">{tx('إشعار النظام لكل نوع', 'System notification per kind')}</p>
          <p className="mb-2 text-xs text-muted">{tx('المطفأ يبقى في سجل التطبيق ولا يرن.', 'A kind turned off still goes to the in-app log, silently.')}</p>
          <ul className="divide-y divide-border rounded-2xl border border-border">
            {NOTICE_KINDS.map((k) => (
              <li key={k} className="flex min-h-14 items-center gap-3 px-4" data-m-pref={k}>
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', KIND_TINT[k])} aria-hidden="true">{KIND_ICON[k]}</span>
                <span className="min-w-0 flex-1 text-[15px] font-medium text-fg">{label(k)}</span>
                <Switch checked={prefs[k]} onChange={(v) => notifPrefs.set((p) => ({ ...p, [k]: v }))} label={label(k)} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Sheet>
  );
}
