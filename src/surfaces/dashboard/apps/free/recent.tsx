// Recently viewed settings (`#/dashboard/apps/free/recent`): how many, where, sold-out items. The list is kept only on
// each visitor's device (localStorage), so results are this session's row views and clicks (simulated), never a list
// per shopper.
import { History, ShieldCheck } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Card, CardHeader, InfoHint, useTx } from '../../../../ds/ui';
import { Field } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { RECENT_DEFAULTS, recentProblems, type RecentError, type RecentSettings } from './recent-model';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import { countOf, productAppsLog } from './product-runtime';
import type { FreeAppId } from './registry';

export default function RecentScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<RecentSettings>(id, RECENT_DEFAULTS, recentProblems);
  const s = d.draft;
  const errs = d.errs as RecentError[];
  const log = storeAppsLog.use();
  const plog = productAppsLog.use();
  const sample = productsStore.use().filter((p) => p.status === 'active').slice(0, Number.isFinite(s.max) ? Math.min(4, s.max) : 4);
  const errText: Record<RecentError, string> = { max: tx('من ٤ إلى ١٢ منتجًا', '4 to 12 products'), where: tx('اختر مكانًا واحدًا على الأقل', 'Choose at least one place') };

  const results = (
    <Results items={[
      { label: tx('ظهور القسم', 'Row views'), value: log.shown.recent ?? 0, sim: true },
      { label: tx('نقرات على منتج', 'Product clicks'), value: countOf(plog, 'recent', 'click'), sim: true },
      { label: tx('مسح القائمة', 'Lists cleared'), value: countOf(plog, 'recent', 'clear'), sim: true },
      { label: tx('بيانات الزوار عندك', 'Visitor data you hold'), value: tx('لا شيء', 'None'), hint: tx('القائمة في جهاز الزائر فقط', 'The list stays on the visitor’s device') },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="rc-what">
        <CardHeader id="rc-what" title={tx('القسم', 'The row')} />
        <div className="space-y-3 px-5 pb-5">
          <Field label={tx('عدد المنتجات المعروضة', 'Products shown')} error={errs.includes('max') ? errText.max : null} className="sm:max-w-xs">{(p) => <NumInput {...p} value={s.max} onChange={(n) => d.set({ max: n })} />}</Field>
          <ToggleRow label={tx('في الصفحة الرئيسية', 'On the home page')} checked={s.home} onChange={(v) => d.set({ home: v })} />
          <ToggleRow label={tx('في صفحة المنتج', 'On product pages')} hint={tx('دون المنتج المعروض نفسه', 'Without the product on screen')} checked={s.product} onChange={(v) => d.set({ product: v })} />
          {errs.includes('where') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.where}</p>}
          <ToggleRow label={tx('أخفِ المنتجات النافدة', 'Hide sold-out products')} checked={s.hideOut} onChange={(v) => d.set({ hideOut: v })} />
        </div>
      </Card>
      <Card aria-labelledby="rc-priv">
        <CardHeader id="rc-priv" title={tx('الخصوصية', 'Privacy')} hint={<InfoHint>{tx('لا يُرسل شيء لخوادم «لك» أو لك. يمسحها الزائر بزر «امسح القائمة» أو من متصفحه.', 'Nothing is sent to LAK or to you. Visitors clear it with “Clear list” or in their browser.')}</InfoHint>} />
        <p className="flex gap-2 px-5 pb-5 text-sm text-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />{tx('تُحفظ المنتجات التي شاهدها الزائر في متصفح جهازه فقط (حتى ٢٠ منتجًا لمدة ٣٠ يومًا).', 'Viewed products are saved in the visitor’s own browser only (up to 20, for 30 days).')}</p>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('الرئيسية', 'Home')}>
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><History className="size-4 text-muted" aria-hidden="true" />{tx('شاهدته مؤخرًا', 'Recently viewed')}</p>
      <ul className="grid grid-cols-2 gap-2">{sample.map((p) => <li key={p.id} className="rounded-lg bg-surface-2 p-2 text-xs"><span className="mb-1 block aspect-square rounded bg-border/50" aria-hidden="true" />{p.name[lang]}</li>)}</ul>
      <p className="mt-2 text-[11px] text-muted">{tx('مثال من منتجاتك؛ كل زائر يرى ما شاهده هو.', 'Example from your products; each visitor sees what they viewed.')}</p>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
