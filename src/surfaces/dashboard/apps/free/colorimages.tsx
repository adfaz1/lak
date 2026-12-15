// Images by colour settings (`#/dashboard/apps/free/colorimages`): for each product sold in several colours, tick which
// colours each of its existing images shows; an auto-suggest reads colour names in the images' text (alt text, label)
// in Arabic or English and the merchant confirms. Whether images tied to no colour show with every colour. Results:
// coverage from the real catalogue; shopper colour picks this session (simulated).
import { useState } from 'react';
import { Check, ImageOff, Sparkles, Wand2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Select } from '../../../../ds/kit';
import { productsStore } from '../../../merchant/stores';
import { colorText } from '../../../merchant/catalog';
import { colorInfo } from '../../../storefront/domain';
import { mediaOf, mediaSrc } from '../../products/model';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { storeAppsLog } from './store-runtime';
import { COLORIMG_DEFAULTS, coverage, filterGallery, imageColors, suggestAll, toggleColor, type ColorImgSettings, type Suggestion } from './colorimages-model';
import type { FreeAppId } from './registry';

const pickStore = createStore.key('dashboard.freeApps.colorimages.pick')<string>(() => '');
const arLabel = (c: string) => { const a = colorText(c, 'ar'); return a !== c ? a : undefined; };

