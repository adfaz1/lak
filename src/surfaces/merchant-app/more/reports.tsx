// Reports (`#/m/reports?p=today|7|30`): the dashboard analytics overview on a phone — net sales, orders and average
// order for the period against the equal period before, a day-by-day bar chart (also as a table for screen readers),
// top products and the channel split. Same functions as `#/dashboard/analytics?period=…`, so the numbers match.
import { useMemo } from 'react';
import { BarChart3, ExternalLink } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { replace, type Route } from '../../../core/router';
import { formatInt } from '../../../core/format';
import { ordersStore } from '../../merchant/stores';
import { canSee } from '../../merchant/perms';
import type { Channel } from '../../merchant/domain';
import { history, type Figure } from '../../dashboard/analytics/model';
import { periodQuery } from '../../dashboard/analytics/range';
import { useDay } from '../../dashboard/analytics/period';
import { useRole } from '../../dashboard/marketing/access';
import { Delta, EmptyState, Money, cn, useTx } from '../../../ds/ui';
import { Page, Section, TopBar } from '../kit';
import { mhref } from '../nav';
import { APP_PERIODS, appReport, readAppPeriod, type AppPeriod } from './model';
import { BarList, NoAccessScreen, backToMore } from './ui';

export default function Reports({ route }: { route: Route }) {
  const tx = useTx();
  const role = useRole();
  if (!canSee(role, 'analytics')) return <NoAccessScreen title={tx('التقارير', 'Reports')} />;
  return <ReportsScreen route={route} />;
}

