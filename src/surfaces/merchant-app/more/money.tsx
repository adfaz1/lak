// Money (`#/m/money`, payout statement in a sheet `?payout=<id>`): what is available now and when it lands, settlement
// issues, payouts with their reconciling statement, and collections by payment method — all from the same ledger and
// models as `#/dashboard/finance`. A breakdown the data does not carry (Mada apart from cards, carriers' COD
// remittances) is shown as «بانتظار الربط» with the reason, never estimated.
import { AlertTriangle, ArrowLeft, Landmark } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { navigate, replace, type Route } from '../../../core/router';
import { formatInt } from '../../../core/format';
import { financeStore, ordersStore } from '../../merchant/stores';
import { canSee } from '../../merchant/perms';
import type { Payout, TxType } from '../../merchant/finance';
import { moneyStates, nextPayout, payoutView, statement, type PayoutView } from '../../dashboard/finance/model';
import { useSettlementIssues } from '../../dashboard/finance/stores';
import { issueHref } from '../../dashboard/finance/issues';
import { useRole } from '../../dashboard/marketing/access';
import { Badge, Money, Ref, cn, useTx, type Tone } from '../../../ds/ui';
import { List, Page, Row, Section, Sheet, TopBar } from '../kit';
import { mhref } from '../nav';
import { methodBreakdown, type PayMethod } from './model';
import { BarList, NoAccessScreen, Tile, backToMore } from './ui';

/** The statement sheet was opened by a tap in this session (so Back closes it), not by a deep link. */
let openedHere = false;
const P_TONE: Record<PayoutView, Tone> = { paid: 'green', in_transit: 'sky', scheduled: 'gray', returned: 'red' };

export default function Money_({ route }: { route: Route }) {
  const tx = useTx();
  const role = useRole();
  if (!canSee(role, 'finance')) return <NoAccessScreen title={tx('المال والتحويلات', 'Money & payouts')} />;
  return <MoneyScreen route={route} />;
}

