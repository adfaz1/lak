// Bulk actions on the phone (`#/m/orders`, «تحديد»): the dashboard's own rules and engine (dashboard/orders/model.ts
// opsEligibility + runOpsBulk), so an order the dashboard would skip is skipped here too, for the same reason.
// Four actions that suit a phone in the stockroom: confirm, issue labels, hand to the carrier, print packing slips.
// Review first (what runs, what is skipped and why, the cost), then run with progress, then retry the failed only.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ClipboardCheck, MinusCircle, Printer, Tag, Truck } from 'lucide-react';
import { navigate } from '../../../core/router';
import { formatInt } from '../../../core/format';
import { ordersStore } from '../../merchant/stores';
import { simBulkFails, type Order } from '../../merchant/domain';
import { holdOf, orderAppsStore } from '../../dashboard/apps/free/checkout-apps';
import { chunks, labelsCost, opsEligibility, runOpsBulk, type OpsIneligible } from '../../dashboard/orders/model';
import { applyEffects, useLabels } from '../../dashboard/orders/ui';
import { printHref } from '../../dashboard/orders/print-link';
import { Alert, Simulated, Switch } from '../../../ds/kit';
import { Money, Ref, cn, useTx } from '../../../ds/ui';
import { BigButton, Sheet } from '../kit';
import { ohrefM, useCod, useOrderAccess } from './ui';
import { codOpen, type CodState } from './model';

export type MBulk = 'confirm' | 'labels' | 'shipped' | 'slips';
export const M_BULK: MBulk[] = ['confirm', 'labels', 'shipped', 'slips'];
/**
 * Held: flagged as suspicious by an app, or cash on delivery not confirmed yet (the same state the order shows as
 * «بانتظار التأكيد»). Only printing may touch them; nothing is labelled or shipped before the customer confirms.
 */
export const mEligibility = (orders: Order[], a: MBulk, cod: (o: Order) => CodState | null) =>
  opsEligibility(orders, a, (o) => !!holdOf(orderAppsStore.get()[o.ref]) || codOpen(cod(o)));

function useBulkText() {
  const tx = useTx();
  return {
    name: (a: MBulk, n?: number) => ({
      confirm: tx('أكّد الطلبات', 'Confirm orders'), labels: tx('أصدر ملصقات الشحن', 'Issue shipping labels'),
      shipped: tx('سُلّمت للناقل', 'Handed to carrier'), slips: tx('اطبع قوائم التعبئة', 'Print packing slips'),
    } as Record<MBulk, string>)[a] + (n === undefined ? '' : ` (${formatInt(n)})`),
    note: (a: MBulk, n: number): ReactNode => ({
      confirm: tx('بلا تكلفة. لا تُصدر شحنة ولا تُرسل رسالة للعميل.', 'No cost. No shipment and no message to the customer.'),
      labels: <>{tx('من المستودع الذي يحجز الطلب، بالناقل العادي. التكلفة التقديرية ', 'From the warehouse holding the order, standard carrier. Estimated cost ')}<Money v={labelsCost(n)} className="inline-flex font-semibold text-fg" />{tx('. يخرج المخزون من الرف.', '. Stock leaves the shelf.')}</>,
      shipped: tx('للطرود اللي صدر ملصقها. يرى العميل «في الطريق» وتصله رسالة «شُحن» حسب إعدادات الإشعارات.', 'For parcels with a label. Customers see “in transit” and get the “Shipped” message per your notification settings.'),
      slips: tx('تُفتح صفحة طباعة فيها كل القوائم، ويُسجّل الطبع في كل طلب.', 'Opens a print page with all the slips; printing is logged on each order.'),
    } as Record<MBulk, ReactNode>)[a],
    icon: (a: MBulk) => ({ confirm: ClipboardCheck, labels: Tag, shipped: Truck, slips: Printer } as const)[a],
  };
}

