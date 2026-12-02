// Size advisor in the online store (free app «fitfinder», only when installed and on). Next to the size picker of a
// product that has the merchant's size chart: «Find my size» asks for the measurements the merchant chose, suggests a
// size from that chart, and says plainly that it is an estimate. Choosing it selects the size on the page.
import { useEffect, useState } from 'react';
import { Ruler } from 'lucide-react';
import { Button, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Modal } from '../../../../ds/kit';
import type { SizeChart } from '../../../merchant/catalog-extras';
import { SizeChartBlock } from '../../products/storefront-parts';
import { freeAppsStore, isOn } from './registry';
import { FIT_DEFAULTS, askedRows, measure, suggest, type FitResult, type FitSettings } from './fitfinder-model';
import { countShown, settingsOf } from './store-runtime';
import { bump } from './product-runtime';

export function useFit(): FitSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'fitfinder') ? settingsOf(apps, 'fitfinder', FIT_DEFAULTS) : null;
}

/** The measurement form and the result (store dialog and dashboard preview). */
export function FitForm({ chart, s, sizes, onPick }: { chart: SizeChart; s: FitSettings; sizes: string[]; onPick?: (size: string) => void }) {
  const tx = useTx();
  const rows = askedRows(chart, s);
  const [vals, setVals] = useState<Record<number, string>>({});
  const input = Object.fromEntries(rows.map((i) => [i, measure(vals[i] ?? '')]));
  const r: FitResult = suggest(chart, input, s);
  const unit = chart.unit === 'cm' ? tx('سم', 'cm') : tx('إنش', 'in');
  const sold = r.kind === 'size' && sizes.some((x) => x.trim().toUpperCase() === r.size.trim().toUpperCase());
  return (
    <div className="space-y-4" data-free-app="fitfinder">
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((i) => {
          const bad = !!vals[i]?.trim() && !Number.isFinite(input[i]);
          return (
            <Field key={i} label={tx(`${chart.rows[i].label.ar} (${unit})`, `${chart.rows[i].label.en} (${unit})`)} error={bad ? tx('اكتب رقمًا، مثل ٩٦', 'Type a number, e.g. 96') : null}>
              {(p) => <Input {...p} inputMode="decimal" dir="ltr" value={vals[i] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [i]: e.target.value }))} />}
            </Field>
          );
        })}
      </div>
      <div role="status" aria-live="polite" className={cn('rounded-xl p-3 text-sm', r.kind === 'size' ? 'bg-brand-500/10' : 'bg-surface-2')}>
        {r.kind === 'incomplete' && <p className="text-muted">{tx('اكتب قياساتك لنقترح مقاسًا.', 'Enter your measurements for a suggestion.')}</p>}
        {r.kind === 'outside' && <p>{r.side === 'below' ? tx('قياسك أصغر من أصغر مقاس في الجدول؛ لا نستطيع الاقتراح.', 'Your measurement is below the smallest size in the chart; we can’t suggest one.') : tx('قياسك أكبر من أكبر مقاس في الجدول؛ لا نستطيع الاقتراح.', 'Your measurement is above the largest size in the chart; we can’t suggest one.')}</p>}
        {r.kind === 'size' && (
          <div className="space-y-1">
            <p className="text-base">{tx('المقاس المقترح تقديريًا:', 'Estimated size:')} <bdi className="text-lg font-bold">{r.size}</bdi></p>
            {r.between && <p className="text-[13px] text-muted">{s.between === 'larger' ? tx('قياسك بين مقاسين، فاقترحنا الأكبر.', 'You are between two sizes, so we suggest the larger.') : tx('قياسك بين مقاسين، فاقترحنا الأصغر.', 'You are between two sizes, so we suggest the smaller.')}</p>}
            {!sold && <p className="text-[13px] text-muted">{tx('هذا المقاس غير متاح في هذا المنتج.', 'This size isn’t offered for this product.')}</p>}
          </div>
        )}
      </div>
      <p className="text-xs text-muted">{tx('تقدير من جدول مقاسات المتجر وقياساتك فقط؛ قد يختلف المقاس حسب القَصّة والخامة.', 'An estimate from the store’s size chart and your measurements only; fit can vary with cut and fabric.')}</p>
      {s.showChart && <SizeChartBlock chart={chart} size={r.kind === 'size' ? r.size : undefined} />}
      {onPick && r.kind === 'size' && sold && <Button className="w-full" onClick={() => onPick(sizes.find((x) => x.trim().toUpperCase() === r.size.trim().toUpperCase())!)}>{tx(`اختر المقاس ${r.size}`, `Choose size ${r.size}`)}</Button>}
    </div>
  );
}

/** Product page: the link and the dialog. */
export function StoreFitFinder({ chart, sizes, onPick }: { chart?: SizeChart; sizes: string[]; onPick: (size: string) => void }) {
  const tx = useTx();
  const s = useFit();
  const [open, setOpen] = useState(false);
  const show = !!s && !!chart && askedRows(chart, s).length > 0;
  useEffect(() => { if (show) countShown('fitfinder', `fit:${location.hash.split('?')[0]}`); }, [show]);
  if (!show) return null;
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); bump('fitfinder', 'open'); }} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300" data-free-app="fitfinder">
        <Ruler className="size-4" aria-hidden="true" />{tx('اعرف مقاسك', 'Find my size')}
      </button>
      {open && (
        <Modal title={tx('اعرف مقاسك', 'Find my size')} description={tx('من جدول مقاسات المتجر', 'From the store’s size chart')} onClose={() => setOpen(false)}
          footer={<Button variant="secondary" onClick={() => setOpen(false)}>{tx('إغلاق', 'Close')}</Button>}>
          <FitForm chart={chart!} s={s!} sizes={sizes} onPick={(x) => { bump('fitfinder', 'suggest'); onPick(x); setOpen(false); }} />
        </Modal>
      )}
    </>
  );
}
