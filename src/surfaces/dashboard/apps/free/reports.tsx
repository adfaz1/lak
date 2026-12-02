// Scheduled reports (`#/dashboard/apps/free/reports`): pick the numbers, how often and to whom, see the exact email
// with this period's real numbers and the change from the period before, save, and send a test. Sending is simulated:
// each run is recorded with the numbers it carried.
import { useMemo, useState } from 'react';
import { CalendarClock, Mail, Send } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { formatInt, formatMoney } from '../../../../core/format';
import { cartsStore, currentActor, levelsStore, logAction, ordersStore, settingsStore } from '../../../merchant/stores';
import { Button, Card, CardHeader, EmptyState, InfoHint, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Checkbox, Field, Input, SaveBar, Select, Simulated, useToast } from '../../../../ds/kit';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates } from './store-kit';
import { HOURS, Stat, Stats, hourLabel, useAppForm } from './integrations-ui';
import {
  MAX_RECIPIENTS, METRICS, METRIC_LABEL, MONEY, REPORT_DEFAULTS, change, nextRunId, nextSend, numbers, parseRecipients, periodFor, previous, reportErrors, riyadhDay,
  type Freq, type MetricId, type Numbers, type Period, type ReportSettings,
} from './reports-model';

type Form = Pick<ReportSettings, 'metrics' | 'freq' | 'hour' | 'recipients' | 'lang'> & Record<string, unknown>;

