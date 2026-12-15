// «استيراد المنتجات من الموردين» (`#/dashboard/apps/free/dropship?tab=import|products|orders|suppliers|rules`):
// suppliers, importing a supplier's sheet (CSV file or pasted cells) through a column mapping and a pricing rule into
// DRAFT products in the real catalogue (linked to the supplier, the supplier SKU and the cost), re-importing to update
// cost and stock after a diff, and forwarding paid orders to the supplier as purchase orders (sending is simulated).
import { useMemo, useState } from 'react';
import { Download, FileUp, Link2Off, Package, Pencil, Plus, Send, Truck, Upload, Users, XCircle } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { link, useRoute } from '../../../../core/router';
import { useLang } from '../../../../core/lang';
import { LOC_IDS } from '../../../merchant/domain';
import { adjust } from '../../../merchant/inventory';
import { productFixtures, takenSkus, type Product } from '../../../merchant/catalog';
import { currentActor, levelsStore, locationsStore, logAction, ordersStore, productsStore, stockLogStore } from '../../../merchant/stores';
import { nextAdjId } from '../../inventory/model';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Money, Ref, Segmented, cn, useTx, type Tone } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Input, Modal, SaveBar, Select, Simulated, Switch, Tabs, Textarea, useToast } from '../../../../ds/kit';
import { useUnsaved } from '../../unsaved';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates } from './store-kit';
import { Stat, Stats } from './integrations-ui';
import { useKeyDraft } from './key-draft';
import { cancel, nextSupplierId, poTotal, send, type PoStatus } from './purchase-model';
import {
  COLS, CURRENCIES, DROP_DEFAULTS, RULE_DEFAULTS, checkRows, draftProduct, dropSupplierErrors, forwardOrder, forwardable, guessMapping, linkedMargin, mappingProblems, marginAt,
  parseDecimal, parseTable, pendingSuppliers, planImport, priceFor, ruleErrors, supplierLines,
  type Col, type Currency, type DropPo, type DropSettings, type DropSupplier, type DropSupplierError, type Link, type Plan, type PricingRule, type Row, type RowError, type RuleError,
} from './dropship-model';
import './dropship-runtime';

type Tab = 'import' | 'products' | 'orders' | 'suppliers' | 'rules';
const TABS: Tab[] = ['import', 'products', 'orders', 'suppliers', 'rules'];
const href = (q: Record<string, string | undefined>) => link('/dashboard/apps/free/dropship', q);
const PO_STATUS: Record<PoStatus, { ar: string; en: string; tone: Tone }> = {
  draft: { ar: 'مسودة', en: 'Draft', tone: 'gray' }, sent: { ar: 'أُرسل للمورد', en: 'Sent to supplier', tone: 'sky' }, partial: { ar: 'جزئي', en: 'Partial', tone: 'amber' },
  received: { ar: 'مستلم', en: 'Received', tone: 'green' }, cancelled: { ar: 'ملغى', en: 'Cancelled', tone: 'red' },
};

/** Import work in progress, kept for the session so leaving the page doesn't lose the pasted sheet or the mapping. */
interface ImportState { supplier: string; text: string; fileName: string; map: Col[]; reprice: boolean; errorsOnly: boolean; fileError: '' | 'xlsx' | 'read' | 'big' }
const importStore = createStore.key('dashboard.freeApps.dropship.import')<ImportState>(() => ({ supplier: '', text: '', fileName: '', map: [], reprice: false, errorsOnly: false, fileError: '' }));
const supEditStore = createStore.key('dashboard.freeApps.dropship.supplierEdit')<{ s: DropSupplier; rate: string; isNew: boolean } | null>(() => null);

