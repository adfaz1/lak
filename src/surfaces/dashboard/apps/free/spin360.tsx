// 360° product view settings (`#/dashboard/apps/free/spin360`): per product, 8–72 photos taken all the way round, their
// order, the first frame and turning on its own; for the store, drag direction and speed. The preview is the real
// viewer. Photos are resized in the browser and kept in this session (no server in the preview). 3D model files are
// not supported yet. Results: products with a 360° view (real) and shopper use this session (simulated).
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, FlipHorizontal2, ImagePlus, Star, Trash2, TriangleAlert, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Select } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import { countOf, productAppsLog } from './product-runtime';
import {
  SPIN_DEFAULTS, SPIN_MAX, SPIN_MIN, addFrames, aspectOutliers, emptySet, fileProblem, moveFrame, removeFrame, reverseFrames, setProblems, showable, spinProblems, stepDegrees,
  type FileProblem, type Sensitivity, type SpinSet, type SpinSettings,
} from './spin360-model';
import { addFrameData, persisted, pruneFrames, readFrame, spinFramesStore, type SpinFrame } from './spin360-frames';
import { SpinViewer } from './spin360-store';
import type { FreeAppId } from './registry';

/** The product being edited (kept for the session). */
const pickStore = createStore.key('dashboard.freeApps.spin360.pick')<string>(() => '');

