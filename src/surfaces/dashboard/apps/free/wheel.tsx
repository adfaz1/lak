// Prize wheel settings (`#/dashboard/apps/free/wheel`): 4–12 slices with prizes, weights and quantity caps and the
// real odds they make; the prize codes' validity and minimum order; the contact asked for (with explicit consent);
// display rules; a live preview; and results from this session's spins, the coupons they issued and real orders.
import { Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, IconButton, InfoHint, Money, Ref, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select } from '../../../../ds/kit';
import { couponsStore, customersStore, ordersStore } from '../../../merchant/stores';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, num, useAppDraft } from './store-kit';
import { RulesEditor, usePageNames } from './overlay-ui';
import { WHEEL_DEFAULTS, PRIZE_KINDS, odds, prizeLeft, sliceLabel, wheelProblems, wheelStats, wonCounts, type PrizeKind, type Slice, type WheelError, type WheelSettings } from './wheel-model';
import { WheelCard, wheelLog } from './wheel-store';
import type { FreeAppId } from './registry';

export default function WheelScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<WheelSettings>(id, WHEEL_DEFAULTS, wheelProblems);
  const s = d.draft;
  const errs = d.errs as WheelError[];
  const log = wheelLog.use();
  const coupons = couponsStore.use();
  const orders = ordersStore.use();
  const customers = customersStore.use();
  const st = wheelStats(log.spins, coupons, orders);
  const won = wonCounts(log.spins);
  const od = odds(s.slices, won);
  const pageNames = usePageNames();
  const E: Partial<Record<WheelError, string>> = {
    count: tx('من ٤ إلى ١٢ شريحة', '4 to 12 slices'), weight: tx('الوزن رقم صحيح من ١ إلى ١٠٠٠', 'Weight: a whole number 1–1000'), prize: tx('جائزة حقيقية واحدة على الأقل', 'At least one real prize'),
    percent: tx('النسبة من ١ إلى ٩٠٪', 'Percent 1–90%'), fixed: tx('الخصم الثابت من ١ إلى ١٠٠٠ ر.س', 'Fixed discount SAR 1–1,000'), cap: tx('الكمية فارغة أو رقم من ١', 'Quantity: empty or a number from 1'),
    valid: tx('الصلاحية من ١ إلى ٩٠ يومًا', 'Validity 1–90 days'), minSpend: tx('الحد الأدنى رقم صحيح بالريال', 'Minimum in whole riyals'),
    fixedOverMin: tx('الحد الأدنى للطلب يجب أن يزيد على أكبر خصم ثابت', 'The minimum order must be above the largest fixed discount'), headline: tx('العنوان باللغتين (حتى ٨٠ حرفًا)', 'Headline in both languages (up to 80 characters)'),
  };
  const firstErr = errs.find((e) => E[e]);
  const setSlice = (sid: string, p: Partial<Slice>) => d.set({ slices: s.slices.map((x) => (x.id === sid ? { ...x, ...p } : x)) });
  const addSlice = () => {
    const n = Math.max(0, ...s.slices.map((x) => Number(x.id.replace(/\D/g, '')) || 0)) + 1;
    d.set({ slices: [...s.slices, { id: `s${n}`, kind: 'none', value: 0, weight: 10, cap: null }] });
  };
  const kindName: Record<PrizeKind, string> = { percent: tx('خصم ٪', '% off'), fixed: tx('خصم بالريال', 'Riyals off'), freeShip: tx('شحن مجاني', 'Free shipping'), none: tx('حظ أوفر', 'Better luck') };
  const defaultValue: Record<PrizeKind, number> = { percent: 10, fixed: 1000, freeShip: 0, none: 0 };

  const results = (
    <Results items={[
      { label: tx('لفّات', 'Spins'), value: st.spins, sim: true, hint: tx(`${log.views} ظهور · ${st.newCustomers} عميل جديد`, `${log.views} views · ${st.newCustomers} new customers`) },
      { label: tx('أكواد فائزة', 'Winning codes'), value: st.issued },
      { label: tx('أكواد استُخدمت', 'Codes used'), value: st.used, hint: tx('من الطلبات الفعلية في الدفع', 'From real orders at checkout') },
      { label: tx('مبيعات بالأكواد', 'Revenue with codes'), value: <Money v={st.revenue} />, hint: tx(`${st.orders} طلب مدفوع`, `${st.orders} paid orders`) },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="wh-sl">
        <CardHeader id="wh-sl" title={tx('الشرائح والجوائز', 'Slices & prizes')} hint={<InfoHint>{tx('النسبة = وزن الشريحة ÷ مجموع أوزان المتاح. إذا نفدت كمية جائزة تخرج من السحب وتتحدث النسب.', 'Odds = the slice weight ÷ the sum of available weights. When a prize runs out it leaves the draw and the odds update.')}</InfoHint>} />
        <ul className="divide-y divide-border border-y border-border">
          {s.slices.map((x, i) => (
            <li key={x.id} className="grid grid-cols-2 items-end gap-3 px-5 py-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_90px_100px_auto]">
              <Field label={tx(`الشريحة ${i + 1}`, `Slice ${i + 1}`)} id={`wh-k-${x.id}`}>{(p) => (
                <Select {...p} value={x.kind} onChange={(e) => { const k = e.target.value as PrizeKind; setSlice(x.id, { kind: k, value: defaultValue[k] }); }}>
                  {PRIZE_KINDS.map((k) => <option key={k} value={k}>{kindName[k]}</option>)}
                </Select>
              )}</Field>
              {x.kind === 'percent' ? <Field label={tx('٪', '%')} error={errs.includes('percent') && !(x.value >= 1 && x.value <= 90) ? E.percent : null}>{(p) => <NumInput {...p} value={x.value} onChange={(n) => setSlice(x.id, { value: n })} />}</Field>
              : x.kind === 'fixed' ? <Field label={tx('ر.س', 'SAR')} error={errs.includes('fixed') && !(x.value >= 100 && x.value <= 100_000) ? E.fixed : null}>{(p) => <NumInput {...p} value={x.value / 100} onChange={(n) => setSlice(x.id, { value: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
              : <p className="pb-2.5 text-sm text-muted">{sliceLabel(x, lang)}</p>}
              <Field label={tx('الوزن', 'Weight')}>{(p) => <NumInput {...p} value={x.weight} onChange={(n) => setSlice(x.id, { weight: n })} />}</Field>
              <Field label={<>{tx('الكمية', 'Quantity')}<InfoHint>{tx('فارغة = بلا حد', 'Empty = no limit')}</InfoHint></>}>{(p) => (
                <Input {...p} inputMode="numeric" dir="ltr" disabled={x.kind === 'none'} defaultValue={x.cap === null ? '' : String(x.cap)} placeholder="∞"
                  onChange={(e) => setSlice(x.id, { cap: e.target.value.trim() === '' ? null : num(e.target.value) })} />
              )}</Field>
              <div className="col-span-2 flex items-center justify-between gap-2 pb-1 sm:col-span-1 sm:justify-end">
                <span className="text-sm font-semibold tabular-nums text-fg" title={tx('النسبة الآن', 'Odds now')}>{od[i]?.out ? <Badge tone="gray">{tx('نفدت', 'Gone')}</Badge> : `${od[i]?.pct ?? 0}${lang === 'ar' ? '٪' : '%'}`}</span>
                {x.cap !== null && x.kind !== 'none' && <span className="text-xs text-muted">{tx(`بقي ${od[i]?.left ?? 0}`, `${od[i]?.left ?? 0} left`)}</span>}
                <IconButton label={tx('احذف الشريحة', 'Remove slice')} onClick={() => d.set({ slices: s.slices.filter((y) => y.id !== x.id) })} disabled={s.slices.length <= 4}><Trash2 className="size-4" aria-hidden="true" /></IconButton>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 p-5">
          <Button variant="secondary" onClick={addSlice} disabled={s.slices.length >= 12}><Plus className="size-4" aria-hidden="true" />{tx('أضف شريحة', 'Add slice')}</Button>
          <span className="text-xs text-muted">{tx(`${s.slices.length} من ١٢ · الحد الأدنى ٤`, `${s.slices.length} of 12 · at least 4`)}</span>
          {(['count', 'weight', 'prize', 'cap'] as WheelError[]).filter((e) => errs.includes(e)).map((e) => <p key={e} className="w-full text-xs font-medium text-red-600 dark:text-red-400">{E[e]}</p>)}
        </div>
        {!prizeLeft(s.slices, won) && <div className="px-5 pb-5"><Alert tone="warn">{tx('نفدت كل الجوائز؛ العجلة لا تظهر في المتجر حتى تزيد الكمية أو تضيف جائزة.', 'Every prize has run out; the wheel won’t show until you raise a quantity or add a prize.')}</Alert></div>}
      </Card>

      <Card aria-labelledby="wh-cp">
        <CardHeader id="wh-cp" title={tx('كود الجائزة والتواصل', 'Prize code & contact')} hint={<InfoHint>{tx('كل فائز يحصل على كوبون خاص لمرة واحدة في «الكوبونات»، يعمل في الدفع.', 'Each winner gets their own single-use coupon in Coupons; it works at checkout.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('صالح (أيام)', 'Valid (days)')} error={errs.includes('valid') ? E.valid : null}>{(p) => <NumInput {...p} value={s.validDays} onChange={(n) => d.set({ validDays: n })} />}</Field>
            <Field label={tx('حد أدنى للطلب (ر.س)', 'Minimum order (SAR)')} error={errs.includes('minSpend') ? E.minSpend : errs.includes('fixedOverMin') ? E.fixedOverMin : null}>{(p) => <NumInput {...p} value={Math.round(s.minSpend / 100)} onChange={(n) => d.set({ minSpend: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[13px] font-semibold text-fg">{tx('لفة واحدة لكل', 'One spin per')}</span>
            <Segmented label={tx('قناة التواصل', 'Contact channel')} value={s.channel} onChange={(v) => d.set({ channel: v })} options={[{ value: 'email', label: tx('بريد', 'Email') }, { value: 'mobile', label: tx('جوال', 'Mobile') }]} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('العنوان بالعربية', 'Headline (Arabic)')} error={errs.includes('headline') && !s.headline.ar.trim() ? E.headline : null}>{(p) => <Input {...p} dir="rtl" value={s.headline.ar} onChange={(e) => d.set({ headline: { ...s.headline, ar: e.target.value } })} />}</Field>
            <Field label={tx('العنوان بالإنجليزية', 'Headline (English)')} error={errs.includes('headline') && !s.headline.en.trim() ? E.headline : null}>{(p) => <Input {...p} dir="ltr" value={s.headline.en} onChange={(e) => d.set({ headline: { ...s.headline, en: e.target.value } })} />}</Field>
          </div>
          <Alert tone="info">{tx('مربع الموافقة غير محدد مسبقًا ولا لفّ دونه. المشترك يُضاف لعملائك مع موافقته، وهي نفس قائمة نافذة الاشتراك.', 'The consent box is never pre-ticked and nobody spins without it. The visitor joins your customers with that consent — the same list the pop-ups use.')}</Alert>
        </div>
      </Card>

      <Card aria-labelledby="wh-rules">
        <CardHeader id="wh-rules" title={tx('متى تظهر العجلة', 'When the wheel shows')} hint={<InfoHint>{tx('لا تظهر لمن لفّ من قبل، ولا مع نافذة أخرى في نفس الوقت.', 'Never to someone who already spun, and never together with another pop-up.')}</InfoHint>} />
        <div className="px-5 pb-5"><RulesEditor r={s.rules} onChange={(p) => d.set({ rules: { ...s.rules, ...p } })} errs={errs} idp="wh" /></div>
      </Card>

      <Card aria-labelledby="wh-res">
        <CardHeader id="wh-res" title={tx('النتائج لكل جائزة', 'Results per prize')} />
        <div className="overflow-x-auto px-5 pb-3">
          <table className="w-full text-sm">
            <thead><tr className="text-start text-xs text-muted"><th className="py-2 text-start font-medium">{tx('الجائزة', 'Prize')}</th><th className="py-2 text-end font-medium">{tx('فاز بها', 'Won')}</th><th className="py-2 text-end font-medium">{tx('النسبة الآن', 'Odds now')}</th></tr></thead>
            <tbody className="divide-y divide-border">
              {s.slices.map((x, i) => (
                <tr key={x.id}><td className="py-2">{sliceLabel(x, lang)}</td><td className="py-2 text-end tabular-nums">{x.kind === 'none' ? log.spins.filter((y) => y.slice === x.id).length : won[x.id] ?? 0}</td><td className="py-2 text-end tabular-nums">{od[i]?.pct ?? 0}{lang === 'ar' ? '٪' : '%'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {log.spins.length ? (
          <ul className="divide-y divide-border border-t border-border px-5 pb-3">
            {[...log.spins].reverse().slice(0, 6).map((x) => {
              const c = customers.find((k) => k.id === x.customerId);
              const cp = x.code ? coupons.find((k) => k.code === x.code) : undefined;
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                  <a className="min-w-0 flex-1 truncate font-medium text-fg hover:underline" href={link(`/dashboard/customers/${x.customerId}`)}>{c?.name[lang] ?? x.customerId}</a>
                  <span className="text-xs text-muted">{sliceLabel(x, lang)}</span>
                  {x.code && <span className="text-xs"><Ref>{x.code}</Ref> · {cp && cp.used > 0 ? tx('مستخدم', 'Used') : tx('لم يُستخدم', 'Not used')}</span>}
                </li>
              );
            })}
          </ul>
        ) : <p className="px-5 pb-5 text-sm text-muted">{tx('لا لفّات بعد.', 'No spins yet.')} <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/store')}>{tx('افتح المتجر', 'Open the store')}</a></p>}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={pageNames[s.rules.pages[0] ?? 'home']} note={tx('معاينة فقط؛ لا لفّ ولا كود منها.', 'Preview only; no spin or code from it.')}>
      <div className="grid min-h-72 place-items-center rounded-lg bg-black/30 p-3"><div className="w-full max-w-sm"><WheelCard s={s} preview onClose={() => undefined} /></div></div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={firstErr ? E[firstErr] : errs.length ? tx('راجع قواعد الظهور', 'Check the display rules') : undefined} />
    </>
  );
}
