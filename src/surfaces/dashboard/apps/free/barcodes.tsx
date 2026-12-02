// Barcode & price labels (`#/dashboard/apps/free/barcodes?q=`): pick products or variants and how many labels of each
// (or «one per unit in stock» at a location), choose the label size and what it shows, preview the sheet, then print.
// Barcodes are Code-128 drawn here; a product without its own barcode uses its SKU. Each print is logged.
import { useMemo, useState } from 'react';
import { Barcode, Boxes, Printer, Search } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { formatMoney } from '../../../../core/format';
import { link, replace, useRoute } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { currentActor, levelsStore, locationsStore, logAction, productsStore } from '../../../merchant/stores';
import { available } from '../../../merchant/inventory';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Money, Ref, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Modal, SaveBar, SearchInput, Select, useToast } from '../../../../ds/kit';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates, NumInput } from './store-kit';
import { LabeledSwitch, Stat, Stats, useAppForm } from './integrations-ui';
import { BARCODE_DEFAULTS, LABEL_SIZES, c128Bars, encodable, expand, labelRows, qtyErrors, sizeOf, type BarcodeSettings, type LabelRow } from './barcodes-model';

/** The labels being prepared (kept for the session; printing does not clear it). */
const pickStore = createStore.key('dashboard.freeApps.barcodes.pick')<Record<string, number>>(() => ({}));

export function Code128({ value, height = 40, className }: { value: string; height?: number; className?: string }) {
  if (!encodable(value)) return null;
  const { bars, width } = c128Bars(value);
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={className} role="img" aria-label={`Code 128: ${value}`}>
      <rect width={width} height={height} fill="#fff" />
      {bars.map(([x, w], i) => <rect key={i} x={x} y={0} width={w} height={height} fill="#000" />)}
    </svg>
  );
}

function Label({ r, s }: { r: LabelRow; s: BarcodeSettings }) {
  const { lang } = useLang();
  const z = sizeOf(s.size);
  const small = z.h <= 25;
  return (
    <div className="lak-label flex flex-col items-center justify-between overflow-hidden bg-white p-[1.5mm] text-center text-black" style={{ width: `${z.w}mm`, height: `${z.h}mm` }} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {s.showName && <p className={cn('w-full truncate font-semibold leading-tight', small ? 'text-[7pt]' : 'text-[9pt]')}>{r.name[lang]}{r.variant && ` · ${r.variant}`}</p>}
      <Code128 value={r.code} className="w-full flex-1" height={40} />
      <p className={cn('flex w-full items-center justify-between gap-1 leading-tight', small ? 'text-[6.5pt]' : 'text-[8pt]')}>
        {s.showSku ? <bdi dir="ltr" className="truncate font-mono">{r.code}</bdi> : <span />}
        {s.showPrice && <span className="whitespace-nowrap font-bold" dir="ltr">{s.showCompare && r.compareAt && r.compareAt > r.price && <s className="me-1 font-normal opacity-60">{formatMoney(r.compareAt)}</s>}{formatMoney(r.price)} {lang === 'ar' ? 'ر.س' : 'SAR'}</span>}
      </p>
    </div>
  );
}

