// Side cart settings (`#/dashboard/apps/free/sidecart`): when the drawer opens (after every add, or only from the bag
// icon), suggestions on/off (from the recommendations model), the order note, and the merchant's own trust lines.
// Free-delivery progress and suggestions read existing data (bar app / shipping zones, real orders); nothing invented.
// Results: drawer opens, checkout clicks and suggestions added in this session, and orders that contain them.
import { useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, Money, Segmented, useTx } from '../../../../ds/ui';
import { Field, Input, Switch } from '../../../../ds/kit';
import { ordersStore, productsStore, settingsStore } from '../../../merchant/stores';
import { useCatalog } from '../../../storefront/data';
import { freeDeliveryOffer } from '../../../storefront/bridge';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { MAX_TRUST, SIDECART_DEFAULTS, TRUST_LEN, sidecartProblems, sidecartStats, type SideCartError, type SideCartSettings } from './sidecart-model';
import { SideCartPreview, sidecartLog, suggestRevenue } from './sidecart-store';
import { coPurchases, topPairs, UPSELL_DEFAULTS } from './upsell-model';
import { settingsOf } from './store-runtime';

export default function SideCartScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<SideCartSettings>(id, SIDECART_DEFAULTS, sidecartProblems);
  const s = d.draft;
  const errs = d.errs as SideCartError[];
  const apps = freeAppsStore.use();
  const zones = settingsStore.use().zones;
  const orders = ordersStore.use();
  const products = productsStore.use();
  const store = useCatalog();
  const events = sidecartLog.use().events;
  const st = sidecartStats(events);
  const rev = suggestRevenue(events, orders);
  const barOn = isOn(apps, 'bar');
  const upOn = isOn(apps, 'upsell');
  const low = freeDeliveryOffer(zones);
  const upS = upOn ? settingsOf(apps, 'upsell', UPSELL_DEFAULTS) : UPSELL_DEFAULTS;
  const co = useMemo(() => coPurchases(orders, products), [orders, products]);
  const pairs = topPairs(co, upS.minSupport, 100).length;
  const sample = store.find((p) => p.variants.some((v) => v.stock > 0));
  const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}${lang === 'ar' ? '٪' : '%'}`);
  const errText: Record<SideCartError, string> = {
    trustEmpty: tx('احذف السطر الفارغ أو اكتبه', 'Fill in or delete the empty line'),
    trustLong: tx(`كل سطر حتى ${TRUST_LEN} حرفًا`, `Each line up to ${TRUST_LEN} characters`),
    trustMany: tx(`حتى ${MAX_TRUST} أسطر`, `Up to ${MAX_TRUST} lines`),
  };
  const setTrust = (i: number, v: string) => d.set({ trust: s.trust.map((x, j) => (j === i ? v : x)) });

  const results = (
    <Results items={[
      { label: tx('مرات فتح السلة', 'Drawer opens'), value: st.opens, hint: tx(`بعد الإضافة ${st.byAdd} · من أيقونة الحقيبة ${st.byIcon}`, `After adding ${st.byAdd} · from the bag icon ${st.byIcon}`), sim: true },
      { label: tx('نقرات إتمام الشراء', 'Checkout clicks'), value: st.checkouts, hint: tx(`نسبة من مرات الفتح: ${pct(st.checkoutRate)}`, `Share of opens: ${pct(st.checkoutRate)}`), sim: true },
      { label: tx('اقتراحات أُضيفت', 'Suggestions added'), value: st.suggested, sim: true },
      { label: tx('طلبات تضمّنتها', 'Orders that included them'), value: <>{rev.orders}{rev.revenue > 0 && <span className="text-sm font-normal text-muted">· <Money v={rev.revenue} /></span>}</>, hint: tx('طلبات إلكترونية بعد الإضافة خلال ٧ أيام فيها المنتج المضاف', 'Online orders within 7 days of the add that contain the added product'), sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="sc-open">
        <CardHeader id="sc-open" title={tx('متى تفتح السلة الجانبية', 'When the side cart opens')} />
        <div className="space-y-3 px-5 pb-5">
          <Segmented label={tx('متى تفتح', 'Opens')} value={s.open} onChange={(v) => d.set({ open: v })} options={[{ value: 'add', label: tx('بعد كل إضافة للحقيبة', 'After every add to bag') }, { value: 'icon', label: tx('من أيقونة الحقيبة فقط', 'Only from the bag icon') }]} />
          <p className="text-xs text-muted">{s.open === 'add'
            ? tx('تفتح من جهة البداية عند الإضافة من صفحة المنتج أو الاقتراحات أو الزر الثابت، ولا تفتح في صفحتي الحقيبة والدفع ولا فوق نافذة منبثقة ظاهرة.', 'Slides in after adding from a product page, suggestions or the sticky button; never on the bag or checkout pages, and never over a pop-up that is showing.')
            : tx('الإضافة لا تفتح شيئًا؛ أيقونة الحقيبة في رأس المتجر تفتح السلة الجانبية بدل الانتقال لصفحة الحقيبة.', 'Adding opens nothing; the bag icon in the store header opens the side cart instead of the bag page.')}</p>
        </div>
      </Card>
      <Card aria-labelledby="sc-what">
        <CardHeader id="sc-what" title={tx('ما يظهر داخلها', 'What it shows')} />
        <ul className="divide-y divide-border px-5 pb-3">
          <li className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0 text-sm text-fg">{tx('حتى ٣ اقتراحات بإضافة بضغطة', 'Up to 3 one-tap suggestions')} <InfoHint>{tx('من «منتجات مقترحة وتُشترى معًا»: ما يُشترى فعلًا مع ما في الحقيبة، ومتوفر الآن فقط.', 'From “Recommendations”: what is really bought with the bag’s items, in stock only.')}</InfoHint>
              <span className="mt-1 block text-xs text-muted">{upOn ? tx(`بإعدادات تطبيق الاقتراحات (حد ${upS.minSupport} طلبات، واختياراتك اليدوية)`, `Using the Recommendations app’s settings (min ${upS.minSupport} orders, your manual picks)`) : tx(`بالإعدادات الافتراضية (${upS.minSupport} طلبات مشتركة على الأقل)`, `With default rules (at least ${upS.minSupport} shared orders)`)} · {tx(`${pairs} زوجًا مؤهلًا الآن`, `${pairs} qualifying pairs now`)}</span></span>
            <Switch checked={s.suggest} onChange={(v) => d.set({ suggest: v })} label={tx('الاقتراحات', 'Suggestions')} />
          </li>
          <li className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0 text-sm text-fg">{tx('ملاحظة على الطلب', 'Order note')}<span className="mt-1 block text-xs text-muted">{tx('تصلك مع عنوان التوصيل في الطلب.', 'Reaches you with the delivery address on the order.')}</span></span>
            <Switch checked={s.note} onChange={(v) => d.set({ note: v })} label={tx('ملاحظة على الطلب', 'Order note')} />
          </li>
          <li className="flex items-center justify-between gap-3 py-3">
            <span className="min-w-0 text-sm text-fg">{tx('التقدّم نحو الشحن المجاني', 'Free-delivery progress')}
              <span className="mt-1 block text-xs text-muted">{barOn ? tx('من تطبيق «شريط الشحن المجاني»: حد منطقة العميل عند معرفة مدينته', 'From the free-shipping bar app: the shopper’s zone amount once their city is known') : low ? tx('من إعدادات الشحن (أقل حد للشحن المجاني)', 'From shipping settings (the lowest free-delivery amount)') : tx('لا يظهر: لم تحدد مبلغًا للشحن المجاني', 'Hidden: no free-delivery amount is set')}</span></span>
            {low ? <Money v={low.from} className="shrink-0 text-sm font-semibold" /> : <a className="shrink-0 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/settings/shipping')}>{tx('الشحن', 'Shipping')}</a>}
          </li>
        </ul>
      </Card>
      <Card aria-labelledby="sc-trust">
        <CardHeader id="sc-trust" title={tx('أسطر الثقة', 'Trust lines')} hint={<InfoHint>{tx('اكتب ما تلتزم به فعلًا (الاسترجاع، طرق الدفع، مدة التوصيل). تظهر كما كتبتها ولا نضيف شيئًا من عندنا.', 'Write what you really commit to (returns, payment, delivery time). Shown exactly as written; we add nothing.')}</InfoHint>}
          action={<Badge tone="gray">{s.trust.length}/{MAX_TRUST}</Badge>} />
        <div className="space-y-2 px-5 pb-5">
          {s.trust.length === 0 && <p className="text-sm text-muted">{tx('لا أسطر بعد — لن يظهر هذا القسم للعميل.', 'No lines yet — the section stays hidden.')}</p>}
          {s.trust.map((x, i) => (
            <div key={i} className="flex items-start gap-2">
              <Field label={tx(`السطر ${i + 1}`, `Line ${i + 1}`)} className="min-w-0 flex-1" error={x.trim().length > TRUST_LEN ? errText.trustLong : null}>
                {(p) => <Input {...p} value={x} maxLength={TRUST_LEN + 20} onChange={(e) => setTrust(i, e.target.value)} placeholder={tx('مثال: استرجاع خلال ٧ أيام من الاستلام', 'e.g. Returns within 7 days of delivery')} />}
              </Field>
              <Button variant="ghost" size="sm" className="mt-7" onClick={() => d.set({ trust: s.trust.filter((_, j) => j !== i) })} aria-label={tx(`احذف السطر ${i + 1}`, `Delete line ${i + 1}`)}><Trash2 className="size-4" aria-hidden="true" /></Button>
            </div>
          ))}
          {s.trust.length < MAX_TRUST && <Button variant="secondary" size="sm" onClick={() => d.set({ trust: [...s.trust, ''] })}><Plus className="size-4" aria-hidden="true" />{tx('أضف سطرًا', 'Add a line')}</Button>}
          {errs.includes('trustMany') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.trustMany}</p>}
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة منتج', 'Product page')} note={tx('بمنتج حقيقي من متجرك وحد الشحن المجاني من إعداداتك.', 'With a real product from your store and your free-delivery amount.')}>
      <div className="flex min-h-72 justify-end bg-black/30 p-2" dir="ltr">
        <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="w-full max-w-[300px]"><SideCartPreview s={s} p={sample} th={low} /></div>
      </div>
      <p className="mt-2 text-xs text-muted"><a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/store/c/all')} target="_blank" rel="noopener">{tx('جرّبها في المتجر', 'Try it in the store')}</a> · {tx('على الجوال تظهر من الأسفل.', 'On phones it rises from the bottom.')}</p>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
