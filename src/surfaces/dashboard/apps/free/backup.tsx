// Store backup (`#/dashboard/apps/free/backup`): choose products, customers and orders, CSV files (one per set) or a
// single JSON file, see what will be written (rows, size, file names, a sample), download, and keep a log of who made
// each backup and when. An optional reminder shows here when the last backup is older than the chosen interval.
import { useMemo, useState } from 'react';
import { DatabaseBackup, Download, FileJson, FileSpreadsheet, ShieldAlert } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { currentActor, customersStore, logAction, ordersStore, productsStore, settingsStore, testStore } from '../../../merchant/stores';
import { Button, Card, CardHeader, EmptyState, InfoHint, Ref, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Modal, SaveBar, Select, useToast } from '../../../../ds/kit';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates } from './store-kit';
import { Stat, Stats, useAppForm } from './integrations-ui';
import { BACKUP_DEFAULTS, DATASETS, buildFiles, bytes, nextBackupId, reminderDue, sizeLabel, type BackupSettings, type Dataset, type Format } from './backup-model';

const SET_LABEL: Record<Dataset, { ar: string; en: string }> = { products: { ar: 'المنتجات', en: 'Products' }, customers: { ar: 'العملاء', en: 'Customers' }, orders: { ar: 'الطلبات', en: 'Orders' } };
type Form = Pick<BackupSettings, 'sets' | 'format' | 'remind'> & Record<string, unknown>;

