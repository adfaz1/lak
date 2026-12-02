// Gift wrap & message settings (`#/dashboard/apps/free/giftwrap`): the fee, the longest message and a short note for
// shoppers. Effect: «Gift wrap it (+fee)» at checkout; the fee becomes a GIFT-WRAP line on the order and the message
// prints on the packing slip. Results come from the order book.
import { Gift } from 'lucide-react';
import { link } from '../../../../core/router';
import { Card, CardHeader, InfoHint, Money, Ref, useTx } from '../../../../ds/ui';
import { Field, Input } from '../../../../ds/kit';
import { ordersStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { WRAP_DEFAULTS, cleanMessage, isWrapLine, wrapProblems, wrapStats, type WrapError, type WrapSettings } from './giftwrap-model';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import type { FreeAppId } from './registry';

export default function GiftWrapScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const d = useAppDraft<WrapSettings>(id, WRAP_DEFAULTS, wrapProblems);
  const s = d.draft;
  const errs = d.errs as WrapError[];
  const orders = ordersStore.use();
  const st = wrapStats(orders);
  const recent = orders.filter((o) => !o.cancelled && o.items.some(isWrapLine)).slice(0, 5);
  const errText: Record<WrapError, string> = { fee: tx('رسوم من 0 إلى 500 ر.س', 'A fee from 0 to 500 SAR'), chars: tx('من 20 إلى 300 حرف', 'From 20 to 300 characters'), note: tx('80 حرفًا على الأكثر', '80 characters at most') };
  const sample = cleanMessage(tx('كل عام وأنت بخير، هدية بسيطة مع حبي', 'Happy birthday, a little something with love'), s.maxChars || 20);

  const results = (
    <Results items={[
      { label: tx('طلبات مغلّفة', 'Wrapped orders'), value: st.wrapped },
      { label: tx('دخل التغليف', 'Wrapping revenue'), value: <Money v={st.revenue} />, hint: tx('مجموع سطر «تغليف هدية» في الطلبات القائمة، شامل الضريبة', 'Sum of the “Gift wrap” line on standing orders, VAT incl.') },
      { label: tx('مع رسالة', 'With a message'), value: st.withMessage },
      { label: tx('متوسط الطلب المغلّف', 'Average wrapped order'), value: st.avgOrder === null ? '—' : <Money v={st.avgOrder} /> },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="gw-fee">
        <CardHeader id="gw-fee" title={tx('الرسوم والرسالة', 'Fee and message')} hint={<InfoHint>{tx('تُضاف الرسوم سطرًا خاضعًا للضريبة في الطلب. 0 = تغليف مجاني.', 'The fee is added as a taxable line on the order. 0 = free wrapping.')}</InfoHint>} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field id="gw-f" label={tx('رسوم التغليف (ر.س)', 'Wrapping fee (SAR)')} error={errs.includes('fee') ? errText.fee : null}>
            {(p) => <NumInput {...p} value={Number.isFinite(s.fee) ? s.fee / 100 : NaN} onChange={(n) => d.set({ fee: Number.isFinite(n) ? n * 100 : NaN })} />}
          </Field>
          <Field id="gw-c" label={tx('أطول رسالة (حرف)', 'Longest message (characters)')} error={errs.includes('chars') ? errText.chars : null}>
            {(p) => <NumInput {...p} value={s.maxChars} onChange={(n) => d.set({ maxChars: n })} />}
          </Field>
          <Field id="gw-n" label={tx('سطر توضيحي للعميل', 'A line for shoppers')} optional error={errs.includes('note') ? errText.note : null} hint={tx('مثل: ورق كرافت وشريط ذهبي', 'e.g. Kraft paper and a gold ribbon')} className="sm:col-span-2">
            {(p) => <Input {...p} maxLength={100} value={s.note} onChange={(e) => d.set({ note: e.target.value })} />}
          </Field>
        </div>
      </Card>
      <Card aria-labelledby="gw-recent">
        <CardHeader id="gw-recent" title={tx('آخر الطلبات المغلّفة', 'Latest wrapped orders')} />
        {recent.length ? (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {recent.map((o) => <li key={o.ref} className="flex items-center justify-between gap-3 py-2.5"><a className="min-w-0 truncate font-medium text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${o.ref}`)}><Ref>#{o.ref}</Ref> · {o.customer.ar}</a><span className="shrink-0 text-muted">{o.gift?.message ? `«${o.gift.message.slice(0, 24)}${o.gift.message.length > 24 ? '…' : ''}»` : tx('بلا رسالة', 'No message')}</span><Money v={total(o)} className="shrink-0" /></li>)}
          </ul>
        ) : <p className="px-5 pb-5 text-sm text-muted">{tx('لا طلبات مغلّفة بعد. تظهر هنا حين يختار العميل التغليف في إتمام الطلب.', 'No wrapped orders yet. They show here once shoppers choose wrapping at checkout.')}</p>}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('إتمام الطلب', 'Checkout')} note={tx('الرسالة تُطبع في قائمة التعبئة، والطرد يُرسل بلا أسعار.', 'The message prints on the packing slip; the parcel ships without prices.')}>
      <div className="space-y-3 text-sm">
        <label className="flex items-start gap-2.5"><input type="checkbox" checked readOnly className="mt-0.5 size-4 accent-brand-600" /><span><span className="font-medium">{tx('غلّفه كهدية', 'Gift wrap it')}</span> <span className="text-muted">{s.fee ? <>(+<Money v={Number.isFinite(s.fee) ? s.fee : 0} />)</> : tx('(مجانًا)', '(free)')}</span><span className="block text-xs text-muted">{s.note.trim() || tx('نغلّفه ونطبع رسالتك على بطاقة، والفاتورة داخل الطرد بلا أسعار.', 'We wrap it and print your message on a card; no prices inside the parcel.')}</span></span></label>
        <div className="rounded-lg border border-border bg-surface p-2.5 text-[13px]">{sample}<span className="mt-1 block text-end text-[11px] text-muted tabular-nums">{sample.length}/{s.maxChars || 0}</span></div>
        <div className="flex items-center justify-between border-t border-border pt-2 text-[13px]"><span className="flex items-center gap-1.5 text-muted"><Gift className="size-3.5" aria-hidden="true" />{tx('تغليف هدية', 'Gift wrap')}</span><Money v={Number.isFinite(s.fee) ? s.fee : 0} /></div>
      </div>
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} /></>);
}