export default function ColorImagesScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<ColorImgSettings>(id, COLORIMG_DEFAULTS, () => []);
  const s = d.draft;
  const all = productsStore.use();
  const products = all.filter((p) => p.status === 'active' && p.colors.length > 1);
  const picked = pickStore.use();
  const pid = products.some((p) => p.id === picked) ? picked : products[0]?.id ?? '';
  const product = products.find((p) => p.id === pid);
  const log = storeAppsLog.use();
  const [sugg, setSugg] = useState<{ pid: string; list: Suggestion[]; on: Record<string, boolean> } | null>(null);
  const [pv, setPv] = useState<string>('');

  const imagesOf = (p: (typeof products)[number]) => mediaOf(p).map((m) => ({ id: m.id, src: mediaSrc(m), alt: m.alt, label: m.label, colors: imageColors(s.map, p.id, m) }));
  const images = product ? imagesOf(product) : [];
  const cov = products.map((p) => coverage(imagesOf(p), p.colors));
  const totals = cov.reduce((a, c) => ({ assigned: a.assigned + c.assigned, unassigned: a.unassigned + c.unassigned, bare: a.bare + c.bare.length }), { assigned: 0, unassigned: 0, bare: 0 });
  const cname = (c: string) => (lang === 'ar' ? colorText(c, 'ar') : colorInfo(c).name.en || c);

  const setColor = (mediaId: string, current: string[], color: string, on: boolean) =>
    d.set({ map: { ...s.map, [pid]: toggleColor(s.map[pid] ?? {}, mediaId, current, color, on) } });

  const suggest = () => {
    if (!product) return;
    const list = suggestAll(images.map((i) => ({ id: i.id, text: `${i.alt} ${i.label.ar} ${i.label.en}`, colors: i.colors })), product.colors, arLabel);
    setSugg({ pid, list, on: Object.fromEntries(list.flatMap((x) => x.colors.map((c) => [`${x.mediaId}|${c}`, true]))) });
  };
  const applySugg = () => {
    if (!sugg) return;
    let entry = s.map[pid] ?? {};
    for (const x of sugg.list) {
      const img = images.find((i) => i.id === x.mediaId);
      let cur = entry[x.mediaId] ?? img?.colors ?? [];
      for (const c of x.colors) if (sugg.on[`${x.mediaId}|${c}`]) { entry = toggleColor(entry, x.mediaId, cur, c, true); cur = entry[x.mediaId]; }
    }
    d.set({ map: { ...s.map, [pid]: entry } });
    setSugg(null);
  };

  const results = (
    <Results items={[
      { label: tx('منتجات بعدة ألوان', 'Products in several colours'), value: products.length },
      { label: tx('صور مربوطة بلون', 'Images with a colour'), value: `${totals.assigned}/${totals.assigned + totals.unassigned}` },
      { label: tx('ألوان بلا صور', 'Colours with no image'), value: totals.bare, hint: tx('عند اختيارها يرى العميل كل الصور مع تنبيه أنها لا تخص اللون', 'Picking one shows every image, marked as not of that colour') },
      { label: tx('اختيار لون بصور خاصة', 'Colour picks with own photos'), value: log.shown.colorimages ?? 0, sim: true },
    ]} />
  );

  const settings = !products.length ? (
    <Card><div className="p-5 text-sm text-muted">{tx('لا منتج نشط بأكثر من لون. أضف خيار اللون لمنتج من محرر المنتجات.', 'No active product comes in more than one colour. Add a colour option in the product editor.')} <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/products')}>{tx('المنتجات', 'Products')}</a></div></Card>
  ) : (
    <>
      <Card aria-labelledby="ci-prod">
        <CardHeader id="ci-prod" title={tx('المنتج', 'Product')} hint={<InfoHint>{tx('المنتجات النشطة التي لها أكثر من لون.', 'Active products with more than one colour.')}</InfoHint>} />
        <div className="px-5 pb-5">
          <label htmlFor="ci-pick" className="sr-only">{tx('المنتج', 'Product')}</label>
          <Select id="ci-pick" value={pid} onChange={(e) => { pickStore.set(e.target.value); setSugg(null); setPv(''); }}>
            {products.map((p, i) => <option key={p.id} value={p.id}>{p.name[lang]} · {tx(`${mediaOf(p).length} صور`, `${mediaOf(p).length} images`)}{cov[i].unassigned ? ` · ${tx(`${cov[i].unassigned} بلا لون`, `${cov[i].unassigned} unassigned`)}` : ''}</option>)}
          </Select>
        </div>
      </Card>

      {product && (
        <Card aria-labelledby="ci-grid">
          <CardHeader id="ci-grid" title={tx('أي لون تعرضه كل صورة؟', 'Which colour does each image show?')}
            hint={<InfoHint>{tx('الصورة الواحدة يمكن أن تعرض أكثر من لون. يبدأ الاختيار من «تُعرض عند اختيار اللون» في محرر المنتج.', 'One image can show several colours. It starts from «Shown when the colour is» in the product editor.')}</InfoHint>}
            action={images.length > 0 ? <Button size="sm" variant="secondary" onClick={suggest}><Wand2 className="size-4" aria-hidden="true" />{tx('اقترح تلقائيًا', 'Auto-suggest')}</Button> : undefined} />
          <div className="space-y-3 px-5 pb-5">
            {sugg && sugg.pid === pid && (sugg.list.length ? (
              <Alert tone="info" title={tx('مقترح من نصوص الصور. راجعه ثم طبّقه', 'Suggested from the images’ text. Review, then apply')}
                action={<span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => setSugg(null)}>{tx('تجاهل', 'Dismiss')}</Button><Button size="sm" onClick={applySugg}><Check className="size-4" aria-hidden="true" />{tx('طبّق', 'Apply')}</Button></span>}>
                <ul className="space-y-1">
                  {sugg.list.flatMap((x) => x.colors.map((c) => {
                    const k = `${x.mediaId}|${c}`;
                    const n = images.findIndex((i) => i.id === x.mediaId) + 1;
                    const label = tx(`الصورة ${n} ← ${cname(c)}`, `Image ${n} → ${cname(c)}`);
                    return <li key={k}><label className="flex cursor-pointer items-center gap-2 text-sm"><Checkbox checked={!!sugg.on[k]} onChange={(v) => setSugg({ ...sugg, on: { ...sugg.on, [k]: v } })} label={label} />{label}</label></li>;
                  }))}
                </ul>
              </Alert>
            ) : <Alert tone="info" title={tx('لم نجد أسماء ألوان في نصوص الصور', 'No colour names found in the images’ text')} action={<Button size="sm" variant="ghost" onClick={() => setSugg(null)}>{tx('حسنًا', 'OK')}</Button>}>{tx('اكتب اللون في النص البديل لكل صورة (مثل «عباية كحلي من الخلف») من محرر المنتج، أو اختر يدويًا هنا.', 'Name the colour in each image’s alt text (e.g. “navy abaya, back”) in the product editor, or tick here.')}</Alert>)}

            {images.length <= 1 && <Alert tone="warn" title={tx(images.length ? 'للمنتج صورة واحدة فقط' : 'لا صور لهذا المنتج', images.length ? 'This product has one image' : 'This product has no images')} action={<LinkButton size="sm" variant="secondary" href={link(`/dashboard/products/${pid}`)}>{tx('أضف صورًا', 'Add images')}</LinkButton>}>{tx('أضف صورة لكل لون من محرر المنتج، ثم اربطها هنا.', 'Add a photo per colour in the product editor, then link them here.')}</Alert>}

            <ol className="space-y-2">
              {images.map((im, i) => (
                <li key={im.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-border p-3 sm:flex-nowrap">
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-surface-2">
                    {im.src ? <img src={im.src} alt="" className="absolute inset-0 size-full object-cover" /> : <ImageOff className="absolute inset-0 m-auto size-5 text-muted" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1 basis-48 space-y-2">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold">{tx(`الصورة ${i + 1}`, `Image ${i + 1}`)}</span>
                      {!im.colors.length && <Badge tone="amber">{tx('بلا لون', 'No colour')}</Badge>}
                      <span className="min-w-0 truncate text-xs text-muted">{im.alt || tx('بلا نص بديل', 'No alt text')}</span>
                    </p>
                    <fieldset>
                      <legend className="sr-only">{tx(`ألوان الصورة ${i + 1}`, `Colours of image ${i + 1}`)}</legend>
                      <div className="flex flex-wrap gap-2">
                        {product.colors.map((c) => {
                          const on = im.colors.some((x) => x.toLowerCase() === c.toLowerCase());
                          const label = tx(`الصورة ${i + 1}: ${cname(c)}`, `Image ${i + 1}: ${cname(c)}`);
                          return (
                            <label key={c} className={cn('inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm', on ? 'border-fg bg-surface-2' : 'border-border')}>
                              <Checkbox checked={on} onChange={(v) => setColor(im.id, im.colors, c, v)} label={label} />
                              <span aria-hidden="true" className="size-3.5 rounded-full ring-1 ring-border" style={{ background: colorInfo(c).hex }} />{cname(c)}
                            </label>
                          );
                        })}
                      </div>
                    </fieldset>
                  </div>
                </li>
              ))}
            </ol>
            {coverage(images, product.colors).bare.length > 0 && images.length > 0 && (
              <p className="text-xs text-muted">{tx('ألوان بلا صورة: ', 'Colours with no image: ')}{coverage(images, product.colors).bare.map(cname).join(lang === 'ar' ? '، ' : ', ')}. {tx('يرى العميل كل الصور معها.', 'Shoppers see every image with them.')}</p>
            )}
          </div>
        </Card>
      )}

      <Card aria-labelledby="ci-shared">
        <CardHeader id="ci-shared" title={tx('الصور العامة', 'Shared images')} />
        <div className="px-5 pb-5">
          <ToggleRow label={tx('اعرض الصور التي بلا لون مع كل لون', 'Show images with no colour alongside every colour')} hint={tx('مثل صورة المقاسات أو التغليف', 'Like a size guide or the packaging')} checked={s.shared} onChange={(v) => d.set({ shared: v })} />
        </div>
      </Card>
    </>
  );

  const pvColor = product?.colors.includes(pv) ? pv : '';
  const pvList = product ? filterGallery(images, pvColor || undefined, s.shared) : null;
  const preview = (
    <PreviewFrame page={product ? `/p/${product.id}` : undefined} note={tx('اختر لونًا كما يفعل العميل.', 'Pick a colour as a shopper would.')}>
      {product && pvList ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={tx('اللون في المعاينة', 'Preview colour')}>
            <button type="button" aria-pressed={!pvColor} onClick={() => setPv('')} className={cn('h-8 rounded-full border px-3 text-xs font-medium', !pvColor ? 'border-fg bg-fg text-bg' : 'border-border')}>{tx('بلا لون', 'No colour')}</button>
            {product.colors.map((c) => <button key={c} type="button" aria-pressed={pvColor === c} onClick={() => setPv(c)} className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium', pvColor === c ? 'border-fg bg-fg text-bg' : 'border-border')}><span aria-hidden="true" className="size-3 rounded-full ring-1 ring-border" style={{ background: colorInfo(c).hex }} />{cname(c)}</button>)}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {pvList.list.map((im) => <span key={im.id} className="relative aspect-[4/5] overflow-hidden rounded-lg bg-surface-2">{im.src ? <img src={im.src} alt="" className="absolute inset-0 size-full object-cover" /> : <ImageOff className="absolute inset-0 m-auto size-5 text-muted" aria-hidden="true" />}</span>)}
          </div>
          <p className="flex items-center gap-1.5 text-xs text-muted"><Sparkles className="size-3.5" aria-hidden="true" />{pvColor && !pvList.matched ? tx('لا صور خاصة بهذا اللون: تظهر كل الصور مع تنبيه.', 'No photos of this colour: every image shows, with a note.') : tx(`${pvList.list.length} من ${images.length} صور`, `${pvList.list.length} of ${images.length} images`)}</p>
          <LinkButton size="sm" variant="secondary" href={link(`/store/p/${product.id}`, pvColor ? { color: pvColor } : undefined)}>{tx('افتح صفحة المنتج', 'Open the product page')}</LinkButton>
        </div>
      ) : <p className="py-16 text-center text-sm text-muted">{tx('لا منتج للمعاينة', 'No product to preview')}</p>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} />
    </>
  );
}
