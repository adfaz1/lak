// Compare products settings (`#/dashboard/apps/free/compare`): how many products, which rows, identical rows hidden,
// the button on product cards. Results: products with custom fields to compare (real) and shopper use this session
// (simulated). The compare page lives at /store/compare.
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Card, CardHeader, InfoHint, LinkButton, Segmented, useTx } from '../../../../ds/ui';
import { Checkbox } from '../../../../ds/kit';
import { useCatalog } from '../../../storefront/data';
import { colorInfo } from '../../../storefront/domain';
import { COMPARE_DEFAULTS, COMPARE_ROWS, compareProblems, compareTable, type CompareError, type CompareRow, type CompareSettings } from './compare-model';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import { countOf, productAppsLog } from './product-runtime';
import type { FreeAppId } from './registry';

export default function CompareScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<CompareSettings>(id, COMPARE_DEFAULTS, compareProblems);
  const s = d.draft;
  const errs = d.errs as CompareError[];
  const store = useCatalog();
  const log = storeAppsLog.use();
  const plog = productAppsLog.use();
  const rowName: Record<CompareRow, string> = { price: tx('السعر', 'Price'), stock: tx('التوفر', 'Availability'), colors: tx('الألوان', 'Colours'), sizes: tx('المقاسات', 'Sizes'), brand: tx('العلامة التجارية', 'Brand'), attrs: tx('حقول المنتج المخصصة', 'Custom product fields'), weight: tx('الوزن', 'Weight'), returns: tx('قابلية الإرجاع', 'Returnable') };
  const withFields = store.filter((p) => (p.x?.attrs.length ?? 0) > 0).length;
  const sample = store.filter((p) => p.cat === store[0]?.cat).slice(0, 2);
  const rows = sample.length ? compareTable(sample, s) : [];

  const results = (
    <Results items={[
      { label: tx('منتجات بحقول للمقارنة', 'Products with fields to compare'), value: `${withFields}/${store.length}`, hint: tx('كلما أضفت حقولًا مخصصة (الخامة، الحجم…) صارت المقارنة أنفع', 'The more custom fields (fabric, volume…), the more useful comparing is') },
      { label: tx('إضافات للمقارنة', 'Adds to compare'), value: countOf(plog, 'compare', 'add'), sim: true },
      { label: tx('فتح صفحة المقارنة', 'Compare page views'), value: log.shown.compare ?? 0, sim: true },
      { label: tx('محاولات فوق الحد', 'Tries past the limit'), value: countOf(plog, 'compare', 'full'), sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="cp-max">
        <CardHeader id="cp-max" title={tx('عدد المنتجات', 'How many products')} />
        <div className="space-y-3 px-5 pb-5">
          <Segmented label={tx('عدد المنتجات', 'How many products')} value={String(s.max) as '2' | '3' | '4'} onChange={(v) => d.set({ max: Number(v) })} options={[{ value: '2', label: '2' }, { value: '3', label: '3' }, { value: '4', label: '4' }]} />
          <ToggleRow label={tx('زر «قارن» على بطاقات المنتجات', '“Compare” button on product cards')} hint={tx('صفحة المنتج فيها الزر دائمًا', 'Product pages always have it')} checked={s.cards} onChange={(v) => d.set({ cards: v })} />
        </div>
      </Card>
      <Card aria-labelledby="cp-rows">
        <CardHeader id="cp-rows" title={tx('صفوف المقارنة', 'Rows to compare')} hint={<InfoHint>{tx('تُقرأ من بيانات منتجاتك. الصف الذي لا قيمة له في أي منتج لا يظهر.', 'Read from your product data. A row no product has a value for doesn’t show.')}</InfoHint>} />
        <ul className="divide-y divide-border px-5 pb-3">
          {COMPARE_ROWS.map((r) => (
            <li key={r}><label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm"><Checkbox checked={s.rows.includes(r)} onChange={(v) => d.set({ rows: v ? COMPARE_ROWS.filter((x) => x === r || s.rows.includes(x)) : s.rows.filter((x) => x !== r) })} label={rowName[r]} />{rowName[r]}</label></li>
          ))}
        </ul>
        {errs.includes('rows') && <p className="px-5 pb-4 text-xs font-medium text-red-600 dark:text-red-400">{tx('اختر صفًا واحدًا على الأقل', 'Choose at least one row')}</p>}
        <div className="px-5 pb-5"><ToggleRow label={tx('أخفِ الصفوف المتطابقة', 'Hide identical rows')} checked={s.onlyDiff} onChange={(v) => d.set({ onlyDiff: v })} /></div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page="/compare" note={tx('من منتجين حقيقيين في متجرك.', 'From two real products in your store.')}>
      {rows.length ? (
        <table className="w-full table-fixed text-[12px]">
          <thead><tr><td className="w-24" />{sample.map((p) => <th key={p.id} scope="col" className="px-1 pb-2 text-start font-semibold">{p.name[lang]}</th>)}</tr></thead>
          <tbody>{rows.slice(0, 6).map((r) => <tr key={r.id} className="border-t border-border"><th scope="row" className="py-1.5 text-start font-medium text-muted">{r.label[lang]}</th>{r.cells.map((c, i) => <td key={i} className="px-1 py-1.5">{c.kind === 'price' ? (c.from / 100).toLocaleString('en-US') : c.kind === 'stock' ? (c.state === 'in' ? tx('متوفر', 'In stock') : c.state === 'low' ? tx('محدود', 'Few left') : tx('نفد', 'Sold out')) : c.kind === 'bool' ? (c.value ? '✓' : '—') : c.kind === 'list' ? c.values.map((v) => (c.of === 'colors' ? colorInfo(v).name[lang] : v)).join('، ') || '—' : c.value?.[lang] ?? '—'}</td>)}</tr>)}</tbody>
        </table>
      ) : <p className="py-10 text-center text-sm text-muted">{tx('لا صفوف لعرضها', 'No rows to show')}</p>}
      <div className="mt-3"><LinkButton size="sm" variant="secondary" href={link('/store/compare')}>{tx('افتح صفحة المقارنة', 'Open the compare page')}</LinkButton></div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.includes('rows') ? tx('اختر صفًا واحدًا على الأقل', 'Choose at least one row') : undefined} />
    </>
  );
}
