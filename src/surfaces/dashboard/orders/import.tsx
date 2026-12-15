// Import orders (`#/dashboard/orders/import`): choose or paste a CSV → match its columns to order fields → preview
// every row with its problems → create only the orders whose rows are all valid, marked «imported». Nothing changes
// before «Import»; the file and mapping are kept for this session.
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileDown, FileUp, Upload } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { createStore } from '../../../core/store';
import { customersStore, levelsStore, logAction, ordersStore, productsStore, settingsStore, testStore } from '../../merchant/stores';
import { Alert, DataTable, Field, Modal, PageHeader, Select, Textarea, useToast, type Column } from '../../../ds/kit';
import { Badge, Button, Card, CardHeader, EmptyState, LinkButton, Money, Ref, Segmented, cn, useTx } from '../../../ds/ui';
import { downloadCsv } from '../finance/download';
import { useUnsaved } from '../unsaved';
import { orderPerms, skuOptions } from './model';
import { auditOrder, ohref, useActor } from './ui';
import {
  IMPORT_FIELDS, ORDER_TEMPLATE, REQUIRED_FIELDS, applyOrderImport, guessMapping, missingFields, previewImport, readFile,
  type CheckedRow, type ImportField, type ImportPay, type Mapping, type RowError,
} from './import-model';
import { Lock } from 'lucide-react';

interface ImportDraft { name: string; text: string; mapping: Mapping | null; pay: ImportPay }
const blank = (): ImportDraft => ({ name: '', text: '', mapping: null, pay: 'paid' });
export const importDraftStore = createStore.key('dashboard.orders.importDraft')<ImportDraft>(blank);

