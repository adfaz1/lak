// «Order now, ships today» settings (`#/dashboard/apps/free/shiptoday`): reads the dispatch cut-off from Settings →
// Shipping → Delivery promises, asks the merchant to confirm the promise, and limits the countdown to the last hours.
// Results: today's state from the real clock and settings; countdown views this session (simulated).
import { Truck } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Card, CardHeader, InfoHint, LinkButton, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field } from '../../../../ds/kit';
import { settingsStore } from '../../../merchant/stores';
import { setupOf } from '../../settings/shipping-model';
import { useCatalog } from '../../../storefront/data';
import { inStock } from '../../../storefront/domain';
import { SHIPTODAY_DEFAULTS, nextWindow, shipTodayProblems, shipTodayState, type ShipTodayError, type ShipTodaySettings } from './shiptoday-model';
import { ShipTodayLine, useNow } from './shiptoday-store';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { storeAppsLog } from './store-runtime';
import type { FreeAppId } from './registry';

export default function ShipTodayScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<ShipTodaySettings>(id, SHIPTODAY_DEFAULTS, shipTodayProblems);
  const s = d.draft;
  const errs = d.errs as ShipTodayError[];
  const st = settingsStore.use();
  const setup = setupOf(st.shipping);
  const cutoff = setup.sameDayCutoff;
  const now = useNow();
  const log = storeAppsLog.use();
  const store = useCatalog();
  const eligible = store.filter((p) => !p.digital && (!p.x || (p.x.ships && !p.x.preorder)) && inStock(p)).length;
  const state = shipTodayState(now, cutoff, { ...s, confirmed: true, fromHours: Number.isFinite(s.fromHours) ? s.fromHours : 0 }, { ships: true, inStock: true });
  const fmt = (t: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: 'Asia/Riyadh', weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(t);
  const hour = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(Date.UTC(2026, 0, 1, cutoff));
  const slow = setup.promises.filter((p) => p.handling > 0).map((p) => st.zones.find((z) => z.id === p.zoneId)?.name[lang]).filter(Boolean);
  const why: Record<string, string> = { weekend: tx('اليوم عطلة (الجمعة والسبت)', 'Today is a day off (Fri–Sat)'), after: tx('بعد آخر موعد اليوم', 'Past today’s cut-off'), early: tx('قبل بداية نافذة العرض', 'Before the display window'), item: '', off: '' };
  const errText: Record<ShipTodayError, string> = { confirm: tx('أكّد أن الطلبات قبل الموعد تُشحن في اليوم نفسه', 'Confirm orders before the cut-off ship the same day'), hours: tx('من ٠ إلى ١٢ ساعة', '0–12 hours') };
  const shippingHref = link('/dashboard/settings/shipping', { tab: 'zones' });

  const results = (
    <Results items={[
      { label: tx('آخر موعد للتجهيز', 'Dispatch cut-off'), value: <bdi>{hour}</bdi>, hint: tx('من إعدادات الشحن ← وعود التوصيل', 'From Shipping settings → Delivery promises') },
      { label: tx('الآن', 'Now'), value: state.kind === 'show' ? tx(`يظهر · باقي ${state.left.h} س ${state.left.m} د`, `Showing · ${state.left.h}h ${state.left.m}m left`) : why[state.why] || '—' },
      { label: tx('منتجات مؤهلة', 'Eligible products'), value: `${eligible}/${store.length}`, hint: tx('متوفرة وتُشحن الآن (ليست طلبًا مسبقًا أو منتجًا رقميًا أو خدمة)', 'In stock and shipping now (not pre-order, digital or service)') },
      { label: tx('ظهور العدّاد', 'Countdown views'), value: log.shown.shiptoday ?? 0, sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="sh-cut">
        <CardHeader id="sh-cut" title={tx('آخر موعد', 'Cut-off')} hint={<InfoHint>{tx('أيام العمل من الأحد إلى الخميس، كما في وعود التوصيل.', 'Working days Sunday to Thursday, as in the delivery promises.')}</InfoHint>}
          action={<LinkButton size="sm" variant="secondary" href={shippingHref}><Truck className="size-4" aria-hidden="true" />{tx('عدّل', 'Edit')}</LinkButton>} />
        <div className="space-y-3 px-5 pb-5">
          <p className="text-sm text-fg">{tx(`الطلبات قبل الساعة ${hour} بتوقيت الرياض.`, `Orders before ${hour} Riyadh time.`)} {state.kind !== 'show' && <span className="text-muted">{tx('العدّاد القادم: ', 'Next countdown: ')}{fmt(nextWindow(now, cutoff))}</span>}</p>
          {slow.length > 0 && <Alert tone="info" title={tx('وعد التوصيل يذكر يوم تجهيز', 'Your delivery promise includes a preparation day')}>{tx(`المناطق: ${slow.join('، ')}. تاريخ الوصول المعروض للعميل يحسب يوم التجهيز؛ إن كنت تشحن في اليوم نفسه فاجعله صفرًا.`, `Zones: ${slow.join(', ')}. The delivery date shoppers see counts that day; if you really ship same day, set it to zero.`)}</Alert>}
          <Field label={tx('أظهر العدّاد في آخر (ساعات)', 'Show the countdown in the last (hours)')} hint={tx('٠ = طوال يوم العمل حتى الموعد', '0 = all working day until the cut-off')} error={errs.includes('hours') ? errText.hours : null} className="sm:max-w-xs">{(p) => <NumInput {...p} value={s.fromHours} onChange={(n) => d.set({ fromHours: n })} />}</Field>
        </div>
      </Card>
      <Card aria-labelledby="sh-ok">
        <CardHeader id="sh-ok" title={tx('تأكيد الوعد', 'Confirm the promise')} />
        <label className="flex cursor-pointer items-start gap-3 px-5 pb-5 text-sm">
          <span className="pt-0.5"><Checkbox checked={s.confirmed} onChange={(v) => d.set({ confirmed: v })} label={errText.confirm} /></span>
          <span>{tx('أؤكد أن الطلبات المدفوعة قبل هذا الموعد في أيام العمل تُجهَّز وتُسلَّم لشركة الشحن في اليوم نفسه.', 'I confirm paid orders placed before this time on working days are packed and handed to the carrier the same day.')}
            {errs.includes('confirm') && <span className="mt-1 block text-xs font-medium text-red-600 dark:text-red-400">{tx('مطلوب قبل أن يظهر العدّاد لعملائك', 'Required before shoppers see the countdown')}</span>}</span>
        </label>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة المنتج', 'Product page')} note={tx('يعمل على الساعة الحقيقية بتوقيت الرياض.', 'Runs on the real Riyadh clock.')}>
      {state.kind === 'show' ? <ShipTodayLine left={state.left} /> : <div className="space-y-2"><p className="text-center text-sm text-muted">{why[state.why]} · {tx('لا يظهر العدّاد الآن', 'No countdown right now')}</p><div className="opacity-60"><ShipTodayLine left={{ h: 2, m: 14 }} /></div><p className="text-center text-[11px] text-muted">{tx('مثال توضيحي لشكله', 'Illustrative example of how it looks')}</p></div>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
