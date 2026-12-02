// Delivery slots settings (`#/dashboard/apps/free/slots`): windows with a capacity each, days ahead, lead time, closed
// weekdays, required or optional. Effect: a slot picker at checkout (full windows disabled); the chosen slot shows on
// the order page and the packing slip. Results: places booked over the coming days, from standing orders.
import { Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Button, Card, CardHeader, IconButton, InfoHint, Ref, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Switch } from '../../../../ds/kit';
import { ordersStore } from '../../../merchant/stores';
import { SLOT_DEFAULTS, bookedCounts, fillStats, openDays, slotProblems, type SlotError, type SlotSettings } from './slots-model';
import { isLive, orderAppsStore } from './checkout-apps';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import type { FreeAppId } from './registry';

const WEEK: [number, string, string][] = [[0, 'الأحد', 'Sun'], [1, 'الاثنين', 'Mon'], [2, 'الثلاثاء', 'Tue'], [3, 'الأربعاء', 'Wed'], [4, 'الخميس', 'Thu'], [5, 'الجمعة', 'Fri'], [6, 'السبت', 'Sat']];
const dayName = (date: string, lang: 'ar' | 'en') => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Riyadh' }).format(Date.parse(`${date}T12:00:00+03:00`));

export default function SlotsScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<SlotSettings>(id, SLOT_DEFAULTS, (x) => slotProblems(x).errs);
  const s = d.draft;
  const probs = slotProblems(s);
  const orders = ordersStore.use();
  const recs = orderAppsStore.use();
  const booked = bookedCounts(Object.values(recs), (ref) => isLive(ref, orders));
  const now = Date.now();
  const days = openDays(s, now, booked);
  const fill = fillStats(days);
  const upcomingAll = Object.values(recs).filter((r) => r.slot && isLive(r.ref, orders) && r.slot.key.split('|')[0] >= new Date(now + 3 * 3_600_000).toISOString().slice(0, 10)).sort((a, b) => a.slot!.key.localeCompare(b.slot!.key));
  const upcoming = upcomingAll.slice(0, 8);
  const errText: Record<SlotError, string> = {
    days: tx('من يوم إلى 14 يومًا', 'From 1 to 14 days'), lead: tx('من 0 إلى 72 ساعة', 'From 0 to 72 hours'), none: tx('أضف فترة واحدة على الأقل', 'Add at least one window'),
    time: tx('الوقت بصيغة 09:00', 'Time as 09:00'), order: tx('النهاية بعد البداية', 'End after start'), cap: tx('السعة من 1 إلى 500', 'Capacity from 1 to 500'),
    overlap: tx('الفترات متداخلة', 'Windows overlap'), allClosed: tx('اترك يومًا واحدًا مفتوحًا على الأقل', 'Leave at least one day open'),
  };
  const setWin = (wid: string, patch: Partial<SlotSettings['windows'][number]>) => d.set({ windows: s.windows.map((w) => (w.id === wid ? { ...w, ...patch } : w)) });
  const addWin = () => { const n = s.windows.reduce((m, w) => Math.max(m, Number(w.id.replace(/\D/g, '')) || 0), 0) + 1; d.set({ windows: [...s.windows, { id: `w${n}`, from: '18:00', to: '22:00', cap: 5 }] }); };

  const results = (
    <Results items={[
      { label: tx('مواعيد قادمة محجوزة', 'Upcoming booked slots'), value: upcomingAll.length, hint: tx('من الطلبات القائمة غير الملغاة', 'From standing, uncancelled orders') },
      { label: tx('الأماكن المحجوزة من الأيام المعروضة الآن', 'Places booked, days open now'), value: `${fill.booked} / ${fill.capacity}` },
      { label: tx('فترات ممتلئة', 'Full windows'), value: fill.fullWindows },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="sl-w">
        <CardHeader id="sl-w" title={tx('فترات التوصيل', 'Delivery windows')} hint={<InfoHint>{tx('السعة = أقصى عدد طلبات في الفترة كل يوم. الممتلئة تظهر معطّلة.', 'Capacity = most orders per window each day. Full windows show disabled.')}</InfoHint>}
          action={<Button size="sm" variant="secondary" onClick={addWin} disabled={s.windows.length >= 8}><Plus className="size-4" aria-hidden="true" />{tx('فترة', 'Window')}</Button>} />
        <ul className="space-y-2 px-5 pb-4">
          {s.windows.map((w, i) => (
            <li key={w.id} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 rounded-xl bg-surface-2 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5rem_auto]', probs.win[w.id] && 'ring-1 ring-red-500/60')}>
              <Field id={`sl-f-${w.id}`} label={tx('من', 'From')}>{(p) => <Input {...p} type="time" dir="ltr" value={w.from} onChange={(e) => setWin(w.id, { from: e.target.value })} />}</Field>
              <Field id={`sl-t-${w.id}`} label={tx('إلى', 'To')}>{(p) => <Input {...p} type="time" dir="ltr" value={w.to} onChange={(e) => setWin(w.id, { to: e.target.value })} />}</Field>
              <Field id={`sl-c-${w.id}`} label={tx('السعة', 'Capacity')} className="col-span-2 sm:col-span-1">{(p) => <NumInput {...p} value={w.cap} onChange={(n) => setWin(w.id, { cap: n })} />}</Field>
              <IconButton label={tx(`احذف الفترة ${i + 1}`, `Remove window ${i + 1}`)} onClick={() => d.set({ windows: s.windows.filter((x) => x.id !== w.id) })}><Trash2 className="size-4" aria-hidden="true" /></IconButton>
              {probs.win[w.id] && <p className="col-span-full text-xs font-medium text-red-600 dark:text-red-400">{errText[probs.win[w.id]]}</p>}
            </li>
          ))}
          {!s.windows.length && <li className="text-sm font-medium text-red-600 dark:text-red-400">{errText.none}</li>}
        </ul>
      </Card>
      <Card aria-labelledby="sl-d">
        <CardHeader id="sl-d" title={tx('الأيام', 'Days')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="sl-days" label={tx('أيام يمكن الحجز فيها', 'Days shoppers can book')} error={probs.errs.includes('days') ? errText.days : null}>{(p) => <NumInput {...p} value={s.days} onChange={(n) => d.set({ days: n })} />}</Field>
            <Field id="sl-lead" label={tx('مهلة التجهيز (ساعات)', 'Lead time (hours)')} hint={tx('أقرب فترة تبدأ بعد هذه المهلة', 'The earliest window starts after this')} error={probs.errs.includes('lead') ? errText.lead : null}>{(p) => <NumInput {...p} value={s.lead} onChange={(n) => d.set({ lead: n })} />}</Field>
          </div>
          <fieldset><legend className="mb-2 text-sm font-medium text-fg">{tx('أيام بلا توصيل', 'No-delivery days')}</legend>
            <div className="flex flex-wrap gap-2">{WEEK.map(([n, ar, en]) => (
              <label key={n} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-500/10">
                <input type="checkbox" className="size-4 accent-brand-600" checked={s.closed.includes(n)} onChange={(e) => d.set({ closed: e.target.checked ? [...s.closed, n] : s.closed.filter((x) => x !== n) })} />{lang === 'ar' ? ar : en}
              </label>
            ))}</div>
            {probs.errs.includes('allClosed') && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{errText.allClosed}</p>}
          </fieldset>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('اختيار الموعد إلزامي', 'A slot is required')}</span><Switch checked={s.required} onChange={(v) => d.set({ required: v })} label={tx('اختيار الموعد إلزامي', 'A slot is required')} /></label>
          <p className="text-xs text-muted">{tx('لا يظهر الاختيار للاستلام من الفرع أو للطلبات التي لا تُشحن.', 'Not asked for store pickup or orders with nothing to ship.')}</p>
        </div>
      </Card>
      <Card aria-labelledby="sl-up">
        <CardHeader id="sl-up" title={tx('المواعيد القادمة', 'Upcoming slots')} />
        {upcoming.length ? <ul className="divide-y divide-border px-5 pb-3 text-sm">{upcoming.map((r) => <li key={r.ref} className="flex items-center justify-between gap-3 py-2.5"><a className="font-medium text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${r.ref}`)}><Ref>#{r.ref}</Ref></a><span className="text-muted">{dayName(r.slot!.key.split('|')[0], lang)} · <bdi dir="ltr">{r.slot!.from}–{r.slot!.to}</bdi></span></li>)}</ul>
          : <p className="px-5 pb-5 text-sm text-muted">{tx('لا مواعيد محجوزة بعد.', 'No slots booked yet.')}</p>}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('إتمام الطلب', 'Checkout')} note={tx('السعة المتبقية حقيقية من الطلبات القائمة.', 'Places left are real, from standing orders.')}>
      {!days.length ? <p className="text-sm text-muted">{tx('لا فترات مفتوحة في الأيام القادمة.', 'No open windows in the coming days.')}</p> : (
        <div className="space-y-3">{days.slice(0, 3).map((dd) => (
          <div key={dd.date} className="space-y-1.5"><p className="text-xs font-semibold">{dayName(dd.date, lang)}</p>
            <div className="grid grid-cols-2 gap-1.5">{dd.windows.map((w) => (
              <span key={w.key} className={cn('rounded-lg border border-border px-2 py-1.5 text-xs', w.full && 'opacity-55')}><bdi dir="ltr" className="font-semibold tabular-nums">{w.from}–{w.to}</bdi><span className={cn('block', w.full ? 'text-red-700 dark:text-red-400' : 'text-muted')}>{w.full ? tx('ممتلئة', 'Full') : tx(`بقي ${w.left}`, `${w.left} left`)}</span></span>
            ))}</div>
          </div>
        ))}</div>
      )}
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={probs.errs.length ? errText[probs.errs[0]] : undefined} /></>);
}
