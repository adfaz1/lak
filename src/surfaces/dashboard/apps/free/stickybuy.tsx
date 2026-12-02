// Sticky buy button settings (`#/dashboard/apps/free/stickybuy`): what the phone bar shows and what its button does.
// It appears only on phones, after the page's own add-to-bag row scrolls away. Results: views and adds from the bar
// this session (simulated).
import { Smartphone } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Card, CardHeader, Segmented, useTx } from '../../../../ds/ui';
import { productsStore } from '../../../merchant/stores';
import { STICKY_DEFAULTS, stickyProblems, type StickySettings } from './stickybuy-model';
import { StickyBar } from './stickybuy-store';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import { countOf, productAppsLog } from './product-runtime';
import type { FreeAppId } from './registry';

export default function StickyScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<StickySettings>(id, STICKY_DEFAULTS, stickyProblems);
  const s = d.draft;
  const log = storeAppsLog.use();
  const plog = productAppsLog.use();
  const sample = productsStore.use().find((p) => p.status === 'active');
  const views = log.shown.stickybuy ?? 0;
  const adds = countOf(plog, 'stickybuy', 'add');

  const results = (
    <Results items={[
      { label: tx('ظهور الشريط', 'Bar views'), value: views, sim: true },
      { label: tx('إضافات من الشريط', 'Adds from the bar'), value: adds, sim: true },
      { label: tx('نسبة الإضافة', 'Add rate'), value: views ? `${Math.round((adds / views) * 100)}${lang === 'ar' ? '٪' : '%'}` : '—', sim: true },
      { label: tx('يظهر على', 'Shows on'), value: tx('الجوال فقط', 'Phones only') },
    ]} />
  );

  const settings = (
    <Card aria-labelledby="sb-what">
      <CardHeader id="sb-what" title={tx('الشريط', 'The bar')} />
      <div className="space-y-3 px-5 pb-5">
        <ToggleRow label={tx('اسم المنتج', 'Product name')} checked={s.showName} onChange={(v) => d.set({ showName: v })} />
        <ToggleRow label={tx('السعر', 'Price')} checked={s.showPrice} onChange={(v) => d.set({ showPrice: v })} />
        <div className="space-y-2 pt-1">
          <p className="text-[13px] font-semibold text-fg">{tx('عند الضغط', 'On tap')}</p>
          <Segmented label={tx('عند الضغط', 'On tap')} value={s.action} onChange={(v) => d.set({ action: v })} options={[{ value: 'add', label: tx('أضف للحقيبة', 'Add to bag') }, { value: 'buy', label: tx('اشترِ الآن', 'Buy now') }]} />
          <p className="text-xs text-muted">{s.action === 'buy' ? tx('يضيف المنتج ثم يفتح إتمام الطلب مباشرة.', 'Adds the item, then opens checkout.') : tx('يضيف المنتج ويبقى العميل في الصفحة.', 'Adds the item; the shopper stays on the page.')}</p>
        </div>
        <p className="flex gap-2 rounded-xl bg-surface-2 px-4 py-3 text-xs text-muted"><Smartphone className="size-4 shrink-0" aria-hidden="true" />{tx('إذا لم يختر العميل المقاس أو اللون، يعيده الزر إليه بدل الإضافة.', 'If no size or colour is chosen, the button takes the shopper back to it instead of adding.')}</p>
      </div>
    </Card>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة المنتج · جوال', 'Product page · phone')}>
      <div className="mx-auto flex h-72 w-56 flex-col overflow-hidden rounded-2xl border border-border bg-bg">
        <div className="flex-1 space-y-2 p-3" aria-hidden="true"><div className="h-24 rounded-md bg-surface-2" /><div className="h-3 w-3/4 rounded bg-surface-2" /><div className="h-3 w-1/2 rounded bg-surface-2" /></div>
        {sample && <StickyBar s={s} fixed={false} name={sample.name[lang]} price={sample.price} label={tx('أضف للحقيبة', 'Add to bag')} onClick={() => undefined} />}
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} />
    </>
  );
}