function ReportsScreen({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const day = useDay();
  const orders = ordersStore.use();
  const full = useMemo(() => history(), []);
  const p = readAppPeriod(route.query.get('p'));
  const r = useMemo(() => appReport(full, orders, p), [full, orders, p]);
  const label: Record<AppPeriod, string> = { today: tx('اليوم', 'Today'), '7': tx('7 أيام', '7 days'), '30': tx('30 يومًا', '30 days') };
  const chan: Record<Channel, string> = { online: tx('المتجر الإلكتروني', 'Online store'), market: tx('سوق لك', 'LAK marketplace'), app: tx('تطبيق المتجر', 'Store app') };
  const fig = (f: Figure, name: string, key: string) => (
    <div className="min-w-0 rounded-2xl border border-border bg-surface p-3.5" data-m-fig={key} data-value={f.value ?? ''}>
      <p className="truncate text-xs font-medium text-muted">{name}</p>
      <p className="mt-1 text-lg font-bold tabular-nums text-fg">{f.value === null ? <span className="text-sm text-muted">{tx('لا بيانات', 'No data')}</span> : f.unit === 'money' ? <Money v={f.value} /> : formatInt(f.value)}</p>
      <div className="mt-1 flex flex-wrap items-center gap-1 text-[11px] text-muted">
        {r.compare && r.comparable ? (f.delta !== null ? <><Delta v={f.delta} /><span className="truncate">{tx('مقابل ', 'vs ')}{f.prev === null ? '—' : f.unit === 'money' ? <Money v={f.prev} /> : formatInt(f.prev)}</span></> : <span>{tx('لا مقارنة عادلة', 'No fair comparison')}</span>) : <span>{r.live ? tx('حتى الآن', 'so far') : tx('بلا مقارنة', 'no comparison')}</span>}
      </div>
    </div>
  );
  const maxNet = Math.max(1, ...r.days.map((d) => d.net));
  const dashHref = `#/dashboard/analytics${(() => { const q = new URLSearchParams(Object.entries(periodQuery(p === 'today' ? 'today' : p, r.range, 'prev')).filter((e): e is [string, string] => !!e[1])).toString(); return q ? `?${q}` : ''; })()}`;

  return (
    <>
      <TopBar title={tx('التقارير', 'Reports')} back={backToMore(tx)} sub={r.live ? tx('اليوم حتى الآن · بتوقيت الرياض', 'Today so far · Riyadh time') : tx(`${day(r.range.from)} – ${day(r.range.to)} · أيام مكتملة`, `${day(r.range.from)} – ${day(r.range.to)} · complete days`)} />
      <Page>
        <nav aria-label={tx('الفترة', 'Period')} className="px-4">
          <ul className="grid grid-cols-3 gap-1 rounded-2xl bg-surface-2 p-1">
            {APP_PERIODS.map((k) => (
              <li key={k}><a href={mhref('reports', { p: k === '30' ? undefined : k })} onClick={(e) => { e.preventDefault(); replace(mhref('reports', { p: k === '30' ? undefined : k })); }} aria-current={k === p ? 'page' : undefined} data-m-period={k}
                className={cn('flex min-h-11 items-center justify-center rounded-xl text-[13px] font-semibold no-underline', k === p ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>{label[k]}</a></li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-muted">{r.compare ? tx(`مقارنة مع ${day(r.compare.from)} – ${day(r.compare.to)}`, `Compared with ${day(r.compare.from)} – ${day(r.compare.to)}`) : tx('اليوم لم يكتمل فلا يُقارن بيوم كامل.', 'Today is not complete, so it is not compared with a whole day.')}</p>
        </nav>

        <div className="grid grid-cols-2 gap-2 px-4" data-m-figures>
          {fig(r.net, tx('صافي المبيعات', 'Net sales'), 'net')}
          {fig(r.orders, tx('الطلبات', 'Orders'), 'orders')}
          <div className="col-span-2">{fig(r.aov, tx('متوسط الطلب', 'Average order'), 'aov')}</div>
        </div>
        <p className="-mt-2 px-4 text-xs text-muted">{tx('صافي المبيعات بعد الخصومات والاستردادات، شامل الضريبة، قبل الرسوم والتكلفة. ليس ربحًا.', 'Net sales after discounts and refunds, VAT included, before fees and costs. Not profit.')}</p>

        {r.days.length > 1 && (
          <Section title={tx('صافي المبيعات يوميًا', 'Net sales per day')}>
            <figure className="rounded-2xl border border-border bg-surface p-3">
              <div className="flex h-36 items-end gap-[2px]" role="img" aria-label={tx(`رسم أعمدة لـ ${r.days.length} يوم؛ الأرقام في الجدول التالي`, `Bar chart of ${r.days.length} days; figures in the table that follows`)}>
                {r.days.map((d) => <span key={d.date} className="min-w-0 flex-1 rounded-t-sm bg-brand-500" style={{ height: `${Math.max(d.net > 0 ? 3 : 0, Math.round((d.net / maxNet) * 100))}%` }} title={`${day(d.date)}`} />)}
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-muted"><span>{day(r.days[0].date)}</span><span>{day(r.days.at(-1)!.date)}</span></div>
              <details className="mt-2">
                <summary className="min-h-11 cursor-pointer py-2 text-xs font-semibold text-brand-700 dark:text-brand-300">{tx('اعرض كجدول', 'Show as a table')}</summary>
                <table className="w-full text-xs">
                  <caption className="sr-only">{tx('صافي المبيعات والطلبات لكل يوم', 'Net sales and orders per day')}</caption>
                  <thead><tr className="text-muted"><th scope="col" className="py-1 text-start font-semibold">{tx('اليوم', 'Day')}</th><th scope="col" className="py-1 text-end font-semibold">{tx('الطلبات', 'Orders')}</th><th scope="col" className="py-1 text-end font-semibold">{tx('الصافي', 'Net')}</th></tr></thead>
                  <tbody>{[...r.days].reverse().map((d) => <tr key={d.date} className="border-t border-border"><td className="py-1.5 text-fg">{day(d.date)}</td><td className="py-1.5 text-end tabular-nums text-fg">{formatInt(d.orders)}</td><td className="py-1.5 text-end"><Money v={d.net} className="text-fg" /></td></tr>)}</tbody>
                </table>
              </details>
            </figure>
          </Section>
        )}

        <Section title={tx('الأكثر مبيعًا', 'Top products')}>
          <div className="rounded-2xl border border-border bg-surface p-4" data-m-top>
            {r.top.length ? <BarList label={tx('الأكثر مبيعًا', 'Top products')} rows={r.top.map((t) => ({ key: t.sku, label: t.name[lang], value: t.revenue, display: <Money v={t.revenue} />, sub: tx(`${formatInt(t.units)} قطعة`, `${formatInt(t.units)} unit(s)`) }))} />
              : <EmptyState icon={<BarChart3 className="size-6" aria-hidden="true" />} title={tx('لا مبيعات في هذه الفترة بعد', 'No sales in this period yet')} />}
          </div>
        </Section>

        <Section title={tx('المبيعات حسب القناة', 'Sales by channel')}>
          <div className="rounded-2xl border border-border bg-surface p-4" data-m-channels>
            {r.bookOrders ? <BarList label={tx('المبيعات حسب القناة', 'Sales by channel')} max={100} rows={r.channels.map((c) => ({ key: c.channel, label: chan[c.channel], value: c.share, display: <bdi dir="ltr">{c.share}%</bdi>, sub: <>{tx(`${formatInt(c.orders)} طلب · `, `${formatInt(c.orders)} order(s) · `)}<Money v={c.revenue} /></> }))} />
              : <p className="text-sm text-muted">{tx('لا طلبات في هذه الفترة بعد.', 'No orders in this period yet.')}</p>}
            <p className="mt-3 text-xs text-muted" data-m-channels-coverage>{r.bookOrders < r.statOrders
              ? tx(`تغطي هذه النسب ${formatInt(r.bookOrders)} من ${formatInt(r.statOrders)} طلب في الفترة: الطلبات المحفوظة بتفاصيلها في سجل الطلبات (شامل الشحن والضريبة). الباقي (${formatInt(r.statOrders - r.bookOrders)}) محسوب في الإحصاء اليومي أعلاه بدون قناة مسجّلة، فما دخل في القسمة.`,
                `These shares cover ${formatInt(r.bookOrders)} of ${formatInt(r.statOrders)} orders in the period: the ones kept in full in the order book (incl. shipping and VAT). The other ${formatInt(r.statOrders - r.bookOrders)} are counted in the daily statistics above without a recorded channel, so they are not split.`)
              : tx(`تغطي كل طلبات الفترة (${formatInt(r.bookOrders)} طلب) من سجل الطلبات، شامل الشحن والضريبة.`, `Covers all ${formatInt(r.bookOrders)} orders in the period from the order book, incl. shipping and VAT.`)}</p>
          </div>
        </Section>

        <div className="px-4"><a href={dashHref} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border bg-surface text-[15px] font-bold text-fg no-underline" data-m-dash-reports>{tx('كل التقارير في لوحة التحكم', 'All reports in the dashboard')}<ExternalLink className="size-4 text-muted" aria-hidden="true" /></a></div>
        <p className="px-4 text-xs text-muted">{tx('الأرقام بيانات تجريبية للمعاينة.', 'Figures are demo data for this preview.')}</p>
      </Page>
    </>
  );
}