export default function Reports({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const all = settingsOf<ReportSettings>(freeAppsStore.use(), id, REPORT_DEFAULTS);
  const base: Form = { metrics: all.metrics, freq: all.freq, hour: all.hour, recipients: all.recipients, lang: all.lang };
  const f = useAppForm<Form>(id, base, { ar: 'إعدادات التقارير المجدولة', en: 'Scheduled report settings' });
  const d = f.draft;
  const owner = settingsStore.use().store;
  const [text, setText] = useState(() => d.recipients.join(', '));
  const [key, setKey] = useState(0);
  const errs = reportErrors(d);
  const orders = ordersStore.use(), carts = cartsStore.use(), levels = levelsStore.use();
  const now = Date.now();
  const period = periodFor(d.freq, now);
  const prev = previous(period, d.freq);
  const cur = useMemo(() => numbers(orders, carts, levels, period, now), [orders, carts, levels, period.from, period.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const before = useMemo(() => numbers(orders, carts, levels, prev, now), [orders, carts, levels, prev.from, prev.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = nextSend(all.freq, all.hour, now);
  const savedOk = reportErrors(all).length === 0;

  const save = () => { if (!errs.length) f.commit({ ...d, recipients: parseRecipients(text) }, { ar: 'حفظ إعدادات التقارير المجدولة', en: 'Saved scheduled report settings' }); };
  const sendTest = () => {
    const sp = periodFor(all.freq, now);
    const n = numbers(orders, carts, levels, sp, now);
    const values: Partial<Record<MetricId, number>> = {};
    all.metrics.forEach((m) => { if (m !== 'top') values[m] = n.values[m]; });
    const run = { id: nextRunId(all.runs), at: new Date().toISOString(), by: currentActor().name, period: sp, to: all.recipients, kind: 'test' as const, values };
    saveAppSettings(id, { runs: [run, ...all.runs].slice(0, 30) });
    logAction('apps', { ar: `أرسل تقريرًا تجريبيًا إلى ${all.recipients.length} مستلمين (محاكاة)`, en: `Sent a test report to ${all.recipients.length} recipients (simulated)` }, { target: run.id });
    toast({ tone: 'ok', text: tx('سُجّل الإرسال التجريبي. لا يخرج بريد فعلي من هذه المعاينة.', 'Test recorded. No real email leaves this preview.') });
  };
  const toggle = (m: MetricId, on: boolean) => f.set({ metrics: on ? METRICS.filter((x) => x === m || d.metrics.includes(x)) : d.metrics.filter((x) => x !== m) });
  const E = (e: string) => f.dirty && errs.includes(e as never);

  return (
    <div className="space-y-4">
      <Card aria-labelledby="rp-res">
        <CardHeader id="rp-res" title={tx('النتائج', 'Results')} hint={<InfoHint>{tx('الإرسال محاكاة: يُسجَّل كل تقرير بأرقامه دون أن يخرج بريد.', 'Sending is simulated: each report is logged with its numbers, no email leaves.')}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('تقارير أُرسلت', 'Reports sent')} value={all.runs.length} />
            <Stat label={tx('المستلمون', 'Recipients')} value={all.recipients.length} />
            <Stat label={tx('الإرسال القادم', 'Next send')} value={savedOk ? <Ref>{riyadhDay(next)} {hourLabel(all.hour)}</Ref> : '—'} hint={tx('بتوقيت الرياض', 'Riyadh time')} />
            <Stat label={tx('أرقام في التقرير', 'Numbers in the report')} value={all.metrics.length} />
          </Stats>
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_440px]">
        <Card aria-labelledby="rp-set" className="min-w-0">
          <CardHeader id="rp-set" title={tx('ما يصلك ومتى', 'What you get and when')} />
          <div className="space-y-5 px-5 pb-5">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-fg">{tx('الأرقام', 'Numbers')}</legend>
              <div className="grid gap-2 sm:grid-cols-2">{METRICS.map((m) => <label key={m} className="flex cursor-pointer items-center gap-2 text-sm text-fg"><Checkbox label={METRIC_LABEL[m][lang]} checked={d.metrics.includes(m)} onChange={(v) => toggle(m, v)} /><span>{METRIC_LABEL[m][lang]}</span></label>)}</div>
              {E('metrics') && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{tx('اختر رقمًا واحدًا على الأقل', 'Pick at least one number')}</p>}
            </fieldset>
            <div className="flex flex-wrap items-end gap-3">
              <Segmented label={tx('التكرار', 'Frequency')} value={d.freq} onChange={(v) => f.set({ freq: v as Freq })} options={[{ value: 'daily', label: tx('يومي', 'Daily') }, { value: 'weekly', label: tx('أسبوعي (الأحد)', 'Weekly (Sun)') }, { value: 'monthly', label: tx('شهري (يوم ١)', 'Monthly (1st)') }]} />
              <Field label={tx('الساعة', 'Hour')} className="w-28">{(p) => <Select {...p} value={d.hour} onChange={(e) => f.set({ hour: Number(e.target.value) })}>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</Select>}</Field>
              <Field label={tx('لغة التقرير', 'Report language')} className="w-32">{(p) => <Select {...p} value={d.lang} onChange={(e) => f.set({ lang: e.target.value as 'ar' | 'en' })}><option value="ar">العربية</option><option value="en">English</option></Select>}</Field>
            </div>
            <Field key={key} label={tx('المستلمون', 'Recipients')} hint={tx(`حتى ${MAX_RECIPIENTS} عناوين، افصل بينها بفاصلة.`, `Up to ${MAX_RECIPIENTS} addresses, comma-separated.`)}
              error={E('recipients') ? tx('أضف بريدًا واحدًا على الأقل', 'Add at least one email') : E('email') ? tx('في القائمة بريد غير صحيح', 'The list has an invalid email') : E('tooMany') ? tx(`حتى ${MAX_RECIPIENTS} عناوين`, `Up to ${MAX_RECIPIENTS} addresses`) : null}>
              {(p) => <Input {...p} dir="ltr" placeholder={owner.email} value={text} onChange={(e) => { setText(e.target.value); f.set({ recipients: parseRecipients(e.target.value) }); }} />}
            </Field>
            {!d.recipients.length && <Button size="sm" variant="secondary" onClick={() => { setText(owner.email); f.set({ recipients: [owner.email] }); }}><Mail className="size-4" aria-hidden="true" />{tx(`استخدم بريد المتجر ${owner.email}`, `Use the store email ${owner.email}`)}</Button>}
            <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
              <Button variant="secondary" onClick={sendTest} disabled={!savedOk || f.dirty}><Send className="size-4" aria-hidden="true" />{tx('أرسل تقريرًا تجريبيًا الآن', 'Send a test report now')}</Button>
              <Simulated />
              {(f.dirty || !savedOk) && <span className="text-xs text-muted">{tx('احفظ الإعدادات أولًا', 'Save the settings first')}</span>}
            </div>
          </div>
        </Card>

        <div className="min-w-0 lg:sticky lg:top-20">
          <Card aria-labelledby="rp-pv">
            <CardHeader id="rp-pv" title={tx('معاينة البريد', 'Email preview')} hint={<InfoHint>{tx('أرقام حقيقية من متجرك للفترة التي سيغطيها التقرير.', 'Real numbers from your store for the period the report covers.')}</InfoHint>} />
            <div className="px-4 pb-4"><EmailPreview s={d} store={owner.name} period={period} cur={cur} before={before} /></div>
          </Card>
        </div>
      </div>

      <Card aria-labelledby="rp-log">
        <CardHeader id="rp-log" title={tx('سجل الإرسال', 'Send log')} action={<Simulated />} />
        <div className="px-5 pb-5">
          {!all.runs.length ? <EmptyState icon={<CalendarClock className="size-6" aria-hidden="true" />} title={tx('لم يُرسل تقرير بعد', 'No report sent yet')} /> : (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {all.runs.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <Ref>{r.id}</Ref><span className="text-muted">{r.kind === 'test' ? tx('تجريبي', 'Test') : tx('مجدول', 'Scheduled')}</span>
                  <span className="text-fg"><Ref>{r.period.from === r.period.to ? r.period.from : `${r.period.from} – ${r.period.to}`}</Ref></span>
                  <span className="min-w-0 truncate text-xs text-muted">→ <Ref>{r.to.join(', ')}</Ref></span>
                  <span className="ms-auto text-xs text-muted">{r.by} · <Ref>{r.at.slice(0, 16).replace('T', ' ')}</Ref></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <SaveBar dirty={f.dirty} saving={f.saving} onSave={save} onDiscard={() => { f.discard(); setText(all.recipients.join(', ')); setKey((k) => k + 1); }} error={f.dirty && errs.length ? tx('صحّح الحقول المعلّمة قبل الحفظ', 'Fix the marked fields before saving') : undefined} />
    </div>
  );
}

function EmailPreview({ s, store, period, cur, before }: { s: Form; store: string; period: Period; cur: Numbers; before: Numbers }) {
  const ar = s.lang === 'ar';
  const t = (a: string, e: string) => (ar ? a : e);
  const fmt = (m: Exclude<MetricId, 'top'>, v: number) => (MONEY.includes(m) ? `${formatMoney(v)} ${t('ر.س', 'SAR')}` : formatInt(v));
  const range = period.from === period.to ? period.from : `${period.from} – ${period.to}`;
  const title = s.freq === 'daily' ? t('ملخص أمس', 'Yesterday’s summary') : s.freq === 'weekly' ? t('ملخص الأسبوع', 'Weekly summary') : t('ملخص الشهر', 'Monthly summary');
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-bg text-fg" dir={ar ? 'rtl' : 'ltr'} lang={s.lang} data-testid="report-email">
      <div className="space-y-0.5 border-b border-border bg-surface-2 px-4 py-2.5 text-xs text-muted">
        <p><span className="font-semibold">{t('إلى:', 'To:')}</span> <bdi dir="ltr">{s.recipients.join(', ') || '—'}</bdi></p>
        <p><span className="font-semibold">{t('الموضوع:', 'Subject:')}</span> {store} · {title} (<bdi dir="ltr">{range}</bdi>)</p>
      </div>
      <div className="space-y-3 p-4">
        <p className="text-base font-bold">{title}</p>
        {!s.metrics.length ? <p className="text-sm text-muted">{t('لا أرقام مختارة.', 'No numbers picked.')}</p> : (
          <table className="w-full text-sm">
            <tbody className="divide-y divide-border">
              {s.metrics.filter((m): m is Exclude<MetricId, 'top'> => m !== 'top').map((m) => {
                const c = change(cur.values[m], before.values[m]);
                const good = m === 'refunds' || m === 'carts' || m === 'lowStock' ? (c ?? 0) <= 0 : (c ?? 0) >= 0;
                return (
                  <tr key={m}>
                    <td className="py-1.5 text-muted">{METRIC_LABEL[m][s.lang]}</td>
                    <td className="py-1.5 text-end font-semibold tabular-nums"><bdi dir="ltr">{fmt(m, cur.values[m])}</bdi></td>
                    <td className={cn('w-16 py-1.5 text-end text-xs tabular-nums', c === null || m === 'lowStock' ? 'text-muted' : good ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-400')}><bdi dir="ltr">{m === 'lowStock' ? t('الآن', 'now') : c === null ? '—' : `${c > 0 ? '+' : ''}${c}%`}</bdi></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {s.metrics.includes('top') && (
          <div>
            <p className="mb-1 text-xs font-semibold text-muted">{METRIC_LABEL.top[s.lang]}</p>
            {cur.top.length ? <ol className="list-decimal space-y-0.5 ps-5 text-sm">{cur.top.map((x, i) => <li key={i}>{x.name[s.lang]} · <bdi dir="ltr">{x.units}</bdi> {t('قطعة', 'units')}</li>)}</ol> : <p className="text-sm text-muted">{t('لا مبيعات في الفترة.', 'No sales in the period.')}</p>}
          </div>
        )}
        <p className="border-t border-border pt-2 text-[11px] text-muted">{t('النسبة مقارنة بالفترة السابقة بنفس الطول. أرسلته «لك» بطلبك؛ عدّل أو أوقف التقرير من التطبيقات المجانية.', 'Change is against the previous period of the same length. Sent by LAK at your request; change or stop it in Free apps.')}</p>
      </div>
    </div>
  );
}