function useDate() {
  const { lang } = useLang();
  return (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function MoneyScreen({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const date = useDate();
  const fin = financeStore.use();
  const orders = ordersStore.use();
  const issues = useSettlementIssues();
  const c = moneyStates(fin);
  const next = nextPayout(fin.payouts);
  const pName = (s: PayoutView) => ({ paid: tx('وصل البنك', 'Paid'), in_transit: tx('في الطريق للبنك', 'In transit'), scheduled: tx('مجدول · تقديري', 'Scheduled · estimate'), returned: tx('أعاده البنك', 'Returned by bank') })[s];
  const amountOf = (p: Payout) => p.amount ?? statement(p, fin.txs).net;
  const open = route.query.get('payout');
  const openP = open ? fin.payouts.find((p) => p.id === open) : undefined;
  const mb = methodBreakdown(orders);
  const M: Record<PayMethod, string> = { card: tx('بطاقات (مدى وفيزا وماستركارد)', 'Cards (Mada, Visa, Mastercard)'), applepay: 'Apple Pay', bnpl: tx('الدفع الآجل (تقسيط)', 'Buy now, pay later'), cod: tx('الدفع عند الاستلام (حصّله المندوب)', 'Cash on delivery (collected by courier)'), bank: tx('تحويل بنكي', 'Bank transfer') };
  const methodRows = mb.rows.filter((r) => r.orders > 0);

  return (
    <>
      <TopBar title={tx('المال والتحويلات', 'Money & payouts')} sub={tx('ريال سعودي · توقيت الرياض · بيانات تجريبية', 'Saudi riyal · Riyadh time · demo data')} back={backToMore(tx)} />
      <Page>
        {issues.length > 0 && (
          <Section title={<span className="flex items-center gap-1.5"><AlertTriangle className="size-4 text-amber-600" aria-hidden="true" />{tx(`مشكلات التسوية (${issues.length})`, `Settlement issues (${issues.length})`)}</span>}>
            <List>
              {issues.map((i) => <Row key={i.id} href={issueHref(i)} title={i.title[lang]} sub={i.detail[lang]} data-m-issue={i.id}
                lead={<span className={cn('block size-2.5 rounded-full', i.severity === 'bad' ? 'bg-red-500' : 'bg-amber-500')} aria-hidden="true" />}
                trail={<span className="flex items-center gap-1"><Money v={i.amount} className="text-sm font-semibold text-fg" /><ArrowLeft className="size-4 text-muted ltr:rotate-180" aria-hidden="true" /></span>} />)}
            </List>
            <p className="mt-1.5 text-xs text-muted">{tx('تُحل من صفحة المالية في لوحة التحكم (كشف المطابقة والمستندات).', 'Resolved from Finance in the dashboard (statement and evidence).')}</p>
          </Section>
        )}

        <section aria-labelledby="m-avail" className="mx-4 rounded-2xl border border-brand-300 bg-surface p-4 dark:border-brand-500/40" data-m-available={c.available}>
          <h2 id="m-avail" className="text-[13px] font-medium text-muted">{tx('المتاح للتحويل', 'Available for payout')}</h2>
          <p className="mt-1 text-3xl font-bold tracking-tight text-fg"><Money v={c.available} /></p>
          <p className="mt-1 text-xs text-muted">{tx('مُسوّى بعد الرسوم والاستردادات ولم يُحوَّل بعد. ليس ربحًا.', 'Settled, after fees and refunds, not paid out yet. Not profit.')}{c.returned > 0 && <> {tx('منه مرتجع من البنك ', 'Incl. returned by the bank ')}<Money v={c.returned} /></>}</p>
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5" data-m-next={next?.id ?? ''}>
            <Landmark className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            {next ? (
              <div className="min-w-0 text-sm">
                <p className="font-semibold text-fg">{tx('التحويل القادم ', 'Next payout ')}{date(next.date)} · <Money v={next.amount ?? c.available} /></p>
                <p className="text-xs text-muted">{tx(`مبيعات ${date(next.from)} – ${date(next.to)} · تقديري حتى الإقفال`, `Sales ${date(next.from)} – ${date(next.to)} · estimate until cut-off`)} · <bdi dir="ltr">{next.account}</bdi></p>
              </div>
            ) : <p className="text-sm text-muted">{tx('لا تحويل مجدول', 'No payout scheduled')}</p>}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2 px-4">
          <Tile label={tx('معلّق لدى المزود', 'Pending at provider')} value={<Money v={c.pending} />} sub={c.held > 0 ? <>{tx('منه محجوز ', 'incl. held ')}<Money v={c.held} /></> : tx('دُفع ولم يُسوَّ بعد', 'Paid, not settled yet')} />
          <Tile label={tx('في الطريق للبنك', 'In transit')} value={<Money v={c.inTransit} />} sub={tx('أُرسل ولم يصل', 'Sent, not arrived')} />
          <Tile label={tx('وصل حسابك', 'Paid out')} value={<Money v={c.paidOut} />} sub={tx('تحويلات وصلت البنك', 'Reached your bank')} />
          <Tile label={tx('رسوم الدفع', 'Payment fees')} value={<Money v={c.fees} />} sub={<>{tx('مستردات ', 'Refunds ')}<Money v={c.refunds} /></>} />
        </div>

        <Section title={tx('التحويلات البنكية', 'Payouts')}>
          <List>
            {fin.payouts.map((p) => {
              const st = statement(p, fin.txs);
              return (
                <Row key={p.id} onClick={() => { openedHere = true; navigate(mhref('money', { payout: p.id })); }} data-m-payout={p.id}
                  title={<span className="flex items-center gap-2"><Ref>{p.id}</Ref><Badge tone={P_TONE[payoutView(p)]}>{pName(payoutView(p))}</Badge>{st.matches === false && <Badge tone="red">{tx('غير مطابق', 'Mismatch')}</Badge>}</span>}
                  sub={tx(`${date(p.date)} · مبيعات ${date(p.from)} – ${date(p.to)}`, `${date(p.date)} · sales ${date(p.from)} – ${date(p.to)}`)}
                  trail={<Money v={amountOf(p)} className="text-sm font-bold text-fg" />} />
              );
            })}
          </List>
        </Section>

        <Section title={tx('التحصيل حسب طريقة الدفع', 'Collections by payment method')}>
          <div className="rounded-2xl border border-border bg-surface p-4" data-m-methods>
            {methodRows.length ? (
              <BarList label={tx('التحصيل حسب طريقة الدفع', 'Collections by payment method')}
                rows={methodRows.map((r) => ({ key: r.method, label: M[r.method], value: r.amount, display: <Money v={r.amount} />, sub: tx(`${formatInt(r.orders)} طلب`, `${formatInt(r.orders)} order(s)`) }))} />
            ) : <p className="text-sm text-muted">{tx('لا طلبات مسجّلة بطريقة دفع بعد. تُسجّل الطريقة لطلبات المتجر الإلكتروني الجديدة.', 'No orders with a recorded payment method yet. The method is recorded for new online-store orders.')}</p>}
            <dl className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
              {mb.unknown.orders > 0 && <div className="flex items-start justify-between gap-3"><dt className="text-muted">{tx(`طريقة غير مسجّلة (${formatInt(mb.unknown.orders)} طلب سابق)`, `Method not recorded (${formatInt(mb.unknown.orders)} earlier orders)`)}</dt><dd><Money v={mb.unknown.amount} className="font-semibold text-fg" /></dd></div>}
              {mb.cod.dueOrders > 0 && <div className="flex items-start justify-between gap-3"><dt className="text-muted">{tx(`عند الاستلام لم يُحصّل بعد (${formatInt(mb.cod.dueOrders)})`, `COD not collected yet (${formatInt(mb.cod.dueOrders)})`)}</dt><dd><Money v={mb.cod.due} className="font-semibold text-fg" /></dd></div>}
            </dl>
            <ul className="mt-3 space-y-2" data-m-pending-links>
              <li className="rounded-xl bg-surface-2 px-3 py-2.5 text-xs"><p className="flex items-center gap-2 font-semibold text-fg">{tx('مدى منفصلة عن البطاقات', 'Mada apart from cards')}<Badge tone="amber">{tx('بانتظار الربط', 'Awaiting connection')}</Badge></p><p className="mt-0.5 text-muted">{tx('سجل الطلب يحفظ «بطاقة» فقط؛ نوع البطاقة يأتي من مزوّد الدفع بعد الربط الفعلي.', 'Orders record only “card”; the card network comes from the payment provider once it is connected.')}</p></li>
              <li className="rounded-xl bg-surface-2 px-3 py-2.5 text-xs"><p className="flex items-center gap-2 font-semibold text-fg">{tx('تحويلات شركات الشحن لمبالغ الاستلام', 'Carriers’ COD remittances')}<Badge tone="amber">{tx('بانتظار الربط', 'Awaiting connection')}</Badge></p><p className="mt-0.5 text-muted">{tx('ما حصّله المندوب يظهر أعلاه من الطلبات، أما متى حوّلته شركة الشحن لحسابك فيحتاج ربط كشوفها — غير متاح في المعاينة.', 'What couriers collected shows above from orders; when the carrier paid it to you needs their statements connected — not available in this preview.')}</p></li>
            </ul>
            <p className="mt-3 text-xs text-muted">{tx('من سجل الطلبات، قبل الرسوم والاستردادات؛ لذلك لا يساوي أرقام التحويلات أعلاه.', 'From the order book, before fees and refunds — so it does not equal the payout figures above.')}</p>
          </div>
        </Section>

        <div className="px-4"><a href="#/dashboard/finance" className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-border bg-surface text-[15px] font-bold text-fg no-underline">{tx('المالية الكاملة في لوحة التحكم', 'Full finance in the dashboard')}</a></div>
      </Page>
      {openP && <StatementSheet p={openP} onClose={() => { if (openedHere) { openedHere = false; history.back(); } else replace(mhref('money')); }} />}
    </>
  );
}

function StatementSheet({ p, onClose }: { p: Payout; onClose: () => void }) {
  const tx = useTx();
  const date = useDate();
  const fin = financeStore.use();
  const s = statement(p, fin.txs);
  const label: Record<TxType, string> = { sale: tx('المحصّل من المبيعات', 'Collected from sales'), fee: tx('رسوم الدفع', 'Payment fees'), refund: tx('الاستردادات', 'Refunds'), adjustment: tx('تسويات أخرى', 'Other adjustments') };
  return (
    <Sheet title={tx(`كشف التحويل ${p.id}`, `Payout statement ${p.id}`)} onClose={onClose}>
      <p className="mb-3 text-sm text-muted">{tx(`مبيعات ${date(p.from)} – ${date(p.to)} · التحويل ${date(p.date)}`, `Sales ${date(p.from)} – ${date(p.to)} · payout ${date(p.date)}`)} · <bdi dir="ltr">{p.account}</bdi></p>
      <dl className="divide-y divide-border rounded-2xl border border-border" data-m-statement>
        {s.lines.filter((l) => l.count > 0).map((l) => (
          <div key={l.type} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><dt className="text-fg">{label[l.type]} <span className="text-xs text-muted">({formatInt(l.count)})</span></dt><dd className="flex items-baseline gap-0.5 font-semibold text-fg"><bdi dir="ltr">{l.sign}</bdi><Money v={l.amount} /></dd></div>
        ))}
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><dt className="font-bold text-fg">{tx('الصافي', 'Net')}</dt><dd><Money v={s.net} className="font-bold text-fg" /></dd></div>
        {s.transferred !== null && <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><dt className="text-fg">{tx('المحوّل فعليًا', 'Actually sent')}</dt><dd><Money v={s.transferred} className="font-semibold text-fg" /></dd></div>}
      </dl>
      {s.matches === false && <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-400">{tx('المحوّل يختلف عن الصافي — افتح الكشف في لوحة التحكم لفتح حالة مطابقة.', 'The amount sent differs from the net — open the statement in the dashboard to open a case.')}</p>}
      {s.transferred === null && <p className="mt-3 text-xs text-muted">{tx('تحويل مجدول: الرقم تقديري حتى الإقفال.', 'Scheduled payout: the figure is an estimate until cut-off.')}</p>}
      <a href={`#/dashboard/finance/payouts/${p.id}`} className="mt-4 flex min-h-12 items-center justify-center rounded-2xl border border-border text-[15px] font-bold text-fg no-underline">{tx('الكشف الكامل بالحركات', 'Full statement with transactions')}</a>
    </Sheet>
  );
}
