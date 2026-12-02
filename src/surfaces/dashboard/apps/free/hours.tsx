// Hours & holidays (`#/dashboard/apps/free/hours`): weekly working hours, holiday ranges with a shopper message, and for
// each holiday whether orders keep coming in (prepared after it, with a notice) or pause. The store shows the bar and
// the «prepared on …» notice; pausing closes ordering only for the holiday's days.
import { Palmtree, Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { ordersStore } from '../../../merchant/stores';
import { placedAt } from '../../../merchant/ops';
import { Badge, Button, Card, CardHeader, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select } from '../../../../ds/kit';
import type { FreeAppId } from './registry';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { LabeledSwitch } from './integrations-ui';
import { storeAppsLog } from './store-runtime';
import {
  DAY_NAMES, HOURS_DEFAULTS, MESSAGE_MAX, activeHoliday, addDays, dispatchDay, holidayErrors, nextHolidayId, riyadhDay, storeState, weekErrors,
  type Holiday, type HoursSettings,
} from './hours-model';
import { dayMs } from './hours-store';

const TIMES = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const ORDER = [0, 1, 2, 3, 4, 5, 6];

function problems(s: HoursSettings, today: string): string[] {
  const w = weekErrors(s.week);
  return [...w.days.map((d) => `day${d}`), ...(w.none ? ['none'] : []), ...s.holidays.flatMap((h) => holidayErrors(h, s.holidays, today).map((e) => `${h.id}:${e}`))];
}

export default function HoursScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const now = Date.now();
  const today = riyadhDay(now);
  const d = useAppDraft<HoursSettings>(id, HOURS_DEFAULTS, (x) => problems(x, today));
  const s = d.draft;
  const errs = d.errs;
  const orders = ordersStore.use();
  const shown = storeAppsLog.use().shown.hours ?? 0;
  const saved = d.saved;
  const active = activeHoliday(saved, now);
  const upcoming = saved.holidays.filter((h) => h.from > today).sort((a, b) => a.from.localeCompare(b.from))[0];
  const during = orders.filter((o) => saved.holidays.some((h) => { const day = riyadhDay(placedAt(o, now)); return h.from <= day && day <= h.to; })).length;
  const next = dispatchDay(saved, now);
  const fmt = (day: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(dayMs(day));

  const setDay = (i: number, patch: Partial<HoursSettings['week'][number]>) => d.set({ week: s.week.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const setHol = (hid: string, patch: Partial<Holiday>) => d.set({ holidays: s.holidays.map((h) => (h.id === hid ? { ...h, ...patch } : h)) });
  const addHol = () => d.set({ holidays: [...s.holidays, { id: nextHolidayId(s.holidays), name: '', from: addDays(today, 1), to: addDays(today, 3), message: { ar: '', en: '' }, mode: 'accept' }] });

  // Preview: the live holiday, else the first one being edited, shown as if it were today.
  const pv = activeHoliday(s, now) ?? s.holidays[0] ?? null;
  const pvState = pv ? storeState({ ...s, holidays: [{ ...pv, from: today, to: pv.to < today ? today : pv.to }] }, now) : storeState(s, now);

  return (
    <AppLayout
      results={<Results items={[
        { label: tx('الآن', 'Now'), value: active ? <Badge tone="amber">{active.mode === 'pause' ? tx('إجازة · الطلبات موقوفة', 'Holiday · paused') : tx('إجازة · نستقبل الطلبات', 'Holiday · accepting')}</Badge> : <Badge tone="green">{tx('أيام عمل', 'Working days')}</Badge> },
        { label: tx('الإجازة القادمة', 'Next holiday'), value: upcoming ? <Ref>{upcoming.from}</Ref> : '—' },
        { label: tx('طلبات في أيام الإجازات', 'Orders on holiday days'), value: during, hint: tx('من سجل الطلبات للإجازات المحفوظة', 'From the order book for saved holidays') },
        { label: tx('مرات ظهور الشريط', 'Bar shown'), value: shown, sim: true },
      ]} />}
      settings={<>
        <Card aria-labelledby="hr-week">
          <CardHeader id="hr-week" title={tx('ساعات العمل الأسبوعية', 'Weekly working hours')} hint={tx(`بتوقيت الرياض. الطلب بعد الإغلاق يُجهَّز في يوم العمل التالي${next ? ` (الآن: ${fmt(next)})` : ''}.`, `Riyadh time. Orders after closing are prepared the next working day${next ? ` (now: ${fmt(next)})` : ''}.`)} />
          <ul className="divide-y divide-border px-5 pb-5">
            {ORDER.map((i) => {
              const x = s.week[i];
              const bad = errs.includes(`day${i}`);
              return (
                <li key={i} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="w-24 shrink-0"><LabeledSwitch checked={x.open} onChange={(v) => setDay(i, { open: v })} label={DAY_NAMES[i][lang]} /></span>
                  {x.open ? (
                    <span className="ms-auto flex items-center gap-2">
                      <Select aria-label={tx(`فتح ${DAY_NAMES[i].ar}`, `${DAY_NAMES[i].en} opens`)} aria-invalid={bad || undefined} className="h-9 w-24" value={x.from} onChange={(e) => setDay(i, { from: e.target.value })}>{TIMES.map((t) => <option key={t}>{t}</option>)}</Select>
                      <span className="text-muted">–</span>
                      <Select aria-label={tx(`إغلاق ${DAY_NAMES[i].ar}`, `${DAY_NAMES[i].en} closes`)} aria-invalid={bad || undefined} className="h-9 w-24" value={x.to} onChange={(e) => setDay(i, { to: e.target.value })}>{TIMES.map((t) => <option key={t}>{t}</option>)}</Select>
                    </span>
                  ) : <span className="ms-auto text-sm text-muted">{tx('مغلق', 'Closed')}</span>}
                  {bad && <span className="w-full text-xs text-red-700 dark:text-red-400">{tx('وقت الإغلاق بعد وقت الفتح', 'Closing must be after opening')}</span>}
                </li>
              );
            })}
          </ul>
          {errs.includes('none') && <div className="px-5 pb-5"><Alert tone="warn" title={tx('افتح يومًا واحدًا على الأقل', 'Open at least one day')} /></div>}
        </Card>

        <Card aria-labelledby="hr-hol">
          <CardHeader id="hr-hol" title={tx('الإجازات', 'Holidays')} hint={tx('حتى ٦٠ يومًا لكل إجازة، دون تداخل.', 'Up to 60 days each, no overlaps.')} action={<Button size="sm" variant="secondary" onClick={addHol}><Plus className="size-4" aria-hidden="true" />{tx('أضف إجازة', 'Add holiday')}</Button>} />
          <div className="space-y-3 px-5 pb-5">
            {!s.holidays.length && <p className="text-sm text-muted">{tx('لا إجازات. أضف إجازة العيد أو إجازتك السنوية.', 'No holidays. Add Eid or your annual leave.')}</p>}
            {s.holidays.map((h) => {
              const he = holidayErrors(h, s.holidays, today);
              const E = (k: string) => he.includes(k as never);
              const live = h.from <= today && today <= h.to;
              return (
                <fieldset key={h.id} className={cn('space-y-3 rounded-xl border p-3', live ? 'border-amber-400' : 'border-border')}>
                  <legend className="sr-only">{h.name || tx('إجازة', 'Holiday')}</legend>
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label={tx('الاسم', 'Name')} className="min-w-0 flex-1 basis-40" error={E('name') ? tx('اكتب اسمًا', 'Enter a name') : null}>{(p) => <Input {...p} value={h.name} placeholder={tx('إجازة عيد الفطر', 'Eid al-Fitr')} onChange={(e) => setHol(h.id, { name: e.target.value })} />}</Field>
                    <Field label={tx('من', 'From')} className="w-40" error={E('dates') ? tx('تاريخ غير صحيح', 'Invalid date') : E('overlap') ? tx('تتداخل مع إجازة أخرى', 'Overlaps another') : null}>{(p) => <Input {...p} type="date" value={h.from} onChange={(e) => setHol(h.id, { from: e.target.value })} />}</Field>
                    <Field label={tx('إلى', 'To')} className="w-40" error={E('order') ? tx('بعد تاريخ البداية', 'After the start') : E('past') ? tx('انتهت؛ احذفها', 'Already over; remove it') : E('long') ? tx('حتى ٦٠ يومًا', 'Up to 60 days') : null}>{(p) => <Input {...p} type="date" min={h.from} value={h.to} onChange={(e) => setHol(h.id, { to: e.target.value })} />}</Field>
                    <Button variant="ghost" size="sm" onClick={() => d.set({ holidays: s.holidays.filter((x) => x.id !== h.id) })} aria-label={tx(`احذف ${h.name || 'الإجازة'}`, `Remove ${h.name || 'holiday'}`)}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  </div>
                  <Segmented label={tx('الطلبات أثناء الإجازة', 'Orders during the holiday')} value={h.mode} onChange={(v) => setHol(h.id, { mode: v as Holiday['mode'] })} options={[{ value: 'accept', label: tx('استمر في الاستقبال، والتجهيز بعدها', 'Keep accepting, prepare after') }, { value: 'pause', label: tx('أوقف الطلبات', 'Pause orders') }]} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={tx('رسالة للعملاء (عربي)', 'Shopper message (Arabic)')} error={E('message') ? tx('اكتب رسالة بلغة واحدة على الأقل', 'Write it in at least one language') : E('messageLong') && h.message.ar.length > MESSAGE_MAX ? tx(`حتى ${MESSAGE_MAX} حرفًا`, `Up to ${MESSAGE_MAX} characters`) : null}>{(p) => <Input {...p} dir="rtl" value={h.message.ar} placeholder="كل عام وأنتم بخير" onChange={(e) => setHol(h.id, { message: { ...h.message, ar: e.target.value } })} />}</Field>
                    <Field label={tx('رسالة للعملاء (إنجليزي)', 'Shopper message (English)')} optional error={E('messageLong') && h.message.en.length > MESSAGE_MAX ? tx(`حتى ${MESSAGE_MAX} حرفًا`, `Up to ${MESSAGE_MAX} characters`) : null}>{(p) => <Input {...p} dir="ltr" value={h.message.en} placeholder="Eid Mubarak!" onChange={(e) => setHol(h.id, { message: { ...h.message, en: e.target.value } })} />}</Field>
                  </div>
                  {live && <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{tx('هذه الإجازة جارية الآن.', 'This holiday is on now.')}</p>}
                </fieldset>
              );
            })}
          </div>
        </Card>

        <Card aria-labelledby="hr-show" className="space-y-3 p-5">
          <h2 id="hr-show" className="font-semibold text-fg">{tx('ما يظهر في المتجر', 'What shows in the store')}</h2>
          <LabeledSwitch checked={s.bar} onChange={(v) => d.set({ bar: v })} label={tx('شريط «نحن في إجازة» أعلى كل الصفحات', '“We’re away” bar on every page')} />
          <LabeledSwitch checked={s.dispatchNote} onChange={(v) => d.set({ dispatchNote: v })} label={tx('موعد التجهيز في الحقيبة وإتمام الطلب', 'Preparation date in the bag and checkout')} />
        </Card>
        <AppSaveBar d={d} error={tx('صحّح الحقول المعلّمة قبل الحفظ', 'Fix the marked fields before saving')} />
      </>}
      preview={
        <PreviewFrame page={tx('الرئيسية', 'Home')} note={tx('تُعرض الإجازة الأولى كأنها اليوم.', 'The first holiday is shown as if it were today.')}>
          {pv ? (
            <div className="space-y-3">
              {s.bar && <div className="rounded-lg bg-amber-500/12 px-3 py-2 text-center text-[12px] text-amber-950 dark:text-amber-100">
                <Palmtree className="me-1 inline size-3.5" aria-hidden="true" />
                <span className="font-semibold">{tx(`نحن في إجازة حتى ${fmt(pv.to < today ? today : pv.to)}`, `We’re away until ${fmt(pv.to < today ? today : pv.to)}`)}</span>
                {(pv.message[lang] || pv.message.ar || pv.message.en) && <span> · {pv.message[lang] || pv.message.ar || pv.message.en}</span>}
                <span className="opacity-80"> · {pv.mode === 'pause' ? tx(`نستقبل الطلبات من ${fmt(pvState.reopens!)}`, `Ordering reopens ${fmt(pvState.reopens!)}`) : pvState.laterDay ? tx(`يُجهَّز طلبك ${fmt(pvState.laterDay)}`, `Prepared ${fmt(pvState.laterDay)}`) : ''}</span>
              </div>}
              <div className="grid grid-cols-2 gap-2" aria-hidden="true"><div className="h-20 rounded-lg bg-surface-2" /><div className="h-20 rounded-lg bg-surface-2" /></div>
              <div className="rounded-lg border border-border p-2 text-[12px]">
                {pv.mode === 'pause' ? <p className="text-amber-800 dark:text-amber-300">{tx('زر الإضافة للحقيبة معطّل حتى انتهاء الإجازة.', 'Add to bag is disabled until the holiday ends.')}</p>
                  : s.dispatchNote && pvState.laterDay ? <p>{tx(`في إتمام الطلب: «نحن في إجازة؛ يُجهَّز طلبك ابتداءً من ${fmt(pvState.laterDay)}».`, `At checkout: “We’re on holiday; your order is prepared from ${fmt(pvState.laterDay)}.”`)}</p> : <p className="text-muted">{tx('لا تنبيه في إتمام الطلب.', 'No checkout notice.')}</p>}
              </div>
            </div>
          ) : <p className="py-10 text-center text-sm text-muted">{tx('أضف إجازة لترى كيف تظهر.', 'Add a holiday to see how it looks.')}</p>}
        </PreviewFrame>
      } />
  );
}
