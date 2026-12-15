// Image watermark settings (`#/dashboard/apps/free/watermark`): the mark (store name, logo or both), where it sits
// (9-grid or tiled), opacity, size and margin, with a live preview drawn on a real product photo. Then apply it to the
// chosen products in bulk (progress, cancel), or remove it (the original files come back exactly). Processing happens in
// this browser with canvas; photos that cannot be processed are reported with the reason, never shown as done.
import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ImageOff, ImagePlus, Stamp, Undo2, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Input, Modal, Select, useToast } from '../../../../ds/kit';
import { logAction, productsStore, settingsStore } from '../../../merchant/stores';
import { productPhoto } from '../../model/media';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { AppLayout, AppSaveBar, Results, useAppDraft } from './store-kit';
import { SMALL_IMAGE, WM_DEFAULTS, WM_GRID, WM_TEXT_MAX, fitWithin, hasTransparency, runSummary, usesLogo, usesText, wmProblems, wmSignature, type WmError, type WmFail, type WmPos, type WmRunResult, type WmSettings } from './watermark-model';
import { applyBulk, drawMark, loadImage, persistMode, prepareAssets, processedPhoto, removeMarks, useWatermarkTick, wmMetaStore } from './watermark-store';

const LOGO_MAX_BYTES = 2_000_000;

