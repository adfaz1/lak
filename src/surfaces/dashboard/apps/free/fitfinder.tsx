// Size advisor settings (`#/dashboard/apps/free/fitfinder`): which chart measurements to ask, larger or smaller between
// sizes, show the chart. It reads the size charts in Products → Options → Size charts. Results: products covered by an
// active chart (real) and advisor use this session (simulated).
import { Ruler } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Card, CardHeader, InfoHint, LinkButton, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Checkbox } from '../../../../ds/kit';
import { catalogXStore } from '../../../merchant/stores';
import { useCatalog } from '../../../storefront/data';
import { FIT_DEFAULTS, chartRowKeys, fitProblems, type FitSettings } from './fitfinder-model';
import { FitForm } from './fitfinder-store';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { countOf, productAppsLog } from './product-runtime';
import type { FreeAppId } from './registry';

export default function FitScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<FitSettings>(id, FIT_DEFAULTS, fitProblems);
  const s = d.draft;
  const charts = catalogXStore.use().charts.filter((c) => c.active);
  const keys = chartRowKeys(charts);
  const store = useCatalog();
  const plog = productAppsLog.use();
  const sized = store.filter((p) => p.sizes.length > 1 && p.x?.type !== 'booking');
  const covered = sized.filter((p) => p.x?.chart).length;
  const chartsHref = link('/dashboard/products/options', { tab: 'sizes' });

  const results = (
    <Results items={[
      { label: tx('منتجات لها جدول مقاسات', 'Products with a size chart'), value: `${covered}/${sized.length}`, hint: tx('من المنتجات التي لها أكثر من مقاس', 'Of products with more than one size') },
      { label: tx('جداول نشطة', 'Active charts'), value: charts.length },
      { label: tx('فتح «اعرف مقاسك»', '“Find my size” opens'), value: countOf(plog, 'fitfinder', 'open'), sim: true },
      { label: tx('اختيار المقاس المقترح', 'Suggested size chosen'), value: countOf(plog, 'fitfinder', 'suggest'), sim: true },
    ]} />
  );

  const settings = !charts.length ? (
    <Alert tone="warn" title={tx('لا جدول مقاسات نشط', 'No active size chart')} action={<LinkButton size="sm" href={chartsHref}>{tx('أنشئ جدولًا', 'Create a chart')}</LinkButton>}>{tx('المساعد يقترح المقاس من جداولك فقط، فلن يظهر حتى تضيف جدولًا.', 'The advisor only uses your charts, so it won’t show until you add one.')}</Alert>
  ) : (
    <>
      <Card aria-labelledby="ff-rows">
        <CardHeader id="ff-rows" title={tx('القياسات التي يُسأل عنها العميل', 'Measurements the shopper enters')} hint={<InfoHint>{tx('من صفوف جداولك. بلا اختيار = أول صف في كل جدول.', 'From your charts’ rows. None chosen = the first row of each chart.')}</InfoHint>}
          action={<LinkButton size="sm" variant="secondary" href={chartsHref}><Ruler className="size-4" aria-hidden="true" />{tx('الجداول', 'Charts')}</LinkButton>} />
        <ul className="divide-y divide-border px-5 pb-3">
          {keys.map((k) => <li key={k.key}><label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm"><Checkbox checked={s.rows.includes(k.key)} onChange={(v) => d.set({ rows: v ? [...s.rows, k.key] : s.rows.filter((x) => x !== k.key) })} label={k.label[lang]} />{k.label[lang]}</label></li>)}
        </ul>
      </Card>
      <Card aria-labelledby="ff-between">
        <CardHeader id="ff-between" title={tx('بين مقاسين', 'Between two sizes')} />
        <div className="space-y-3 px-5 pb-5">
          <Segmented label={tx('بين مقاسين', 'Between two sizes')} value={s.between} onChange={(v) => d.set({ between: v })} options={[{ value: 'larger', label: tx('اقترح الأكبر', 'Suggest the larger') }, { value: 'smaller', label: tx('اقترح الأصغر', 'Suggest the smaller') }]} />
          <ToggleRow label={tx('اعرض الجدول كاملًا تحت النتيجة', 'Show the full chart under the result')} checked={s.showChart} onChange={(v) => d.set({ showChart: v })} />
          <p className="text-xs text-muted">{tx('يقول المساعد دائمًا إن الاقتراح تقديري، ولا يقترح شيئًا خارج حدود الجدول.', 'The advisor always says it is an estimate and never suggests outside the chart.')}</p>
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('اعرف مقاسك', 'Find my size')} note={tx('جرّب القياسات هنا؛ النتيجة من جدولك الحقيقي.', 'Try measurements here; the result comes from your real chart.')}>
      {charts[0] ? <FitForm key={JSON.stringify(s)} chart={charts[0]} s={s} sizes={charts[0].sizes} /> : <p className="py-10 text-center text-sm text-muted">{tx('أضف جدول مقاسات للمعاينة', 'Add a size chart to preview')}</p>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} />
    </>
  );
}
