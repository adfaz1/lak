// Virtual try-on settings (`#/dashboard/apps/free/tryon`): per product, the try-on kind and the look of each shade
// (colour from the shade's swatch unless changed, finish, strength); for glasses the frame picture (transparent PNG)
// or a frame drawn from its measurements; where the button shows and when the camera turns itself off. The preview is
// the real studio (camera or a photo), running in the merchant's browser like it does for shoppers.
import { useMemo, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Trash2, TriangleAlert, Wand2, X } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { useCatalog } from '../../../storefront/data';
import {
  changeKind, EYE_LINE_RANGE, FINISHES, FINISH_NAMES, FRAME_SHAPES, KIND_NAMES, LENS_OPACITY_RANGE, MAKEUP_KINDS, OPACITY_RANGE, SHAPE_NAMES, TRYON_KINDS, WIDTH_MM_RANGE,
  isEyewear, newProductTryOn, normHex, productProblems, tryOnProblems,
  type FrameImageProblem, type FrameShape, type FrameSpec, type ProductTryOn, type ShadeOverride, type TryOnKind, type TryOnSettings,
} from '../../../storefront/tryon/config';
import { shadesFor } from '../../../storefront/tryon/shades';
import Studio from '../../../storefront/tryon/Studio';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import { countOf, productAppsLog } from './product-runtime';
import { TRYON_APP_DEFAULTS, suggestKind } from './tryon-model';
import { addTryOnFrame, pruneTryOnFrames, readFramePng, tryOnFramesStore } from './tryon-frames';
import type { FreeAppId } from './registry';

const pickStore = createStore.key('dashboard.freeApps.tryon.pick')<string>(() => '');

/** Colour picker + hex text that keeps what is typed until it is a colour. */
function ColorField({ id, label, value, onChange, hint, reset }: { id: string; label: string; value: string; onChange: (hex: string) => void; hint?: string; reset?: () => void }) {
  const tx = useTx();
  const [text, setText] = useState(value);
  const shown = normHex(text) === value ? text : value;
  return (
    <Field id={id} label={label} hint={hint}>
      {(p) => (
        <div className="flex items-center gap-2">
          <input type="color" value={value} onChange={(e) => { setText(e.target.value); onChange(e.target.value); }} aria-label={tx(`${label}: منتقي اللون`, `${label}: colour picker`)}
            className="size-10 shrink-0 cursor-pointer rounded-lg border border-border bg-surface p-1" />
          <Input {...p} dir="ltr" value={shown} onChange={(e) => { setText(e.target.value); const h = normHex(e.target.value); if (h) onChange(h); }} className="w-32 font-mono text-[13px]" maxLength={7} />
          {reset && <Button size="sm" variant="ghost" onClick={reset}><RotateCcw className="size-4" aria-hidden="true" />{tx('لون الخيار', 'Option colour')}</Button>}
        </div>
      )}
    </Field>
  );
}

function Range({ id, label, value, min, max, onChange, unit = '%' }: { id: string; label: string; value: number; min: number; max: number; onChange: (v: number) => void; unit?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-center justify-between text-[13px] font-semibold text-fg"><span>{label}</span><span className="tabular-nums text-muted" dir="ltr">{value}{unit}</span></label>
      <input id={id} type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--color-brand-600)]" />
    </div>
  );
}

