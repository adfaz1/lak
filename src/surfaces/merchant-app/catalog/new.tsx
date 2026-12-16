// Product from the camera (`#/m/products/new?barcode=…`): photo, names, price, stock at a location, barcode (scan or
// prefilled), category and weight. Saved exactly like the dashboard editor saves a new product: the editor draft
// (toEditDraft) → validateEdit → fromEditDraft → productsStore, initial levels via levelsForNew, logAction.
// The description helper fills a starting text from the merchant's own fields (a template, not generated writing).
import { useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, ScanLine, Wand2, X } from 'lucide-react';
import { navigate, replace, type Route } from '../../../core/router';
import { useLang } from '../../../core/lang';
import { LOCATIONS, LOC_IDS, type LocId } from '../../merchant/domain';
import { parseIntStrict, parseMoney, takenSkus, type Media } from '../../merchant/catalog';
import { categoriesStore, levelsStore, logAction, ordersStore, productsStore } from '../../merchant/stores';
import {
  categoryOptions, checkImage, fromEditDraft, levelsForNew, nextProductId, takenBarcodes, toEditDraft, validateEdit, type EditDraft,
} from '../../dashboard/products/model';
import { ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { useToast } from '../../../ds/kit';
import { BigButton, Page, Section, Sheet, TopBar } from '../kit';
import { Scanner } from '../scanner';
import { mhref } from '../nav';
import { describeAr, normaliseCode, resolveCode, suggestSku } from './model';
import { Chip, NoAccessCard, useAccess } from './parts';
import { photoThumb } from '../../dashboard/apps/free/photo-thumb';

interface Form {
  nameAr: string; nameEn: string; price: string; stock: string; loc: LocId; barcode: string; sku: string; skuTouched: boolean;
  cat: string; weight: string; status: 'draft' | 'active'; descAr: string; notes: string; descFromHelper: boolean;
}

export function NewProduct({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const acc = useAccess();
  const products = productsStore.use();
  const cats = categoriesStore.use();
  const catOpts = useMemo(() => categoryOptions(cats, products), [cats, products]);
  const initialBarcode = normaliseCode(route.query.get('barcode') ?? '');
  const [f, setF] = useState<Form>(() => ({
    nameAr: '', nameEn: '', price: '', stock: '1', loc: LOC_IDS[0], barcode: initialBarcode, sku: suggestSku(initialBarcode, '', takenSkus(productsStore.get())), skuTouched: false,
    cat: catOpts[0]?.key ?? 'general', weight: '', status: 'draft', descAr: '', notes: '', descFromHelper: false,
  }));
  const [photo, setPhoto] = useState<{ src: string; problem: string | null } | null>(null);
  const [tried, setTried] = useState(false);
  const [scan, setScan] = useState(false);
  const cam = useRef<HTMLInputElement>(null);
  const gal = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<Form>) => setF((x) => {
    const n = { ...x, ...patch };
    if (!n.skuTouched && ('barcode' in patch || 'nameEn' in patch)) n.sku = suggestSku(n.barcode, n.nameEn, takenSkus(productsStore.get()));
    return n;
  });

  const back = { href: mhref('products'), label: tx('المنتجات', 'Products') };
  if (!acc.edit) return <><TopBar title={tx('منتج جديد', 'New product')} back={back} /><Page><NoAccessCard title={tx('لا تملك صلاحية إضافة المنتجات', 'You can’t add products')} /></Page></>;

  const cat = catOpts.find((c) => c.key === f.cat)?.name ?? { ar: 'عام', en: 'General' };
  const media: Media[] = photo && !photo.problem ? [{ id: `up-${Date.now().toString(36)}`, label: { ar: 'صورة من الكاميرا', en: 'Camera photo' }, alt: f.nameEn.trim() || f.nameAr.trim(), src: photo.src }] : [];
  const draft: EditDraft = {
    ...toEditDraft(undefined), type: 'physical', status: f.status, nameAr: f.nameAr, nameEn: f.nameEn, descAr: f.descAr, price: f.price, sku: f.sku.trim(), barcode: f.barcode.trim(),
    weight: f.weight, category: cat, media, stockBy: Object.fromEntries(LOC_IDS.map((l) => [l, l === f.loc ? (f.stock.trim() || '0') : '0'])),
  };
  const known = new Set(levelsStore.get().map((l) => l.sku));
  const errors = validateEdit(draft, takenSkus(products), known, takenBarcodes(products));
  // The product's own barcode must not belong to another product or point at an order (a scan would be ambiguous).
  const bc = normaliseCode(f.barcode);
  const clash = bc ? resolveCode(bc, products, ordersStore.get()) : null;
  if (clash && clash.kind !== 'unknown') errors.barcode = 'barcodeTaken';
  const err = (k: string) => {
    if (!tried) return null;
    if (k === 'stock') { const e = errors[`stock.${f.loc}`]; return e ? tx('عدد صحيح، صفر أو أكثر', 'A whole number, zero or more') : null; }
    const e = errors[k];
    if (!e) return null;
    return ({
      required: tx('مطلوب', 'Required'), money: tx('مبلغ أكبر من صفر، مثل 129 أو 129.50', 'An amount above zero, e.g. 129 or 129.50'), weight: tx('الوزن بالغرام، من 1 إلى 30000', 'Weight in grams, 1 to 30000'),
      skuTaken: tx('هذا الـSKU مستخدم لمنتج آخر', 'This SKU is used by another product'), skuFormat: tx('حروف إنجليزية وأرقام وشرطة، 3 إلى 32', 'Letters, digits and dashes, 3 to 32'),
      barcodeTaken: clash?.kind === 'order' ? tx('هذا الرمز رقم طلب', 'This code is an order number') : tx('الباركود مستخدم لمنتج آخر', 'This barcode is used by another product'),
      alt: tx('اكتب اسم المنتج ليكون وصف الصورة', 'Type the name; it becomes the photo’s description'),
    } as Record<string, string>)[e] ?? tx('قيمة غير صالحة', 'Invalid value');
  };
  const relevant = ['nameAr', 'nameEn', 'price', 'sku', 'weight', 'barcode', `stock.${f.loc}`, 'media.0'];
  const blocking = relevant.filter((k) => errors[k]);

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    const problem = checkImage(file);
    const bad = (m: string) => setPhoto({ src: '', problem: m });
    if (problem) { bad(problem === 'type' ? tx('ليست صورة (JPG أو PNG أو WebP)', 'Not an image (JPG, PNG or WebP)') : problem === 'size' ? tx('أكبر من 10 ميغابايت', 'Over 10 MB') : tx('ملف فارغ', 'Empty file')); return; }
    // Kept as a small JPEG (longest side 800 px) inside the product, so it is still there after a reload.
    void photoThumb(file, 800).then((src) => (src ? setPhoto({ src, problem: null }) : bad(tx('تعذّر قراءة الصورة؛ جرّب صورة أخرى', 'Could not read the photo; try another'))));
  };
  const helper = () => {
    const text = describeAr({ nameAr: f.nameAr, categoryAr: cat.ar, weightG: parseIntStrict(f.weight), price: parseMoney(f.price), notes: f.notes });
    if (!text) { setTried(true); return; }
    set({ descAr: text, descFromHelper: true });
  };
  const save = () => {
    setTried(true);
    if (blocking.length) { document.getElementById(`m-np-${blocking[0].split('.')[0]}`)?.focus(); return; }
    const all = productsStore.get();
    const id = nextProductId(all);
    const saved = fromEditDraft(draft, id, 1);
    productsStore.set([saved, ...all]);
    const fresh = levelsForNew(draft, new Set(levelsStore.get().map((l) => l.sku)));
    if (fresh.length) levelsStore.set((ls) => [...ls, ...fresh]);
    logAction('products', { ar: 'أنشأ منتجًا من كاميرا التطبيق', en: 'Created a product from the app camera' }, { target: `${saved.name.en} · ${saved.sku}`, after: 'v1' });
    toast({ tone: 'ok', text: f.status === 'draft' ? tx('حُفظ المنتج مسودة', 'Product saved as a draft') : tx('حُفظ المنتج ونُشر', 'Product saved and published') });
    replace(mhref(`products/${id}`));
  };
  const input = 'h-12 w-full rounded-2xl border border-border bg-surface px-3 text-[15px] text-fg placeholder:text-subtle aria-[invalid=true]:border-red-500';
  const label = 'mb-1.5 block text-[13px] font-semibold text-fg';
  const E = ({ k }: { k: string }) => { const m = err(k); return m ? <p className="mt-1 text-sm font-medium text-red-600 dark:text-red-400">{m}</p> : null; };

  return (
    <>
      <TopBar title={tx('منتج جديد', 'New product')} sub={tx('من الكاميرا', 'From the camera')} back={back} />
      <Page>
        <Section title={tx('الصورة', 'Photo')}>
          <input ref={cam} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label={tx('التقط صورة', 'Take a photo')} data-m-np-camera onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={gal} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" className="sr-only" tabIndex={-1} aria-label={tx('اختر صورة', 'Choose a photo')} data-m-np-gallery onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = ''; }} />
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3">
            <ProductImage src={photo?.src || undefined} alt={f.nameAr || tx('صورة المنتج', 'Product photo')} size={88} className="rounded-2xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <button type="button" onClick={() => cam.current?.click()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 text-sm font-bold text-white"><Camera className="size-4" aria-hidden="true" />{photo?.src ? tx('صورة أخرى', 'Retake') : tx('التقط صورة', 'Take a photo')}</button>
              <button type="button" onClick={() => gal.current?.click()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-fg"><ImagePlus className="size-4" aria-hidden="true" />{tx('من المعرض', 'From gallery')}</button>
            </div>
            {photo?.src && <button type="button" onClick={() => setPhoto(null)} aria-label={tx('احذف الصورة', 'Remove photo')} className="grid size-11 shrink-0 place-items-center self-start rounded-full text-muted"><X className="size-5" aria-hidden="true" /></button>}
          </div>
          {photo?.problem && <p className="mt-1 text-sm font-medium text-red-600 dark:text-red-400">{photo.problem}</p>}
          <p className="mt-2 text-xs text-muted">{tx('تُحفظ نسخة مصغّرة من الصورة مع المنتج على هذا الجهاز، وتبقى بعد تحديث الصفحة. رفعها لمتجرك على الخادم يحتاج تخزين الصور (غير مفعّل في المعاينة).', 'A smaller copy of the photo is saved with the product on this device and stays after a reload. Uploading it to your store’s server needs image storage (not on in this preview).')}</p>
        </Section>

        <Section title={tx('البيانات', 'Details')}>
          <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
            <div><label htmlFor="m-np-nameAr" className={label}>{tx('الاسم بالعربية', 'Name in Arabic')}</label><input id="m-np-nameAr" data-m-np="nameAr" dir="rtl" value={f.nameAr} onChange={(e) => set({ nameAr: e.target.value })} aria-invalid={!!err('nameAr') || undefined} className={input} /><E k="nameAr" /></div>
            <div><label htmlFor="m-np-nameEn" className={label}>{tx('الاسم بالإنجليزية', 'Name in English')}</label><input id="m-np-nameEn" data-m-np="nameEn" dir="ltr" value={f.nameEn} onChange={(e) => set({ nameEn: e.target.value })} aria-invalid={!!err('nameEn') || undefined} className={input} /><E k="nameEn" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label htmlFor="m-np-price" className={label}>{tx('السعر (ريال)', 'Price (SAR)')}</label><input id="m-np-price" data-m-np="price" inputMode="decimal" dir="ltr" value={f.price} onChange={(e) => set({ price: e.target.value })} aria-invalid={!!err('price') || undefined} className={input} /><E k="price" /></div>
              <div><label htmlFor="m-np-weight" className={label}>{tx('الوزن (غرام)', 'Weight (g)')}</label><input id="m-np-weight" data-m-np="weight" inputMode="numeric" dir="ltr" value={f.weight} onChange={(e) => set({ weight: e.target.value })} aria-invalid={!!err('weight') || undefined} className={input} /><E k="weight" /></div>
            </div>
            <div>
              <label htmlFor="m-np-barcode" className={label}>{tx('الباركود', 'Barcode')} <span className="font-normal text-muted">{tx('(اختياري)', '(optional)')}</span></label>
              <div className="flex gap-2">
                <input id="m-np-barcode" data-m-np="barcode" dir="ltr" inputMode="numeric" value={f.barcode} onChange={(e) => set({ barcode: e.target.value })} aria-invalid={!!err('barcode') || undefined} className={cn(input, 'flex-1')} />
                <button type="button" onClick={() => setScan(true)} aria-label={tx('امسح الباركود', 'Scan the barcode')} className="grid size-12 shrink-0 place-items-center rounded-2xl border border-border bg-surface text-fg"><ScanLine className="size-5" aria-hidden="true" /></button>
              </div>
              <E k="barcode" />
            </div>
            <div>
              <label htmlFor="m-np-sku" className={label}>SKU</label>
              <input id="m-np-sku" data-m-np="sku" dir="ltr" value={f.sku} onChange={(e) => set({ sku: e.target.value.toUpperCase(), skuTouched: true })} aria-invalid={!!err('sku') || undefined} className={input} />
              {err('sku') ? <E k="sku" /> : !f.skuTouched && <p className="mt-1 text-xs text-muted">{tx('مقترح من الباركود أو الاسم؛ عدّله إن أردت.', 'Suggested from the barcode or name; change it if you like.')}</p>}
            </div>
            <div>
              <label htmlFor="m-np-cat" className={label}>{tx('الفئة', 'Category')}</label>
              <select id="m-np-cat" value={f.cat} onChange={(e) => set({ cat: e.target.value })} className={input}>
                {catOpts.map((c) => <option key={c.key} value={c.key}>{c.depth ? '— ' : ''}{c.name[lang]}</option>)}
              </select>
            </div>
          </div>
        </Section>

        <Section title={tx('المخزون الأولي', 'Initial stock')}>
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap gap-2">{LOC_IDS.map((l) => <Chip key={l} on={f.loc === l} onClick={() => set({ loc: l })}>{LOCATIONS[l][lang]}</Chip>)}</div>
            <div><label htmlFor="m-np-stock" className={label}>{tx(`الكمية في ${LOCATIONS[f.loc].ar}`, `Quantity at ${LOCATIONS[f.loc].en}`)}</label><input id="m-np-stock" data-m-np="stock" inputMode="numeric" dir="ltr" value={f.stock} onChange={(e) => set({ stock: e.target.value })} aria-invalid={!!err('stock') || undefined} className={input} /><E k="stock" /></div>
            <p className="text-xs text-muted">{tx('المواقع الأخرى تبدأ من صفر.', 'Other locations start at zero.')}</p>
          </div>
        </Section>

        <Section title={tx('الوصف', 'Description')}>
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
            <div><label htmlFor="m-np-notes" className={label}>{tx('نقاط قصيرة عن المنتج', 'Short points about the product')} <span className="font-normal text-muted">{tx('(اختياري)', '(optional)')}</span></label>
              <input id="m-np-notes" value={f.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={tx('مثل: قطن خالص، مقاس واحد', 'e.g. pure cotton, one size')} className={input} /></div>
            <button type="button" onClick={helper} data-m-np-helper className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold text-fg"><Wand2 className="size-4" aria-hidden="true" />{tx('اكتب وصفًا مبدئيًا من بياناتك', 'Draft a description from your details')}</button>
            <textarea id="m-np-desc" data-m-np="descAr" dir="rtl" value={f.descAr} onChange={(e) => set({ descAr: e.target.value, descFromHelper: f.descFromHelper && !!e.target.value })} rows={4} placeholder={tx('الوصف بالعربية', 'Arabic description')}
              className="min-h-24 w-full rounded-2xl border border-border bg-surface px-3 py-2.5 text-[15px] leading-relaxed text-fg placeholder:text-subtle" />
            {f.descFromHelper && <p className="text-xs text-amber-700 dark:text-amber-400" data-m-np-draftnote>{tx('مسودة من قالب ثابت يجمع ما كتبته فقط، بلا ادعاءات إضافية. راجعها وعدّلها قبل النشر.', 'A draft from a fixed template that only joins what you typed, with no added claims. Review and edit it before publishing.')}</p>}
            {tried && !f.nameAr.trim() && f.descAr === '' && <p className="text-xs text-muted">{tx('اكتب الاسم العربي أولًا ليُبنى الوصف منه.', 'Type the Arabic name first so the description can use it.')}</p>}
          </div>
        </Section>

        <Section title={tx('الحالة عند الحفظ', 'Status on save')}>
          <div role="group" aria-label={tx('الحالة', 'Status')} className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
            {(['draft', 'active'] as const).map((s) => <button key={s} type="button" aria-pressed={f.status === s} data-m-np-status={s} onClick={() => set({ status: s })} className={cn('min-h-11 rounded-xl text-sm font-semibold', f.status === s ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>{s === 'draft' ? tx('مسودة (غير ظاهرة)', 'Draft (hidden)') : tx('نشط (يظهر في المتجر)', 'Active (in the store)')}</button>)}
          </div>
        </Section>

        <Section>
          {tried && blocking.length > 0 && <p className="mb-2 text-sm font-medium text-red-600 dark:text-red-400" role="alert">{tx(`${blocking.length} حقول تحتاج تصحيحًا`, `${blocking.length} fields need fixing`)}</p>}
          <BigButton className="w-full" onClick={save} data-m-np-save>{f.status === 'draft' ? tx('احفظ مسودة', 'Save as draft') : tx('احفظ وانشر', 'Save and publish')}</BigButton>
          <button type="button" onClick={() => navigate(back.href)} className="mt-2 flex min-h-12 w-full items-center justify-center text-sm font-semibold text-muted">{tx('إلغاء', 'Cancel')}</button>
          {f.barcode && <p className="mt-1 text-center text-xs text-muted">{tx('الباركود', 'Barcode')} <Ref>{f.barcode}</Ref></p>}
        </Section>
      </Page>
      {scan && (
        <Sheet title={tx('امسح باركود المنتج', 'Scan the product barcode')} onClose={() => setScan(false)}>
          <Scanner autoStart onCode={(c) => { set({ barcode: normaliseCode(c) }); setScan(false); }} />
        </Sheet>
      )}
    </>
  );
}