export default function ImportOrders() {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const who = useActor();
  const perms = orderPerms(testStore.use().role);
  const d = importDraftStore.use();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const zones = settingsStore.use().zones;
  const options = useMemo(() => skuOptions(products, levels), [products, levels]);
  const [confirm, setConfirm] = useState(false);
  const [report, setReport] = useState<{ refs: string[]; skipped: number; file: string } | null>(null);
  const [onlyBad, setOnlyBad] = useState(false);
  const set = (p: Partial<ImportDraft>) => importDraftStore.set((x) => ({ ...x, ...p }));
  const file = d.text.trim() ? readFile(d.text) : null;
  const mapping = file && !file.problem ? d.mapping ?? guessMapping(file.headers) : null;
  const missing = mapping ? missingFields(mapping) : [];
  const preview = useMemo(() => (file && !file.problem && mapping && !missing.length ? previewImport(file.rows, mapping, options, zones, d.pay) : null), [d.text, JSON.stringify(mapping), options, zones, d.pay]); // eslint-disable-line react-hooks/exhaustive-deps
  useUnsaved(!!d.text.trim(), { ar: 'ملف استيراد الطلبات', en: 'Order import file' });
  const back = { href: ohref(), label: tx('الطلبات', 'Orders') };

  const F: Record<ImportField, string> = {
    order: tx('رقم الطلب', 'Order number'), name: tx('اسم العميل', 'Customer name'), phone: tx('الجوال', 'Mobile'), email: tx('البريد', 'Email'), city: tx('المدينة', 'City'),
    address: tx('العنوان', 'Address'), sku: tx('رمز المنتج SKU', 'Product SKU'), qty: tx('الكمية', 'Quantity'), price: tx('سعر الوحدة', 'Unit price'), shipping: tx('رسوم الشحن', 'Shipping fee'),
    payment: tx('حالة الدفع', 'Payment'), note: tx('ملاحظة', 'Note'),
  };
  const why: Record<RowError, string> = {
    name: tx('الاسم مفقود', 'Name missing'), phone: tx('جوال سعودي غير صالح', 'Invalid Saudi mobile'), email: tx('بريد غير صالح', 'Invalid email'), city: tx('مدينة مفقودة أو غير معروفة', 'City missing or unknown'),
    address: tx('العنوان مفقود', 'Address missing'), sku: tx('منتج أو SKU غير معروف', 'Unknown product or SKU'), qty: tx('كمية غير صحيحة', 'Invalid quantity'), price: tx('سعر غير صحيح', 'Invalid price'),
    shipping: tx('رسوم شحن غير صحيحة', 'Invalid shipping fee'), payment: tx('حالة دفع غير مفهومة', 'Unclear payment status'), stock: tx('المخزون لا يكفي', 'Not enough stock'),
    conflict: tx('عميل مختلف بنفس رقم الطلب', 'Different customer, same order number'), zone: tx('لا منطقة شحن للمدينة', 'No shipping zone for the city'),
  };
  const payLabel: Record<ImportPay, string> = { paid: tx('مدفوع', 'Paid'), cod: tx('عند الاستلام', 'Cash on delivery'), link: tx('غير مدفوع (رابط)', 'Unpaid (link)') };

  if (!perms.fulfil) return (
    <div className="space-y-6"><PageHeader back={back} title={tx('استيراد الطلبات', 'Import orders')} />
      <Card><EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('استيراد الطلبات يحتاج دور المالك أو التجهيز', 'Importing orders needs the owner or fulfilment role')} /></Card></div>
  );

  const onFile = async (f: File | undefined) => { if (!f) return; set({ name: f.name, text: await f.text(), mapping: null }); setReport(null); };
  const run = () => {
    if (!preview) return;
    const book = { orders: ordersStore.get(), levels: levelsStore.get(), customers: customersStore.get() };
    const fname = d.name || 'pasted.csv';
    const r = applyOrderImport(preview, fname, book, zones, who, Date.now());
    ordersStore.set(r.orders);
    levelsStore.set(r.levels);
    customersStore.set(r.customers);
    for (const o of r.created) auditOrder(undefined, o);
    logAction('orders', { ar: `استورد ${r.created.length} طلبًا من ${fname}`, en: `Imported ${r.created.length} orders from ${fname}` }, { after: String(r.created.length), target: r.created.slice(0, 10).map((o) => o.ref).join(',') });
    setReport({ refs: r.created.map((o) => o.ref), skipped: preview.orders.length - r.created.length, file: fname });
    setConfirm(false);
    importDraftStore.set(blank());
    toast({ tone: 'ok', text: tx(`استُورد ${r.created.length} طلبًا`, `${r.created.length} orders imported`) });
  };

  const rows = preview ? (onlyBad ? preview.rows.filter((r) => r.errors.length || r.heldBack) : preview.rows) : [];
  const result = (r: CheckedRow) => r.errors.length ? <span className="flex flex-wrap gap-1">{r.errors.map((e) => <Badge key={e} tone="red">{why[e]}</Badge>)}</span>
    : r.heldBack ? <Badge tone="amber">{tx('ينتظر: سطر آخر في طلبه فيه خطأ', 'Waiting: another line of its order has an error')}</Badge> : <Badge tone="green">{tx('سيُستورد', 'Will be imported')}</Badge>;
  const cols: Column<CheckedRow>[] = [
    { key: 'l', header: tx('السطر', 'Line'), cell: (r) => <span className="tabular-nums text-muted">{r.line}</span> },
    { key: 'o', header: tx('الطلب', 'Order'), cell: (r) => <Ref>{r.key.startsWith('#line-') ? '—' : r.key}</Ref> },
    { key: 'c', header: tx('العميل', 'Customer'), cell: (r) => <span className="block max-w-44 truncate text-fg">{r.name || '—'}<span className="block text-xs text-muted"><bdi dir="ltr">{r.phone || '—'}</bdi> · {r.city?.[lang] ?? (r.cityText || '—')}</span></span> },
    { key: 's', header: tx('المنتج', 'Item'), cell: (r) => <span className="block max-w-48 truncate">{r.opt ? r.opt.name[lang] : <Ref>{r.sku || '—'}</Ref>}<span className="block text-xs text-muted tabular-nums">× {r.qty || '—'}{r.opt && <> · <Money v={r.unit} /></>}</span></span> },
    { key: 'p', header: tx('الدفع', 'Payment'), hideBelow: 'lg', cell: (r) => <span className="text-[13px] text-muted">{r.pay ? payLabel[r.pay] : '—'}</span> },
    { key: 'r', header: tx('النتيجة', 'Result'), cell: result },
  ];

  return (
    <div className="space-y-6">
      <PageHeader back={back} title={tx('استيراد الطلبات', 'Import orders')} description={tx('من ملف CSV: طابق الأعمدة، راجع كل سطر، ثم استورد الصالح فقط', 'From a CSV file: match the columns, review every row, then import only the valid ones')}
        actions={<Button variant="secondary" onClick={() => downloadCsv('orders-template.csv', '﻿' + ORDER_TEMPLATE)}><FileDown className="size-4" aria-hidden="true" />{tx('نموذج الملف', 'Template')}</Button>} />

      {report && (
        <Alert tone="ok" title={tx(`استُورد ${report.refs.length} طلبًا من ${report.file}${report.skipped ? `، وتُرك ${report.skipped}` : ''}`, `${report.refs.length} ${report.refs.length === 1 ? 'order' : 'orders'} imported from ${report.file}${report.skipped ? `, ${report.skipped} left out` : ''}`)}
          action={<LinkButton variant="secondary" size="sm" href={ohref('', { src: 'import' })}>{tx('اعرض المستوردة', 'Show imported')}</LinkButton>}>
          {report.refs.length > 0 && <span className="flex flex-wrap gap-x-2">{report.refs.slice(0, 10).map((r) => <a key={r} href={ohref(r)} className="hover:underline"><Ref>#{r}</Ref></a>)}{report.refs.length > 10 && '…'}</span>}
        </Alert>
      )}

      <Card aria-labelledby="h-f">
        <CardHeader id="h-f" title={tx('1. الملف', '1. File')} hint={tx('كل سطر منتج واحد. الأسطر بنفس «رقم الطلب» تصبح طلبًا واحدًا. تُنشأ طلبات مفتوحة للتجهيز ويُحجز مخزونها.', 'One product per row. Rows with the same “order number” become one order. Orders are created open to fulfil, with stock held.')} />
        <div className="space-y-4 px-5 pb-5">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border px-4 py-6 text-sm font-medium text-muted hover:border-brand-300 hover:text-fg">
            <Upload className="size-5" aria-hidden="true" />{d.name ? <span className="text-fg">{d.name}</span> : tx('اختر ملف CSV', 'Choose a CSV file')}
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <Field label={tx('أو الصق المحتوى', 'Or paste the content')}>{(p) => <Textarea {...p} rows={4} dir="ltr" value={d.text} onChange={(e) => { set({ text: e.target.value, name: d.name || '', mapping: null }); setReport(null); }} placeholder={ORDER_TEMPLATE.split('\n').slice(0, 2).join('\n')} />}</Field>
          {d.text && <div className="flex justify-end"><Button variant="ghost" size="sm" onClick={() => importDraftStore.set(blank())}>{tx('امسح الملف', 'Clear file')}</Button></div>}
          {file?.problem && <Alert tone="bad" title={file.problem === 'tooMany' ? tx('الملف أكبر من 2000 سطر', 'The file has more than 2,000 rows') : file.problem === 'noRows' ? tx('لا أسطر بعد سطر العناوين', 'No rows after the header row') : tx('الملف فارغ', 'The file is empty')}>{tx('صحّح الملف ثم ارفعه مجددًا.', 'Fix the file and upload it again.')}</Alert>}
        </div>
      </Card>

      {file && !file.problem && mapping && (
        <Card aria-labelledby="h-m">
          <CardHeader id="h-m" title={tx('2. طابق الأعمدة', '2. Match the columns')} hint={tx('خمّنا من عناوين الملف؛ غيّر ما لا يطابق. الحقول المعلّمة بنجمة مطلوبة.', 'Guessed from the file’s headers; change what does not match. Starred fields are required.')} />
          <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-3">
            {IMPORT_FIELDS.map((f) => {
              const req = REQUIRED_FIELDS.includes(f);
              return (
                <Field key={f} label={`${F[f]}${req ? ' *' : ''}`} error={req && mapping[f] === undefined ? tx('اختر عمودًا', 'Choose a column') : null}>
                  {(p) => <Select {...p} value={mapping[f] === undefined ? '' : String(mapping[f])} onChange={(e) => set({ mapping: { ...mapping, [f]: e.target.value === '' ? undefined : Number(e.target.value) } })}>
                    <option value="">{req ? tx('اختر…', 'Choose…') : tx('— لا يوجد —', '— none —')}</option>
                    {file.headers.map((h, i) => <option key={i} value={i}>{h || tx(`عمود ${i + 1}`, `Column ${i + 1}`)}</option>)}
                  </Select>}
                </Field>
              );
            })}
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
              <p className="text-[13px] font-semibold text-fg">{tx('الدفع إن لم يذكره الملف', 'Payment when the file does not say')}</p>
              <Segmented label={tx('الدفع الافتراضي', 'Default payment')} value={d.pay} onChange={(v) => set({ pay: v })} options={(['paid', 'cod', 'link'] as ImportPay[]).map((v) => ({ value: v, label: payLabel[v] }))} />
            </div>
          </div>
        </Card>
      )}

      {preview && (
        <Card aria-labelledby="h-p">
          <CardHeader id="h-p" title={tx('3. المعاينة', '3. Preview')}
            action={<span className="flex flex-wrap items-center gap-2 text-xs"><Badge tone="green" icon={<CheckCircle2 className="size-3" aria-hidden="true" />}>{tx(`${preview.validOrders} طلب صالح`, `${preview.validOrders} ${preview.validOrders === 1 ? 'valid order' : 'valid orders'}`)}</Badge>{preview.badRows > 0 && <Badge tone="amber" icon={<AlertTriangle className="size-3" aria-hidden="true" />}>{tx(`${preview.badRows} سطر يُترك`, `${preview.badRows} ${preview.badRows === 1 ? 'row' : 'rows'} left out`)}</Badge>}</span>} />
          {preview.badRows > 0 && <div className="px-5 pb-3"><Button variant="ghost" size="sm" aria-pressed={onlyBad} className={cn(onlyBad && 'bg-surface-2')} onClick={() => setOnlyBad((v) => !v)}>{onlyBad ? tx('اعرض كل الأسطر', 'Show all rows') : tx('الأسطر التي فيها مشكلة فقط', 'Only rows with a problem')}</Button></div>}
          <div className="border-t border-border"><DataTable label={tx('معاينة الاستيراد', 'Import preview')} rows={rows.slice(0, 200)} columns={cols} rowKey={(r) => String(r.line)}
            card={(r) => (
              <div className="space-y-1.5">
                <p className="flex justify-between gap-2 text-sm"><span className="min-w-0 truncate font-medium text-fg">{r.name || '—'}</span><span className="shrink-0 text-xs text-muted">{tx('سطر', 'line')} {r.line}{!r.key.startsWith('#line-') && <> · <Ref>{r.key}</Ref></>}</span></p>
                <p className="text-xs text-muted">{r.opt ? r.opt.name[lang] : <Ref>{r.sku || '—'}</Ref>} × {r.qty || '—'} · {r.city?.[lang] ?? (r.cityText || '—')}</p>
                {result(r)}
              </div>
            )} /></div>
          {rows.length > 200 && <p className="px-5 py-2 text-xs text-muted">{tx(`تُعرض أول 200 من ${rows.length}`, `Showing the first 200 of ${rows.length}`)}</p>}
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4">
            <Button disabled={!preview.validOrders} onClick={() => setConfirm(true)} className="bg-brand-gradient hover:opacity-95"><FileUp className="size-4" aria-hidden="true" />{tx(`استورد ${preview.validOrders} طلبًا`, `Import ${preview.validOrders} ${preview.validOrders === 1 ? 'order' : 'orders'}`)}</Button>
            {preview.badRows > 0 && <span className="text-[13px] text-muted">{tx('الأسطر ذات المشاكل لا تُستورد، ولا يُستورد نصف طلب. صحّح الملف وأعد رفعه.', 'Rows with problems are not imported, and never half an order. Fix the file and upload it again.')}</span>}
          </div>
        </Card>
      )}
      {file && !file.problem && missing.length > 0 && <Alert tone="warn" title={tx('طابق الحقول المطلوبة لعرض المعاينة', 'Match the required fields to see the preview')}>{missing.map((f) => F[f]).join(tx('، ', ', '))}</Alert>}

      {confirm && preview && (
        <Modal title={tx(`استيراد ${preview.validOrders} طلبًا`, `Import ${preview.validOrders} ${preview.validOrders === 1 ? 'order' : 'orders'}`)} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={run}>{tx('استورد', 'Import')}</Button></>}>
          <ul className="list-disc space-y-1.5 ps-5 text-sm text-fg">
            <li>{tx(`يُنشأ ${preview.validOrders} طلبًا بأرقام جديدة، مصدرها «استيراد».`, `${preview.validOrders} orders are created with new numbers, source “Imported”.`)}</li>
            <li>{tx(`يُحجز ${preview.orders.filter((o) => o.ok).reduce((s, o) => s + o.rows.reduce((a, r) => a + r.qty, 0), 0)} قطعة في المخزون.`, `${preview.orders.filter((o) => o.ok).reduce((s, o) => s + o.rows.reduce((a, r) => a + r.qty, 0), 0)} units are held in stock.`)}</li>
            <li>{tx('العملاء يُطابقون بالجوال أو البريد، ومن لا يوجد يُضاف بلا موافقات تسويقية.', 'Customers are matched by mobile or email; new ones are added with no marketing consent.')}</li>
            <li>{tx('لا تصل العملاء أي رسالة.', 'No message reaches the customers.')}</li>
            {preview.badRows > 0 && <li>{tx(`${preview.badRows} سطرًا لا يُستورد.`, `${preview.badRows} rows are not imported.`)}</li>}
          </ul>
        </Modal>
      )}
    </div>
  );
}
