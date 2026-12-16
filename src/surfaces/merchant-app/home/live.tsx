// «يوم الحملة» (`#/m/live`): today's running totals, the latest orders and today's best sellers, recomputed the moment
// an order lands (in this tab or any other: the order book is shared). No visitor figures: the preview has no traffic
// data, so none are shown.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLang } from '../../../core/lang';
import { cn, Money, ProductImage, useTx } from '../../../ds/ui';
import { ordersStore } from '../../merchant/stores';
import { total } from '../../merchant/domain';
import { skuPhoto } from '../../dashboard/model/media';
import { Page, Section, TopBar } from '../kit';
import { mhref } from '../nav';
import { useRole } from '../../dashboard/marketing/access';
import { canSeeMoney, liveFigures } from './model';
import { DemoOrderButton } from './parts';

export default function Live() {
  const tx = useTx();
  const { lang } = useLang();
  const orders = ordersStore.use();
  const role = useRole();
  const money = canSeeMoney(role);
  const f = useMemo(() => liveFigures(orders), [orders]);
  // Orders that arrived while this screen is open are highlighted briefly.
  const seen = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    const refs = new Set(orders.map((o) => o.ref));
    if (seen.current) {
      const added = [...refs].filter((r) => !seen.current!.has(r));
      if (added.length) { setFresh(new Set(added)); const t = setTimeout(() => setFresh(new Set()), 4000); seen.current = refs; return () => clearTimeout(t); }
    }
    seen.current = refs;
  }, [orders]);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setClock(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const time = new Date(clock).toLocaleTimeString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const fig = (label: string, value: ReactNode, key: string, big = false) => (
    <div className={cn('min-w-0 rounded-2xl border border-border bg-surface p-4', big && 'col-span-2')} data-m-live={key}>
      <p className="truncate text-xs text-muted">{label}</p>
      <p className={cn('mt-1 truncate font-bold tabular-nums text-fg transition-colors', big ? 'text-4xl tracking-tight' : 'text-2xl', fresh.size && 'text-brand-600 dark:text-brand-300')}>{value}</p>
    </div>
  );
  return (
    <>
      <TopBar title={tx('يوم الحملة', 'Campaign day')} back={{ href: mhref(), label: tx('رجوع', 'Back') }}
        sub={<span className="inline-flex items-center gap-1.5"><span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:hidden" /><span className="relative inline-flex size-2 rounded-full bg-red-500" /></span>{tx(`مباشر · ${time}`, `Live · ${time}`)}</span>} />
      <Page>
        <Section>
          <div className="grid grid-cols-2 gap-2">
            {money && fig(tx('مبيعات اليوم المدفوعة', 'Paid sales today'), <Money v={f.sales} />, 'sales', true)}
            {fig(tx('طلبات اليوم', 'Orders today'), f.orders, 'orders')}
            {money ? fig(tx('متوسط الطلب', 'Average order'), f.aov === null ? '—' : <Money v={f.aov} />, 'aov') : fig(tx('مدفوعة أو مضمونة', 'Paid or COD'), f.paidOrders, 'paid')}
            {fig(tx('دفع عند الاستلام', 'Cash on delivery'), f.cod, 'cod')}
            {fig(tx('تنتظر تأكيدك', 'Awaiting your confirmation'), f.toConfirm, 'confirm')}
          </div>
          {money && f.codDue > 0 && <p className="mt-2 text-xs text-muted" data-m-live="cod-due">{tx('عند الاستلام بانتظار التحصيل (خارج المبيعات المدفوعة): ', 'Cash on delivery not collected yet (not in paid sales): ')}<Money v={f.codDue} className="font-semibold text-fg" /></p>}
          <p className="mt-2 text-[11px] leading-relaxed text-subtle">{tx('تتحدّث فور وصول أي طلب، من هذا الجهاز أو غيره. لا نعرض أرقام زوار: لا توجد بيانات زيارات في المعاينة.', 'Updates the moment an order lands, from this device or another. No visitor numbers: the preview has no visit data.')}</p>
        </Section>

        <Section title={tx('آخر الطلبات', 'Latest orders')} action={<a href={mhref('orders', { view: 'all' })} data-m-live-all className="inline-flex min-h-11 items-center text-[13px] font-semibold text-brand-700 no-underline dark:text-brand-300">{tx('كل الطلبات', 'All orders')}</a>}>
          {f.recent.length === 0 ? <p className="rounded-2xl border border-border bg-surface px-4 py-6 text-center text-sm text-muted">{tx('لا طلبات اليوم بعد.', 'No orders today yet.')}</p> : (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface" aria-live="polite">
              {f.recent.map((o) => (
                <li key={o.ref} data-m-live-order={o.ref} className={cn('transition-colors duration-700', fresh.has(o.ref) && 'bg-brand-500/10')}>
                  <a href={mhref(`orders/${o.ref}`)} className="flex min-h-14 items-center gap-3 px-4 py-2.5 no-underline active:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-fg"><bdi dir="ltr">#{o.ref}</bdi> · {o.customer[lang]}</span>
                      <span className="block truncate text-xs text-muted">{[o.city[lang], o.payment?.method === 'cod' ? tx('عند الاستلام', 'COD') : o.pay === 'failed' ? tx('الدفع لم يكتمل', 'Payment not completed') : tx('مدفوع', 'Paid'), !o.confirmed && !o.cancelled && o.pay !== 'failed' ? tx('ينتظر التأكيد', 'needs confirming') : ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    {money && <Money v={total(o)} className="text-sm font-bold text-fg" />}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={tx('الأكثر مبيعًا اليوم', 'Top sellers today')}>
          {f.top.length === 0 ? <p className="rounded-2xl border border-border bg-surface px-4 py-6 text-center text-sm text-muted">{tx('لا مبيعات اليوم بعد.', 'No sales today yet.')}</p> : (
            <ol className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {f.top.map((t, i) => (
                <li key={t.sku} className="flex min-h-14 items-center gap-3 px-4 py-2" data-m-top={t.sku}>
                  <span className="w-4 shrink-0 text-center text-sm font-bold text-muted tabular-nums">{i + 1}</span>
                  <ProductImage src={skuPhoto(t.sku)} alt="" size={36} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-fg">{t.name[lang]}</span><span className="block text-xs text-muted"><bdi dir="ltr">{t.sku}</bdi></span></span>
                  <span className="shrink-0 text-end"><span className="block text-sm font-bold tabular-nums text-fg">{tx(`${t.qty} قطعة`, t.qty === 1 ? '1 unit' : `${t.qty} units`)}</span>{money && <Money v={t.revenue} className="text-xs text-muted" />}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section><DemoOrderButton compact /></Section>
      </Page>
    </>
  );
}
