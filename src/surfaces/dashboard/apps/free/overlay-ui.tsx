// Display-rules editor shared by the pop-up campaigns and the prize wheel settings: trigger, pages, device, new vs
// returning visitors, bag value and frequency. Arabic digits are accepted in the number fields.
import { cn, InfoHint, Segmented, useTx } from '../../../../ds/ui';
import { Field, Select } from '../../../../ds/kit';
import { OVERLAY_PAGES, type DisplayRules, type OverlayPage, type OverlayTrigger, type RulesError } from './overlay-model';
import { NumInput } from './store-kit';

export function usePageNames(): Record<OverlayPage, string> {
  const tx = useTx();
  return { home: tx('الرئيسية', 'Home'), listing: tx('الأقسام والبحث', 'Categories & search'), product: tx('صفحة المنتج', 'Product page'), cart: tx('الحقيبة', 'Bag'), content: tx('الصفحات والمدونة', 'Pages & blog') };
}

export function useRulesErrors(): Record<RulesError, string> {
  const tx = useTx();
  return {
    delay: tx('التأخير من ٠ إلى ٣٠٠ ثانية', 'Delay 0–300 seconds'), scroll: tx('النسبة من ١٠ إلى ١٠٠', 'Scroll 10–100%'), pageCount: tx('من ١ إلى ٥٠ صفحة', '1–50 pages'),
    pages: tx('اختر صفحة واحدة على الأقل', 'Choose at least one page'), minCart: tx('قيمة الحقيبة رقم صحيح بالريال', 'Bag value in whole riyals'), cap: tx('من ٠ إلى ٣٦٥ يومًا', '0–365 days'),
  };
}

export function RulesEditor({ r, onChange, errs, lockExit, idp }: { r: DisplayRules; onChange: (p: Partial<DisplayRules>) => void; errs: string[]; lockExit?: boolean; idp: string }) {
  const tx = useTx();
  const names = usePageNames();
  const E = useRulesErrors();
  const err = (k: RulesError) => (errs.includes(k) ? E[k] : null);
  const trigger = lockExit ? 'exit' : r.trigger;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={tx('متى تظهر', 'Opens')} id={`${idp}-trg`}>
          {(p) => (
            <Select {...p} value={trigger} disabled={lockExit} onChange={(e) => onChange({ trigger: e.target.value as OverlayTrigger })}>
              <option value="delay">{tx('بعد مدة من فتح الصفحة', 'After a delay on the page')}</option>
              <option value="scroll">{tx('بعد تمرير نسبة من الصفحة', 'After scrolling part of the page')}</option>
              <option value="exit">{tx('عند نية المغادرة (كمبيوتر)', 'On exit intent (desktop)')}</option>
              <option value="pages">{tx('بعد عدد صفحات في الزيارة', 'After a number of pages in the visit')}</option>
            </Select>
          )}
        </Field>
        {trigger === 'delay' && <Field label={tx('التأخير (ثوانٍ)', 'Delay (seconds)')} error={err('delay')}>{(p) => <NumInput {...p} value={r.delaySec} onChange={(n) => onChange({ delaySec: n })} />}</Field>}
        {trigger === 'scroll' && <Field label={tx('نسبة التمرير ٪', 'Scroll depth %')} error={err('scroll')}>{(p) => <NumInput {...p} value={r.scrollPct} onChange={(n) => onChange({ scrollPct: n })} />}</Field>}
        {trigger === 'pages' && <Field label={tx('عدد الصفحات', 'Pages viewed')} error={err('pageCount')}>{(p) => <NumInput {...p} value={r.pageCount} onChange={(n) => onChange({ pageCount: n })} />}</Field>}
        {trigger === 'exit' && <p className="self-end pb-2 text-xs text-muted">{tx('في الجوال لا توجد نية مغادرة، فتظهر بعد تمرير ٥٠٪.', 'Phones have no exit intent: it opens after 50% scroll.')}</p>}
      </div>
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold text-fg">{tx('الصفحات', 'Pages')} <InfoHint>{tx('لا تظهر أبدًا في الدفع وصفحات الطلب والحساب.', 'Never on checkout, order or account pages.')}</InfoHint></legend>
        <div className="flex flex-wrap gap-2">
          {OVERLAY_PAGES.map((pg) => {
            const on = r.pages.includes(pg);
            return <button key={pg} type="button" aria-pressed={on} onClick={() => onChange({ pages: on ? r.pages.filter((x) => x !== pg) : [...r.pages, pg] })}
              className={cn('h-9 rounded-xl border px-3 text-[13px] font-semibold', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-muted hover:text-fg')}>{names[pg]}</button>;
          })}
        </div>
        {err('pages') && <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">{err('pages')}</p>}
      </fieldset>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div className="space-y-1.5"><p className="text-[13px] font-semibold text-fg">{tx('الجهاز', 'Device')}</p>
          <Segmented label={tx('الجهاز', 'Device')} value={r.device} onChange={(v) => onChange({ device: v })} options={[{ value: 'all', label: tx('الكل', 'All') }, { value: 'desktop', label: tx('كمبيوتر', 'Desktop') }, { value: 'mobile', label: tx('جوال', 'Phone') }]} /></div>
        <div className="space-y-1.5"><p className="flex items-center gap-1 text-[13px] font-semibold text-fg">{tx('الزوار', 'Visitors')}<InfoHint>{tx('العائد: زار المتجر من هذا المتصفح في زيارة سابقة.', 'Returning: visited the store from this browser in an earlier visit.')}</InfoHint></p>
          <Segmented label={tx('الزوار', 'Visitors')} value={r.audience} onChange={(v) => onChange({ audience: v })} options={[{ value: 'all', label: tx('الكل', 'All') }, { value: 'new', label: tx('جدد', 'New') }, { value: 'returning', label: tx('عائدون', 'Returning') }]} /></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={<>{tx('قيمة الحقيبة من (ر.س)', 'Bag value from (SAR)')}<InfoHint>{tx('٠ = أي قيمة', '0 = any value')}</InfoHint></>} error={err('minCart')}>{(p) => <NumInput {...p} value={Math.round(r.minCart / 100)} onChange={(n) => onChange({ minCart: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
        <Field label={<>{tx('تظهر للزائر مرة كل (أيام)', 'Show a visitor once every (days)')}<InfoHint>{tx('٠ = مرة في كل زيارة.', '0 = once per visit.')}</InfoHint></>} error={err('cap')}>{(p) => <NumInput {...p} value={r.capDays} onChange={(n) => onChange({ capDays: n })} />}</Field>
      </div>
    </div>
  );
}
