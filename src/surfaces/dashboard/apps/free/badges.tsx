// Product badges settings (`#/dashboard/apps/free/badges`): which badges, their real-data rules, and launch dates for
// «new». Results: how many store products carry each badge right now, from real stock, orders and prices.
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Button, Card, CardHeader, InfoHint, useTx } from '../../../../ds/ui';
import { Field, Input, Select, Switch } from '../../../../ds/kit';
import { ordersStore, productsStore } from '../../../merchant/stores';
import { riyadhToday } from '../../../merchant/catalog-extras';
import { useCatalog } from '../../../storefront/data';
import { BADGE_DEFAULTS, BADGE_ORDER, badgeFor, badgeProblems, type BadgeError, type BadgeKind, type BadgeSettings } from './badges-model';
import { BadgeChip, bestOf } from './badges-store';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import type { FreeAppId } from './registry';

export default function BadgesScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const today = riyadhToday();
  const d = useAppDraft<BadgeSettings>(id, BADGE_DEFAULTS, (x) => badgeProblems(x, today));
  const s = d.draft;
  const errs = d.errs as BadgeError[];
  const store = useCatalog();
  const products = productsStore.use();
  const orders = ordersStore.use();
  const ok = (n: number, def: number) => (Number.isFinite(n) ? n : def);
  const safe: BadgeSettings = { ...s, newDays: ok(s.newDays, 30), bestTop: ok(s.bestTop, 3), bestDays: ok(s.bestDays, 30), bestMin: ok(s.bestMin, 2), lowAt: ok(s.lowAt, 3) };
  const { units, best } = bestOf(orders, products, safe, Date.now());
  const kinds = store.map((p) => ({ p, k: badgeFor(p, safe, best, today) }));
  const count = (k: BadgeKind) => kinds.filter((x) => x.k === k).length;
  const [pick, setPick] = useState('');
  const [date, setDate] = useState(today);
  const name = (pid: string) => products.find((p) => p.id === pid)?.name[lang] ?? pid;
  const label: Record<BadgeKind, string> = { low: tx('قارب على النفاد', 'Almost gone'), best: tx('الأكثر مبيعًا', 'Best seller'), new: tx('جديد', 'New'), sale: tx('تخفيض', 'Sale') };
  const errText: Record<BadgeError, string> = { nothing: tx('فعّل شارة واحدة على الأقل', 'Turn on at least one badge'), newDays: tx('من ١ إلى ٩٠ يومًا', '1–90 days'), bestTop: tx('من ١ إلى ٢٠ منتجًا', '1–20 products'), bestDays: tx('من ٧ إلى ٣٦٥ يومًا', '7–365 days'), bestMin: tx('قطعة واحدة على الأقل', 'At least 1 unit'), lowAt: tx('من ١ إلى ٢٠ قطعة', '1–20 units'), date: tx('تاريخ الإضافة لا يكون في المستقبل', 'A launch date can’t be in the future') };
  const err = (k: BadgeError) => (errs.includes(k) ? errText[k] : null);
  const dated = Object.entries(s.added).sort((a, b) => b[1].localeCompare(a[1]));

  const results = (
    <Results items={BADGE_ORDER.map((k) => ({ label: label[k], value: s.on[k] ? count(k) : '—', hint: k === 'best' ? tx(`${units.size} منتج له مبيعات مدفوعة في النافذة`, `${units.size} products with paid sales in the window`) : undefined }))} />
  );

  const section = (k: BadgeKind, title: string, hint: string, body?: React.ReactNode) => (
    <Card aria-labelledby={`bd-${k}`}>
      <CardHeader id={`bd-${k}`} title={<span className="flex items-center gap-2"><BadgeChip kind={k} />{title}</span>} hint={<InfoHint>{hint}</InfoHint>} action={<Switch checked={s.on[k]} onChange={(v) => d.set({ on: { ...s.on, [k]: v } })} label={title} />} />
      {s.on[k] && body && <div className="px-5 pb-5">{body}</div>}
    </Card>
  );

  const settings = (
    <>
      {section('low', label.low, tx('عندما يكون المخزون القابل للبيع بين ١ والحد الذي تحدده.', 'When sellable stock is between 1 and your threshold.'),
        <Field label={tx('حتى كم قطعة', 'Up to how many units')} error={err('lowAt')} className="sm:max-w-xs">{(p) => <NumInput {...p} value={s.lowAt} onChange={(n) => d.set({ lowAt: n })} />}</Field>)}
      {section('best', label.best, tx('من القطع المدفوعة فعلًا (المتجر والكاشير). الطلبات الملغاة والمستردة كليًا لا تُحسب.', 'From really paid units (store and POS). Cancelled and fully refunded orders don’t count.'),
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={tx('أعلى كم منتج', 'Top how many')} error={err('bestTop')}>{(p) => <NumInput {...p} value={s.bestTop} onChange={(n) => d.set({ bestTop: n })} />}</Field>
          <Field label={tx('خلال آخر (أيام)', 'In the last (days)')} error={err('bestDays')}>{(p) => <NumInput {...p} value={s.bestDays} onChange={(n) => d.set({ bestDays: n })} />}</Field>
          <Field label={tx('بحد أدنى (قطع)', 'At least (units)')} error={err('bestMin')}>{(p) => <NumInput {...p} value={s.bestMin} onChange={(n) => d.set({ bestMin: n })} />}</Field>
        </div>)}
      {section('new', label.new, tx('لا تاريخ إنشاء في الكتالوج، فالتطبيق يسجّل يوم ظهور المنتج في متجرك بعد التثبيت. المنتجات الموجودة قبل التثبيت لا تُعد جديدة إلا بتاريخ إطلاق تكتبه.', 'The catalogue has no creation date, so the app records the day a product appears in your store after install. Products from before install are never new unless you enter their launch date.'),
        <div className="space-y-4">
          <Field label={tx('جديد لمدة (أيام)', 'New for (days)')} error={err('newDays')} className="sm:max-w-xs">{(p) => <NumInput {...p} value={s.newDays} onChange={(n) => d.set({ newDays: n })} />}</Field>
          <div className="grid gap-3 rounded-xl bg-surface-2 p-3 sm:flex sm:flex-wrap sm:items-end">
            <Field label={tx('تاريخ إطلاق منتج', 'A product’s launch date')} className="min-w-0 sm:flex-1">{(p) => (
              <Select {...p} value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">{tx('اختر منتجًا', 'Choose a product')}</option>
                {products.filter((p) => p.status === 'active').map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}
              </Select>
            )}</Field>
            <Field label={tx('التاريخ', 'Date')} className="sm:w-40">{(p) => <Input {...p} type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
            <Button variant="secondary" disabled={!pick || !date || date > today} onClick={() => { d.set({ added: { ...s.added, [pick]: date } }); setPick(''); }}>{tx('أضف', 'Add')}</Button>
          </div>
          {err('date') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{err('date')}</p>}
          {dated.length > 0 && (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {dated.map(([pid, day]) => (
                <li key={pid} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate">{name(pid)}</span>
                  <bdi dir="ltr" className="text-xs text-muted tabular-nums">{day}</bdi>
                  <Button size="sm" variant="ghost" aria-label={tx(`احذف تاريخ ${name(pid)}`, `Remove the date of ${name(pid)}`)} onClick={() => { const n = { ...s.added }; delete n[pid]; d.set({ added: n, known: s.known.includes(pid) ? s.known : [...s.known, pid] }); }}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>)}
      {section('sale', label.sale, tx('عندما يكون «السعر قبل الخصم» أعلى من السعر.', 'When the compare-at price is above the price.'))}
      {errs.includes('nothing') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.nothing}</p>}
    </>
  );

  const shown = kinds.filter((x) => x.k).slice(0, 4);
  const preview = (
    <PreviewFrame page={tx('قائمة المنتجات', 'Product list')} note={tx('منتجات حقيقية بشاراتها الآن.', 'Real products with their badges now.')}>
      {shown.length ? (
        <ul className="grid grid-cols-2 gap-3">
          {shown.map(({ p, k }) => <li key={p.id} className="text-xs"><span className="relative mb-1 block aspect-square rounded-lg bg-surface-2"><BadgeChip kind={k} className="absolute top-2 start-2" /></span><span className="line-clamp-2">{p.name[lang]}</span></li>)}
        </ul>
      ) : <p className="py-10 text-center text-sm text-muted">{tx('لا منتج يستحق شارة الآن', 'No product earns a badge right now')}</p>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