export default function Barcodes({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const all = settingsOf<BarcodeSettings>(freeAppsStore.use(), id, BARCODE_DEFAULTS);
  const jobs = all.jobs;
  type Look = Pick<BarcodeSettings, 'size' | 'showName' | 'showPrice' | 'showSku' | 'showCompare'> & Record<string, unknown>;
  const savedLook: Look = { size: all.size, showName: all.showName, showPrice: all.showPrice, showSku: all.showSku, showCompare: all.showCompare };
  const f = useAppForm<Look>(id, savedLook, { ar: 'إعدادات ملصق الباركود', en: 'Barcode label settings' });
  const d = { draft: f.draft, set: f.set, dirty: f.dirty, saved: all };
  const s = { ...all, ...f.draft };
  const products = productsStore.use();
  const levels = levelsStore.use();
  const locs = locationsStore.use().filter((l) => l.active);
  const rows = useMemo(() => labelRows(products), [products]);
  const pick = pickStore.use();
  const [loc, setLoc] = useState(locs[0]?.id ?? '');
  const [confirm, setConfirm] = useState(false);
  const q = route.query.get('q') ?? '';
  const shown = rows.filter((r) => !q.trim() || `${r.name.ar} ${r.name.en} ${r.sku} ${r.variant}`.toLowerCase().includes(q.trim().toLowerCase()));
  const errs = qtyErrors(pick);
  const labels = expand(rows, pick);
  const chosen = Object.keys(pick).length;
  const stockAt = (sku: string) => { const l = levels.find((x) => x.sku === sku && x.loc === loc); return l ? Math.max(0, available(l)) : 0; };
  const noBarcode = rows.filter((r) => r.codeFrom === 'sku').length;
  const bad = rows.filter((r) => !encodable(r.code));

  const setQty = (k: string, n: number | null) => pickStore.set((p) => { const x = { ...p }; if (n === null) delete x[k]; else x[k] = n; return x; });
  const fromStock = () => {
    const next: Record<string, number> = {};
    shown.forEach((r) => { const n = stockAt(r.sku); if (n > 0) next[r.key] = n; });
    pickStore.set(next);
    toast({ tone: 'info', text: tx(`اختير ${Object.keys(next).length} صنفًا بعدد المتاح في الموقع`, `Picked ${Object.keys(next).length} SKUs at the units available there`) });
  };
  const print = () => {
    const job = { at: new Date().toISOString(), by: currentActor().name, labels: labels.length, skus: chosen, size: d.saved.size };
    saveAppSettings(id, { jobs: [job, ...jobs].slice(0, 20) });
    logAction('apps', { ar: `طبع ${labels.length} ملصق باركود (${chosen} صنفًا)`, en: `Printed ${labels.length} barcode labels (${chosen} SKUs)` }, { target: id });
    setConfirm(false);
    window.setTimeout(() => window.print(), 50);
  };
  const z = sizeOf(d.saved.size);

  return (
    <div className="space-y-4">
      <style>{`@media print { @page { size: ${z.w}mm ${z.h}mm; margin: 0 } body * { visibility: hidden !important } #lak-labels, #lak-labels * { visibility: visible !important } #lak-labels { position: fixed; inset: 0; display: block !important } #lak-labels .lak-label { break-after: page; page-break-after: always } }`}</style>
      <Card aria-labelledby="bc-res">
        <CardHeader id="bc-res" title={tx('النتائج', 'Results')} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('أصناف قابلة للطباعة', 'Printable SKUs')} value={rows.length} />
            <Stat label={tx('بلا باركود خاص', 'No own barcode')} value={noBarcode} hint={tx('يُطبع رمز SKU باركودًا بدلًا منه. أضف الباركود من صفحة المنتج.', 'The SKU is printed as the barcode instead. Add one on the product page.')} />
            <Stat label={tx('ملصقات طُبعت', 'Labels printed')} value={jobs.reduce((n, j) => n + j.labels, 0)} />
            <Stat label={tx('مرات الطباعة', 'Print runs')} value={jobs.length} />
          </Stats>
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card aria-labelledby="bc-pick" className="min-w-0">
          <CardHeader id="bc-pick" title={tx('اختر الأصناف والكميات', 'Pick SKUs and quantities')} hint={<InfoHint>{tx('الكمية = عدد الملصقات لكل صنف (حتى ٥٠٠).', 'Quantity = labels per SKU (up to 500).')}</InfoHint>} />
          <div className="space-y-3 px-5 pb-5">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-48"><SearchInput value={q} onChange={(v) => replace(link('/dashboard/apps/free/barcodes', { q: v || undefined }))} placeholder={tx('ابحث بالاسم أو SKU', 'Search name or SKU')} /></div>
              <Field label={tx('الموقع', 'Location')} className="w-40">{(p) => <Select {...p} value={loc} onChange={(e) => setLoc(e.target.value)}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name[lang]}</option>)}</Select>}</Field>
              <Button variant="secondary" onClick={fromStock} disabled={!loc}><Boxes className="size-4" aria-hidden="true" />{tx('ملصق لكل قطعة متاحة', 'One per unit available')}</Button>
            </div>
            {bad.length > 0 && <Alert tone="warn" title={tx('رموز لا تُطبع', 'Codes that can’t print')}>{tx('هذه تحتوي حروفًا غير لاتينية: ', 'These contain non-Latin characters: ')}<Ref>{bad.map((r) => r.code).join(', ')}</Ref></Alert>}
            {!shown.length ? <EmptyState icon={<Search className="size-6" aria-hidden="true" />} title={rows.length ? tx('لا صنف بهذا البحث', 'No SKU matches') : tx('لا منتجات مادية بعد', 'No physical products yet')} /> : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {shown.map((r) => {
                  const on = r.key in pick;
                  return (
                    <li key={r.key} className={cn('flex flex-wrap items-center gap-3 px-3 py-2.5', on && 'bg-brand-500/[.04]')}>
                      <Checkbox label={tx(`اختر ${r.sku}`, `Pick ${r.sku}`)} checked={on} onChange={(v) => setQty(r.key, v ? 1 : null)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-fg">{r.name[lang]}{r.variant && <span className="text-muted"> · {r.variant}</span>}</p>
                        <p className="flex flex-wrap items-center gap-2 text-xs text-muted"><Ref>{r.sku}</Ref>{r.codeFrom === 'sku' ? <Badge tone="gray">{tx('SKU كباركود', 'SKU as barcode')}</Badge> : <Badge tone="green">{tx('باركود', 'Barcode')}</Badge>}<Money v={r.price} /><span>· {tx(`متاح ${stockAt(r.sku)}`, `${stockAt(r.sku)} available`)}</span></p>
                      </div>
                      {on && (
                        <div className="w-24">
                          <label className="sr-only" htmlFor={`bq-${r.key}`}>{tx('عدد الملصقات', 'Labels')}</label>
                          <NumInput id={`bq-${r.key}`} value={pick[r.key]} aria-invalid={!!errs[r.key] || undefined} onChange={(n) => setQty(r.key, n)} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>

        <div className="min-w-0 space-y-4 lg:sticky lg:top-20">
          <Card aria-labelledby="bc-set">
            <CardHeader id="bc-set" title={tx('الملصق', 'Label')} />
            <div className="space-y-3 px-5 pb-5">
              <Field label={tx('المقاس', 'Size')}>{(p) => <Select {...p} value={s.size} onChange={(e) => d.set({ size: e.target.value as BarcodeSettings['size'] })}>{LABEL_SIZES.map((z) => <option key={z.id} value={z.id}>{z.label[lang]}</option>)}</Select>}</Field>
              <div className="grid gap-2">
                <LabeledSwitch checked={s.showName} onChange={(v) => d.set({ showName: v })} label={tx('اسم المنتج والخيار', 'Product and option name')} />
                <LabeledSwitch checked={s.showPrice} onChange={(v) => d.set({ showPrice: v })} label={tx('السعر شامل الضريبة', 'Price incl. VAT')} />
                {s.showPrice && <LabeledSwitch checked={s.showCompare} onChange={(v) => d.set({ showCompare: v })} label={tx('السعر قبل الخصم إن وُجد', 'Price before discount, if any')} />}
                <LabeledSwitch checked={s.showSku} onChange={(v) => d.set({ showSku: v })} label={tx('الرمز تحت الباركود', 'Code under the barcode')} />
              </div>
              <div className="grid place-items-center rounded-xl border border-dashed border-border bg-surface-2 p-3">
                {(labels[0] ?? rows[0]) ? <div className="max-w-full origin-center shadow-sm ring-1 ring-black/10"><Label r={labels[0] ?? rows[0]} s={s} /></div> : <Barcode className="size-8 text-muted" aria-hidden="true" />}
              </div>
              <p className="text-center text-xs text-muted">{tx('معاينة بالمقاس الفعلي تقريبًا', 'Preview at about real size')}</p>
            </div>
          </Card>
          <Card className="space-y-3 p-5">
            <p className="text-sm text-fg">{labels.length ? tx(`${labels.length} ملصقًا من ${chosen} صنفًا`, `${labels.length} labels from ${chosen} SKUs`) : tx('لم تختر أصنافًا بعد', 'No SKUs picked yet')}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setConfirm(true)} disabled={!labels.length || Object.keys(errs).length > 0 || d.dirty}><Printer className="size-4" aria-hidden="true" />{tx('اطبع الملصقات', 'Print labels')}</Button>
              {chosen > 0 && <Button variant="ghost" onClick={() => pickStore.set({})}>{tx('امسح الاختيار', 'Clear picks')}</Button>}
            </div>
            {d.dirty && <p className="text-xs text-muted">{tx('احفظ إعدادات الملصق أولًا.', 'Save the label settings first.')}</p>}
            {Object.keys(errs).length > 0 && <p className="text-xs text-red-700 dark:text-red-400">{tx('الكمية من ١ إلى ٥٠٠.', 'Quantity must be 1–500.')}</p>}
          </Card>
        </div>
      </div>

      {jobs.length > 0 && (
        <Card aria-labelledby="bc-log">
          <CardHeader id="bc-log" title={tx('سجل الطباعة', 'Print log')} />
          <ul className="mx-5 mb-5 divide-y divide-border rounded-xl border border-border text-sm">
            {jobs.map((j, i) => <li key={i} className="flex flex-wrap items-center gap-3 px-4 py-2.5"><Printer className="size-4 text-muted" aria-hidden="true" /><span className="text-fg">{tx(`${j.labels} ملصقًا · ${j.skus} صنفًا`, `${j.labels} labels · ${j.skus} SKUs`)}</span><span className="text-xs text-muted">{sizeOf(j.size).label[lang]}</span><span className="ms-auto text-xs text-muted">{j.by} · <Ref>{j.at.slice(0, 16).replace('T', ' ')}</Ref></span></li>)}
          </ul>
        </Card>
      )}

      <div id="lak-labels" className="hidden" aria-hidden="true">{labels.map((r, i) => <Label key={i} r={r} s={d.saved} />)}</div>
      <SaveBar dirty={f.dirty} saving={f.saving} onSave={() => f.commit(f.draft, { ar: 'حفظ إعدادات ملصق الباركود', en: 'Saved barcode label settings' })} onDiscard={f.discard} />

      {confirm && (
        <Modal size="lg" title={tx(`طباعة ${labels.length} ملصقًا`, `Print ${labels.length} labels`)} description={tx(`مقاس ${z.label.ar}. اختر طابعة الملصقات في نافذة الطباعة، وملصقًا واحدًا لكل صفحة.`, `${z.label.en}. Pick your label printer in the print dialog, one label per page.`)} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={print}><Printer className="size-4" aria-hidden="true" />{tx('اطبع', 'Print')}</Button></>}>
          <div className="flex max-h-[50vh] flex-wrap justify-center gap-2 overflow-y-auto rounded-xl bg-surface-2 p-3" data-testid="label-sheet">
            {labels.slice(0, 24).map((r, i) => <div key={i} className="ring-1 ring-black/10"><Label r={r} s={d.saved} /></div>)}
          </div>
          {labels.length > 24 && <p className="mt-2 text-xs text-muted">{tx(`تُعرض أول ٢٤؛ تُطبع كلها (${labels.length}).`, `First 24 shown; all ${labels.length} print.`)}</p>}
        </Modal>
      )}
    </div>
  );
}
