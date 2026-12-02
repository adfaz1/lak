// Cash-on-delivery confirmation settings (`#/dashboard/apps/free/codconfirm`): hours to confirm, automatic cancel, and
// an optional minimum total. Effect: new COD orders are tagged and held; the shopper gets a (simulated) link to
// `#/store/confirm/<ref>`; confirmation lifts the hold, a refusal or an expired deadline cancels the order (logged).
import { useEffect, useState } from 'react';
import { FlaskConical, ShieldCheck } from 'lucide-react';
import { link } from '../../../../core/router';
import { useLang } from '../../../../core/lang';
import { useReviewMode } from '../../../../core/review';
import { Badge, Button, Card, CardHeader, InfoHint, Money, Ref, useTx } from '../../../../ds/ui';
import { Field, Simulated, Switch, useToast } from '../../../../ds/kit';
import { ordersStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { COD_DEFAULTS, codProblems, codStats, leftOf, type CodError, type CodSettings } from './codconfirm-model';
import { orderAppsStore, sweepCod } from './checkout-apps';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { freeAppsStore, isOn, type FreeAppId } from './registry';

export default function CodConfirmScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const review = useReviewMode();
  const d = useAppDraft<CodSettings>(id, COD_DEFAULTS, codProblems);
  const s = d.draft;
  const errs = d.errs as CodError[];
  const recs = Object.values(orderAppsStore.use()).filter((r) => r.cod);
  const orders = ordersStore.use();
  const on = isOn(freeAppsStore.use(), 'codconfirm');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { sweepCod(); const t = window.setInterval(() => { setNow(Date.now()); sweepCod(); }, 30_000); return () => window.clearInterval(t); }, []);
  const st = codStats(recs.map((r) => r.cod!));
  const pending = recs.filter((r) => r.cod!.state === 'pending').sort((a, b) => a.cod!.deadline - b.cod!.deadline);
  const done = recs.filter((r) => r.cod!.state !== 'pending').sort((a, b) => (b.cod!.at ?? 0) - (a.cod!.at ?? 0)).slice(0, 6);
  const errText: Record<CodError, string> = { hours: tx('من ساعة إلى 168 ساعة', 'From 1 to 168 hours'), above: tx('مبلغ صحيح بالريال', 'A whole amount in riyals') };
  const stateName = { pending: tx('بانتظار', 'Waiting'), confirmed: tx('مؤكد', 'Confirmed'), declined: tx('رفضه العميل', 'Declined'), expired: tx('أُلغي تلقائيًا', 'Auto-cancelled') };
  const tone = { pending: 'sky', confirmed: 'green', declined: 'gray', expired: 'amber' } as const;

  const results = (
    <Results items={[
      { label: tx('أُرسل لها تأكيد', 'Confirmations sent'), value: st.sent, sim: true },
      { label: tx('نسبة التأكيد', 'Confirmation rate'), value: st.rate === null ? '—' : `${Math.round(st.rate * 100)}${lang === 'ar' ? '٪' : '%'}`, hint: tx('من الطلبات التي حُسمت (أُكدت أو رُفضت أو انتهت مهلتها)', 'Of decided orders (confirmed, declined or expired)') },
      { label: tx('بانتظار', 'Waiting'), value: st.pending },
      { label: tx('أُلغي (رفض أو انتهاء)', 'Cancelled (declined or expired)'), value: st.declined + st.expired },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="cc-set">
        <CardHeader id="cc-set" title={tx('التأكيد', 'Confirmation')} hint={<InfoHint>{tx('يُعلّق تجهيز طلب الدفع عند الاستلام حتى يؤكده العميل من الرابط.', 'A COD order is held from fulfilment until the shopper confirms from the link.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="cc-h" label={tx('مهلة التأكيد (ساعات)', 'Hours to confirm')} error={errs.includes('hours') ? errText.hours : null}>{(p) => <NumInput {...p} value={s.hours} onChange={(n) => d.set({ hours: n })} />}</Field>
            <Field id="cc-a" label={tx('للطلبات من (ر.س)', 'For orders from (SAR)')} hint={tx('0 = كل طلبات الدفع عند الاستلام', '0 = every cash-on-delivery order')} error={errs.includes('above') ? errText.above : null}>{(p) => <NumInput {...p} value={Number.isFinite(s.above) ? s.above / 100 : NaN} onChange={(n) => d.set({ above: Number.isFinite(n) ? n * 100 : NaN })} />}</Field>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('ألغِ الطلب تلقائيًا بعد المهلة', 'Cancel automatically after the deadline')}<span className="block text-xs font-normal text-muted">{s.autoCancel ? tx('يُلغى ويعود المخزون، ويُسجَّل في سجل الطلب.', 'Cancelled, stock returned, logged on the order.') : tx('يبقى معلّقًا حتى تتصرف بنفسك.', 'Stays held until you act yourself.')}</span></span><Switch checked={s.autoCancel} onChange={(v) => d.set({ autoCancel: v })} label={tx('إلغاء تلقائي', 'Auto-cancel')} /></label>
        </div>
      </Card>
      <Card aria-labelledby="cc-p">
        <CardHeader id="cc-p" title={tx('بانتظار تأكيد العميل', 'Awaiting the customer')} action={!on ? <Badge tone="gray">{tx('موقوف: لا تعليق الآن', 'Paused: nothing held now')}</Badge> : undefined} />
        {pending.length ? <ul className="divide-y divide-border px-5 pb-3 text-sm">{pending.map((r) => { const o = orders.find((x) => x.ref === r.ref); const left = leftOf(r.cod!, now); return (
          <li key={r.ref} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5"><a className="font-medium text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${r.ref}`)}><Ref>#{r.ref}</Ref>{o && ` · ${o.customer[lang]}`}</a>{o && <Money v={total(o)} />}<span className="text-xs text-muted">{r.cod!.autoCancel ? tx(`يُلغى بعد ${left.h} س ${left.m} د`, `Cancels in ${left.h} h ${left.m} min`) : tx('بلا إلغاء تلقائي', 'No auto-cancel')}</span></li>); })}</ul>
          : <p className="px-5 pb-5 text-sm text-muted">{tx('لا طلبات بانتظار التأكيد.', 'No orders waiting for confirmation.')}</p>}
        {done.length > 0 && <ul className="border-t border-border px-5 py-3 text-xs">{done.map((r) => <li key={r.ref} className="flex items-center justify-between gap-3 py-1"><a className="text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${r.ref}`)}><Ref>#{r.ref}</Ref></a><Badge tone={tone[r.cod!.state]}>{stateName[r.cod!.state]}</Badge></li>)}</ul>}
        {review && pending.length > 0 && (
          <div className="mx-5 mb-5 space-y-2 rounded-xl border border-dashed border-border p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-muted"><FlaskConical className="size-3.5" aria-hidden="true" />{tx('وضع المراجعة · ليست جزءًا من المنتج', 'Review mode · not part of the product')}</p>
            <Button size="sm" variant="secondary" onClick={() => { const n = sweepCod(Math.max(...pending.map((r) => r.cod!.deadline)) + 1).length; toast({ tone: 'info', text: tx(`حوكي مرور المهلة: أُلغي ${n} طلب`, `Simulated the deadline passing: ${n} cancelled`) }); }}>{tx('حاكِ انتهاء المهلة', 'Simulate the deadline passing')}</Button>
          </div>
        )}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة التأكيد', 'Confirmation page')} note={tx('يصل العميل لهذه الصفحة برابط في رسالة (محاكاة).', 'The shopper reaches this page from a link in a message (simulated).')}>
      <div className="space-y-3 text-sm">
        <p className="rounded-lg bg-surface-2 p-2.5 text-[13px]">{tx('رسالة: «أكّد طلبك رقم … للدفع عند الاستلام: [رابط]»', 'Message: “Confirm your cash-on-delivery order …: [link]”')} <Simulated /></p>
        <p className="font-semibold">{tx('تأكيد الطلب', 'Confirm your order')}</p>
        <p className="text-muted">{tx('هل تريد استلام الطلب والدفع نقدًا عند الاستلام؟', 'Do you want to receive the order and pay in cash on delivery?')}</p>
        {s.autoCancel && Number.isFinite(s.hours) && <p className="text-xs text-muted">{tx(`يُلغى تلقائيًا إن لم تؤكده خلال ${s.hours} ساعة.`, `Cancelled automatically if not confirmed within ${s.hours} h.`)}</p>}
        <div className="flex flex-wrap gap-2"><span className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-[13px] font-semibold text-white"><ShieldCheck className="size-4" aria-hidden="true" />{tx('نعم، أكّد طلبي', 'Yes, confirm')}</span><span className="rounded-xl border border-border px-3 py-2 text-[13px] font-semibold">{tx('لا، ألغِ الطلب', 'No, cancel')}</span></div>
      </div>
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} /></>);
}
