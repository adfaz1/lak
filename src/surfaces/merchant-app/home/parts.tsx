// Shared pieces of the home section: the top bar with the store name and the bell, the in-app banner for new
// notices, the install card, the demo-order button and notice icons.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Banknote, Bell, Boxes, Download, FlaskConical, MessageCircle, PackagePlus, Share, ShoppingBag, Truck, X, Info, PlusSquare } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { navigate } from '../../../core/router';
import { cn, useTx } from '../../../ds/ui';
import { Simulated, useToast } from '../../../ds/kit';
import { settingsStore, testStore } from '../../merchant/stores';
import { storeName } from '../../storefront/bridge';
import { BigButton, Count, TopBar } from '../kit';
import { mhref } from '../nav';
import { installStore, isIOS, isStandalone, noticesLog, type MNotice } from '../pwa';
import { canSeeMoney, freshNotice, installMode, markRead, noticeVisible } from './model';
import { placeDemoOrder } from './demo-order';

/* ───────────── Notice look ───────────── */

export const KIND_ICON: Record<MNotice['kind'], ReactNode> = {
  order: <ShoppingBag className="size-5" />, cod: <Banknote className="size-5" />, chat: <MessageCircle className="size-5" />,
  stock: <Boxes className="size-5" />, money: <Banknote className="size-5" />, shipping: <Truck className="size-5" />, system: <Info className="size-5" />,
};
export const KIND_TINT: Record<MNotice['kind'], string> = {
  order: 'bg-brand-500/12 text-brand-600 dark:text-brand-300', cod: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  chat: 'bg-sky-500/12 text-sky-700 dark:text-sky-300', stock: 'bg-orange-500/12 text-orange-700 dark:text-orange-300',
  money: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300', shipping: 'bg-violet-500/12 text-violet-700 dark:text-violet-300',
  system: 'bg-surface-2 text-muted',
};
export function useKindLabel() {
  const tx = useTx();
  return (k: MNotice['kind']) => ({
    order: tx('الطلبات', 'Orders'), cod: tx('الدفع عند الاستلام', 'Cash on delivery'), chat: tx('المحادثات', 'Chats'), stock: tx('المخزون', 'Stock'),
    money: tx('الأموال', 'Money'), shipping: tx('الشحن', 'Shipping'), system: tx('النظام', 'System'),
  })[k];
}
export function useAgo() {
  const tx = useTx();
  return (at: number, now = Date.now()) => {
    const m = Math.max(0, Math.round((now - at) / 60000));
    if (m < 1) return tx('الآن', 'just now');
    if (m < 60) return tx(`قبل ${m} د`, `${m} min ago`);
    const h = Math.round(m / 60);
    return h < 24 ? tx(`قبل ${h} س`, `${h} h ago`) : tx(`قبل ${Math.round(h / 24)} ي`, `${Math.round(h / 24)} d ago`);
  };
}

/* ───────────── Top bar ───────────── */

/** Store name (Settings → Store) and the bell with the unread count. */
export function HomeBar({ sub }: { sub?: ReactNode }) {
  const tx = useTx();
  const { lang } = useLang();
  const s = settingsStore.use();
  const role = testStore.use().role;
  const unread = noticesLog.use().filter((n) => !n.read && noticeVisible(role, n)).length;
  return (
    <TopBar title={storeName(s.store)[lang]} sub={sub}
      actions={
        <a href={mhref('alerts')} data-m-bell aria-label={unread ? tx(`الإشعارات، ${unread} غير مقروء`, `Notifications, ${unread} unread`) : tx('الإشعارات', 'Notifications')}
          className="relative grid size-11 place-items-center rounded-full text-fg no-underline hover:bg-surface-2">
          <Bell className="size-6" aria-hidden="true" />
          <Count n={unread} className="absolute -top-0.5 end-0" />
        </a>
      } />
  );
}

/* ───────────── In-app banner ───────────── */

/**
 * Shows a notice that arrived while the app is open (this tab or another), even when the system notification is off
 * or blocked. Stays until opened or dismissed; never only a toast.
 */
