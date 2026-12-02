// Round up for charity settings (`#/dashboard/apps/free/roundup`): the charity the merchant names and the rounding
// step. Effect: an opt-in «Round up and give» at checkout; the donation is a separate amount outside VAT and outside
// store revenue (never an order line). Results: the donations total per charity from standing orders.
import { HandHeart } from 'lucide-react';
import { link } from '../../../../core/router';
import { Card, CardHeader, InfoHint, Money, Ref, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Field, Input } from '../../../../ds/kit';
import { ordersStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { ROUND_DEFAULTS, donationStats, roundProblems, roundUp, type RoundError, type RoundSettings, type RoundStep } from './roundup-model';
import { isLive, orderAppsStore } from './checkout-apps';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import type { FreeAppId } from './registry';

export default function RoundUpScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const d = useAppDraft<RoundSettings>(id, ROUND_DEFAULTS, roundProblems);
  const s = d.draft;
  const errs = d.errs as RoundError[];
  const orders = ordersStore.use();
  const recs = Object.values(orderAppsStore.use());
  const dons = recs.filter((r) => r.donation).map((r) => ({ ref: r.ref, at: r.at, ...r.donation! }));
  const st = donationStats(dons, (ref) => isLive(ref, orders));
  const online = orders.filter((o) => o.channel === 'online' && !o.cancelled && o.pay !== 'failed');
  // Preview on the store's own average online order (no invented basket).
  const avg = online.length ? Math.round(online.reduce((a, o) => a + total(o), 0) / online.length) : 0;
  const give = roundUp(avg, s.step);
  const errText: Record<RoundError, string> = { charity: tx('اكتب اسم الجهة الخيرية؛ لن يظهر الخيار بدونه', 'Enter the charity’s name; the option won’t show without it'), long: tx('60 حرفًا على الأكثر', '60 characters at most') };

  const results = (
    <Results items={[
      { label: tx('مجموع التبرعات', 'Donations total'), value: <Money v={st.total} />, hint: tx('من الطلبات القائمة غير الملغاة. خارج الإيرادات والضريبة.', 'From standing, uncancelled orders. Outside revenue and VAT.') },
      { label: tx('طلبات تبرّع أصحابها', 'Orders with a donation'), value: st.count },
      { label: tx('متوسط التبرع', 'Average donation'), value: st.count ? <Money v={Math.round(st.total / st.count)} /> : '—' },
      { label: tx('الجهة الحالية', 'Current charity'), value: <span className="truncate text-sm">{s.charity.trim() || '—'}</span> },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="ru-set">
        <CardHeader id="ru-set" title={tx('الجهة والتقريب', 'Charity and rounding')} />
        <div className="space-y-4 px-5 pb-5">
          <Field id="ru-c" label={tx('اسم الجهة الخيرية', 'Charity name')} error={errs.length ? errText[errs[0]] : null} hint={tx('كما تريد أن يراه العميل. أنت مسؤول عن تحويل التبرعات لها.', 'As shoppers should see it. You are responsible for passing donations on.')}>
            {(p) => <Input {...p} maxLength={70} value={s.charity} onChange={(e) => d.set({ charity: e.target.value })} />}
          </Field>
          <div className="space-y-1.5"><p className="text-sm font-medium text-fg">{tx('قرّب إلى أقرب', 'Round up to the next')}</p>
            <Segmented label={tx('خطوة التقريب', 'Rounding step')} value={String(s.step) as '1' | '5' | '10'} onChange={(v) => d.set({ step: Number(v) as RoundStep })} options={[{ value: '1', label: tx('ريال', '1 SAR') }, { value: '5', label: tx('5 ريالات', '5 SAR') }, { value: '10', label: tx('10 ريالات', '10 SAR') }]} />
          </div>
          <Alert tone="info" title={tx('خارج الإيرادات والضريبة', 'Outside revenue and VAT')}>{tx('التبرع لا يُضاف سطرًا للطلب ولا يدخل تقارير المبيعات أو الضريبة أو المحاسبة. يظهر مجموعه هنا لتحويله للجهة.', 'The donation is never an order line and stays out of sales, VAT and accounting reports. Its total shows here so you can pass it on.')}</Alert>
        </div>
      </Card>
      <Card aria-labelledby="ru-by">
        <CardHeader id="ru-by" title={tx('التبرعات حسب الجهة', 'Donations by charity')} hint={<InfoHint>{tx('باسم الجهة وقت الطلب.', 'By the charity name at the time of the order.')}</InfoHint>} />
        {st.byCharity.length ? (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">{st.byCharity.map((c) => <li key={c.charity} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0 truncate text-fg">{c.charity}</span><span className="shrink-0 text-muted">{tx(`${c.count} طلب`, `${c.count} orders`)}</span><Money v={c.total} className="shrink-0 font-semibold" /></li>)}</ul>
        ) : <p className="px-5 pb-5 text-sm text-muted">{tx('لا تبرعات بعد.', 'No donations yet.')}</p>}
        {dons.length > 0 && <ul className="border-t border-border px-5 py-3 text-xs text-muted">{dons.slice(-5).reverse().map((x) => <li key={x.ref} className="flex justify-between gap-3 py-1"><a className="text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${x.ref}`)}><Ref>#{x.ref}</Ref></a><span>{isLive(x.ref, orders) ? '' : tx('غير محتسب (ملغى أو غير مدفوع)', 'Not counted (cancelled or unpaid)')}</span><Money v={x.amount} /></li>)}</ul>}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('إتمام الطلب', 'Checkout')} note={tx('على متوسط طلبك الفعلي في المتجر.', 'On your store’s real average order.')}>
      {!s.charity.trim() ? <p className="text-sm text-muted">{tx('اكتب اسم الجهة ليظهر الخيار.', 'Enter a charity name to show the option.')}</p> : !avg ? <p className="text-sm text-muted">{tx('لا طلبات بعد لحساب مثال.', 'No orders yet to compute an example.')}</p> : (
        <div className="space-y-3 text-sm">
          <label className="flex items-start gap-3 rounded-xl border border-brand-600 bg-brand-500/[.04] p-3"><input type="checkbox" checked readOnly className="mt-0.5 size-4 accent-brand-600" />
            <span><span className="flex items-center gap-1.5 font-semibold"><HandHeart className="size-4 text-brand-600" aria-hidden="true" />{tx('قرّب المبلغ وتبرّع بـ', 'Round up and give')} <Money v={give} /></span><span className="block text-xs text-muted">{tx(`لصالح «${s.charity.trim()}»`, `To “${s.charity.trim()}”`)}</span></span></label>
          <dl className="space-y-1 text-[13px]">
            <div className="flex justify-between"><dt className="text-muted">{tx('الطلب', 'Order')}</dt><dd><Money v={avg} /></dd></div>
            <div className="flex justify-between"><dt className="text-muted">{tx('تبرع', 'Donation')}</dt><dd><Money v={give} /></dd></div>
            <div className="flex justify-between border-t border-border pt-1 font-semibold"><dt>{tx('الإجمالي', 'Total')}</dt><dd><Money v={avg + give} /></dd></div>
          </dl>
        </div>
      )}
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} /></>);
}