export default function Dropship({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function useDrop(id: FreeAppId) {
  return settingsOf<DropSettings>(freeAppsStore.use(), id, DROP_DEFAULTS);
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const route = useRoute();
  const s = useDrop(id);
  const products = productsStore.use();
  const orders = ordersStore.use();
  const tab = (TABS.includes(route.query.get('tab') as Tab) ? route.query.get('tab') : 'import') as Tab;
  const m = linkedMargin(s.links, products);
  const sent = s.pos.filter((p) => p.status === 'sent' || p.status === 'partial' || p.status === 'received');
  const waiting = orders.filter((o) => forwardable(o) && pendingSuppliers(o, s.links, s.pos).length > 0);
  return (
    <div className="space-y-4">
      <Card aria-labelledby="ds-res">
        <CardHeader id="ds-res" title={tx('النتائج', 'Results')} hint={<InfoHint>{tx('من كتالوجك وطلباتك الفعلية. الهامش بعد خصم ضريبة القيمة المضافة من السعر الحالي.', 'From your real catalogue and orders. Margin is after VAT, at the current price.')}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('منتجات مرتبطة بمورد', 'Supplier-linked products')} value={m.products} hint={tx(`${m.count} رمز SKU`, `${m.count} SKUs`)} />
            <Stat label={tx('متوسط الهامش', 'Average margin')} value={m.avgPct === null ? '—' : `${m.avgPct}${tx('٪', '%')}`} tone={m.below ? 'bad' : undefined} hint={m.below ? tx(`${m.below} بسعر أقل من التكلفة`, `${m.below} priced below cost`) : undefined} />
            <Stat label={tx('طلبات حُوّلت للمورد', 'Orders forwarded')} value={<span className="flex items-center gap-2">{new Set(sent.map((p) => p.orderRef)).size}<Simulated /></span>} hint={tx('الإرسال للمورد محاكاة: لا يصله بريد فعلي.', 'Sending is simulated: no real email reaches the supplier.')} />
            <Stat label={tx('تنتظر التحويل', 'Waiting to forward')} value={waiting.length} tone={waiting.length ? 'bad' : undefined} />
          </Stats>
        </div>
      </Card>
      <Tabs label={tx('أقسام استيراد الموردين', 'Supplier import sections')} items={[
        { href: href({}), label: tx('استيراد', 'Import'), current: tab === 'import' },
        { href: href({ tab: 'products' }), label: tx('المنتجات المرتبطة', 'Linked products'), current: tab === 'products', count: m.products },
        { href: href({ tab: 'orders' }), label: tx('تحويل الطلبات', 'Order forwarding'), current: tab === 'orders', count: waiting.length || undefined },
        { href: href({ tab: 'suppliers' }), label: tx('الموردون', 'Suppliers'), current: tab === 'suppliers', count: s.suppliers.length },
        { href: href({ tab: 'rules' }), label: tx('التسعير والتحويل', 'Pricing & forwarding'), current: tab === 'rules' },
      ]} />
      {tab === 'import' ? <ImportTab id={id} s={s} /> : tab === 'products' ? <ProductsTab id={id} s={s} /> : tab === 'orders' ? <OrdersTab id={id} s={s} waiting={waiting} /> : tab === 'suppliers' ? <SuppliersTab id={id} s={s} /> : <RulesTab id={id} />}
      <SupplierForm id={id} s={s} />
    </div>
  );
}

/* ---------------- Import ---------------- */

const TEMPLATE = 'name,sku,cost,currency,stock,image_url,weight_g,color,size\r\nقميص قطني,TS-100-BLK-S,4.20,USD,40,https://example.com/ts100.jpg,220,Black,S\r\nقميص قطني,TS-100-BLK-M,4.20,USD,35,https://example.com/ts100.jpg,230,Black,M\r\nكوب سيراميك,MUG-200,1.80,USD,120,,350,,\r\n';

function ImportTab({ id, s }: { id: FreeAppId; s: DropSettings }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const st = importStore.use();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const locs = locationsStore.use();
  const set = (p: Partial<ImportState>) => importStore.set((x) => ({ ...x, ...p }));
  const sup = s.suppliers.find((x) => x.id === st.supplier) ?? s.suppliers[0];
  const table = useMemo(() => (st.text.trim() ? parseTable(st.text) : []), [st.text]);
  const headers = table[0] ?? [];
  const body = table.slice(1);
  const map = st.map.length === headers.length ? st.map : guessMapping(headers);
  const mp = mappingProblems(map);
  const defLoc = locs.find((l) => l.isDefault)?.id ?? 'ryd';
  const stockOf = (sku: string) => levels.find((l) => l.sku === sku && l.loc === defLoc)?.onHand ?? null;
  const rows = useMemo(() => (sup && headers.length && !mp.missing.length && !mp.repeated.length ? checkRows(body, map, sup, s.rule, takenSkus(products), s.links) : []), [sup, st.text, map.join(), s.rule, products, s.links]); // eslint-disable-line react-hooks/exhaustive-deps
  const plan: Plan | null = sup && rows.length ? planImport(rows, sup, s.links, products, stockOf, s.rule, st.reprice) : null;
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<{ created: number; updated: number; ids: string[] } | null>(null);
  useUnsaved(!!st.text.trim() && !done, { ar: 'ملف مورد لم يُستورد', en: 'A supplier sheet not imported yet' });

  const colName: Record<Col, string> = { name: tx('الاسم', 'Name'), sku: tx('رمز المورد (SKU)', 'Supplier SKU'), cost: tx('التكلفة', 'Cost'), currency: tx('العملة', 'Currency'), stock: tx('المخزون', 'Stock'), image: tx('رابط الصورة', 'Image URL'), weight: tx('الوزن (جم)', 'Weight (g)'), color: tx('اللون', 'Colour'), size: tx('المقاس', 'Size'), ignore: tx('تجاهل', 'Ignore') };
  const errName: Record<RowError, string> = {
    name: tx('الاسم ناقص', 'Name missing'), sku: tx('الرمز ناقص', 'SKU missing'), cost: tx('تكلفة غير صحيحة', 'Invalid cost'), dupSku: tx('رمز مكرر في الملف', 'SKU repeated in the file'),
    currency: tx('عملة لا تطابق المورد', 'Currency doesn’t match the supplier'), stock: tx('مخزون غير صحيح', 'Invalid stock'), weight: tx('وزن غير صحيح', 'Invalid weight'), image: tx('رابط صورة غير صحيح', 'Invalid image link'),
    margin: tx('الهامش أقل من الحد الأدنى', 'Margin below the minimum'), skuTaken: tx('الرمز مستخدم لمنتج آخر في متجرك', 'SKU already used by another product in your store'),
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (/\.(xlsx|xls|numbers)$/i.test(f.name)) { set({ fileError: 'xlsx', fileName: f.name }); return; }
    if (f.size > 5_000_000) { set({ fileError: 'big', fileName: f.name }); return; }
    const r = new FileReader();
    r.onload = () => { setDone(null); set({ text: String(r.result ?? ''), fileName: f.name, map: [], fileError: '' }); };
    r.onerror = () => set({ fileError: 'read', fileName: f.name });
    r.readAsText(f);
  };

  const apply = () => {
    if (!plan || !sup) return;
    const at = new Date().toISOString();
    const who = currentActor().name;
    const all = productsStore.get();
    let next = Math.max(0, ...all.map((p) => Number(p.id.slice(1)) || 0)) + 1;
    const base = productFixtures()[1];
    const created: Product[] = plan.create.map((g) => draftProduct(g, `p${next++}`, base));
    const links: Record<string, Link> = { ...s.links };
    created.forEach((p, i) => plan.create[i].rows.forEach((r) => { links[r.sku] = { sku: r.sku, productId: p.id, supplier: sup.id, supplierSku: r.supplierSku, cost: r.cost!, currency: r.currency, costSar: r.costSar!, stock: r.stock, image: r.image, at }; }));
    const rowBySku = new Map(rows.map((r) => [r.sku, r]));
    for (const c of plan.update) { const r = rowBySku.get(c.sku)!; links[c.sku] = { ...links[c.sku], cost: r.cost!, currency: r.currency, costSar: c.costAfter, stock: c.stockAfter ?? links[c.sku].stock, image: r.image || links[c.sku].image, at }; }
    const changedIds = new Set(plan.update.map((c) => c.productId));
    productsStore.set((ps) => [...created, ...ps.map((p) => {
      if (!changedIds.has(p.id)) return p;
      const mine = Object.values(links).filter((l) => l.productId === p.id);
      const price = (sku: string, cur: number) => plan.update.find((c) => c.sku === sku)?.newPrice ?? cur;
      return { ...p, cost: Math.max(...mine.map((l) => l.costSar)), price: p.variants.length ? p.price : price(p.sku, p.price), variants: p.variants.map((v) => ({ ...v, price: price(v.sku, v.price) })), version: p.version + 1 };
    })]);
    // Stock: new SKUs get a level at every location (supplier stock at the default one); linked SKUs are counted to the new figure.
    const fresh = plan.create.flatMap((g) => g.rows);
    let ls = levelsStore.get();
    ls = [...ls, ...fresh.filter((r) => !ls.some((l) => l.sku === r.sku)).flatMap((r) => LOC_IDS.map((loc) => ({ sku: r.sku, loc, onHand: loc === defLoc ? r.stock ?? 0 : 0, reserved: 0, incoming: 0, version: 1, threshold: 3 })))];
    const logs = [...stockLogStore.get()];
    for (const c of plan.update) {
      if (c.stockAfter === null || c.stockBefore === null || c.stockAfter === c.stockBefore) continue;
      const cur = ls.find((l) => l.sku === c.sku && l.loc === defLoc);
      if (!cur) continue;
      const r = adjust(ls, c.sku, defLoc, c.stockAfter - c.stockBefore, 'count', cur.version, who, nextAdjId(logs), tx(`مخزون المورد ${sup.name}`, `Supplier stock: ${sup.name}`));
      if (r.error || !r.log) continue;
      ls = r.levels;
      logs.unshift({ ...r.log, ref: 'dropship' });
    }
    levelsStore.set(ls);
    stockLogStore.set(logs);
    saveAppSettings(id, { links });
    logAction('apps', { ar: `استورد من ${sup.name}: ${created.length} مسودة جديدة و${plan.update.length} تحديث`, en: `Imported from ${sup.name}: ${created.length} new drafts and ${plan.update.length} updates` }, { target: id });
    setConfirm(false);
    setDone({ created: created.length, updated: plan.update.length, ids: created.map((p) => p.id) });
    set({ text: '', fileName: '', map: [] });
    toast({ tone: 'ok', text: tx('اكتمل الاستيراد', 'Import complete') });
  };

  if (!s.suppliers.length) return (
    <Card><EmptyState icon={<Users className="size-6" aria-hidden="true" />} title={tx('أضف موردك أولًا', 'Add your supplier first')} action={<Button onClick={() => supEditStore.set(newSupplier(s))}><Plus className="size-4" aria-hidden="true" />{tx('أضف موردًا', 'Add supplier')}</Button>}>
      {tx('كل منتج مستورد يُربط بمورده وعملته وسعر الصرف الذي تحدده.', 'Each imported product is linked to its supplier, its currency and the rate you set.')}
    </EmptyState></Card>
  );

  const visible = st.errorsOnly ? rows.filter((r) => r.errors.length) : rows;
  const errCount = rows.filter((r) => r.errors.length).length;
  return (
    <div className="space-y-4">
      {done && <Alert tone="ok" title={tx(`أُنشئت ${done.created} مسودة وحُدّث ${done.updated} منتج`, `${done.created} drafts created and ${done.updated} products updated`)} action={<a className="shrink-0 text-sm font-semibold underline" href={href({ tab: 'products' })}>{tx('راجعها', 'Review them')}</a>}>
        {tx('المسودات لا تظهر للعملاء حتى تنشرها.', 'Drafts don’t show to shoppers until you publish them.')}
      </Alert>}
      <Card aria-labelledby="ds-src">
        <CardHeader id="ds-src" title={tx('ملف المورد', 'Supplier sheet')} hint={<InfoHint>{tx('ملف CSV أو خلايا تنسخها من Excel أو Google Sheets. لا نقرأ مواقع الموردين: البيانات منك.', 'A CSV file or cells copied from Excel or Google Sheets. We never read supplier websites: the data comes from you.')}</InfoHint>}
          action={<Button size="sm" variant="secondary" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + TEMPLATE], { type: 'text/csv' })); a.download = 'supplier-template.csv'; a.click(); }}><Download className="size-4" aria-hidden="true" />{tx('نموذج', 'Template')}</Button>} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('المورد', 'Supplier')}>{(p) => <Select {...p} value={sup?.id ?? ''} onChange={(e) => set({ supplier: e.target.value })}>{s.suppliers.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.currency}</option>)}</Select>}</Field>
            <Field label={tx('ملف CSV', 'CSV file')} error={st.fileError === 'xlsx' ? tx('ملفات Excel غير مدعومة بعد: احفظه بصيغة CSV أو انسخ الخلايا والصقها أدناه.', 'Excel files aren’t supported yet: save it as CSV, or copy the cells and paste them below.') : st.fileError === 'read' ? tx('تعذّرت قراءة الملف. جرّب مرة أخرى.', 'Couldn’t read the file. Try again.') : st.fileError === 'big' ? tx('الملف أكبر من ٥ ميجابايت.', 'The file is over 5 MB.') : null} hint={st.fileName && !st.fileError ? st.fileName : undefined}>
              {(p) => <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-border px-3 text-sm text-muted hover:bg-surface-2"><FileUp className="size-4" aria-hidden="true" />{tx('اختر ملفًا', 'Choose a file')}<input {...p} type="file" accept=".csv,.tsv,.txt,text/csv,.xlsx,.xls" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} /></label>}
            </Field>
          </div>
          <Field label={tx('أو الصق الخلايا هنا', 'Or paste the cells here')} hint={tx('الصف الأول عناوين الأعمدة.', 'The first row is the column headers.')}>
            {(p) => <Textarea {...p} dir="auto" className="min-h-28 font-mono text-xs" value={st.text} placeholder={'name\tsku\tcost\tstock'} onChange={(e) => { setDone(null); set({ text: e.target.value, map: [], fileName: '', fileError: '' }); }} />}
          </Field>
          {st.text.trim() && <Button variant="ghost" size="sm" onClick={() => set({ text: '', fileName: '', map: [] })}><XCircle className="size-4" aria-hidden="true" />{tx('امسح', 'Clear')}</Button>}
        </div>
      </Card>

      {headers.length > 0 && (
        <Card aria-labelledby="ds-map">
          <CardHeader id="ds-map" title={tx('ربط الأعمدة', 'Map the columns')} hint={<InfoHint>{tx('الاسم والرمز والتكلفة إلزامية. صفوف بنفس الاسم ولون أو مقاس تصبح منتجًا واحدًا بخيارات.', 'Name, SKU and cost are required. Rows with the same name and a colour or size become one product with variants.')}</InfoHint>} />
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {headers.map((h, i) => (
              <Field key={i} label={<bdi className="truncate">{h || tx(`عمود ${i + 1}`, `Column ${i + 1}`)}</bdi>}>
                {(p) => <Select {...p} value={map[i]} onChange={(e) => set({ map: map.map((x, j) => (j === i ? e.target.value as Col : x)) })}>{COLS.map((c) => <option key={c} value={c}>{colName[c]}</option>)}</Select>}
              </Field>
            ))}
          </div>
          {(mp.missing.length > 0 || mp.repeated.length > 0) && <div className="px-5 pb-5"><Alert tone="bad">{mp.missing.length ? tx(`اربط عمودًا لكل من: ${mp.missing.map((c) => colName[c]).join('، ')}`, `Map a column to: ${mp.missing.map((c) => colName[c]).join(', ')}`) : tx(`حقل مربوط بأكثر من عمود: ${mp.repeated.map((c) => colName[c]).join('، ')}`, `A field is mapped to more than one column: ${mp.repeated.map((c) => colName[c]).join(', ')}`)}</Alert></div>}
        </Card>
      )}

      {plan && sup && (
        <Card aria-labelledby="ds-pv">
          <CardHeader id="ds-pv" title={tx('المعاينة قبل الاستيراد', 'Preview before importing')} />
          <div className="space-y-4 px-5 pb-5">
            <Stats>
              <Stat label={tx('منتجات جديدة (مسودات)', 'New products (drafts)')} value={plan.create.length} hint={tx(`${plan.create.reduce((n, g) => n + g.rows.length, 0)} رمز SKU`, `${plan.create.reduce((n, g) => n + g.rows.length, 0)} SKUs`)} />
              <Stat label={tx('تحديثات', 'Updates')} value={plan.update.length} hint={tx(`${plan.same} بلا تغيير`, `${plan.same} unchanged`)} />
              <Stat label={tx('صفوف فيها أخطاء', 'Rows with errors')} value={errCount} tone={errCount ? 'bad' : 'ok'} />
              <Stat label={tx('مرتبطة وغير موجودة بالملف', 'Linked but not in the file')} value={plan.missing.length} hint={tx('لا نغيّرها؛ راجع توفرها مع المورد.', 'We leave them; check with the supplier.')} />
            </Stats>
            {sup.currency !== 'SAR' && <p className="text-xs text-muted">{tx(`سعر الصرف الذي حددته: ١ ${sup.currency} = ${sup.rate} ر.س`, `Your rate: 1 ${sup.currency} = ${sup.rate} SAR`)}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm text-fg"><Checkbox checked={st.errorsOnly} onChange={(v) => set({ errorsOnly: v })} label={tx('الأخطاء فقط', 'Errors only')} /><span aria-hidden="true">{tx('الأخطاء فقط', 'Errors only')}</span></label>
              <label className="flex items-center gap-2 text-sm text-fg"><Checkbox checked={st.reprice} onChange={(v) => set({ reprice: v })} label={tx('أعد تسعير المرتبطة بالقاعدة', 'Re-price linked products by the rule')} /><span aria-hidden="true">{tx('أعد تسعير المرتبطة بالقاعدة', 'Re-price linked products by the rule')}</span></label>
            </div>
            <div className="scrollbar-thin max-h-[28rem] overflow-auto rounded-xl border border-border">
              <table className="w-full min-w-[640px] text-sm" aria-label={tx('صفوف الملف', 'Sheet rows')}>
                <thead className="sticky top-0 bg-surface-2 text-xs text-muted"><tr><th className="px-3 py-2 text-start">#</th><th className="px-3 py-2 text-start">{tx('المنتج', 'Product')}</th><th className="px-3 py-2 text-start">SKU</th><th className="px-3 py-2 text-end">{tx('التكلفة', 'Cost')}</th><th className="px-3 py-2 text-end">{tx('السعر', 'Price')}</th><th className="px-3 py-2 text-end">{tx('الهامش', 'Margin')}</th><th className="px-3 py-2 text-start">{tx('الحالة', 'Status')}</th></tr></thead>
                <tbody className="divide-y divide-border">
                  {visible.slice(0, 300).map((r) => <PreviewRow key={r.line} r={r} errName={errName} />)}
                </tbody>
              </table>
              {visible.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">{tx('لا أخطاء', 'No errors')}</p>}
            </div>
            {plan.update.length > 0 && <Diff plan={plan} />}
            <div className="flex flex-wrap items-center justify-end gap-3">
              {errCount > 0 && <span className="text-xs text-muted">{tx(`سيُتخطّى ${plan.skipped.length} صف فيه أخطاء`, `${plan.skipped.length} rows with errors will be skipped`)}</span>}
              <Button disabled={!plan.create.length && !plan.update.length} onClick={() => setConfirm(true)}><Upload className="size-4" aria-hidden="true" />{tx('استورد', 'Import')}</Button>
            </div>
          </div>
        </Card>
      )}
      {confirm && plan && sup && (
        <Modal title={tx('تأكيد الاستيراد', 'Confirm the import')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={apply}>{tx('استورد الآن', 'Import now')}</Button></>}>
          <ul className="list-disc space-y-1 ps-5 text-sm text-fg">
            <li>{tx(`إنشاء ${plan.create.length} منتج كمسودة (لا تظهر للعملاء) مرتبطة بـ ${sup.name}.`, `Create ${plan.create.length} products as drafts (hidden from shoppers) linked to ${sup.name}.`)}</li>
            <li>{tx(`تحديث التكلفة والمخزون لـ ${plan.update.length} رمز مرتبط${st.reprice ? ' وإعادة تسعيره' : ''}.`, `Update cost and stock of ${plan.update.length} linked SKUs${st.reprice ? ' and re-price them' : ''}.`)}</li>
            {plan.skipped.length > 0 && <li>{tx(`تخطّي ${plan.skipped.length} صف فيه أخطاء.`, `Skip ${plan.skipped.length} rows with errors.`)}</li>}
          </ul>
          <p className="text-xs text-muted">{tx(`مخزون المورد يُسجّل في الموقع الافتراضي (${locs.find((l) => l.id === defLoc)?.name[lang] ?? defLoc}).`, `Supplier stock is recorded at the default location (${locs.find((l) => l.id === defLoc)?.name[lang] ?? defLoc}).`)}</p>
        </Modal>
      )}
    </div>
  );
}

function PreviewRow({ r, errName }: { r: Row; errName: Record<RowError, string> }) {
  const tx = useTx();
  return (
    <tr className={cn(r.errors.length && !(r.linked && r.errors.every((e) => e === 'margin')) && 'bg-red-500/5')} data-row={r.line}>
      <td className="px-3 py-2 text-xs text-muted tabular-nums">{r.line}</td>
      <td className="max-w-[14rem] px-3 py-2"><span className="block truncate text-fg">{r.name || '—'}</span>{(r.color || r.size) && <span className="text-xs text-muted">{[r.color, r.size].filter(Boolean).join(' / ')}</span>}</td>
      <td className="px-3 py-2"><Ref>{r.sku || '—'}</Ref></td>
      <td className="px-3 py-2 text-end">{r.costSar !== null ? <Money v={r.costSar} /> : '—'}</td>
      <td className="px-3 py-2 text-end">{r.priced ? <Money v={r.priced.price} /> : '—'}</td>
      <td className="px-3 py-2 text-end tabular-nums">{r.priced ? `${r.priced.marginPct}${tx('٪', '%')}` : '—'}</td>
      <td className="px-3 py-2">{r.errors.length ? <span className="text-xs font-medium text-red-700 dark:text-red-400">{r.errors.map((e) => errName[e]).join('، ')}</span> : <Badge tone={r.linked ? 'sky' : 'green'}>{r.linked ? tx('تحديث', 'Update') : tx('جديد', 'New')}</Badge>}</td>
    </tr>
  );
}

function Diff({ plan }: { plan: Plan }) {
  const tx = useTx();
  const arrow = <span className="text-muted" aria-hidden="true">{tx("←", "→")}</span>;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-fg">{tx('ما سيتغير في المنتجات المرتبطة', 'What changes in linked products')}</h3>
      <ul className="divide-y divide-border rounded-xl border border-border text-sm" aria-label={tx('التغييرات', 'Changes')}>
        {plan.update.map((c) => (
          <li key={c.sku} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-2" data-diff={c.sku}>
            <span className="min-w-0 basis-full truncate font-medium text-fg sm:basis-auto sm:flex-1">{c.name} · <Ref>{c.sku}</Ref></span>
            {c.costBefore !== c.costAfter && <span className="flex items-center gap-1 text-xs">{tx('التكلفة', 'Cost')}: <Money v={c.costBefore} />{arrow}<Money v={c.costAfter} className="font-semibold" /></span>}
            {c.stockAfter !== null && c.stockAfter !== c.stockBefore && <span className="flex items-center gap-1 text-xs">{tx('المخزون', 'Stock')}: <span className="tabular-nums">{c.stockBefore ?? '—'}</span>{arrow}<span className="font-semibold tabular-nums">{c.stockAfter}</span></span>}
            {c.newPrice !== null && <span className="flex items-center gap-1 text-xs">{tx('السعر', 'Price')}: <Money v={c.price} />{arrow}<Money v={c.newPrice} className="font-semibold" /></span>}
            <span className={cn('text-xs', c.marginAfter.marginPct < 0 ? 'font-semibold text-red-700 dark:text-red-400' : 'text-muted')}>{tx('الهامش بعده', 'Margin after')}: {c.marginAfter.marginPct}{tx('٪', '%')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Linked products ---------------- */

function ProductsTab({ id, s }: { id: FreeAppId; s: DropSettings }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const groups = useMemo(() => {
    const by = new Map<string, Link[]>();
    for (const l of Object.values(s.links)) by.set(l.productId, [...(by.get(l.productId) ?? []), l]);
    return [...by.entries()].map(([pid, ls]) => ({ p: products.find((x) => x.id === pid), ls })).filter((g) => g.p) as { p: Product; ls: Link[] }[];
  }, [s.links, products]);
  if (!groups.length) return <Card><EmptyState icon={<Package className="size-6" aria-hidden="true" />} title={tx('لا منتجات مرتبطة بعد', 'No linked products yet')} action={<a className="text-sm font-semibold text-brand-700 underline dark:text-brand-300" href={href({})}>{tx('استورد ملف مورد', 'Import a supplier sheet')}</a>}>{tx('المنتجات المستوردة تظهر هنا مع موردها وتكلفتها وهامشها.', 'Imported products show here with their supplier, cost and margin.')}</EmptyState></Card>;
  const publish = (p: Product) => {
    productsStore.set((ps) => ps.map((x) => (x.id === p.id ? { ...x, status: 'active', version: x.version + 1 } : x)));
    logAction('products', { ar: `نشر المنتج ${p.name.ar} (من المورد)`, en: `Published ${p.name.en} (supplier product)` }, { target: p.id });
    toast({ tone: 'ok', text: tx('نُشر المنتج في المتجر', 'Product published in the store') });
  };
  const unlink = (p: Product) => {
    saveAppSettings(id, { links: Object.fromEntries(Object.entries(s.links).filter(([, l]) => l.productId !== p.id)) });
    logAction('apps', { ar: `فصل ${p.name.ar} عن المورد`, en: `Unlinked ${p.name.en} from the supplier` }, { target: id });
    toast({ tone: 'ok', text: tx('فُصل المنتج؛ بقي في كتالوجك.', 'Unlinked; the product stays in your catalogue.') });
  };
  return (
    <Card aria-labelledby="ds-pr">
      <CardHeader id="ds-pr" title={tx('المنتجات المرتبطة بالموردين', 'Supplier-linked products')} />
      <ul className="divide-y divide-border px-5 pb-3">
        {groups.map(({ p, ls }) => {
          const sup = s.suppliers.find((x) => x.id === ls[0].supplier);
          const stock = ls.reduce((n, l) => n + levels.filter((x) => x.sku === l.sku).reduce((a, x) => a + x.onHand, 0), 0);
          const mg = marginAt(p.price, Math.max(...ls.map((l) => l.costSar)));
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-3" data-linked={p.id}>
              <div className="min-w-0 basis-full sm:basis-auto sm:flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg"><a className="hover:underline" href={link(`/dashboard/products/${p.id}`)}>{p.name[lang]}</a><Badge tone={p.status === 'active' ? 'green' : 'gray'}>{p.status === 'active' ? tx('منشور', 'Published') : p.status === 'draft' ? tx('مسودة', 'Draft') : tx('مؤرشف', 'Archived')}</Badge></p>
                <p className="text-xs text-muted">{sup?.name ?? '—'} · {ls.length > 1 ? tx(`${ls.length} خيارات`, `${ls.length} variants`) : <Ref>{ls[0].supplierSku}</Ref>} · {tx('مخزون', 'stock')} {stock}</p>
              </div>
              <dl className="flex flex-1 gap-4 text-xs sm:flex-none">
                <div><dt className="text-muted">{tx('التكلفة', 'Cost')}</dt><dd><Money v={Math.max(...ls.map((l) => l.costSar))} /></dd></div>
                <div><dt className="text-muted">{tx('السعر', 'Price')}</dt><dd><Money v={p.price} /></dd></div>
                <div><dt className="text-muted">{tx('الهامش', 'Margin')}</dt><dd className={cn('tabular-nums', mg.marginPct < s.rule.minMarginPct && 'font-semibold text-red-700 dark:text-red-400')}>{mg.marginPct}{tx('٪', '%')}</dd></div>
              </dl>
              <div className="flex gap-1">
                {p.status === 'draft' && <Button size="sm" variant="secondary" onClick={() => publish(p)}>{tx('انشر', 'Publish')}</Button>}
                <Button size="sm" variant="ghost" onClick={() => unlink(p)} aria-label={tx(`افصل ${p.name[lang]} عن المورد`, `Unlink ${p.name[lang]}`)}><Link2Off className="size-4" aria-hidden="true" /></Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/* ---------------- Orders ---------------- */

function OrdersTab({ id, s, waiting }: { id: FreeAppId; s: DropSettings; waiting: ReturnType<typeof ordersStore.get> }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const locs = locationsStore.use();
  const [preview, setPreview] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<DropPo | null>(null);
  const order = waiting.find((o) => o.ref === preview);
  const loc = locs.find((l) => l.isDefault)?.id ?? 'ryd';
  const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
  const forward = () => {
    if (!order) return;
    const made = forwardOrder(order, s, loc, new Date().toISOString(), currentActor().name, true, false);
    if (made.length) {
      saveAppSettings(id, { pos: [...made, ...s.pos] });
      logAction('apps', { ar: `حوّل الطلب #${order.ref} للمورد (${made.map((p) => p.id).join('، ')})`, en: `Forwarded order #${order.ref} to the supplier (${made.map((p) => p.id).join(', ')})` }, { target: id });
      toast({ tone: 'ok', text: tx('أُرسل طلب الشراء للمورد (محاكاة)', 'Purchase order sent to the supplier (simulated)') });
    }
    setPreview(null);
  };
  const update = (po: DropPo, next: DropPo | null, what: { ar: string; en: string }) => {
    if (!next) return;
    saveAppSettings(id, { pos: s.pos.map((p) => (p.id === po.id ? (next as DropPo) : p)) });
    logAction('apps', what, { target: id });
  };
  return (
    <div className="space-y-4">
      <Card aria-labelledby="ds-wait">
        <CardHeader id="ds-wait" title={tx('طلبات مدفوعة تنتظر التحويل للمورد', 'Paid orders waiting to be forwarded')} hint={<InfoHint>{s.autoForward ? tx('التحويل التلقائي مفعّل: كل طلب يُدفع من الآن يُحوَّل وحده. الطلبات القديمة هنا تحوّلها يدويًا.', 'Automatic forwarding is on: each order paid from now on is forwarded by itself. Older ones here you forward by hand.') : tx('التحويل يدوي. يمكنك جعله تلقائيًا من «التسعير والتحويل».', 'Forwarding is manual. You can make it automatic in “Pricing & forwarding”.')}</InfoHint>} />
        {waiting.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لا طلبات مدفوعة فيها منتجات موردين تنتظر.', 'No paid orders with supplier products are waiting.')}</p> : (
          <ul className="divide-y divide-border px-5 pb-3">
            {waiting.map((o) => {
              const lines = supplierLines(o, s.links);
              return (
                <li key={o.ref} className="flex flex-wrap items-center gap-3 py-3" data-waiting={o.ref}>
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-fg"><a className="hover:underline" href={link(`/dashboard/orders/${o.ref}`)}>#<Ref>{o.ref}</Ref></a> · {o.customer[lang]}</p>
                    <p className="text-xs text-muted">{[...lines.entries()].map(([sup, ls]) => `${s.suppliers.find((x) => x.id === sup)?.name ?? sup}: ${ls.reduce((n, x) => n + x.item.qty, 0)}`).join(' · ')}</p></div>
                  <Button size="sm" onClick={() => setPreview(o.ref)}><Send className="size-4" aria-hidden="true" />{tx('أرسل للمورد', 'Send to supplier')}</Button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card aria-labelledby="ds-pos">
        <CardHeader id="ds-pos" title={tx('طلبات الشراء من الموردين', 'Supplier purchase orders')} />
        {s.pos.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لم يُحوَّل أي طلب بعد.', 'No order forwarded yet.')}</p> : (
          <ul className="divide-y divide-border px-5 pb-3">
            {s.pos.map((p) => (
              <li key={p.id} className="space-y-1 py-3" data-po={p.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-fg"><Ref>{p.id}</Ref></span><Badge tone={PO_STATUS[p.status].tone}>{tx(PO_STATUS[p.status].ar, PO_STATUS[p.status].en)}</Badge>{p.status !== 'draft' && p.status !== 'cancelled' && <Simulated />}{p.auto && <Badge tone="brand">{tx('تلقائي', 'Automatic')}</Badge>}
                  <span className="flex-1" />
                  {p.status === 'draft' && <Button size="sm" onClick={() => update(p, send(p, new Date().toISOString(), currentActor().name, 'email') as DropPo | null, { ar: `أرسل ${p.id} للمورد`, en: `Sent ${p.id} to the supplier` })}><Send className="size-4" aria-hidden="true" />{tx('أرسل', 'Send')}</Button>}
                  {(p.status === 'draft' || p.status === 'sent') && <Button size="sm" variant="ghost" onClick={() => setCancelling(p)}>{tx('ألغِ', 'Cancel')}</Button>}
                </div>
                <p className="text-xs text-muted">{s.suppliers.find((x) => x.id === p.supplier)?.name ?? p.supplier} · {tx('الطلب', 'order')} #<Ref>{p.orderRef}</Ref> · {p.lines.map((x) => `${x.qty}× ${x.sku}`).join('، ')} · <Money v={poTotal(p)} /> · {fmt(p.sentAt ?? p.createdAt)}</p>
                <p className="text-xs text-subtle">{tx('التوصيل إلى', 'Deliver to')}: {p.note}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {order && (
        <Modal title={tx(`إرسال الطلب #${order.ref} للمورد`, `Send order #${order.ref} to the supplier`)} description={tx('سيصل المورد طلب شراء بالأصناف ورموزه وعنوان العميل. الإرسال محاكاة: لا يُرسل بريد فعلي.', 'The supplier receives a purchase order with the items, their SKUs and the customer’s address. Sending is simulated: no real email is sent.')} onClose={() => setPreview(null)}
          footer={<><Button variant="secondary" onClick={() => setPreview(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={forward}><Send className="size-4" aria-hidden="true" />{tx('أرسل', 'Send')}</Button></>}>
          {[...supplierLines(order, s.links).entries()].filter(([sup]) => pendingSuppliers(order, s.links, s.pos).includes(sup)).map(([sup, ls]) => {
            const sp = s.suppliers.find((x) => x.id === sup);
            return (
              <div key={sup} className="rounded-xl border border-border p-3 text-sm">
                <p className="flex items-center gap-2 font-semibold text-fg"><Truck className="size-4" aria-hidden="true" />{sp?.name ?? sup} <span className="text-xs font-normal text-muted"><bdi dir="ltr">{sp?.email || sp?.phone}</bdi></span></p>
                <ul className="mt-2 space-y-1">{ls.map(({ item, link: l }) => <li key={l.sku} className="flex justify-between gap-3"><span className="min-w-0 truncate">{item.qty}× {item.name[lang]} · <Ref>{l.supplierSku}</Ref></span><Money v={l.costSar * item.qty} /></li>)}</ul>
                {!sp && <p className="mt-2 text-xs text-red-700">{tx('المورد محذوف؛ لن يُرسل له.', 'The supplier was deleted; nothing is sent to it.')}</p>}
              </div>
            );
          })}
          <p className="text-xs text-muted">{tx('التوصيل إلى', 'Deliver to')}: {[order.address?.name ?? order.customer[lang], order.address?.line, order.address?.city[lang] ?? order.city[lang]].filter(Boolean).join(' · ')}</p>
        </Modal>
      )}
      {cancelling && <Modal title={tx(`إلغاء ${cancelling.id}؟`, `Cancel ${cancelling.id}?`)} description={tx('يمكنك تحويل الطلب للمورد من جديد بعد الإلغاء.', 'You can forward the order again after cancelling.')} onClose={() => setCancelling(null)}
        footer={<><Button variant="secondary" onClick={() => setCancelling(null)}>{tx('رجوع', 'Back')}</Button><Button variant="danger" onClick={() => { update(cancelling, cancel(cancelling, new Date().toISOString(), currentActor().name, tx('ألغاه التاجر', 'Cancelled by the merchant')) as DropPo | null, { ar: `ألغى ${cancelling.id}`, en: `Cancelled ${cancelling.id}` }); setCancelling(null); }}>{tx('ألغِ الطلب', 'Cancel order')}</Button></>} />}
    </div>
  );
}

/* ---------------- Suppliers ---------------- */

const newSupplier = (s: DropSettings) => ({ isNew: true, rate: '', s: { id: nextSupplierId(s.suppliers), name: '', contact: '', email: '', phone: '', leadDays: 10, currency: 'USD' as Currency, rate: 0 } });

function SuppliersTab({ id, s }: { id: FreeAppId; s: DropSettings }) {
  const tx = useTx();
  const [del, setDel] = useState<DropSupplier | null>(null);
  const linked = (sid: string) => Object.values(s.links).filter((l) => l.supplier === sid).length;
  return (
    <Card aria-labelledby="ds-sup">
      <CardHeader id="ds-sup" title={tx('الموردون', 'Suppliers')} action={<Button size="sm" onClick={() => supEditStore.set(newSupplier(s))}><Plus className="size-4" aria-hidden="true" />{tx('أضف موردًا', 'Add supplier')}</Button>} />
      {s.suppliers.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لا موردين بعد.', 'No suppliers yet.')}</p> : (
        <ul className="divide-y divide-border px-5 pb-3">
          {s.suppliers.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-3 py-3" data-supplier={x.id}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-fg">{x.name}</p>
                <p className="text-xs text-muted">{[x.contact, x.email, x.phone].filter(Boolean).join(' · ')}</p>
                <p className="text-xs text-muted">{x.currency}{x.currency !== 'SAR' && tx(` · ١ = ${x.rate} ر.س`, ` · 1 = ${x.rate} SAR`)} · {tx(`التوريد خلال ${x.leadDays} يوم`, `${x.leadDays}-day lead time`)} · {tx(`${linked(x.id)} رمز مرتبط`, `${linked(x.id)} linked SKUs`)}</p>
              </div>
              <Button size="sm" variant="ghost" aria-label={tx(`عدّل ${x.name}`, `Edit ${x.name}`)} onClick={() => supEditStore.set({ isNew: false, s: { ...x }, rate: x.currency === 'SAR' ? '' : String(x.rate) })}><Pencil className="size-4" aria-hidden="true" /></Button>
              <Button size="sm" variant="ghost" aria-label={tx(`احذف ${x.name}`, `Delete ${x.name}`)} onClick={() => setDel(x)}><XCircle className="size-4" aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
      )}
      {del && <Modal title={tx(`حذف ${del.name}؟`, `Delete ${del.name}?`)} description={linked(del.id) ? tx(`له ${linked(del.id)} رمز مرتبط: افصلها أولًا من «المنتجات المرتبطة».`, `It has ${linked(del.id)} linked SKUs: unlink them first in “Linked products”.`) : tx('لا يؤثر على منتجاتك.', 'Your products are not affected.')} onClose={() => setDel(null)}
        footer={<><Button variant="secondary" onClick={() => setDel(null)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" disabled={linked(del.id) > 0} onClick={() => { saveAppSettings(id, { suppliers: s.suppliers.filter((x) => x.id !== del.id) }); logAction('apps', { ar: `حذف المورد ${del.name}`, en: `Deleted supplier ${del.name}` }, { target: id }); setDel(null); }}>{tx('احذف', 'Delete')}</Button></>} />}
    </Card>
  );
}

function SupplierForm({ id, s }: { id: FreeAppId; s: DropSettings }) {
  const e = supEditStore.use();
  if (!e) return null;
  return <SupplierModal id={id} s={s} e={e} />;
}
function SupplierModal({ id, s, e }: { id: FreeAppId; s: DropSettings; e: NonNullable<ReturnType<typeof supEditStore.get>> }) {
  const tx = useTx();
  const toast = useToast();
  const [tried, setTried] = useState(false);
  useUnsaved(true, { ar: 'مورد لم يُحفظ', en: 'An unsaved supplier' });
  const sp = { ...e.s, rate: e.s.currency === 'SAR' ? 1 : parseDecimal(e.rate) ?? Number.NaN };
  const errs = dropSupplierErrors(sp, s.suppliers);
  const set = (p: Partial<DropSupplier>, rate = e.rate) => supEditStore.set({ ...e, rate, s: { ...e.s, ...p } });
  const err = (k: DropSupplierError) => tried && errs.includes(k);
  const save = () => {
    setTried(true);
    if (errs.length) return;
    const clean = { ...sp, name: sp.name.trim(), email: sp.email.trim(), phone: sp.phone.trim(), contact: sp.contact.trim() };
    saveAppSettings(id, { suppliers: e.isNew ? [...s.suppliers, clean] : s.suppliers.map((x) => (x.id === clean.id ? clean : x)) });
    logAction('apps', e.isNew ? { ar: `أضاف المورد ${clean.name}`, en: `Added supplier ${clean.name}` } : { ar: `عدّل المورد ${clean.name}`, en: `Edited supplier ${clean.name}` }, { target: id });
    supEditStore.set(null);
    toast({ tone: 'ok', text: tx('حُفظ المورد', 'Supplier saved') });
  };
  return (
    <Modal title={e.isNew ? tx('مورد جديد', 'New supplier') : tx(`تعديل ${e.s.name}`, `Edit ${e.s.name}`)} onClose={() => supEditStore.set(null)}
      footer={<><Button variant="secondary" onClick={() => supEditStore.set(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={save}>{tx('احفظ المورد', 'Save supplier')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tx('اسم المورد', 'Supplier name')} error={err('name') ? tx('اكتب اسم المورد', 'Enter the supplier name') : err('taken') ? tx('يوجد مورد بالاسم نفسه', 'A supplier has this name') : null}>{(p) => <Input {...p} value={e.s.name} onChange={(ev) => set({ name: ev.target.value })} />}</Field>
        <Field label={tx('جهة التواصل', 'Contact person')} optional>{(p) => <Input {...p} value={e.s.contact} onChange={(ev) => set({ contact: ev.target.value })} />}</Field>
        <Field label={tx('البريد', 'Email')} error={err('email') ? tx('أدخل بريدًا صحيحًا أو رقم جوال', 'Enter a valid email or a phone') : null}>{(p) => <Input {...p} dir="ltr" type="email" value={e.s.email} onChange={(ev) => set({ email: ev.target.value })} />}</Field>
        <Field label={tx('الجوال / واتساب', 'Phone / WhatsApp')} optional error={err('phone') ? tx('رقم غير صحيح', 'Invalid number') : null}>{(p) => <Input {...p} dir="ltr" inputMode="tel" value={e.s.phone} onChange={(ev) => set({ phone: ev.target.value })} />}</Field>
        <Field label={tx('عملة المورد', 'Supplier currency')}>{(p) => <Select {...p} value={e.s.currency} onChange={(ev) => set({ currency: ev.target.value as Currency })}>{CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</Select>}</Field>
        {e.s.currency !== 'SAR' ? (
          <Field label={tx(`سعر الصرف: ١ ${e.s.currency} بالريال`, `Rate: 1 ${e.s.currency} in riyals`)} error={err('rate') ? tx('أدخل سعر صرف موجبًا', 'Enter a positive rate') : null} hint={tx('أنت تحدده (يشمل رسوم التحويل إن أردت). لا نجلب أسعارًا من الإنترنت.', 'You set it (include transfer fees if you like). We don’t fetch rates from the internet.')}>
            {(p) => <Input {...p} dir="ltr" inputMode="decimal" value={e.rate} onChange={(ev) => set({}, ev.target.value)} />}
          </Field>
        ) : <div />}
        <Field label={tx('مدة التوريد (أيام)', 'Lead time (days)')} error={err('lead') ? tx('من ١ إلى ١٢٠ يومًا', '1 to 120 days') : null}>{(p) => <Input {...p} dir="ltr" inputMode="numeric" value={Number.isFinite(e.s.leadDays) ? String(e.s.leadDays) : ''} onChange={(ev) => { const t = ev.target.value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)); set({ leadDays: /^\d+$/.test(t) ? Number(t) : Number.NaN }); }} />}</Field>
      </div>
    </Modal>
  );
}

/* ---------------- Rules ---------------- */

function RulesTab({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const d = useKeyDraft(id, 'rules', { rule: RULE_DEFAULTS, autoForward: false }, (x) => ruleErrors(x.rule));
  const r = d.draft.rule;
  const setR = (p: Partial<PricingRule>) => d.set({ rule: { ...r, ...p } });
  const [mult, setMult] = useState(String(r.multiplier));
  const [markup, setMarkup] = useState((r.markup / 100).toFixed(2));
  const [sample, setSample] = useState('50');
  const sampleCost = parseDecimal(sample);
  const ex = sampleCost !== null ? priceFor(Math.round(sampleCost * 100), r) : null;
  const errs = d.errs as RuleError[];
  const errText: Record<RuleError, string> = { multiplier: tx('المضاعف من ١ إلى ٢٠', 'Multiplier from 1 to 20'), markup: tx('مبلغ الزيادة غير صحيح', 'Invalid markup amount'), min: tx('الحد الأدنى للهامش من ٠ إلى ٩٠٪', 'Minimum margin from 0 to 90%') };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-4">
        <Card aria-labelledby="ds-rule">
          <CardHeader id="ds-rule" title={tx('قاعدة التسعير', 'Pricing rule')} hint={<InfoHint>{tx('تُطبّق على المنتجات الجديدة عند الاستيراد، وعلى المرتبطة إن اخترت إعادة التسعير.', 'Applies to new products on import, and to linked ones when you choose to re-price.')}</InfoHint>} />
          <div className="space-y-4 px-5 pb-5">
            <Segmented label={tx('طريقة التسعير', 'Pricing method')} value={r.mode} onChange={(v) => setR({ mode: v })} options={[{ value: 'multiplier', label: tx('مضاعف التكلفة', 'Cost multiplier') }, { value: 'markup', label: tx('زيادة ثابتة', 'Fixed markup') }]} />
            <div className="grid gap-4 sm:grid-cols-2">
              {r.mode === 'multiplier' ? (
                <Field label={tx('المضاعف', 'Multiplier')} error={errs.includes('multiplier') ? errText.multiplier : null} hint={tx('٢ = ضعف التكلفة قبل الضريبة', '2 = twice the cost before VAT')}>{(p) => <Input {...p} dir="ltr" inputMode="decimal" value={mult} onChange={(e) => { setMult(e.target.value); setR({ multiplier: parseDecimal(e.target.value) ?? Number.NaN }); }} />}</Field>
              ) : (
                <Field label={tx('الزيادة (ر.س)', 'Markup (SAR)')} error={errs.includes('markup') ? errText.markup : null}>{(p) => <Input {...p} dir="ltr" inputMode="decimal" value={markup} onChange={(e) => { setMarkup(e.target.value); const v = parseDecimal(e.target.value); setR({ markup: v === null ? Number.NaN : Math.round(v * 100) }); }} />}</Field>
              )}
              <Field label={tx('الحد الأدنى للهامش ٪', 'Minimum margin %')} error={errs.includes('min') ? errText.min : null} hint={tx('الصف الأقل منه لا يُستورد', 'Rows below it are not imported')}>{(p) => <Input {...p} dir="ltr" inputMode="numeric" value={Number.isFinite(r.minMarginPct) ? String(r.minMarginPct) : ''} onChange={(e) => { const v = parseDecimal(e.target.value); setR({ minMarginPct: v === null ? Number.NaN : v }); }} />}</Field>
              <Field label={tx('تقريب السعر', 'Price rounding')}>{(p) => <Select {...p} value={r.rounding} onChange={(e) => setR({ rounding: e.target.value as PricingRule['rounding'] })}>
                <option value="none">{tx('بدون', 'None')}</option><option value="00">{tx('لأقرب ريال (.00)', 'Whole riyal (.00)')}</option><option value="95">.95</option><option value="99">.99</option>
              </Select>}</Field>
              <label className="flex items-center justify-between gap-3 self-end rounded-xl bg-surface-2 px-4 py-2.5"><span className="text-sm font-medium text-fg">{tx('أضف ضريبة ١٥٪ فوق السعر', 'Add 15% VAT on top')}</span><Switch checked={r.addVat} onChange={(v) => setR({ addVat: v })} label={tx('أضف ضريبة ١٥٪ فوق السعر', 'Add 15% VAT on top')} /></label>
            </div>
            <p className="text-xs text-muted">{tx('أسعار المتجر تُعرض شاملة الضريبة، لذلك يُحسب الهامش بعد خصمها من السعر.', 'Store prices show VAT-inclusive, so margin is worked out after taking VAT off the price.')}</p>
          </div>
        </Card>
        <Card aria-labelledby="ds-fw">
          <CardHeader id="ds-fw" title={tx('تحويل الطلبات للمورد', 'Forwarding orders to the supplier')} />
          <div className="space-y-3 px-5 pb-5">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('حوّل تلقائيًا عند الدفع', 'Forward automatically on payment')}</span><Switch checked={d.draft.autoForward} onChange={(v) => d.set({ autoForward: v })} label={tx('حوّل تلقائيًا عند الدفع', 'Forward automatically on payment')} /></label>
            <p className="flex items-center gap-2 text-xs text-muted"><Simulated />{tx('رسالة المورد محاكاة: يُسجّل طلب الشراء ولا يُرسل بريد فعلي.', 'The supplier message is simulated: the purchase order is recorded, no real email is sent.')}</p>
          </div>
        </Card>
      </div>
      <Card aria-labelledby="ds-ex" className="lg:sticky lg:top-20">
        <CardHeader id="ds-ex" title={tx('جرّب القاعدة', 'Try the rule')} />
        <div className="space-y-3 px-5 pb-5">
          <Field label={tx('تكلفة بالريال', 'Cost in riyals')}>{(p) => <Input {...p} dir="ltr" inputMode="decimal" value={sample} onChange={(e) => setSample(e.target.value)} />}</Field>
          {ex && !errs.length ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-surface-2 p-3"><dt className="text-xs text-muted">{tx('سعر البيع', 'Selling price')}</dt><dd className="font-semibold"><Money v={ex.price} /></dd></div>
              <div className="rounded-xl bg-surface-2 p-3"><dt className="text-xs text-muted">{tx('الهامش', 'Margin')}</dt><dd className={cn('font-semibold', ex.marginPct < r.minMarginPct && 'text-red-700 dark:text-red-400')}><Money v={ex.margin} /> · {ex.marginPct}{tx('٪', '%')}</dd></div>
            </dl>
          ) : <p className="text-sm text-muted">{tx('أدخل تكلفة صحيحة.', 'Enter a valid cost.')}</p>}
          {ex && ex.marginPct < r.minMarginPct && <p className="text-xs text-red-700 dark:text-red-400">{tx('هذا المنتج لن يُستورد: الهامش أقل من الحد الأدنى.', 'This product would not be imported: margin below the minimum.')}</p>}
        </div>
      </Card>
      <SaveBar dirty={d.dirty} error={d.dirty && errs.length ? errText[errs[0]] : undefined} onSave={d.save} onDiscard={() => { d.discard(); setMult(String(d.saved.rule.multiplier)); setMarkup((d.saved.rule.markup / 100).toFixed(2)); }} />
    </div>
  );
}