export default function WatermarkScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const storeName = settingsStore.use().store.name;
  const d = useAppDraft<WmSettings>(id, { ...WM_DEFAULTS, text: storeName }, wmProblems);
  const s = d.draft;
  const errs = d.errs as WmError[];
  const apps = freeAppsStore.use();
  const on = isOn(apps, 'watermark');
  useWatermarkTick();
  const meta = wmMetaStore.use();
  const products = productsStore.use().filter((p) => p.status !== 'archived');
  const withPhoto = products.filter((p) => productPhoto(p.id, 'large'));
  const savedSig = wmSignature(d.saved);
  const [sel, setSel] = useState<string[]>([]);
  const [dialog, setDialog] = useState<'apply' | 'remove' | null>(null);
  const [run, setRun] = useState<{ done: number; total: number; current?: string } | null>(null);
  const [result, setResult] = useState<WmRunResult | null>(null);
  const cancel = useRef(false);
  const [logoNote, setLogoNote] = useState<string | null>(null);
  const [logoErr, setLogoErr] = useState<string | null>(null);
  const name = (pid: string) => products.find((p) => p.id === pid)?.name[lang] ?? pid;

  const errText: Record<WmError, string> = {
    text: tx('اكتب نص العلامة (اسم متجرك مثلًا)', 'Type the mark’s text (your store name, say)'), textLong: tx(`النص حتى ${WM_TEXT_MAX} حرفًا`, `Text up to ${WM_TEXT_MAX} characters`),
    logo: tx('ارفع الشعار (PNG بخلفية شفافة)', 'Upload the logo (PNG with a transparent background)'), opacity: tx('الشفافية من ٥ إلى ١٠٠', 'Opacity 5–100'), size: tx('الحجم من ٥ إلى ٨٠٪', 'Size 5–80%'), margin: tx('الهامش من ٠ إلى ٢٠٪', 'Margin 0–20%'),
  };
  const failText: Record<WmFail, string> = {
    load: tx('تعذّر تحميل الصورة', 'The photo could not be loaded'), tainted: tx('الصورة من موقع لا يسمح بمعالجتها (CORS)', 'The photo’s site does not allow processing (CORS)'),
    storage: tx('مساحة التخزين في المتصفح ممتلئة', 'Browser storage is full'), nophoto: tx('لا صورة لهذا المنتج', 'This product has no photo'),
  };

  type St = 'nophoto' | 'original' | 'marked' | 'old' | 'failed';
  const status = (pid: string): St => (!productPhoto(pid, 'large') ? 'nophoto' : meta.items[pid] ? (meta.items[pid].sig === savedSig ? 'marked' : 'old') : meta.failed[pid] ? 'failed' : 'original');
  const marked = Object.keys(meta.items);
  const old = marked.filter((k) => meta.items[k].sig !== savedSig).length;
  const eligible = withPhoto.map((p) => p.id);
  const selApply = sel.filter((x) => eligible.includes(x));
  const selRemove = sel.filter((x) => meta.items[x]);
  const bytes = marked.reduce((n, k) => n + meta.items[k].bytes, 0);

  const onLogo = async (f: File | undefined) => {
    setLogoErr(null); setLogoNote(null);
    if (!f) return;
    if (!/^image\/(png|webp)$/.test(f.type)) { setLogoErr(tx('الشعار يجب أن يكون PNG أو WebP بخلفية شفافة', 'The logo must be a PNG or WebP with a transparent background')); return; }
    if (f.size > LOGO_MAX_BYTES) { setLogoErr(tx('حجم الملف أكبر من ٢ ميجابايت', 'The file is larger than 2 MB')); return; }
    const url = URL.createObjectURL(f);
    try {
      const img = await loadImage(url);
      const t = fitWithin(img.naturalWidth, img.naturalHeight, 600);
      const c = document.createElement('canvas');
      c.width = t.w; c.height = t.h;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, t.w, t.h);
      if (!hasTransparency(ctx.getImageData(0, 0, t.w, t.h).data)) setLogoNote(tx('لا توجد خلفية شفافة في هذا الشعار، فسيظهر مربعًا فوق الصورة.', 'This logo has no transparent background, so it will print as a box over the photo.'));
      d.set({ logo: c.toDataURL('image/png'), logoName: f.name, kind: s.kind === 'text' ? 'logo' : s.kind });
    } catch { setLogoErr(tx('تعذّرت قراءة الملف', 'The file could not be read')); }
    finally { URL.revokeObjectURL(url); }
  };

  const start = async () => {
    setDialog(null); setResult(null);
    cancel.current = false;
    const ids = selApply;
    setRun({ done: 0, total: ids.length });
    const r = await applyBulk(ids, d.saved, (done, total, cur) => setRun({ done, total, current: cur }), () => cancel.current);
    setRun(null); setResult(r);
    const sum = runSummary(r);
    logAction('apps', { ar: `طبّق العلامة المائية على ${sum.done} صورة${sum.failed ? ` (تعذّر ${sum.failed})` : ''}${r.cancelled ? ' — أُلغي الباقي' : ''}`, en: `Applied the watermark to ${sum.done} photos${sum.failed ? ` (${sum.failed} failed)` : ''}${r.cancelled ? ' — rest cancelled' : ''}` }, { target: 'watermark' });
  };
  const remove = async () => {
    const ids = selRemove;
    setDialog(null);
    await removeMarks(ids);
    setResult(null);
    logAction('apps', { ar: `أزال العلامة المائية عن ${ids.length} صورة وأعاد الأصل`, en: `Removed the watermark from ${ids.length} photos (originals back)` }, { target: 'watermark' });
    toast({ tone: 'ok', text: tx(`عادت الصور الأصلية لـ ${ids.length} منتج في المتجر.`, `Original photos are back for ${ids.length} products in the store.`) });
  };

  const results = (
    <Results items={[
      { label: tx('صور عليها العلامة', 'Photos with the mark'), value: marked.length, hint: tx(`من ${withPhoto.length} منتجًا له صورة`, `Of ${withPhoto.length} products with a photo`) },
      { label: tx('بإعدادات سابقة', 'With older settings'), value: old },
      { label: tx('تعذّرت معالجتها', 'Could not be processed'), value: Object.keys(meta.failed).length },
      { label: tx('مساحة النسخ المعالجة', 'Space used by copies'), value: <bdi dir="ltr">{(bytes / 1024 / 1024).toFixed(1)} MB</bdi>, hint: persistMode === 'memory' ? tx('في ذاكرة هذه الصفحة فقط', 'In this page’s memory only') : tx('محفوظة في هذا المتصفح', 'Kept in this browser') },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="wm-mark">
        <CardHeader id="wm-mark" title={tx('العلامة', 'The mark')} />
        <div className="space-y-4 px-5 pb-5">
          <Segmented label={tx('نوع العلامة', 'Mark type')} value={s.kind} onChange={(v) => d.set({ kind: v })} options={[{ value: 'text', label: tx('نص', 'Text') }, { value: 'logo', label: tx('شعار', 'Logo') }, { value: 'both', label: tx('شعار ونص', 'Logo + text') }]} />
          {usesText(s.kind) && (
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Field label={tx('النص', 'Text')} error={errs.includes('text') ? errText.text : errs.includes('textLong') ? errText.textLong : null}>{(p) => <Input {...p} value={s.text} onChange={(e) => d.set({ text: e.target.value })} maxLength={WM_TEXT_MAX + 10} />}</Field>
              <div className="space-y-1.5"><p className="text-[13px] font-semibold text-fg">{tx('لون النص', 'Text colour')}</p><Segmented label={tx('لون النص', 'Text colour')} value={s.tone} onChange={(v) => d.set({ tone: v })} options={[{ value: 'light', label: tx('فاتح', 'Light') }, { value: 'dark', label: tx('داكن', 'Dark') }]} /></div>
            </div>
          )}
          {usesLogo(s.kind) && (
            <div className="space-y-2">
              <p className="flex items-center gap-1 text-[13px] font-semibold text-fg">{tx('الشعار', 'Logo')}<InfoHint>{tx('PNG أو WebP بخلفية شفافة، حتى ٢ ميجابايت. يُصغّر إلى ٦٠٠ بكسل.', 'PNG or WebP with a transparent background, up to 2 MB. Scaled to 600 px.')}</InfoHint></p>
              <div className="flex flex-wrap items-center gap-3">
                {s.logo ? <span className="grid size-16 place-items-center rounded-xl border border-border bg-[repeating-conic-gradient(#ccc_0_25%,#fff_0_50%)] bg-[length:12px_12px] p-1"><img src={s.logo} alt={tx('الشعار', 'Logo')} className="max-h-full max-w-full object-contain" /></span> : null}
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold hover:bg-surface-2 focus-within:ring-4 focus-within:ring-brand-500/20">
                  <ImagePlus className="size-4" aria-hidden="true" />{s.logo ? tx('استبدل الشعار', 'Replace logo') : tx('ارفع الشعار', 'Upload logo')}
                  <input type="file" accept="image/png,image/webp" className="sr-only" data-wm-logo="" onChange={(e) => { void onLogo(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
                {s.logo && <Button variant="ghost" size="sm" onClick={() => { d.set({ logo: '', logoName: '' }); setLogoNote(null); }}><X className="size-4" aria-hidden="true" />{tx('احذف', 'Remove')}</Button>}
                {s.logoName && <span className="min-w-0 truncate text-xs text-muted" dir="ltr">{s.logoName}</span>}
              </div>
              {logoErr && <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">{logoErr}</p>}
              {logoNote && <p className="flex gap-1.5 text-xs text-amber-800 dark:text-amber-300"><AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />{logoNote}</p>}
              {errs.includes('logo') && !logoErr && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.logo}</p>}
            </div>
          )}
        </div>
      </Card>
      <Card aria-labelledby="wm-place">
        <CardHeader id="wm-place" title={tx('المكان والحجم', 'Position & size')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="flex flex-wrap items-start gap-4">
            <div role="radiogroup" aria-label={tx('مكان العلامة', 'Mark position')} className="grid grid-cols-3 gap-1.5 rounded-xl border border-border p-1.5" dir="ltr">
              {WM_GRID.map((p) => <PosButton key={p} pos={p} on={s.pos === p} onClick={() => d.set({ pos: p })} />)}
            </div>
            <div className="space-y-2">
              <button type="button" role="radio" aria-checked={s.pos === 'tile'} onClick={() => d.set({ pos: 'tile' })}
                className={cn('inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold', s.pos === 'tile' ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface text-fg hover:bg-surface-2')}>
                <Stamp className="size-4" aria-hidden="true" />{tx('متكررة على كامل الصورة', 'Tiled across the photo')}
              </button>
              <p className="max-w-56 text-xs text-muted">{tx('الأماكن ثابتة على الصورة (أعلى اليسار يبقى أعلى اليسار في العربية والإنجليزية).', 'Positions are fixed on the photo (top-left stays top-left in either language).')}</p>
            </div>
          </div>
          <Range label={tx('الشفافية', 'Opacity')} unit="%" min={5} max={100} v={s.opacity} on={(v) => d.set({ opacity: v })} err={errs.includes('opacity') ? errText.opacity : null} />
          <Range label={tx('الحجم من عرض الصورة', 'Size (share of photo width)')} unit="%" min={5} max={80} v={s.size} on={(v) => d.set({ size: v })} err={errs.includes('size') ? errText.size : null} />
          <Range label={s.pos === 'tile' ? tx('المسافة بين التكرارات', 'Gap between tiles') : tx('الهامش من الحافة', 'Margin from the edge')} unit="%" min={0} max={20} v={s.margin} on={(v) => d.set({ margin: v })} err={errs.includes('margin') ? errText.margin : null} />
          {s.pos !== 'tile' && s.pos[1] !== 'c' && s.margin < 10 && <p className="text-xs text-muted">{tx('صفحة المنتج تقصّ أطراف الصورة المربعة قليلًا (خاصة في الجوال)؛ هامش ١٠٪ أو موضع في الوسط يُبقي العلامة كاملة.', 'The product page trims the sides of square photos a little (mostly on phones); a 10% margin or a centred position keeps the whole mark visible.')}</p>}
        </div>
      </Card>
      <Card aria-labelledby="wm-list">
        <CardHeader id="wm-list" title={tx('صور المنتجات', 'Product photos')} hint={<InfoHint>{tx('الأصل لا يُعدَّل أبدًا: نحفظ نسخة معالجة بجانبه، وإزالة العلامة تعيد الملف الأصلي كما هو.', 'Originals are never edited: a processed copy is kept beside each, and removing the mark brings back the original file as it was.')}</InfoHint>} />
        <div className="space-y-3 px-5 pb-5">
          {!on && <Alert tone="warn">{tx('التطبيق موقوف: الصور المعالجة محفوظة ولا تظهر في المتجر حتى تشغّله.', 'The app is paused: processed photos are kept but the store shows the originals until you resume.')}</Alert>}
          {persistMode === 'memory' && <Alert tone="warn">{tx('هذا المتصفح لا يسمح بحفظ الصور المعالجة، فتبقى في هذه الصفحة فقط وتعود الأصلية بعد إعادة التحميل.', 'This browser does not allow keeping processed photos, so they last for this page only; originals return after a reload.')}</Alert>}
          {meta.lost > 0 && <Alert tone="info">{tx(`عادت ${meta.lost} صور إلى الأصل لأن نسخها المعالجة لم تُحفظ في المتصفح. أعد التطبيق.`, `${meta.lost} photos went back to the original because their copies were not kept by the browser. Apply again.`)}</Alert>}
          {old > 0 && <Alert tone="info">{tx(`${old} صور عليها العلامة بإعدادات سابقة. حدّدها وطبّق من جديد لتحديثها.`, `${old} photos carry the mark with older settings. Select them and apply again to update.`)}</Alert>}
          {run ? (
            <div className="space-y-2 rounded-xl border border-border p-4" data-wm-run="">
              <div className="flex items-center justify-between gap-3 text-sm"><span>{tx(`جارٍ المعالجة ${run.done} من ${run.total}`, `Processing ${run.done} of ${run.total}`)}{run.current && <span className="text-muted"> · {name(run.current)}</span>}</span>
                <Button size="sm" variant="secondary" onClick={() => { cancel.current = true; }}>{tx('إلغاء', 'Cancel')}</Button></div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done} aria-label={tx('تقدّم المعالجة', 'Processing progress')}>
                <div className="h-full rounded-full bg-brand-600 transition-[width]" style={{ width: `${run.total ? (run.done / run.total) * 100 : 0}%` }} />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Checkbox checked={selApply.length > 0 && selApply.length === eligible.length} indeterminate={selApply.length > 0 && selApply.length < eligible.length} onChange={(v) => setSel(v ? eligible : [])} label={tx('حدّد كل المنتجات التي لها صورة', 'Select every product with a photo')} />
              <span className="text-sm text-muted">{tx(`${sel.length} محدد`, `${sel.length} selected`)}</span>
              <span className="ms-auto flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" disabled={!selRemove.length} onClick={() => setDialog('remove')} data-wm-remove=""><Undo2 className="size-4" aria-hidden="true" />{tx(`أزل العلامة (${selRemove.length})`, `Remove mark (${selRemove.length})`)}</Button>
                <Button size="sm" disabled={!selApply.length || d.dirty || wmProblems(d.saved).length > 0} onClick={() => setDialog('apply')} data-wm-apply=""><Stamp className="size-4" aria-hidden="true" />{tx(`طبّق على المحدد (${selApply.length})`, `Apply to selected (${selApply.length})`)}</Button>
              </span>
              {(d.dirty || wmProblems(d.saved).length > 0) && selApply.length > 0 && <p className="w-full text-xs text-amber-800 dark:text-amber-300">{tx('احفظ إعدادات العلامة أولًا، فالتطبيق يستخدم المحفوظ منها.', 'Save the mark settings first; applying uses the saved ones.')}</p>}
            </div>
          )}
          {result && <RunResult r={result} name={name} failText={failText} onClose={() => setResult(null)} />}
          <ul className="divide-y divide-border rounded-xl border border-border">
            {products.map((p) => {
              const stt = status(p.id);
              const src = processedPhoto(p.id) ?? productPhoto(p.id);
              const chosen = sel.includes(p.id);
              return (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2.5" data-wm-row={p.id}>
                  {stt === 'nophoto' ? <span className="size-5" /> : <Checkbox checked={chosen} onChange={(v) => setSel((x) => (v ? [...x, p.id] : x.filter((y) => y !== p.id)))} label={tx(`حدّد ${p.name.ar}`, `Select ${p.name.en}`)} />}
                  {src ? <img src={src} alt="" className="size-11 shrink-0 rounded-lg object-cover" /> : <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted"><ImageOff className="size-4" aria-hidden="true" /></span>}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-fg">{p.name[lang]}</span>
                    {stt === 'failed' && <span className="block text-xs text-red-600 dark:text-red-400">{failText[meta.failed[p.id].reason]}</span>}
                    {meta.items[p.id]?.small && <span className="block text-xs text-amber-700 dark:text-amber-300">{tx('صورة صغيرة: قد تغطي العلامة تفاصيلها', 'Small photo: the mark may cover detail')}</span>}</span>
                  <Badge tone={stt === 'marked' ? 'green' : stt === 'old' ? 'amber' : stt === 'failed' ? 'red' : 'gray'}>
                    {{ nophoto: tx('لا صورة', 'No photo'), original: tx('الأصل', 'Original'), marked: tx('عليها العلامة', 'Marked'), old: tx('بإعدادات سابقة', 'Older settings'), failed: tx('تعذّرت', 'Failed') }[stt]}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </div>
      </Card>
    </>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={<LivePreview s={s} products={withPhoto.map((p) => ({ id: p.id, name: p.name[lang] }))} errs={errs} />} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
      {dialog === 'apply' && (
        <Modal title={tx(`ضع العلامة على ${selApply.length} صورة؟`, `Watermark ${selApply.length} photos?`)} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={() => void start()}><Stamp className="size-4" aria-hidden="true" />{tx('طبّق الآن', 'Apply now')}</Button></>}>
          <ul className="list-disc space-y-1 ps-5 text-sm text-muted">
            <li>{tx('تُعالج الصور في متصفحك واحدة تلو الأخرى، ويمكنك الإلغاء في أي وقت.', 'Photos are processed in your browser one by one; you can cancel at any time.')}</li>
            <li>{on ? tx('يرى العملاء الصور الجديدة في كل المتجر (الأقسام وصفحة المنتج والحقيبة).', 'Shoppers see the new photos across the store (listings, product page, bag).') : tx('التطبيق موقوف: لن تظهر في المتجر حتى تشغّله.', 'The app is paused: they will not show in the store until you resume.')}</li>
            <li>{tx('الصورة الأصلية تبقى كما هي، و«أزل العلامة» يعيدها.', 'Each original stays as it is; “Remove mark” brings it back.')}</li>
            {selApply.some((x) => meta.items[x]) && <li>{tx('الصور التي عليها علامة سابقة تُعالج من الأصل من جديد (لا تتراكم العلامات).', 'Photos already marked are redone from the original (marks never stack).')}</li>}
          </ul>
          <p className="text-xs text-muted">{selApply.slice(0, 6).map(name).join('، ')}{selApply.length > 6 ? tx(` و${selApply.length - 6} غيرها`, ` and ${selApply.length - 6} more`) : ''}</p>
        </Modal>
      )}
      {dialog === 'remove' && (
        <Modal title={tx(`إزالة العلامة عن ${selRemove.length} صورة؟`, `Remove the mark from ${selRemove.length} photos?`)} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={() => void remove()}><Undo2 className="size-4" aria-hidden="true" />{tx('أعد الأصل', 'Restore originals')}</Button></>}>
          <p className="text-sm text-muted">{tx('تُحذف النسخ المعالجة ويعرض المتجر الصور الأصلية فورًا كما كانت.', 'The processed copies are deleted and the store shows the original photos right away, as they were.')}</p>
        </Modal>
      )}
    </>
  );
}

function RunResult({ r, name, failText, onClose }: { r: WmRunResult; name: (id: string) => string; failText: Record<WmFail, string>; onClose: () => void }) {
  const tx = useTx();
  const sum = runSummary(r);
  return (
    <div role="status" className={cn('space-y-2 rounded-xl border px-4 py-3 text-sm', sum.failed ? 'border-amber-500/40 bg-amber-500/5' : 'border-emerald-500/40 bg-emerald-500/5')} data-wm-result="">
      <div className="flex items-start gap-2">
        {sum.failed ? <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden="true" />}
        <p className="flex-1 font-medium text-fg">{tx(`تمت ${sum.done} صورة`, `${sum.done} done`)}{sum.failed > 0 && tx(` · تعذّرت ${sum.failed}`, ` · ${sum.failed} failed`)}{sum.skipped > 0 && tx(` · لم تُعالج ${sum.skipped} (أُلغيت)`, ` · ${sum.skipped} not processed (cancelled)`)}</p>
        <button type="button" onClick={onClose} aria-label={tx('إخفاء', 'Dismiss')} className="text-muted hover:text-fg"><X className="size-4" aria-hidden="true" /></button>
      </div>
      {r.failed.length > 0 && <ul className="space-y-0.5 ps-6 text-xs text-muted">{r.failed.map((f) => <li key={f.id}>{name(f.id)}: {failText[f.reason]}</li>)}</ul>}
      {r.small.length > 0 && <p className="ps-6 text-xs text-amber-800 dark:text-amber-300">{tx(`صور أصغر من ${SMALL_IMAGE} بكسل: `, `Photos under ${SMALL_IMAGE}px: `)}{r.small.map(name).join('، ')}</p>}
    </div>
  );
}

function PosButton({ pos, on, onClick }: { pos: WmPos; on: boolean; onClick: () => void }) {
  const tx = useTx();
  const label: Record<string, string> = { tl: tx('أعلى اليسار', 'Top left'), tc: tx('أعلى الوسط', 'Top centre'), tr: tx('أعلى اليمين', 'Top right'), ml: tx('وسط اليسار', 'Middle left'), mc: tx('الوسط', 'Centre'), mr: tx('وسط اليمين', 'Middle right'), bl: tx('أسفل اليسار', 'Bottom left'), bc: tx('أسفل الوسط', 'Bottom centre'), br: tx('أسفل اليمين', 'Bottom right') };
  return (
    <button type="button" role="radio" aria-checked={on} aria-label={label[pos]} title={label[pos]} onClick={onClick} data-wm-pos={pos}
      className={cn('grid size-10 place-items-center rounded-lg border', on ? 'border-brand-600 bg-brand-600' : 'border-border bg-surface hover:bg-surface-2')}>
      <span className={cn('size-2.5 rounded-sm', on ? 'bg-white' : 'bg-muted/50')} aria-hidden="true" />
    </button>
  );
}

function Range({ label, v, on, min, max, unit, err }: { label: string; v: number; on: (n: number) => void; min: number; max: number; unit: string; err: string | null }) {
  const idp = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3"><label htmlFor={idp} className="text-[13px] font-semibold text-fg">{label}</label><output htmlFor={idp} className="text-sm font-semibold tabular-nums" dir="ltr">{Number.isFinite(v) ? v : '—'}{unit}</output></div>
      <input id={idp} type="range" min={min} max={max} step={1} value={Number.isFinite(v) ? v : min} onChange={(e) => on(Number(e.target.value))} className="w-full accent-[var(--color-brand-600,#4f46e5)]" />
      {err && <p className="text-xs font-medium text-red-600 dark:text-red-400">{err}</p>}
    </div>
  );
}

/** Live preview: the draft mark drawn on a real product photo with the same code the bulk run uses. */
function LivePreview({ s, products, errs }: { s: WmSettings; products: { id: string; name: string }[]; errs: WmError[] }) {
  const tx = useTx();
  const [pid, setPid] = useState(products[0]?.id ?? '');
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [small, setSmall] = useState(false);
  const key = JSON.stringify([s.kind, s.text, s.logo.length, s.logo.slice(-24), s.pos, s.opacity, s.size, s.margin, s.tone, pid]);
  useEffect(() => {
    let live = true;
    const h = window.setTimeout(async () => {
      const src = productPhoto(pid, 'large');
      const c = canvas.current;
      if (!src || !c) return;
      try {
        const [img, a] = await Promise.all([loadImage(src), prepareAssets(s)]);
        if (!live) return;
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        if (!errs.some((e) => e === 'opacity' || e === 'size' || e === 'margin') && ((usesText(s.kind) && s.text.trim()) || (usesLogo(s.kind) && s.logo))) drawMark(ctx, c.width, c.height, s, a);
        setSmall(img.naturalWidth < SMALL_IMAGE);
        setState('ok');
      } catch { if (live) setState('fail'); }
    }, 120);
    return () => { live = false; window.clearTimeout(h); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Card aria-labelledby="wm-pv-h">
      <CardHeader id="wm-pv-h" title={tx('معاينة على صورة حقيقية', 'Preview on a real photo')} hint={<InfoHint>{tx('نفس الرسم الذي يُطبَّق على الصور، قبل الحفظ.', 'The same drawing applied to the photos, before saving.')}</InfoHint>} />
      <div className="space-y-3 px-5 pb-5">
        {products.length ? (
          <>
            <Field label={tx('المنتج', 'Product')}>{(p) => <Select {...p} value={pid} onChange={(e) => setPid(e.target.value)}>{products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
            <div className="overflow-hidden rounded-xl border border-border bg-surface-2">
              <canvas ref={canvas} className="block h-auto w-full" role="img" aria-label={tx('صورة المنتج مع العلامة', 'Product photo with the mark')} data-wm-preview={state} />
            </div>
            {state === 'fail' && <p className="text-xs text-red-600 dark:text-red-400">{tx('تعذّر تحميل هذه الصورة للمعاينة.', 'This photo could not be loaded for the preview.')}</p>}
            {small && <p className="text-xs text-amber-800 dark:text-amber-300">{tx(`الصورة أصغر من ${SMALL_IMAGE} بكسل؛ قد تغطي العلامة تفاصيلها.`, `The photo is under ${SMALL_IMAGE}px; the mark may cover detail.`)}</p>}
            <p className="text-xs text-muted"><a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link(`/store/p/${pid}`)} target="_blank" rel="noopener">{tx('افتح صفحة المنتج في المتجر', 'Open the product page in the store')}</a></p>
          </>
        ) : <p className="text-sm text-muted"><ImageOff className="me-1 inline size-4" aria-hidden="true" />{tx('لا منتج له صورة للمعاينة.', 'No product with a photo to preview.')}</p>}
      </div>
    </Card>
  );
}