export default function Spin360Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const frames = spinFramesStore.use();
  const exists = (fid: string) => !!spinFramesStore.get()[fid];
  const d = useAppDraft<SpinSettings>(id, SPIN_DEFAULTS, (x) => spinProblems(x, exists));
  const dRef = useRef(d); dRef.current = d;
  const s = d.draft;
  const products = productsStore.use().filter((p) => p.status === 'active' && p.type !== 'digital' && p.type !== 'code');
  const picked = pickStore.use();
  const pid = products.some((p) => p.id === picked) ? picked : (products.find((p) => s.sets[p.id]?.frames.length)?.id ?? products[0]?.id ?? '');
  const product = products.find((p) => p.id === pid);
  const set: SpinSet = s.sets[pid] ?? emptySet();
  const log = storeAppsLog.use();
  const plog = productAppsLog.use();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; of: number } | null>(null);
  const [rejected, setRejected] = useState<{ name: string; why: FileProblem | 'read' }[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [full, setFull] = useState(0);

  const setSet = (next: SpinSet) => d.set({ sets: { ...s.sets, [pid]: next } });
  // Results count what the store shows now: the saved sets, not the draft.
  const live = Object.entries(d.saved.sets ?? {}).filter(([, x]) => showable(x, exists));
  const n = set.frames.length;
  const probs = setProblems(set, exists);
  const odd = aspectOutliers(set.frames.map((f) => frames[f]));
  const badIds = d.errs;

  const addFiles = async (files: FileList | File[]) => {
    const list = [...files];
    if (!list.length || !pid) return;
    const bad: { name: string; why: FileProblem | 'read' }[] = [];
    const ok = list.filter((f) => { const p = fileProblem(f); if (p) bad.push({ name: f.name, why: p }); return !p; });
    setBusy({ done: 0, of: ok.length });
    const read: SpinFrame[] = [];
    const stamp = Date.now().toString(36);
    for (const [i, f] of ok.entries()) {
      try { read.push(await readFrame(f, `sf-${stamp}-${i}`)); } catch { bad.push({ name: f.name, why: 'read' }); }
      setBusy({ done: i + 1, of: ok.length });
    }
    setBusy(null);
    setRejected(bad);
    if (!read.length) return;
    addFrameData(read);
    const cur = dRef.current;
    const base = cur.draft.sets[pid] ?? emptySet();
    const r = addFrames(base, read);
    setFull(r.dropped);
    cur.set({ sets: { ...cur.draft.sets, [pid]: r.set } });
  };

  const save = () => {
    const okSave = d.save();
    if (okSave) {
      // Photos no longer used by any saved set are dropped, freeing the browser's session storage.
      const keep = new Set(Object.values(d.draft.sets).flatMap((x) => x.frames));
      pruneFrames(keep);
    }
    return okSave;
  };

  const whyText = (w: FileProblem | 'read') => w === 'model3d' ? tx('ملفات النماذج ثلاثية الأبعاد (.glb) غير مدعومة بعد؛ ارفع صورًا', '3D model files (.glb) aren’t supported yet; upload photos')
    : w === 'type' ? tx('ليست صورة JPG أو PNG أو WebP', 'Not a JPG, PNG or WebP photo') : w === 'size' ? tx('أكبر من 8 ميغابايت', 'Over 8 MB') : w === 'empty' ? tx('ملف فارغ', 'Empty file') : tx('تعذّرت قراءة الصورة', 'Couldn’t read the image');
  const probText = (p: string) => p === 'few' ? tx(`أضف ${SPIN_MIN - n} صور على الأقل (الحد الأدنى ${SPIN_MIN})`, `Add at least ${SPIN_MIN - n} more (minimum ${SPIN_MIN})`)
    : p === 'many' ? tx(`الحد الأعلى ${SPIN_MAX} صورة`, `At most ${SPIN_MAX} photos`) : p === 'start' ? tx('اختر صورة البداية', 'Choose the first photo') : tx('بعض الصور لم تعد موجودة في هذه الجلسة؛ أعد رفعها', 'Some photos are no longer in this session; upload them again');

  const results = (
    <Results items={[
      { label: tx('منتجات بعرض 360°', 'Products with a 360° view'), value: `${live.length}`, hint: tx('المنتجات التي فيها 8 صور على الأقل وتظهر في المتجر', 'Products with at least 8 photos, shown in the store') },
      { label: tx('صور الدوران', 'Turn photos'), value: live.reduce((a, [, x]) => a + x.frames.length, 0) },
      { label: tx('فتح عرض 360°', '360° views opened'), value: log.shown.spin360 ?? 0, sim: true },
      { label: tx('مرات التدوير', 'Turns by shoppers'), value: countOf(plog, 'spin360', 'click'), sim: true },
    ]} />
  );

  const selBar = sel !== null && sel < n && (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-2 p-2" role="toolbar" aria-label={tx(`الصورة ${sel + 1}`, `Photo ${sel + 1}`)}>
      <span className="px-1 text-xs font-semibold tabular-nums">{tx(`الصورة ${sel + 1}`, `Photo ${sel + 1}`)}</span>
      <Button size="sm" variant="secondary" disabled={set.start === sel} onClick={() => setSet({ ...set, start: sel })}><Star className="size-4" aria-hidden="true" />{tx('اجعلها البداية', 'Make it first')}</Button>
      <Button size="sm" variant="ghost" disabled={sel === 0} aria-label={tx('قدّمها', 'Move earlier')} onClick={() => { setSet(moveFrame(set, sel, sel - 1)); setSel(sel - 1); }}>{lang === 'ar' ? <ArrowRight className="size-4" aria-hidden="true" /> : <ArrowLeft className="size-4" aria-hidden="true" />}{tx('قدّم', 'Earlier')}</Button>
      <Button size="sm" variant="ghost" disabled={sel === n - 1} aria-label={tx('أخّرها', 'Move later')} onClick={() => { setSet(moveFrame(set, sel, sel + 1)); setSel(sel + 1); }}>{tx('أخّر', 'Later')}{lang === 'ar' ? <ArrowLeft className="size-4" aria-hidden="true" /> : <ArrowRight className="size-4" aria-hidden="true" />}</Button>
      <Button size="sm" variant="ghost" onClick={() => { setSet(removeFrame(set, sel)); setSel(null); }}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Remove')}</Button>
    </div>
  );

  const settings = (
    <>
      <Card aria-labelledby="sp-prod">
        <CardHeader id="sp-prod" title={tx('المنتج', 'Product')} hint={<InfoHint>{tx('لكل منتج صوره الخاصة. يظهر زر «360°» في صفحته فقط عندما تكون فيه 8 صور على الأقل.', 'Each product has its own photos. The «360°» button shows on its page only with at least 8.')}</InfoHint>} />
        <div className="space-y-2 px-5 pb-5">
          <label htmlFor="sp-pick" className="sr-only">{tx('المنتج', 'Product')}</label>
          <Select id="sp-pick" value={pid} onChange={(e) => { pickStore.set(e.target.value); setSel(null); setRejected([]); setFull(0); }}>
            {products.map((p) => { const k = s.sets[p.id]?.frames.length ?? 0; return <option key={p.id} value={p.id}>{p.name[lang]}{k ? ` · ${tx(`${k} صورة`, `${k} photos`)}` : ''}{badIds.includes(p.id) ? ` · ${tx('يحتاج إكمال', 'needs fixing')}` : ''}</option>; })}
          </Select>
          {badIds.filter((x) => x !== pid).length > 0 && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('منتجات أخرى تحتاج إكمال صورها قبل الحفظ: ', 'Other products need their photos fixed before saving: ')}{badIds.filter((x) => x !== pid).map((x) => products.find((p) => p.id === x)?.name[lang] ?? x).join('، ')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="sp-frames">
        <CardHeader id="sp-frames" title={tx('صور الدوران', 'Turn photos')}
          action={<Button size="sm" variant="secondary" disabled={!!busy || n >= SPIN_MAX} onClick={() => input.current?.click()}><ImagePlus className="size-4" aria-hidden="true" />{tx('ارفع صورًا', 'Upload photos')}</Button>} />
        <div className="space-y-3 px-5 pb-5">
          <details className="group rounded-xl border border-border p-3 text-sm">
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden"><Camera className="size-4 text-muted" aria-hidden="true" />{tx('كيف تصوّر المنتج؟', 'How to shoot it')}</summary>
            <ol className="mt-2 list-decimal space-y-1 ps-5 text-muted">
              <li>{tx('ضع المنتج في منتصف طاولة دوّارة (أو صحن دوّار) على خلفية سادة.', 'Put the product in the middle of a turntable (or lazy Susan) on a plain background.')}</li>
              <li>{tx('ثبّت الجوال على حامل في مكانه طوال التصوير، بالارتفاع والتقريب نفسه.', 'Fix the phone on a stand for the whole shoot, same height and zoom.')}</li>
              <li>{tx('أدِر المنتج كل 10–15° والتقط صورة: 24 صورة (كل 15°) أو 36 صورة (كل 10°) دورة كاملة.', 'Turn it every 10–15° and take a photo: 24 photos (every 15°) or 36 (every 10°) for a full turn.')}</li>
              <li>{tx('أوقف الفلاش والتركيز التلقائي إن أمكن، ولا تغيّر الإضاءة بين الصور.', 'Turn off flash and auto-focus if you can; keep the lighting the same.')}</li>
              <li>{tx('ارفعها كلها معًا: نرتّبها بأرقام أسماء الملفات (IMG_001، IMG_002…).', 'Upload them together: we order them by the numbers in the file names (IMG_001, IMG_002…).')}</li>
            </ol>
          </details>
          <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,.glb,.gltf" className="sr-only" tabIndex={-1} aria-label={tx('صور الدوران', 'Turn photos')} onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
          <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void addFiles(e.dataTransfer.files); }}
            className={cn('flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center text-sm text-muted transition-colors', over ? 'border-brand-400 bg-brand-500/5 text-fg' : 'border-border')}>
            <ImagePlus className="size-6" aria-hidden="true" />
            <span>{tx('اسحب الصور هنا أو', 'Drag photos here or')} <button type="button" className="font-semibold text-brand-700 hover:underline dark:text-brand-300" onClick={() => input.current?.click()}>{tx('اختر من جهازك', 'choose from your device')}</button></span>
            <span className="text-xs text-subtle">{tx(`${SPIN_MIN}–${SPIN_MAX} صورة · JPG أو PNG أو WebP حتى 8 ميغابايت للصورة`, `${SPIN_MIN}–${SPIN_MAX} photos · JPG, PNG or WebP up to 8 MB each`)}</span>
          </div>
          {busy && <div role="status" className="space-y-1 text-xs text-muted"><p>{tx(`تجهيز الصور ${busy.done} من ${busy.of}`, `Preparing photos ${busy.done} of ${busy.of}`)}</p><div className="h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-brand-gradient transition-[width]" style={{ width: `${Math.round((busy.done / Math.max(1, busy.of)) * 100)}%` }} /></div></div>}
          {rejected.length > 0 && (
            <Alert tone="bad" title={tx(`لم تُضف ${rejected.length} ملفات`, `${rejected.length} files weren’t added`)} action={<Button size="sm" variant="ghost" onClick={() => setRejected([])}><X className="size-4" aria-hidden="true" />{tx('إخفاء', 'Dismiss')}</Button>}>
              <ul className="space-y-0.5 text-xs">{rejected.map((r, i) => <li key={i}><bdi dir="ltr">{r.name}</bdi>: {whyText(r.why)}</li>)}</ul>
            </Alert>
          )}
          {full > 0 && <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{tx(`وصلت للحد الأعلى ${SPIN_MAX} صورة؛ لم تُضف ${full}.`, `Reached the ${SPIN_MAX}-photo limit; ${full} not added.`)}</p>}

          {n > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="font-semibold tabular-nums">{tx(`${n} صورة · كل ${stepDegrees(n)}°`, `${n} photos · every ${stepDegrees(n)}°`)}</span>
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setSet(reverseFrames(set))}><FlipHorizontal2 className="size-4" aria-hidden="true" />{tx('اعكس الترتيب', 'Reverse order')}</Button>
                  <Button size="sm" variant="ghost" onClick={() => { setSet(emptySet()); setSel(null); }}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف الكل', 'Remove all')}</Button>
                </span>
              </div>
              {probs.map((p) => <p key={p} className="text-xs font-medium text-red-600 dark:text-red-400">{probText(p)}</p>)}
              {odd.length > 0 && <Alert tone="warn" title={tx(`${odd.length} صور بأبعاد مختلفة عن الأولى`, `${odd.length} photos have a different shape than the first`)}>{tx('اختلاف القص أو الاتجاه يجعل المنتج «يقفز» أثناء الدوران. صوّرها بنفس الإعداد أو احذفها.', 'A different crop or orientation makes the product jump while turning. Reshoot with the same setup or remove them.')}</Alert>}
              <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label={tx('ترتيب الصور', 'Photo order')}>
                {set.frames.map((f, i) => {
                  const fr = frames[f];
                  const warn = odd.includes(i);
                  return (
                    <li key={f}>
                      <button type="button" onClick={() => setSel(sel === i ? null : i)} aria-pressed={sel === i}
                        aria-label={tx(`الصورة ${i + 1}${set.start === i ? '، البداية' : ''}${warn ? '، أبعاد مختلفة' : ''}`, `Photo ${i + 1}${set.start === i ? ', first' : ''}${warn ? ', different shape' : ''}`)}
                        className={cn('relative block aspect-square w-full overflow-hidden rounded-lg bg-surface-2 ring-1 ring-border', sel === i && 'ring-2 ring-brand-500', warn && 'ring-2 ring-amber-500')}>
                        {fr ? <img src={fr.src} alt="" className="absolute inset-0 size-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-[10px] text-red-600">{tx('مفقودة', 'Missing')}</span>}
                        <span className="absolute bottom-0.5 start-0.5 rounded bg-black/60 px-1 text-[10px] font-semibold tabular-nums text-white">{i + 1}</span>
                        {set.start === i && <Star className="absolute top-1 end-1 size-4 fill-amber-400 text-amber-500" aria-hidden="true" />}
                        {warn && <TriangleAlert className="absolute top-1 start-1 size-4 text-amber-500" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })}
              </ol>
              {selBar || <p className="text-xs text-muted">{tx('اضغط صورة لتجعلها البداية أو تغيّر ترتيبها أو تحذفها.', 'Tap a photo to make it first, move it or remove it.')}</p>}
              <ToggleRow label={tx('يدور وحده عند الفتح', 'Turns on its own when opened')} hint={tx('يتوقف عند أول لمسة، ولا يعمل لمن فعّل «تقليل الحركة».', 'Stops at the first touch; never runs for people who reduce motion.')} checked={set.auto} onChange={(v) => setSet({ ...set, auto: v })} />
            </>
          ) : <p className="py-2 text-center text-sm text-muted">{tx('لا صور لهذا المنتج بعد.', 'No photos for this product yet.')}</p>}
          {n > 0 && !persisted() && <p className="text-xs text-muted">{tx('ذاكرة المتصفح لهذه الجلسة امتلأت: الصور تعمل الآن لكنها قد لا تبقى بعد تحديث الصفحة.', 'This session’s browser storage is full: the photos work now but may not survive a page reload.')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="sp-turn">
        <CardHeader id="sp-turn" title={tx('طريقة التدوير', 'How it turns')} />
        <div className="space-y-3 px-5 pb-5">
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold">{tx('السرعة: سحبة بعرض الصورة تساوي', 'Speed: one drag across the photo is')}</p>
            <Segmented label={tx('السرعة', 'Speed')} value={s.sensitivity} onChange={(v) => d.set({ sensitivity: v as Sensitivity })}
              options={[{ value: 'slow', label: tx('نصف دورة', 'Half a turn') }, { value: 'normal', label: tx('دورة', 'One turn') }, { value: 'fast', label: tx('دورتان', 'Two turns') }]} />
          </div>
          <ToggleRow label={tx('اعكس اتجاه السحب', 'Reverse drag direction')} hint={tx('إذا صوّرت عكس عقارب الساعة', 'If you shot counter-clockwise')} checked={s.reverse} onChange={(v) => d.set({ reverse: v })} />
          <p className="text-xs text-muted">{tx('ملفات النماذج ثلاثية الأبعاد (.glb) غير مدعومة بعد؛ العرض من صور حقيقية.', '3D model files (.glb) aren’t supported yet; the view is made of real photos.')}</p>
        </div>
      </Card>
    </>
  );

  const srcs = set.frames.filter((f) => frames[f]).map((f) => frames[f].src);
  const preview = (
    <PreviewFrame page={product ? `/p/${product.id}` : undefined} note={tx('العارض نفسه الذي يظهر في المتجر. اسحبه أو استخدم الأسهم.', 'The same viewer the store shows. Drag it or use the arrow keys.')}>
      {srcs.length ? (
        <div className="space-y-2">
          <SpinViewer key={pid} frames={srcs} start={Math.min(set.start, srcs.length - 1)} auto={set.auto} reverse={s.reverse} sensitivity={s.sensitivity} name={product?.name[lang] ?? ''} className="aspect-square rounded-xl" />
          {n < SPIN_MIN ? <Badge tone="amber">{tx(`لا يظهر في المتجر حتى ${SPIN_MIN} صور`, `Not in the store until ${SPIN_MIN} photos`)}</Badge>
            : <Badge tone="green">{d.dirty ? tx('يظهر في المتجر بعد الحفظ', 'Shows in the store after saving') : tx('يظهر في صفحة المنتج', 'Shows on the product page')}</Badge>}
        </div>
      ) : <p className="py-16 text-center text-sm text-muted">{tx('ارفع صور الدوران لترى المعاينة', 'Upload turn photos to see the preview')}</p>}
      {product && <div className="mt-3"><LinkButton size="sm" variant="secondary" href={link(`/store/p/${product.id}`)}>{tx('افتح صفحة المنتج', 'Open the product page')}</LinkButton></div>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={{ ...d, save }} error={badIds.length ? tx('أكمل صور المنتجات المعلّمة (8–72 صورة) أو احذفها', 'Finish the marked products’ photos (8–72) or remove them') : undefined} />
    </>
  );
}