/** Which action: each with how many of the selection it would run on. */
export function BulkPicker({ orders, onPick, onClose }: { orders: Order[]; onPick: (a: MBulk) => void; onClose: () => void }) {
  const tx = useTx();
  const T = useBulkText();
  const access = useOrderAccess();
  const cod = useCod();
  return (
    <Sheet title={tx(`إجراء على ${formatInt(orders.length)} طلب`, `Action on ${formatInt(orders.length)} orders`)} onClose={onClose}>
      <ul className="space-y-2" data-m-bulk-actions>
        {M_BULK.map((a) => {
          const n = mEligibility(orders, a, cod).eligible.length;
          const I = T.icon(a);
          const allowed = access.fulfil;
          return (
            <li key={a}>
              <button type="button" disabled={!allowed} onClick={() => onPick(a)} data-m-bulk-action={a}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-start active:bg-surface-2 disabled:opacity-50">
                <I className="size-5 shrink-0 text-brand-600 dark:text-brand-300" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-fg">{T.name(a)}</span>
                  <span className="block text-xs text-muted">{n === orders.length ? tx('ينطبق على الكل', 'Applies to all') : tx(`ينطبق على ${formatInt(n)} من ${formatInt(orders.length)}`, `Applies to ${formatInt(n)} of ${formatInt(orders.length)}`)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!access.fulfil && <p className="mt-3 text-sm text-muted">{tx('دورك لا يسمح بتجهيز الطلبات أو شحنها.', 'Your role may not fulfil or ship orders.')}</p>}
    </Sheet>
  );
}

type Phase = 'review' | 'running' | 'result';

/** Review → run → result for one action. `onDone` gets the refs that succeeded (the list clears them from the selection). */
export function BulkRun({ action, orders, onClose }: { action: MBulk; orders: Order[]; onClose: (ok: string[]) => void }) {
  const tx = useTx();
  const T = useBulkText();
  const L = useLabels();
  const { who } = useOrderAccess();
  const cod = useCod();
  // Frozen at review time: the numbers describe what the merchant reviewed. The run re-checks each order anyway.
  const [e] = useState(() => mEligibility(orders, action, cod));
  const [phase, setPhase] = useState<Phase>('review');
  const [simFail, setSimFail] = useState(false);
  const [queue, setQueue] = useState<string[][]>([]);
  const [step, setStep] = useState(0);
  const [total, setTotal] = useState(0);
  const [ok, setOk] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const attempt = useRef(1);
  const n = e.eligible.length;

  const start = (refs: string[]) => { setQueue(chunks(refs, 5)); setTotal(refs.length); setStep(0); setFailed([]); setPhase('running'); };
  useEffect(() => {
    if (phase !== 'running') return;
    if (step >= queue.length) { setPhase('result'); return; }
    const t = setTimeout(() => {
      // The simulated outage hits the first attempt only; a retry recovers (same as the dashboard).
      const r = runOpsBulk(ordersStore.get(), queue[step], action, simFail && attempt.current === 1 ? simBulkFails : () => false, who, Date.now());
      ordersStore.set(r.orders);
      r.effects.forEach((x) => applyEffects(x.effects, who, x.ref, 'BL'));
      setOk((x) => [...x, ...r.ok]);
      setFailed((x) => [...x, ...r.failed]);
      setStep(step + 1);
    }, 120);
    return () => clearTimeout(t);
  }, [phase, step, queue, action, simFail, who]);

  const done = Math.min(total, queue.slice(0, step).reduce((s, c) => s + c.length, 0));
  const close = () => onClose(ok);
  const run = () => {
    const refs = e.eligible.map((o) => o.ref);
    if (action === 'slips') { onClose(refs); navigate(printHref('slip', refs)); return; }
    start(refs);
  };

  const footer = phase === 'review' ? (
    <>
      <BigButton tone="secondary" className="flex-none px-4" onClick={() => onClose([])}>{tx('إلغاء', 'Cancel')}</BigButton>
      <BigButton disabled={!n} onClick={run} data-m-bulk-run>{action === 'slips' ? tx(`افتح ${formatInt(n)} للطباعة`, `Open ${formatInt(n)} to print`) : tx(`نفّذ على ${formatInt(n)}`, `Run on ${formatInt(n)}`)}</BigButton>
    </>
  ) : phase === 'running' ? <p className="py-2 text-xs text-muted">{tx('ثوانٍ قليلة؛ أبقِ الشاشة مفتوحة.', 'A few seconds; keep this open.')}</p> : (
    <>
      {failed.length > 0 && <BigButton onClick={() => { attempt.current += 1; start(failed); }} data-m-bulk-retry>{tx(`أعد الفاشل فقط (${failed.length})`, `Retry failed only (${failed.length})`)}</BigButton>}
      {action === 'labels' && ok.length > 0 && !failed.length && <BigButton tone="secondary" onClick={() => { const refs = ok; onClose(ok); navigate(printHref('label', refs)); }}><Printer className="size-5" aria-hidden="true" />{tx('اطبع الملصقات', 'Print labels')}</BigButton>}
      <BigButton tone={failed.length ? 'secondary' : 'primary'} className={cn(failed.length && 'flex-none px-4')} onClick={close} data-m-bulk-done>{failed.length ? tx('إغلاق', 'Close') : tx('تم', 'Done')}</BigButton>
    </>
  );

  return (
    <Sheet title={phase === 'review' ? T.name(action) : phase === 'running' ? tx('جارٍ التنفيذ…', 'Running…') : tx('النتيجة', 'Result')} onClose={phase === 'running' ? () => undefined : close} footer={footer}>
      <div data-m-bulk-phase={phase}>
      {phase === 'review' ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">{tx(`النطاق: ${formatInt(orders.length)} طلب حددتها.`, `Scope: the ${formatInt(orders.length)} orders you selected.`)}</p>
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3" data-m-bulk-eligible={n}>
            <p className="flex items-center gap-2 text-sm font-semibold text-fg"><CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{tx(`ينفَّذ على ${formatInt(n)}`, `Runs on ${formatInt(n)}`)}</p>
            {n > 0 && <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted">{e.eligible.slice(0, 6).map((o) => <Ref key={o.ref}>#{o.ref}</Ref>)}{n > 6 && <span>+{formatInt(n - 6)}</span>}</p>}
          </div>
          {e.ineligible > 0 && (
            <div className="rounded-2xl border border-border bg-surface-2/60 p-3" data-m-bulk-skipped={e.ineligible}>
              <p className="flex items-center gap-2 text-sm font-semibold text-fg"><MinusCircle className="size-4 text-muted" aria-hidden="true" />{tx(`يُستبعد ${formatInt(e.ineligible)}`, `${formatInt(e.ineligible)} skipped`)}</p>
              <ul className="mt-2 space-y-2">
                {(Object.keys(e.reasons) as OpsIneligible[]).map((r) => (
                  <li key={r} className="text-xs" data-m-bulk-reason={r}>
                    <span className="flex justify-between gap-2"><span className="text-fg">{L.skip(r)}</span><b className="tabular-nums">{formatInt(e.reasons[r] ?? 0)}</b></span>
                    <span className="flex flex-wrap gap-x-2 text-muted">{e.samples[r]?.map((ref) => <a key={ref} href={ohrefM(ref)} onClick={() => onClose([])}><Ref>#{ref}</Ref></a>)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted"><span>{T.note(action, n)}</span><Simulated /></p>
          {action !== 'slips' && (
            <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-fg">
              <span>{tx('حاكِ فشلًا لبعض الطلبات في المحاولة الأولى', 'Simulate a failure for some orders on the first attempt')}</span>
              <Switch checked={simFail} onChange={setSimFail} label={tx('محاكاة فشل جزئي', 'Simulate partial failure')} />
            </label>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={tx('التقدم', 'Progress')}>
            <div className="h-full rounded-full bg-brand-600 transition-[width] duration-150" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
          </div>
          <dl className="grid grid-cols-3 gap-2" aria-live="polite">
            {[[tx('نجح', 'Done'), ok.length, 'ok'], [tx('فشل', 'Failed'), failed.length, 'failed'], [tx('مستبعد', 'Skipped'), e.ineligible, 'skipped']].map(([k, v, id]) => (
              <div key={id as string} className="rounded-xl bg-surface-2 p-3" data-m-bulk-count={id}><dt className="text-xs text-muted">{k}</dt><dd className="mt-0.5 text-lg font-bold tabular-nums text-fg"><bdi dir="ltr">{formatInt(v as number)}</bdi></dd></div>
            ))}
          </dl>
          {phase === 'result' && (failed.length ? (
            <Alert tone="warn" title={tx(`نجاح جزئي: ${ok.length} نجح، ${failed.length} فشل`, `Partial: ${ok.length} done, ${failed.length} failed`)}>
              {tx('إعادة المحاولة تشمل الفاشل فقط؛ ما نجح لا يتكرر.', 'Retrying covers the failed only; nothing that succeeded is repeated.')}
              <span className="mt-1 flex flex-wrap gap-x-3">{failed.slice(0, 8).map((r) => <a key={r} href={ohrefM(r)} onClick={close} className="font-semibold"><Ref>#{r}</Ref></a>)}{failed.length > 8 && <span>+{failed.length - 8}</span>}</span>
            </Alert>
          ) : (
            <Alert tone="ok" title={tx(`اكتمل: ${formatInt(ok.length)}`, `Completed: ${formatInt(ok.length)}`)}>{tx('سُجّل في كل طلب باسمك.', 'Logged on each order under your name.')}</Alert>
          ))}
        </div>
      )}
      </div>
    </Sheet>
  );
}
