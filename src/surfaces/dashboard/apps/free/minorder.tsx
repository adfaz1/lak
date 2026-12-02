// Minimum order settings (`#/dashboard/apps/free/minorder`): a minimum amount (goods after discount) and/or number of
// items. Effect: the bag explains what is left and disables checkout; checkout blocks with the same message. Results:
// how many of the store's real online orders would have been below it, and how often shoppers saw the message.
import { Card, CardHeader, InfoHint, Money, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Field } from '../../../../ds/kit';
import { useLang } from '../../../../core/lang';
import { ordersStore } from '../../../merchant/stores';
import { useState } from 'react';
import { MIN_DEFAULTS, belowShare, minCheck, minProblems, type MinError, type MinSettings } from './minorder-model';
import { storeAppsLog } from './store-runtime';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import type { FreeAppId } from './registry';

export default function MinOrderScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<MinSettings>(id, MIN_DEFAULTS, minProblems);
  const s = d.draft;
  const errs = d.errs as MinError[];
  const share = belowShare(s, ordersStore.use());
  const log = storeAppsLog.use();
  const [pct, setPct] = useState<'50' | '90' | '100'>('50');
  const goods = Math.round(((Number.isFinite(s.amount) ? s.amount : 0) * Number(pct)) / 100);
  const qty = s.qty > 0 ? Math.max(1, Math.round((s.qty * Number(pct)) / 100)) : 1;
  const c = minCheck({ amount: Number.isFinite(s.amount) ? s.amount : 0, qty: Number.isFinite(s.qty) ? s.qty : 0 }, goods, qty);
  const errText: Record<MinError, string> = { nothing: tx('حدد مبلغًا أو عدد قطع', 'Set an amount or a number of items'), amount: tx('من 0 إلى 10,000 ر.س', 'From 0 to 10,000 SAR'), qty: tx('من 0 إلى 100 قطعة', 'From 0 to 100 items') };

  const results = (
    <Results items={[
      { label: tx('طلبات كانت تحت الحد', 'Past orders below it'), value: share.share === null ? '—' : `${Math.round(share.share * 100)}${lang === 'ar' ? '٪' : '%'}`, hint: tx('من الطلبات الإلكترونية في سجلك، قبل الحفظ', 'Of the online orders in your book, before you save') },
      { label: tx('عددها', 'How many'), value: `${share.below} / ${share.orders}` },
      { label: tx('مرات ظهور الرسالة', 'Times the message showed'), value: log.shown.minorder ?? 0, sim: true },
    ]} />
  );

  const settings = (
    <Card aria-labelledby="mo-set">
      <CardHeader id="mo-set" title={tx('الحد الأدنى', 'The minimum')} hint={<InfoHint>{tx('المبلغ على المنتجات بعد الخصم وقبل الشحن. 0 = بلا حد.', 'Amount of products after discount, before delivery. 0 = no minimum.')}</InfoHint>} />
      <div className="space-y-4 px-5 pb-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="mo-a" label={tx('أقل مبلغ (ر.س)', 'Minimum amount (SAR)')} error={errs.includes('amount') ? errText.amount : null}>{(p) => <NumInput {...p} value={Number.isFinite(s.amount) ? s.amount / 100 : NaN} onChange={(n) => d.set({ amount: Number.isFinite(n) ? n * 100 : NaN })} />}</Field>
          <Field id="mo-q" label={tx('أقل عدد قطع', 'Minimum items')} error={errs.includes('qty') ? errText.qty : null}>{(p) => <NumInput {...p} value={s.qty} onChange={(n) => d.set({ qty: n })} />}</Field>
        </div>
        {errs.includes('nothing') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.nothing}</p>}
        {share.share !== null && share.share > 0.3 && <Alert tone="warn" title={tx('الحد مرتفع لعملائك', 'High for your customers')}>{tx(`${Math.round(share.share * 100)}٪ من طلباتك السابقة أقل منه وكانت ستُمنع.`, `${Math.round(share.share * 100)}% of your past orders are below it and would have been blocked.`)}</Alert>}
      </div>
    </Card>
  );

  const preview = (
    <PreviewFrame page={tx('الحقيبة', 'Bag')}>
      <div className="mb-3 flex justify-center"><Segmented label={tx('الحقيبة', 'Bag')} value={pct} onChange={setPct} options={[{ value: '50', label: tx('نصف الحد', 'Half') }, { value: '90', label: tx('قريبة', 'Close') }, { value: '100', label: tx('وصلت', 'Reached') }]} /></div>
      {c.ok ? <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300">{tx('يمكن إتمام الطلب', 'Checkout is open')}</p> : (
        <Alert tone="warn" title={tx('الحد الأدنى للطلب', 'Minimum order')}>
          {c.amountLeft > 0 && <>{tx('أضف ', 'Add ')}<Money v={c.amountLeft} /> </>}{c.qtyLeft > 0 && tx(`${c.qtyLeft} قطع `, `${c.qtyLeft} more items `)}{tx('لإتمام الطلب.', 'to check out.')}
        </Alert>
      )}
      <button type="button" disabled={!c.ok} className="mt-3 h-10 w-full rounded-xl bg-brand-600 text-sm font-semibold text-white disabled:opacity-50">{tx('إتمام الطلب', 'Checkout')}</button>
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} /></>);
}