export function NoticeBanner() {
  const tx = useTx();
  const { lang } = useLang();
  const role = testStore.use().role;
  const list = noticesLog.use();
  // Anything from the last 15 minutes still unread counts as "new" when the home opens.
  const [since] = useState(() => Date.now() - 15 * 60_000);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const n = useMemo(() => freshNotice(list.filter((x) => noticeVisible(role, x)), since, dismissed), [list, since, dismissed, role]);
  if (!n) return null;
  const open = (href: string) => { noticesLog.set((l) => markRead(l, n.id)); navigate(href); };
  return (
    <div className="px-4" role="status" aria-live="polite">
      <div data-m-banner className="rounded-2xl border border-brand-500/30 bg-brand-500/8 p-3 shadow-sm">
        <div className="flex items-start gap-3">
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', KIND_TINT[n.kind])} aria-hidden="true">{KIND_ICON[n.kind]}</span>
          <button type="button" className="min-w-0 flex-1 text-start" onClick={() => open(n.href)}>
            <span className="block text-[15px] font-bold leading-snug text-fg">{n.title[lang]}</span>
            <span className="mt-0.5 block text-[13px] leading-snug text-muted">{n.body[lang]}</span>
          </button>
          <button type="button" className="-me-1 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={tx('إخفاء التنبيه', 'Dismiss')} onClick={() => setDismissed((s) => new Set(s).add(n.id))}><X className="size-5" aria-hidden="true" /></button>
        </div>
        {!!n.actions?.length && (
          <div className="mt-2 flex gap-2">
            {n.actions.map((a, i) => (
              <button key={a.id} type="button" data-m-banner-act={a.id} onClick={() => open(a.href)}
                className={cn('min-h-11 flex-1 rounded-xl px-3 text-sm font-bold', i === 0 ? 'bg-brand-600 text-white hover:bg-brand-700' : 'border border-border bg-surface text-fg hover:bg-surface-2')}>{a.label[lang]}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ───────────── Demo order ───────────── */

export function DemoOrderButton({ compact }: { compact?: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const role = testStore.use().role;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setErr(null);
    const r = await placeDemoOrder(lang, canSeeMoney(role)).catch(() => ({ ok: false as const, reason: 'failed' as const }));
    setBusy(false);
    if (r.ok) toast({ tone: 'ok', text: tx(`وصل طلب تجريبي #${r.ref}`, `Demo order #${r.ref} arrived`), action: { label: tx('افتح', 'Open'), run: () => navigate(mhref(`orders/${r.ref}`)) } });
    else setErr(({
      noProduct: tx('لا يوجد منتج متاح في المخزون يُشحن، فلم يُنشأ طلب.', 'No in-stock product that ships, so no order was created.'),
      noShipping: tx('إعدادات الشحن لا تقدّم توصيلًا مع الدفع عند الاستلام لمدن العملاء، فلم يُنشأ طلب.', 'Your shipping settings offer no delivery with cash on delivery for these cities, so no order was created.'),
      codBlocked: tx('قواعد الدفع عند الاستلام في متجرك (الحد الأدنى/الأعلى) تمنع هذا الطلب، فلم يُنشأ.', 'Your cash-on-delivery limits block this order, so none was created.'),
      failed: tx('تعذّر إنشاء الطلب التجريبي. لم يتغير شيء؛ جرّب مرة ثانية.', 'The demo order could not be created. Nothing changed; try again.'),
    } as const)[r.reason]);
  };
  return (
    <div data-m-demo>
      <div className={cn('rounded-2xl border border-dashed border-border bg-surface p-4', compact && 'p-3')}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300" aria-hidden="true"><FlaskConical className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold text-fg">{tx('تجربة: طلب جديد', 'Try it: a new order')}<Simulated /></p>
            {!compact && <p className="mt-1 text-[13px] leading-relaxed text-muted">{tx('يضع طلبًا تجريبيًا بالدفع عند الاستلام عبر مسار متجرك الإلكتروني نفسه (عميل ومنتج من بياناتك وشحنك)، فيصل لقائمة الطلبات هنا وفي لوحة التحكم، ويصلك إشعار فيه «أكّد» و«افتح».', 'Places a cash-on-delivery demo order through your online store’s own checkout (a customer, product and shipping from your data). It lands in the orders here and in the dashboard, and you get a notice with “Confirm” and “Open”.')}</p>}
          </div>
        </div>
        <BigButton className="mt-3 w-full" onClick={run} disabled={busy} data-m-demo-run>
          <PackagePlus className="size-5" aria-hidden="true" />{busy ? tx('جارٍ إنشاء الطلب…', 'Creating the order…') : tx('أرسل طلبًا تجريبيًا', 'Send a demo order')}
        </BigButton>
        {err && <p role="alert" className="mt-2 flex items-start gap-1.5 text-[13px] font-medium text-red-600 dark:text-red-400"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{err}</p>}
      </div>
    </div>
  );
}

/* ───────────── Install card ───────────── */

const DISMISS_KEY = 'lak.m.installDismissed';
const readDismissed = () => { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } };

export function InstallCard() {
  const tx = useTx();
  const prompt = installStore.use();
  const [dismissed, setDismissed] = useState(readDismissed);
  const [standalone, setStandalone] = useState(() => isStandalone());
  useEffect(() => {
    const mq = matchMedia?.('(display-mode: standalone)');
    const on = () => setStandalone(isStandalone());
    mq?.addEventListener?.('change', on);
    return () => mq?.removeEventListener?.('change', on);
  }, []);
  const mode = installMode({ standalone, ios: isIOS(), prompt: !!prompt, dismissed });
  if (mode === 'hidden') return null;
  const close = () => { try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* still hidden for this visit */ } setDismissed(true); };
  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const r = await prompt.userChoice.catch(() => ({ outcome: 'dismissed' as const }));
    installStore.set(null);
    if (r.outcome === 'accepted') close();
  };
  return (
    <section className="px-4" aria-labelledby="h-install" data-m-install={mode}>
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500/12 text-brand-600 dark:text-brand-300" aria-hidden="true"><Download className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="h-install" className="text-[15px] font-bold text-fg">{tx('ثبّت «لك التاجر» على جوالك', 'Install “LAK Merchant” on your phone')}</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{tx('يفتح من الشاشة الرئيسية بملء الشاشة، وعلى آيفون لا تصل الإشعارات إلا بعد التثبيت.', 'Opens full-screen from your home screen; on iPhone, notifications only work once it is installed.')}</p>
          </div>
          <button type="button" onClick={close} className="-me-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={tx('إخفاء بطاقة التثبيت', 'Hide the install card')}><X className="size-5" aria-hidden="true" /></button>
        </div>
        {mode === 'prompt' && <BigButton className="mt-3 w-full" onClick={install} data-m-install-go><Download className="size-5" aria-hidden="true" />{tx('ثبّت التطبيق', 'Install the app')}</BigButton>}
        {mode === 'ios' && (
          <ol className="mt-3 space-y-2 text-[14px] text-fg">
            <li className="flex items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold">1</span>{tx('اضغط زر المشاركة', 'Tap the Share button')}<Share className="size-4 text-brand-600" aria-hidden="true" />{tx('في سفاري', 'in Safari')}</li>
            <li className="flex items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold">2</span>{tx('اختر «إضافة إلى الشاشة الرئيسية»', 'Choose “Add to Home Screen”')}<PlusSquare className="size-4 text-brand-600" aria-hidden="true" /></li>
            <li className="flex items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-bold">3</span>{tx('افتح التطبيق من أيقونته، ثم فعّل الإشعارات', 'Open it from its icon, then turn on notifications')}</li>
          </ol>
        )}
        {mode === 'manual' && <p className="mt-3 text-[13px] leading-relaxed text-muted">{tx('من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إن لم يظهر الخيار فمتصفحك لا يدعم التثبيت.', 'From the browser menu choose “Install app” or “Add to Home screen”. If it isn’t there, your browser does not support installing.')}</p>}
      </div>
    </section>
  );
}