function save(file: { name: string; type: string; text: string }) {
  const url = URL.createObjectURL(new Blob([file.text], { type: file.type }));
  const a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export default function Backup({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const role = testStore.use().role;
  if (role !== 'owner') return <Card><EmptyState icon={<ShieldAlert className="size-6" aria-hidden="true" />} title={tx('النسخة الاحتياطية لمالك المتجر فقط', 'Backups are for the store owner only')}>{tx('تحتوي بيانات العملاء الشخصية.', 'They contain customers’ personal data.')}</EmptyState></Card>;
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const all = settingsOf<BackupSettings>(freeAppsStore.use(), id, BACKUP_DEFAULTS);
  const f = useAppForm<Form>(id, { sets: all.sets, format: all.format, remind: all.remind }, { ar: 'إعدادات النسخة الاحتياطية', en: 'Backup settings' });
  const d = f.draft;
  const products = productsStore.use(), customers = customersStore.use(), orders = ordersStore.use();
  const slug = settingsStore.use().domain.slug;
  const [confirm, setConfirm] = useState(false);
  const counts: Record<Dataset, number> = { products: products.length, customers: customers.length, orders: orders.length };
  const now = Date.now();
  const files = useMemo(() => (d.sets.length ? buildFiles({ products, customers, orders }, d.sets, d.format, slug, now) : []), [products, customers, orders, d.sets, d.format, slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const size = bytes(files);
  const due = reminderDue(all.remind, all.log, now);
  const last = all.log[0];

  const run = () => {
    const fresh = buildFiles({ products, customers, orders }, d.sets, d.format, slug, Date.now());
    fresh.forEach((file, i) => window.setTimeout(() => save(file), i * 400));
    const rec = { id: nextBackupId(all.log), at: new Date().toISOString(), by: currentActor().name, sets: d.sets, format: d.format, files: fresh.map((x) => x.name), counts: Object.fromEntries(d.sets.map((s) => [s, counts[s]])), bytes: bytes(fresh) };
    saveAppSettings(id, { log: [rec, ...all.log].slice(0, 30) });
    logAction('apps', { ar: `نزّل نسخة احتياطية ${rec.id} (${d.sets.map((s) => SET_LABEL[s].ar).join('، ')})`, en: `Downloaded backup ${rec.id} (${d.sets.map((s) => SET_LABEL[s].en).join(', ')})` }, { target: rec.id });
    setConfirm(false);
    toast({ tone: 'ok', text: tx(`نُزّل ${fresh.length} ملف وسُجّل في السجل`, `${fresh.length} file(s) downloaded and logged`) });
  };

  return (
    <div className="space-y-4">
      {due && <Alert tone="warn" title={last ? tx('حان وقت نسخة احتياطية جديدة', 'Time for a new backup') : tx('لم تأخذ نسخة احتياطية بعد', 'You haven’t made a backup yet')} action={<Button size="sm" onClick={() => setConfirm(true)} disabled={!d.sets.length || f.dirty}>{tx('خذ نسخة الآن', 'Back up now')}</Button>}>{last ? tx(`آخر نسخة ${last.at.slice(0, 10)}.`, `Last backup ${last.at.slice(0, 10)}.`) : tx('التذكير مفعّل.', 'The reminder is on.')}</Alert>}
      <Card aria-labelledby="bk-res">
        <CardHeader id="bk-res" title={tx('النتائج', 'Results')} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('نسخ مأخوذة', 'Backups made')} value={all.log.length} />
            <Stat label={tx('آخر نسخة', 'Last backup')} value={last ? <Ref>{last.at.slice(0, 10)}</Ref> : '—'} />
            <Stat label={tx('السجلات الآن', 'Records now')} value={counts.products + counts.customers + counts.orders} hint={tx('منتجات + عملاء + طلبات', 'Products + customers + orders')} />
            <Stat label={tx('حجم النسخة', 'Backup size')} value={files.length ? sizeLabel(size) : '—'} />
          </Stats>
        </div>
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card aria-labelledby="bk-set">
          <CardHeader id="bk-set" title={tx('ماذا تحفظ', 'What to back up')} hint={tx('يُنزَّل إلى جهازك فقط. احفظه في مكان آمن؛ فيه بيانات عملاء شخصية.', 'Downloads to your device only. Keep it safe; it holds customers’ personal data.')} />
          <div className="space-y-4 px-5 pb-5">
            <fieldset className="space-y-2">
              <legend className="sr-only">{tx('البيانات', 'Data')}</legend>
              {DATASETS.map((s) => (
                <label key={s} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-sm">
                  <Checkbox label={SET_LABEL[s][lang]} checked={d.sets.includes(s)} onChange={(v) => f.set({ sets: v ? DATASETS.filter((x) => x === s || d.sets.includes(x)) : d.sets.filter((x) => x !== s) })} />
                  <span className="flex-1 text-fg">{SET_LABEL[s][lang]}</span><span className="text-xs tabular-nums text-muted">{tx(`${counts[s]} سجلًا`, `${counts[s]} records`)}</span>
                </label>
              ))}
              {!d.sets.length && <p className="text-xs text-red-700 dark:text-red-400">{tx('اختر نوعًا واحدًا على الأقل', 'Pick at least one')}</p>}
            </fieldset>
            <Segmented label={tx('الصيغة', 'Format')} value={d.format} onChange={(v) => f.set({ format: v as Format })} options={[{ value: 'csv', label: tx('ملفات CSV (Excel)', 'CSV files (Excel)') }, { value: 'json', label: tx('ملف JSON واحد', 'One JSON file') }]} />
            <Field label={tx('تذكير بأخذ نسخة', 'Backup reminder')} className="w-56" hint={<InfoHint>{tx('يظهر تنبيه هنا وفي سجل النشاط إذا مرت المدة دون نسخة.', 'A notice shows here when the interval passes without a backup.')}</InfoHint>}>{(p) => <Select {...p} value={d.remind} onChange={(e) => f.set({ remind: e.target.value as Form['remind'] })}><option value="off">{tx('بدون', 'Off')}</option><option value="weekly">{tx('كل أسبوع', 'Every week')}</option><option value="monthly">{tx('كل شهر', 'Every month')}</option></Select>}</Field>
            <Button onClick={() => setConfirm(true)} disabled={!d.sets.length || f.dirty}><Download className="size-4" aria-hidden="true" />{tx('نزّل النسخة', 'Download backup')}</Button>
            {f.dirty && <p className="text-xs text-muted">{tx('احفظ اختياراتك أولًا.', 'Save your choices first.')}</p>}
          </div>
        </Card>
        <Card aria-labelledby="bk-pv" className="min-w-0">
          <CardHeader id="bk-pv" title={tx('ما سيُنزَّل', 'What will download')} />
          <div className="space-y-3 px-5 pb-5">
            {!files.length ? <p className="text-sm text-muted">{tx('لا شيء مختار.', 'Nothing chosen.')}</p> : files.map((x) => (
              <div key={x.name} className="min-w-0 rounded-xl border border-border">
                <p className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs"><span className="text-muted">{x.type.startsWith('application/json') ? <FileJson className="size-4" aria-hidden="true" /> : <FileSpreadsheet className="size-4" aria-hidden="true" />}</span><Ref>{x.name}</Ref><span className="ms-auto text-muted">{sizeLabel(bytes([x]))}</span></p>
                <pre className="scrollbar-thin max-h-28 overflow-auto px-3 py-2 text-[11px] leading-relaxed text-muted" dir="ltr">{x.text.replace(/^﻿/, '').split(/\r?\n/).slice(0, 4).join('\n')}</pre>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card aria-labelledby="bk-log">
        <CardHeader id="bk-log" title={tx('سجل النسخ', 'Backup log')} />
        <div className="px-5 pb-5">
          {!all.log.length ? <EmptyState icon={<DatabaseBackup className="size-6" aria-hidden="true" />} title={tx('لا نسخ بعد', 'No backups yet')} /> : (
            <ul className="divide-y divide-border rounded-xl border border-border text-sm">
              {all.log.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
                  <Ref>{r.id}</Ref>
                  <span className="text-fg">{r.sets.map((s) => `${SET_LABEL[s][lang]} ${r.counts[s] ?? 0}`).join(' · ')}</span>
                  <span className="text-xs text-muted">{r.format.toUpperCase()} · {tx(`${r.files.length} ملف`, `${r.files.length} file(s)`)} · {sizeLabel(r.bytes)}</span>
                  <span className="ms-auto text-xs text-muted">{r.by} · <Ref>{r.at.slice(0, 16).replace('T', ' ')}</Ref></span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <SaveBar dirty={f.dirty} saving={f.saving} onSave={() => d.sets.length && f.commit(d, { ar: 'حفظ إعدادات النسخة الاحتياطية', en: 'Saved backup settings' })} onDiscard={f.discard} error={f.dirty && !d.sets.length ? tx('اختر نوعًا واحدًا على الأقل', 'Pick at least one') : undefined} />

      {confirm && (
        <Modal title={tx('تنزيل نسخة احتياطية', 'Download a backup')} description={tx('تحتوي بيانات عملاء شخصية (أسماء وجوالات وعناوين). لا تشاركها.', 'Contains customers’ personal data (names, phones, addresses). Don’t share it.')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={run}><Download className="size-4" aria-hidden="true" />{tx(`نزّل ${files.length} ملف`, `Download ${files.length} file(s)`)}</Button></>}>
          <ul className="space-y-1 text-sm">{files.map((x) => <li key={x.name} className="flex gap-2"><FileSpreadsheet className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" /><Ref>{x.name}</Ref><span className="ms-auto text-xs text-muted">{sizeLabel(bytes([x]))}</span></li>)}</ul>
          {files.length > 1 && <p className="text-xs text-muted">{tx('قد يسألك المتصفح عن السماح بتنزيل عدة ملفات.', 'Your browser may ask to allow several downloads.')}</p>}
        </Modal>
      )}
    </div>
  );
}
