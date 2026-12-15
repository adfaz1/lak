// «خصّص التقرير»: the report builder screen. Settings live in the URL (so «احفظ العرض» and «شارك» keep them); results
// come from ./builder.ts with the same definitions as the reports, rendered through the shared chart and report table.
import { useMemo } from 'react';
import { BarChart3, Check, RotateCcw } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { formatMoney } from '../../../core/format';
import { Card, CardHeader, EmptyState, InfoHint, Segmented, cn, useTx } from '../../../ds/ui';
import { Alert, FilterChip, Select, Switch } from '../../../ds/kit';
import { CategoryBars, TrendChart } from '../../../ds/charts';
import { ReportTable } from './report-view';
import {
  B_METRICS, FILTER_KEYS, GROUPS, GROUP_LABEL, MAX_METRICS, builderTable, chartFor, filterOptions, isTime, metricDef, prevOf, readSpec, runBuilder, specQuery,
  type BMetric, type Bucket, type BuilderSpec, type ChartType, type FilterKey, type GroupBy,
} from './builder';
import { REPORT_LABEL, type Inputs, type ReportId } from './reports';
import type { CompareMode, Range } from './range';
import type { L } from '../../merchant/domain';

const LOC = { ar: 'ar-SA-u-nu-latn-ca-gregory', en: 'en-GB' } as const;
const fmt = (iso: string, lang: 'ar' | 'en', o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(LOC[lang], { ...o, timeZone: 'UTC' });
/** A bucket's name in both languages (CSV is written in the viewer's language). */
export function bucketLabel(b: Bucket, g: GroupBy): L {
  if (b.label) return b.label;
  const both = (f: (lang: 'ar' | 'en') => string): L => ({ ar: f('ar'), en: f('en') });
  if (g === 'month') return both((lg) => fmt(`${b.key}-01`, lg, { month: 'long', year: 'numeric' }));
  if (g === 'week' && b.from && b.to) return both((lg) => (b.from!.slice(0, 7) === b.to!.slice(0, 7)
    ? `${Number(b.from!.slice(8))}–${fmt(b.to!, lg, { day: 'numeric', month: 'short' })}`
    : `${fmt(b.from!, lg, { day: 'numeric', month: 'short' })} – ${fmt(b.to!, lg, { day: 'numeric', month: 'short' })}`));
  return both((lg) => fmt(b.key, lg, { day: 'numeric', month: 'short' }));
}

export function BuilderView({ query, inputs, range, cmp, compare, go }: {
  query: URLSearchParams; inputs: Inputs; range: Range; cmp: CompareMode; compare: Range | null; go: (o: Record<string, string | undefined>) => void;
}) {
  const tx = useTx();
  const { lang } = useLang();
  const spec = readSpec(query);
  const res = useMemo(() => runBuilder(inputs, spec, range, compare), [inputs, query.toString(), range.from, range.to, compare?.from, compare?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = useMemo(() => filterOptions(inputs), [inputs.orders, inputs.products]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (patch: Partial<BuilderSpec>) => go(specQuery({ ...spec, ...patch }));
  const toggle = (m: BMetric) => {
    const on = spec.metrics.includes(m);
    if (on && spec.metrics.length === 1) return;
    const metrics = on ? spec.metrics.filter((x) => x !== m) : [...spec.metrics, m];
    set({ metrics, chartMetric: metrics.includes(spec.chartMetric) ? spec.chartMetric : metrics[0] });
  };
  const chart = chartFor(spec);
  const cm = metricDef(spec.chartMetric);
  const money = (v: number) => `${formatMoney(v)} ${tx('ر.س', 'SAR')}`;
  const show = (v: number) => (cm.unit === 'money' ? money(v) : cm.unit === 'percent' ? `${v}%` : v.toLocaleString('en-US'));
  const label = (b: Bucket) => bucketLabel(b, spec.groupBy)[lang];
  const pts = res.rows.filter((b) => b.values[spec.chartMetric] !== null).map((b) => ({ key: b.key, label: label(b), value: b.values[spec.chartMetric] as number }));
  const prevPts = res.prev ? res.rows.map((_, i) => prevOf(res, spec, i)).filter((b): b is Bucket => !!b && b.values[spec.chartMetric] !== null).map((b) => ({ key: b.key, label: label(b), value: b.values[spec.chartMetric] as number })) : null;
  const sources = [...new Set(B_METRICS.map((m) => m.report))] as ReportId[];
  const meta = { from: range.from, to: range.to, cmp };
  const full = spec.metrics.length >= MAX_METRICS;

  return (
    <div className="space-y-6">
      <Card aria-labelledby="h-build">
        <CardHeader id="h-build" title={tx('إعدادات التقرير', 'Report settings')} hint={tx('كل رقم هنا بتعريف التقرير الذي جاء منه، ومجموع الفترة يساوي رقم ذلك التقرير.', 'Every number keeps the definition of the report it comes from; the period total equals that report’s number.')}
          action={<a href={`#/dashboard/analytics?${new URLSearchParams(Object.entries({ report: 'custom', period: query.get('period') ?? undefined, from: query.get('from') ?? undefined, to: query.get('to') ?? undefined }).filter(([, v]) => v) as [string, string][]).toString()}`}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300"><RotateCcw className="size-3.5" aria-hidden="true" />{tx('ابدأ من جديد', 'Start over')}</a>} />
        <div className="space-y-5 px-5 pb-5">
          <fieldset>
            <legend className="flex items-center gap-2 text-[13px] font-semibold text-fg">{tx('المؤشرات', 'Metrics')}<span className="text-xs font-medium text-muted tabular-nums">{tx(`${spec.metrics.length} من ${MAX_METRICS}`, `${spec.metrics.length} of ${MAX_METRICS}`)}</span></legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
              {sources.map((rid) => (
                <div key={rid} className={cn(rid === 'sales' && 'sm:col-span-2')}>
                  <p className="text-xs text-muted">{tx('من ', 'From ')}{REPORT_LABEL[rid][lang]}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {B_METRICS.filter((m) => m.report === rid).map((m) => {
                      const on = spec.metrics.includes(m.id);
                      const blocked = !on && full;
                      return (
                        <button key={m.id} type="button" aria-pressed={on} disabled={blocked} title={blocked ? tx('6 مؤشرات كحد أقصى', '6 metrics at most') : m.hint[lang]} onClick={() => toggle(m.id)}
                          className={cn('inline-flex h-8 items-center gap-1 rounded-full border px-3 text-[13px] font-medium transition-colors disabled:opacity-40', on ? 'border-brand-300 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-border bg-surface text-muted hover:text-fg')}>
                          {on && <Check className="size-3.5" aria-hidden="true" />}{m.label[lang]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-fg">
              {tx('التجميع حسب', 'Group by')}
              <Select className="h-10 w-44" value={spec.groupBy} onChange={(e) => set({ groupBy: e.target.value as GroupBy })}>
                <optgroup label={tx('الزمن', 'Time')}>{GROUPS.filter(isTime).map((g) => <option key={g} value={g}>{GROUP_LABEL[g][lang]}</option>)}</optgroup>
                <optgroup label={tx('البُعد', 'Dimension')}>{GROUPS.filter((g) => !isTime(g)).map((g) => <option key={g} value={g}>{GROUP_LABEL[g][lang]}</option>)}</optgroup>
              </Select>
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-fg">{tx('العرض', 'Show as')}</span>
              <Segmented label={tx('نوع العرض', 'Display')} value={chart} onChange={(v: ChartType) => set({ chart: v })}
                options={[...(isTime(spec.groupBy) ? [{ value: 'line' as ChartType, label: tx('خط', 'Line') }] : []), { value: 'bar', label: tx('أعمدة', 'Bars') }, { value: 'table', label: tx('جدول', 'Table') }]} />
            </div>
            <label className="flex h-10 items-center gap-2 text-[13px] font-semibold text-fg">
              <Switch checked={cmp !== 'off'} onChange={(v) => go({ cmp: v ? undefined : 'off' })} label={tx('قارن بفترة سابقة', 'Compare with an earlier period')} />
              {tx('قارن بفترة سابقة', 'Compare')}
            </label>
          </div>
          <div>
            <p className="flex items-center gap-1 text-[13px] font-semibold text-fg">{tx('الفلاتر', 'Filters')}<InfoHint>{tx('القناة والمدينة والناقل تخص الطلب. التصنيف يحسب قطع التصنيف فقط داخل الطلب.', 'Channel, city and carrier apply to the order. Category counts only the items of that category inside an order.')}</InfoHint></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {FILTER_KEYS.map((k: FilterKey) => (
                <FilterChip key={k} label={GROUP_LABEL[k][lang]} value={spec.filters[k][0] ?? ''} options={opts[k].map((o) => ({ value: o.key, label: o.label[lang] }))}
                  onChange={(v) => set({ filters: { ...spec.filters, [k]: v ? [v] : [] } })} />
              ))}
            </div>
          </div>
        </div>
      </Card>

      {res.notes.map((n, i) => <Alert key={i} tone="info">{n[lang]}</Alert>)}

      {chart !== 'table' && (
        <Card aria-labelledby="h-bchart">
          <CardHeader id="h-bchart" title={spec.metrics.length > 1 ? `${tx('حسب', 'By')} ${GROUP_LABEL[spec.groupBy][lang]}` : `${cm.label[lang]} · ${tx('حسب', 'by')} ${GROUP_LABEL[spec.groupBy][lang]}`} hint={cm.hint[lang]}
            action={spec.metrics.length > 1 ? (
              <Select aria-label={tx('المؤشر في الرسم', 'Metric in the chart')} className="h-9 w-auto max-w-[12rem]" value={spec.chartMetric} onChange={(e) => set({ chartMetric: e.target.value as BMetric })}>
                {spec.metrics.map((m) => <option key={m} value={m}>{metricDef(m).label[lang]}</option>)}
              </Select>
            ) : undefined} />
          <div className="px-5 pb-5">
            {pts.length === 0 ? <EmptyState icon={<BarChart3 className="size-6" aria-hidden="true" />} title={tx('لا بيانات لهذا المؤشر بهذه الإعدادات', 'No data for this metric with these settings')} />
              : isTime(spec.groupBy) ? <TrendChart type={chart === 'bar' ? 'bar' : 'area'} rtl={lang === 'ar'} money={cm.unit === 'money'} points={pts} compare={prevPts} format={show} keyLabel={GROUP_LABEL[spec.groupBy][lang]} />
                : <CategoryBars points={pts.slice(0, 12)} compare={prevPts} format={show} />}
            {!isTime(spec.groupBy) && pts.length > 12 && <p className="mt-3 text-xs text-muted">{tx(`أعلى 12 من ${pts.length}؛ الجدول فيه الكل.`, `Top 12 of ${pts.length}; the table has all.`)}</p>}
          </div>
        </Card>
      )}
      <ReportTable t={builderTable(res, spec, (b) => bucketLabel(b, spec.groupBy))} meta={meta} file="lak-custom-report" />
    </div>
  );
}