export default function TryOnScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const frames = tryOnFramesStore.use();
  const exists = (fid: string) => !!tryOnFramesStore.get()[fid];
  const d = useAppDraft<TryOnSettings>(id, TRYON_APP_DEFAULTS, (x) => tryOnProblems(x, exists).map((p) => `${p.productId}:${p.problem}`));
  const s = d.draft;
  const merchant = productsStore.use().filter((p) => p.status === 'active' && p.type !== 'digital' && p.type !== 'code' && p.type !== 'service' && p.type !== 'booking');
  const catalog = useCatalog();
  const picked = pickStore.use();
  const pid = merchant.some((p) => p.id === picked) ? picked : (merchant.find((p) => s.products[p.id])?.id ?? merchant[0]?.id ?? '');
  const mp = merchant.find((p) => p.id === pid);
  const sp = catalog.find((p) => p.id === pid);
  const cfg = s.products[pid];
  const log = storeAppsLog.use();
  const plog = productAppsLog.use();
  const input = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<{ busy: boolean; problems: (FrameImageProblem | 'read')[]; name?: string } | null>(null);
  const [preview, setPreview] = useState('');

  const setCfg = (next: ProductTryOn | null) => {
    const products = { ...s.products };
    if (next) products[pid] = next; else delete products[pid];
    d.set({ products });
  };
  const setBase = (patch: Partial<ProductTryOn['base']>) => cfg && setCfg({ ...cfg, base: { ...cfg.base, ...patch } });
  const setFrame = (patch: Partial<FrameSpec>) => cfg?.frame && setCfg({ ...cfg, frame: { ...cfg.frame, ...patch } });
  const setShade = (sku: string, patch: ShadeOverride | null) => {
    if (!cfg) return;
    const shades = { ...cfg.shades };
    const next = patch === null ? undefined : { ...shades[sku], ...patch };
    if (!next || !Object.values(next).some((v) => v !== undefined)) delete shades[sku]; else shades[sku] = next;
    setCfg({ ...cfg, shades });
  };

  const live = Object.entries(d.saved.products ?? {}).filter(([k]) => merchant.some((p) => p.id === k));
  const probs = cfg ? productProblems(pid, cfg, exists) : [];
  const otherBad = [...new Set(tryOnProblems(s, exists).map((p) => p.productId))].filter((x) => x && x !== pid);
  const shades = useMemo(() => (sp && cfg ? shadesFor(sp, cfg) : []), [sp, cfg]);
  const suggestion = mp ? suggestKind(mp) : null;
  const probText = (p: string) => ({
    color: tx('لون غير صالح؛ اكتبه بصيغة ‎#rrggbb', 'Invalid colour; use #rrggbb'), opacity: tx('القوة خارج المدى المسموح', 'Strength is out of range'),
    width: tx(`عرض الإطار بين ${WIDTH_MM_RANGE[0]} و${WIDTH_MM_RANGE[1]} مم`, `Frame width must be ${WIDTH_MM_RANGE[0]}–${WIDTH_MM_RANGE[1]} mm`),
    lens: tx('درجة العدسة أو لونها غير صالح', 'Invalid lens tint or strength'), image: tx('صورة الإطار لم تعد موجودة؛ ارفعها من جديد', 'The frame picture is gone; upload it again'),
    eyeLine: tx('مستوى العينين خارج المدى', 'Eye line is out of range'), frame: tx('اختر شكل الإطار', 'Choose a frame shape'), finish: tx('اختر اللمسة', 'Choose a finish'), kind: tx('اختر النوع', 'Choose a kind'), idle: tx('مدة إطفاء الكاميرا غير صالحة', 'Invalid camera timeout'),
  } as Record<string, string>)[p] ?? p;

  const addFrame = async (file: File) => {
    if (!cfg?.frame) return;
    setUpload({ busy: true, problems: [], name: file.name });
    try {
      const r = await readFramePng(file, `fr-${Date.now().toString(36)}`);
      if (!r.frame) { setUpload({ busy: false, problems: r.problems, name: file.name }); return; }
      addTryOnFrame(r.frame);
      setFrame({ image: r.frame.id });
      setUpload(null);
    } catch { setUpload({ busy: false, problems: ['read'], name: file.name }); }
  };
  const uploadWhy = (p: FrameImageProblem | 'read') => ({
    type: tx('ليست صورة PNG', 'Not a PNG image'), size: tx('أكبر من 4 ميغابايت', 'Larger than 4 MB'), empty: tx('ملف فارغ', 'Empty file'),
    small: tx('الإطار أصغر من 400 بكسل عرضًا؛ ارفع صورة أوضح', 'The frame is under 400 px wide; upload a sharper picture'),
    shape: tx('الصورة لا تبدو صورة أمامية لنظارة (العرض يجب أن يكون أكبر من الارتفاع بوضوح)', 'This doesn’t look like a front view of glasses (it should be clearly wider than tall)'),
    opaque: tx('الخلفية ليست شفافة؛ صدّرها PNG بخلفية شفافة', 'The background isn’t transparent; export a PNG with a transparent background'),
    read: tx('تعذّرت قراءة الصورة', 'Couldn’t read the picture'),
  })[p];

  const save = () => {
    const ok = d.save();
    if (ok) pruneTryOnFrames(new Set(Object.values(d.draft.products).flatMap((c) => [c.frame?.image, ...Object.values(c.shades).map((x) => x.frame?.image)]).filter((x): x is string => !!x)));
    return ok;
  };

  const results = (
    <Results items={[
      { label: tx('منتجات فيها تجربة', 'Products with try-on'), value: `${live.length}`, hint: tx('المنتجات المحفوظة التي يظهر فيها الزر الآن', 'Saved products that show the button now') },
      { label: tx('مكياج / عدسات / نظارات', 'Make-up / lenses / eyewear'), value: <bdi dir="ltr">{`${live.filter(([, c]) => MAKEUP_KINDS.includes(c.kind)).length} / ${live.filter(([, c]) => c.kind === 'lenses').length} / ${live.filter(([, c]) => isEyewear(c.kind)).length}`}</bdi> },
      { label: tx('مرات فتح التجربة', 'Try-ons opened'), value: countOf(plog, 'tryon', 'open') || (log.shown.tryon ?? 0), sim: true },
      { label: tx('تبديل الدرجات', 'Shade switches'), value: countOf(plog, 'tryon', 'click'), sim: true },
    ]} />
  );

  const kindPicker = (
    <div className="space-y-2">
      <label htmlFor="to-kind" className="text-[13px] font-semibold text-fg">{tx('نوع التجربة', 'Try-on type')}</label>
      <Select id="to-kind" value={cfg?.kind ?? ''} onChange={(e) => { const k = e.target.value as TryOnKind | ''; if (!k) setCfg(null); else setCfg(cfg ? changeKind(cfg, k) : newProductTryOn(k)); }}>
        <option value="">{tx('بدون تجربة', 'No try-on')}</option>
        {TRYON_KINDS.map((k) => <option key={k} value={k}>{KIND_NAMES[k][lang]}</option>)}
      </Select>
      {!cfg && suggestion && <Button size="sm" variant="soft" onClick={() => setCfg(newProductTryOn(suggestion))}><Wand2 className="size-4" aria-hidden="true" />{tx(`فعّلها كـ«${KIND_NAMES[suggestion].ar}»`, `Turn on as “${KIND_NAMES[suggestion].en}”`)}</Button>}
    </div>
  );

  const eyewear = cfg && isEyewear(cfg.kind) && cfg.frame;
  const lensRange = cfg && isEyewear(cfg.kind) ? LENS_OPACITY_RANGE[cfg.kind as 'glasses' | 'sunglasses'] : [0, 100];
  const frameCard = eyewear && cfg.frame && (
    <Card aria-labelledby="to-frame">
      <CardHeader id="to-frame" title={tx('الإطار', 'Frame')} hint={<InfoHint>{tx('صورة أمامية للإطار بخلفية شفافة تعطي أدق نتيجة. بدونها نرسم إطارًا تقريبيًا من مقاساته ونكتب للعميل «تقريب للشكل».', 'A front-view picture with a transparent background gives the truest result. Without one we draw an approximate frame from its measurements and tell the shopper it’s a shape approximation.')}</InfoHint>} />
      <div className="space-y-4 px-5 pb-5">
        <Segmented label={tx('مصدر الإطار', 'Frame source')} value={cfg.frame.image ? 'image' : 'drawn'} onChange={(v) => { if (v === 'drawn') setFrame({ image: undefined }); else input.current?.click(); }}
          options={[{ value: 'image', label: tx('صورة الإطار', 'Frame picture') }, { value: 'drawn', label: tx('رسم تقريبي', 'Drawn approximation') }]} />
        <input ref={input} type="file" accept="image/png" className="sr-only" tabIndex={-1} aria-label={tx('صورة الإطار', 'Frame picture')} onChange={(e) => { const f = e.target.files?.[0]; if (f) void addFrame(f); e.target.value = ''; }} />
        {cfg.frame.image ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3 rounded-xl bg-[repeating-conic-gradient(#e7e5e4_0_25%,#fff_0_50%)] bg-[length:16px_16px] p-3 dark:bg-[repeating-conic-gradient(#2a2a2e_0_25%,#1c1c20_0_50%)]">
              {frames[cfg.frame.image] ? <img src={frames[cfg.frame.image].src} alt={tx('صورة الإطار المرفوعة', 'Uploaded frame picture')} className="h-16 min-w-0 flex-1 object-contain" /> : <p className="flex-1 text-sm text-red-600">{probText('image')}</p>}
              <Button size="sm" variant="secondary" onClick={() => input.current?.click()}><ImagePlus className="size-4" aria-hidden="true" />{tx('استبدل', 'Replace')}</Button>
              <Button size="sm" variant="ghost" onClick={() => setFrame({ image: undefined })} aria-label={tx('احذف الصورة', 'Remove picture')}><Trash2 className="size-4" aria-hidden="true" /></Button>
            </div>
            <Range id="to-eyeline" label={tx('مستوى العينين من أعلى الصورة', 'Eye line from the top of the picture')} value={cfg.frame.eyeLine} min={EYE_LINE_RANGE[0]} max={EYE_LINE_RANGE[1]} onChange={(v) => setFrame({ eyeLine: v })} />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="to-shape" label={tx('شكل الإطار', 'Frame shape')}>
              {(p) => <Select {...p} value={cfg.frame!.shape} onChange={(e) => setFrame({ shape: e.target.value as FrameShape })}>{FRAME_SHAPES.map((x) => <option key={x} value={x}>{SHAPE_NAMES[x][lang]}</option>)}</Select>}
            </Field>
            <button type="button" onClick={() => input.current?.click()} className="flex items-center justify-center gap-2 self-end rounded-xl border-2 border-dashed border-border px-3 py-2.5 text-sm text-muted hover:border-brand-400 hover:text-fg">
              <ImagePlus className="size-4" aria-hidden="true" />{tx('أو ارفع صورة الإطار (PNG شفاف)', 'Or upload the frame (transparent PNG)')}
            </button>
          </div>
        )}
        {upload?.busy && <p role="status" className="text-xs text-muted">{tx('نفحص الصورة…', 'Checking the picture…')}</p>}
        {upload && !upload.busy && upload.problems.length > 0 && (
          <Alert tone="bad" title={tx(`لم تُقبل الصورة «${upload.name ?? ''}»`, `“${upload.name ?? ''}” wasn’t accepted`)} action={<Button size="sm" variant="ghost" onClick={() => setUpload(null)}><X className="size-4" aria-hidden="true" />{tx('إخفاء', 'Dismiss')}</Button>}>
            <ul className="space-y-0.5 text-xs">{upload.problems.map((p) => <li key={p}>{uploadWhy(p)}</li>)}</ul>
          </Alert>
        )}
        <Field id="to-width" label={tx('عرض الإطار الأمامي (مم)', 'Front width (mm)')} hint={tx(`من مفصّلة إلى مفصّلة، بين ${WIDTH_MM_RANGE[0]} و${WIDTH_MM_RANGE[1]} مم. يحدد حجم النظارة على الوجه.`, `Hinge to hinge, ${WIDTH_MM_RANGE[0]}–${WIDTH_MM_RANGE[1]} mm. Sets the size on the face.`)}
          error={probs.some((p) => p.problem === 'width' && !p.sku) ? probText('width') : null}>
          {(p) => <NumInput {...p} value={cfg.frame!.widthMm} onChange={(n) => setFrame({ widthMm: n })} className="w-28" />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField id="to-tint" label={tx('لون العدسة', 'Lens tint')} value={cfg.frame.lensTint} onChange={(h) => setFrame({ lensTint: h })} />
          <Range id="to-lens" label={cfg.kind === 'sunglasses' ? tx('قتامة العدسة', 'Lens darkness') : tx('لون خفيف للعدسة', 'Light lens tint')} value={cfg.frame.lensOpacity} min={lensRange[0]} max={lensRange[1]} onChange={(v) => setFrame({ lensOpacity: v })} />
        </div>
      </div>
    </Card>
  );

  const [lo, hi] = cfg ? OPACITY_RANGE[cfg.kind] : [0, 100];
  const lookCard = cfg && (
    <Card aria-labelledby="to-look">
      <CardHeader id="to-look" title={isEyewear(cfg.kind) ? tx('الألوان', 'Colours') : tx('المظهر والدرجات', 'Look and shades')}
        hint={<InfoHint>{tx('لون كل درجة يُؤخذ من لون خيارها في المنتج (الدائرة الملونة). غيّره هنا فقط إذا كان لون التجربة على الوجه يختلف عن لون الدائرة.', 'Each shade’s colour comes from its option swatch in the product. Change it here only when the colour on the face should differ from the swatch.')}</InfoHint>} />
      <div className="space-y-4 px-5 pb-5">
        {!isEyewear(cfg.kind) && cfg.kind !== 'lenses' && (
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold">{tx('اللمسة', 'Finish')}</p>
            <Segmented label={tx('اللمسة', 'Finish')} value={cfg.base.finish} onChange={(v) => setBase({ finish: v })} options={FINISHES.map((f) => ({ value: f, label: FINISH_NAMES[f][lang] }))} />
          </div>
        )}
        {!isEyewear(cfg.kind) && <Range id="to-op" label={cfg.kind === 'lenses' ? tx('قوة اللون على القزحية', 'Colour strength on the iris') : tx('قوة اللون', 'Colour strength')} value={cfg.base.opacity} min={lo} max={hi} onChange={(v) => setBase({ opacity: v })} />}
        {shades.length > 1 || (sp && sp.options?.length) ? (
          <ul className="divide-y divide-border rounded-xl border border-border" aria-label={tx('الدرجات', 'Shades')}>
            {shades.map((sh) => {
              const sku = sh.variant.sku ?? '';
              const o = cfg.shades[sku] ?? {};
              const own = !!o.color;
              return (
                <li key={sh.id} className="space-y-3 p-3">
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="size-8 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: sh.look.color }} />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{sh.label[lang]}</span>
                    {own ? <Badge tone="brand">{tx('لون مخصص', 'Custom colour')}</Badge> : sh.look.fromSwatch ? <Badge tone="gray">{tx('من لون الخيار', 'From the swatch')}</Badge> : <Badge tone="amber">{tx('بدون لون خيار', 'No swatch colour')}</Badge>}
                    <Button size="sm" variant="ghost" onClick={() => setPreview(sh.id)} aria-pressed={preview === sh.id}>{tx('عاين', 'Preview')}</Button>
                  </div>
                  <details className="group text-sm">
                    <summary className="cursor-pointer list-none text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300 [&::-webkit-details-marker]:hidden">{tx('تعديل هذه الدرجة', 'Edit this shade')}</summary>
                    <div className="mt-3 space-y-3">
                      <ColorField id={`to-c-${sku}`} label={isEyewear(cfg.kind) ? tx('لون الإطار', 'Frame colour') : tx('اللون على الوجه', 'Colour on the face')} value={sh.look.color}
                        onChange={(h) => setShade(sku, { color: h })} reset={own ? () => setShade(sku, { color: undefined }) : undefined} />
                      {cfg.kind === 'sunglasses' && <ColorField id={`to-t-${sku}`} label={tx('لون العدسة لهذا اللون', 'Lens tint for this colour')} value={sh.look.frame?.lensTint ?? cfg.frame?.lensTint ?? '#333333'} onChange={(h) => setShade(sku, { frame: { ...o.frame, lensTint: h } })} />}
                      {probs.filter((p) => p.sku === sku).map((p) => <p key={p.problem} className="text-xs font-medium text-red-600 dark:text-red-400">{probText(p.problem)}</p>)}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <ColorField id="to-base" label={isEyewear(cfg.kind) ? tx('لون الإطار', 'Frame colour') : tx('اللون على الوجه', 'Colour on the face')} value={cfg.base.color} onChange={(h) => setBase({ color: h })}
            hint={tx('المنتج بدون درجات؛ هذا اللون يُستخدم في التجربة.', 'The product has no shades; this colour is used for the try-on.')} />
        )}
        {probs.filter((p) => !p.sku && p.problem !== 'width').map((p) => <p key={p.problem} className="text-xs font-medium text-red-600 dark:text-red-400">{probText(p.problem)}</p>)}
      </div>
    </Card>
  );

  const settings = (
    <>
      <Card aria-labelledby="to-prod">
        <CardHeader id="to-prod" title={tx('المنتج', 'Product')} hint={<InfoHint>{tx('لكل منتج نوع تجربة واحد. يظهر زر «جرّبيه على وجهك» في صفحته فقط بعد الحفظ.', 'One try-on type per product. The «Try it on» button shows on its page once saved.')}</InfoHint>} />
        <div className="space-y-3 px-5 pb-5">
          <label htmlFor="to-pick" className="sr-only">{tx('المنتج', 'Product')}</label>
          <Select id="to-pick" value={pid} onChange={(e) => { pickStore.set(e.target.value); setUpload(null); setPreview(''); }}>
            {merchant.map((p) => { const c = s.products[p.id]; return <option key={p.id} value={p.id}>{p.name[lang]}{c ? ` · ${KIND_NAMES[c.kind][lang]}` : ''}{otherBad.includes(p.id) ? ` · ${tx('يحتاج إكمال', 'needs fixing')}` : ''}</option>; })}
          </Select>
          {kindPicker}
          {otherBad.length > 0 && <p className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"><TriangleAlert className="size-3.5" aria-hidden="true" />{tx('منتجات أخرى تحتاج إكمال قبل الحفظ: ', 'Other products need fixing before saving: ')}{otherBad.map((x) => merchant.find((p) => p.id === x)?.name[lang] ?? x).join('، ')}</p>}
        </div>
      </Card>
      {frameCard}
      {lookCard}
      <Card aria-labelledby="to-store">
        <CardHeader id="to-store" title={tx('في المتجر', 'In the store')} />
        <div className="space-y-3 px-5 pb-5">
          <ToggleRow label={tx('زر التجربة على بطاقات المنتجات', 'Try-on button on product cards')} hint={tx('يظهر دائمًا في صفحة المنتج', 'It always shows on the product page')} checked={s.onCards} onChange={(v) => d.set({ onCards: v })} />
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold">{tx('إطفاء الكاميرا تلقائيًا بعد', 'Turn the camera off after')}</p>
            <Segmented label={tx('إطفاء الكاميرا تلقائيًا بعد', 'Turn the camera off after')} value={String(s.idleMinutes)} onChange={(v) => d.set({ idleMinutes: Number(v) })}
              options={[{ value: '1', label: tx('دقيقة', '1 min') }, { value: '2', label: tx('دقيقتين', '2 min') }, { value: '5', label: tx('5 دقائق', '5 min') }]} />
          </div>
          <p className="text-xs leading-relaxed text-muted">{tx('الخصوصية: التجربة تعمل على جهاز العميل فقط. لا تصلنا ولا تصلك أي صورة أو فيديو من كاميرته، ولا تُحفظ في أي مكان. الكاميرا تتوقف عند إغلاق النافذة أو الانتقال لتبويب آخر.', 'Privacy: try-on runs on the shopper’s device only. No picture or video from their camera reaches us or you, and none is stored anywhere. The camera stops when they close the window or switch tabs.')}</p>
        </div>
      </Card>
    </>
  );

  const previewShades = shades.map((sh) => ({ id: sh.id, label: sh.label[lang], hex: sh.hex, look: sh.look, soldOut: sh.soldOut, frameSrc: sh.frameImage ? frames[sh.frameImage]?.src : undefined }));
  const pv = previewShades.some((x) => x.id === preview) ? preview : previewShades[0]?.id ?? '';
  const previewCard = (
    <PreviewFrame page={mp ? `/p/${mp.id}` : undefined} note={tx('الأداة نفسها التي يراها عملاؤك. جرّبها بكاميرتك أو بصورة؛ لا يُرفع شيء.', 'The same tool your shoppers see. Try it with your camera or a photo; nothing is uploaded.')}>
      {cfg && sp && previewShades.length ? (
        <div className="space-y-2">
          <Studio key={`${pid}:${cfg.kind}`} compact productName={sp.name[lang]} kind={cfg.kind} shades={previewShades} value={pv} onChange={setPreview} idleMinutes={s.idleMinutes} />
          {probs.length ? <Badge tone="red">{tx('أكمل الإعداد قبل الحفظ', 'Finish the setup before saving')}</Badge>
            : <Badge tone="green">{d.dirty ? tx('يظهر في المتجر بعد الحفظ', 'Shows in the store after saving') : s.products[pid] && d.saved.products?.[pid] ? tx('يظهر في صفحة المنتج', 'Shows on the product page') : tx('يظهر بعد الحفظ', 'Shows after saving')}</Badge>}
        </div>
      ) : <p className="py-16 text-center text-sm text-muted">{cfg && !sp ? tx('المنتج غير معروض في المتجر الآن (مسودة أو مخفي).', 'This product isn’t in the store right now (draft or hidden).') : tx('اختر نوع التجربة لترى المعاينة', 'Choose a try-on type to see the preview')}</p>}
      {mp && <div className="mt-3"><LinkButton size="sm" variant="secondary" href={link(`/store/p/${mp.id}`)}>{tx('افتح صفحة المنتج', 'Open the product page')}</LinkButton></div>}
    </PreviewFrame>
  );

  const bad = d.errs.length > 0;
  return (
    <>
      <AppLayout results={results} settings={settings} preview={previewCard} />
      <p className={cn('mt-3 text-xs text-muted')}>{tx('متجر تجريبي: منتجات التجميل والنظارات مضافة للتجربة، وإعدادها جاهز. الألوان على الشاشة تقريبية.', 'Demo store: the beauty and eyewear products are added for the demo, already set up. On-screen colours are approximate.')}</p>
      <AppSaveBar d={{ ...d, save }} error={bad ? tx('أكمل إعداد المنتجات المعلّمة أو أزل تجربتها', 'Fix the marked products or remove their try-on') : undefined} />
    </>
  );
}
