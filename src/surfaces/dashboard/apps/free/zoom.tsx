// Product image zoom settings (`#/dashboard/apps/free/zoom`): lens or side panel on computers, magnification 2–4×,
// lens size, the full-screen viewer (pinch / double-tap on phones, click on computers) and the hint. The preview is the
// real zoom on one of the merchant's product photos. «Photo quality» measures every active product image's real pixel
// size and flags the ones under twice the size they are shown at (they look soft when zoomed).
import { useEffect, useMemo, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, LinkButton, ProductImage, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Select } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { mediaOf, mediaSrc } from '../../products/model';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { DISPLAY, LENS_MAX, LENS_MIN, LEVEL_MAX, LEVEL_MIN, ZOOM_DEFAULTS, photoQuality, zoomProblems, type Quality, type ZoomError, type ZoomMode, type ZoomSettings } from './zoom-model';
import { ZoomArea, zoomLog } from './zoom-store';
import type { FreeAppId } from './registry';

interface Measured { pid: string; src: string; w: number; h: number; failed?: boolean }

/** Real pixel sizes of the given images (loaded once each). */
function useMeasured(list: { pid: string; src: string }[]): { done: boolean; items: Measured[] } {
  const key = list.map((x) => x.src).join('|');
  const [items, setItems] = useState<Record<string, Measured>>({});
  useEffect(() => {
    let alive = true;
    list.forEach(({ pid, src }) => {
      if (items[src]) return;
      const i = new Image();
      i.onload = () => { if (alive) setItems((m) => ({ ...m, [src]: { pid, src, w: i.naturalWidth, h: i.naturalHeight } })); };
      i.onerror = () => { if (alive) setItems((m) => ({ ...m, [src]: { pid, src, w: 0, h: 0, failed: true } })); };
      i.src = src;
    });
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const out = list.map((x) => items[x.src]).filter(Boolean) as Measured[];
  return { done: out.length === list.length, items: out };
}

export default function ZoomScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<ZoomSettings>(id, ZOOM_DEFAULTS, zoomProblems);
  const s = d.draft;
  const errs = d.errs as ZoomError[];
  const log = zoomLog.use();
  const products = productsStore.use().filter((p) => p.status === 'active');
  const images = useMemo(() => products.flatMap((p) => mediaOf(p).map((m) => ({ pid: p.id, src: mediaSrc(m, 'large') ?? '' })).filter((x) => x.src)), [products]);
  const measured = useMeasured(images);
  const rows = products.map((p) => {
    const mine = measured.items.filter((m) => m.pid === p.id);
    const worst = mine.reduce<{ m: Measured; q: ReturnType<typeof photoQuality> } | null>((acc, m) => {
      const q = m.failed ? { quality: 'low' as Quality, sharpZoom: 0 } : photoQuality(m);
      return !acc || q.sharpZoom < acc.q.sharpZoom ? { m, q } : acc;
    }, null);
    return { p, count: images.filter((x) => x.pid === p.id).length, worst };
  });
  const flagged = rows.filter((r) => r.worst && r.worst.q.quality !== 'sharp');
  const noPhoto = rows.filter((r) => !r.count);
  const [filter, setFilter] = useState<'issues' | 'all'>('issues');
  const [more, setMore] = useState(false);
  const shownRows = filter === 'issues' ? rows.filter((r) => !r.count || (r.worst && r.worst.q.quality !== 'sharp')) : rows;
  const sample = images.find((x) => measured.items.some((m) => m.src === x.src && !m.failed)) ?? images[0];
  const sampleP = sample && products.find((p) => p.id === sample.pid);
  const errText: Record<ZoomError, string> = { level: tx(`التكبير بين ${LEVEL_MIN}× و${LEVEL_MAX}×`, `Zoom between ${LEVEL_MIN}× and ${LEVEL_MAX}×`), lens: tx(`حجم العدسة بين ${LENS_MIN} و${LENS_MAX}`, `Lens size between ${LENS_MIN} and ${LENS_MAX}`) };
  const qBadge = (q: Quality) => q === 'sharp' ? <Badge tone="green">{tx('واضحة', 'Sharp')}</Badge> : q === 'soft' ? <Badge tone="amber">{tx('دقة منخفضة للتكبير', 'Low for zoom')}</Badge> : <Badge tone="red">{tx('ضعيفة', 'Poor')}</Badge>;

  const results = (
    <Results items={[
      { label: tx('صور واضحة عند التكبير', 'Photos sharp when zoomed'), value: measured.done ? `${measured.items.filter((m) => !m.failed && photoQuality(m).quality === 'sharp').length}/${images.length}` : '…', hint: tx(`ضعف حجم العرض على الأقل (${DISPLAY.w * 2}×${DISPLAY.h * 2} بكسل لصورة بنسبة 4:5)`, `At least twice the shown size (${DISPLAY.w * 2}×${DISPLAY.h * 2}px for a 4:5 photo)`) },
      { label: tx('منتجات بلا صورة', 'Products without a photo'), value: noPhoto.length },
      { label: tx('استخدام العدسة', 'Lens uses'), value: log.lens, hint: tx('مرة لكل زيارة لصفحة منتج حُرّكت فيها العدسة', 'Once per product-page view where the lens was used'), sim: true },
      { label: tx('فتح ملء الشاشة', 'Full-screen opens'), value: log.viewer, sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="zm-how">
        <CardHeader id="zm-how" title={tx('على الكمبيوتر', 'On a computer')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-fg">{tx('طريقة التكبير عند تمرير الفأرة', 'Zoom on hover')}</p>
            <Segmented label={tx('طريقة التكبير', 'Zoom style')} value={s.mode} onChange={(v: ZoomMode) => d.set({ mode: v })} options={[{ value: 'lens', label: tx('عدسة دائرية', 'Round lens') }, { value: 'side', label: tx('لوحة جانبية', 'Side panel') }]} />
            <p className="text-xs text-muted">{s.mode === 'lens' ? tx('عدسة تتبع المؤشر فوق الصورة.', 'A lens follows the pointer over the photo.') : tx('إطار فوق الصورة ولوحة مكبّرة بجانبها؛ إن لم تتسع الشاشة تظهر العدسة بدلها.', 'A frame on the photo and a zoomed panel beside it; on narrow screens the lens shows instead.')}</p>
          </div>
          <Field label={<>{tx('مستوى التكبير', 'Zoom level')} <output className="font-normal text-muted tabular-nums">{s.level}×</output></>} error={errs.includes('level') ? errText.level : null}>{(p) => (
            <input {...p} type="range" min={LEVEL_MIN} max={LEVEL_MAX} step={0.5} value={s.level} onChange={(e) => d.set({ level: Number(e.target.value) })} className="w-full accent-brand-600" aria-valuetext={`${s.level}×`} />
          )}</Field>
          {s.mode === 'lens' && (
            <Field label={tx('حجم العدسة', 'Lens size')} error={errs.includes('lens') ? errText.lens : null}>{(p) => (
              <Select {...p} value={String(s.lens)} onChange={(e) => d.set({ lens: Number(e.target.value) })}>
                <option value="140">{tx('صغيرة', 'Small')}</option><option value="180">{tx('متوسطة', 'Medium')}</option><option value="240">{tx('كبيرة', 'Large')}</option>
              </Select>
            )}</Field>
          )}
        </div>
      </Card>
      <Card aria-labelledby="zm-all">
        <CardHeader id="zm-all" title={tx('على الجوال وللجميع', 'On phones and for everyone')} />
        <div className="space-y-2 px-5 pb-5">
          <ToggleRow label={tx('عارض ملء الشاشة', 'Full-screen viewer')} hint={tx('بالضغط على الصورة: تكبير بإصبعين أو بالضغط مرتين، وسحب للتحريك. يعمل بلوحة المفاتيح (+ − والأسهم وEsc).', 'Tap the photo: pinch or double-tap to zoom, drag to move. Works by keyboard (+ − arrows, Esc).')} checked={s.viewer} onChange={(v) => d.set({ viewer: v })} />
          <ToggleRow label={tx('تلميح «مرّر/اضغط للتكبير»', '“Hover/tap to zoom” hint')} checked={s.hint} onChange={(v) => d.set({ hint: v })} />
          {!s.viewer && <Alert tone="info">{tx('بدون العارض لا يوجد تكبير على الجوال (لا تمرير بالفأرة هناك).', 'Without the viewer there is no zoom on phones (no hover there).')}</Alert>}
          <p className="text-xs text-muted">{tx('يعمل مع «الصور حسب اللون» ويتوقف تلقائيًا عند عرض 360°.', 'Works with “Images by colour” and steps aside for the 360° view.')}</p>
        </div>
      </Card>
      <Card aria-labelledby="zm-q">
        <CardHeader id="zm-q" title={tx('جودة صور المنتجات', 'Product photo quality')} hint={tx(`للتكبير الواضح تحتاج الصورة ضعف حجم عرضها على الأقل. تُعرض الصورة الرئيسية بنحو ${DISPLAY.w}×${DISPLAY.h} بكسل على الكمبيوتر.`, `For a sharp zoom a photo needs at least twice its shown size. The main photo shows at about ${DISPLAY.w}×${DISPLAY.h}px on a computer.`)}
          action={<Segmented label={tx('عرض', 'Show')} value={filter} onChange={setFilter} options={[{ value: 'issues', label: tx('تحتاج تحسين', 'Needs work') }, { value: 'all', label: tx('الكل', 'All') }]} />} />
        <div className="space-y-3 px-5 pb-5">
          {!measured.done ? <p role="status" className="text-sm text-muted">{tx(`جارٍ قياس ${images.length} صورة…`, `Measuring ${images.length} photos…`)}</p>
            : flagged.length ? <Alert tone="warn" title={tx(`${flagged.length} من ${rows.length - noPhoto.length} منتجات صورها أقل من الدقة المطلوبة`, `${flagged.length} of ${rows.length - noPhoto.length} products have photos below the needed size`)}>{tx(`سيعمل التكبير لكنها ستبدو غير حادة. ارفع صورًا بعرض ${DISPLAY.w * 2} بكسل على الأقل.`, `Zoom still works but they’ll look soft. Upload photos at least ${DISPLAY.w * 2}px wide.`)}</Alert>
              : <Alert tone="ok">{tx('كل الصور بدقة كافية للتكبير.', 'Every photo is sharp enough to zoom.')}</Alert>}
          <ul className="divide-y divide-border">
            {shownRows.slice(0, more ? undefined : 8).map(({ p, count, worst }) => (
              <li key={p.id} className="flex items-start gap-3 py-3">
                <ProductImage src={images.find((x) => x.pid === p.id)?.src} alt="" size={40} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="truncate text-sm font-medium text-fg">{p.name[lang]}</p>
                  <p className="text-xs text-muted">{count ? <>{tx(`${count} صورة · الأصغر`, `${count} photo(s) · smallest`)} <bdi dir="ltr">{worst ? (worst.m.failed ? '—' : `${worst.m.w}×${worst.m.h}`) : '…'}</bdi>{worst && !worst.m.failed && <> · {tx(`تكبير واضح حتى ${worst.q.sharpZoom}×`, `sharp up to ${worst.q.sharpZoom}×`)}</>}</> : tx('لا صورة — لا يوجد ما يُكبَّر', 'No photo — nothing to zoom')}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    {count ? (worst ? qBadge(worst.q.quality) : null) : <Badge tone="gray" icon={<ImageOff className="size-3" aria-hidden="true" />}>{tx('بلا صورة', 'No photo')}</Badge>}
                    {(!count || (worst && worst.q.quality !== 'sharp')) && <LinkButton size="sm" variant="ghost" href={link(`/dashboard/products/${p.id}`)}>{tx('صور المنتج', 'Product photos')}</LinkButton>}
                  </div>
                </div>
              </li>
            ))}
            {shownRows.length > 8 && !more && <li className="pt-3"><Button size="sm" variant="secondary" onClick={() => setMore(true)}>{tx(`اعرض الكل (${shownRows.length})`, `Show all (${shownRows.length})`)}</Button></li>}
            {!shownRows.length && <li className="py-6 text-center text-sm text-muted">{tx('لا شيء يحتاج تحسينًا.', 'Nothing needs work.')}</li>}
          </ul>
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('صفحة منتج', 'Product page')} note={tx('هذه المعاينة هي التكبير الحقيقي: مرّر الفأرة فوق الصورة أو اضغط زر التكبير.', 'This preview is the real zoom: hover the photo or press the zoom button.')}>
      {sample && sampleP ? (
        <ZoomArea s={{ ...s, level: Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, s.level || 2)) }} name={sampleP.name[lang]}>
          <span className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-surface-2">
            <img src={sample.src} alt={sampleP.name[lang]} className="absolute inset-0 size-full object-cover" />
          </span>
        </ZoomArea>
      ) : <p className="py-10 text-center text-sm text-muted">{tx('أضف صورة لمنتج لترى التكبير.', 'Add a product photo to see the zoom.')}</p>}
      <p className={cn('mt-2 text-xs text-muted')}>{s.mode === 'lens' ? tx(`عدسة ${s.level}×`, `${s.level}× lens`) : tx(`لوحة جانبية ${s.level}×`, `${s.level}× side panel`)}{s.viewer ? ` · ${tx('ملء الشاشة مفعّل', 'full screen on')}` : ''}</p>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}

