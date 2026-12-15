// Options and variants inside the product editor (wave 1, Zid audit catalog #19/#20): up to 3 options with any name
// and display type (text / colour swatch / image), values in the merchant's order, variants generated as every
// combination (capped, with a clear message), and full variant rows: SKU, barcode, price, compare-at, cost, margin,
// weight and stock per location. Rules: ./model (draft engine) and merchant/variant-options.ts.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Library, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { LOCATIONS, LOC_IDS } from '../../merchant/domain';
import { colorText, shipsWeighed } from '../../merchant/catalog';
import { traits } from '../../merchant/catalog-extras';
import {
  HEX_RE, MAX_OPTIONS, MAX_VARIANTS, TEMPLATES, axisOption, comboCount, comboName, optionFromSet, suggestTemplate, valuesOf,
  type OptionDisplay, type ProductOption,
} from '../../merchant/variant-options';
import { levelsStore } from '../../merchant/stores';
import { Badge, Button, Card, CardHeader, InfoHint, Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { Field, Input, Modal, Select, inputClass, useToast } from '../../../ds/kit';
import { sectionHref } from '../pages';
import {
  addOption, addOptionValue, checkRemoval, draftOptions, fieldId, fillColumn, freshRow, imageForColor, keyOfRow, mediaSrc, moveOptionValue, removeCombo, removeOption,
  removeOptionValue, restoreCombo, rowMargin, setColorImage, setValueMeta, updateOption, variantStock, variantWarnings, variantsWithOptionValue,
  type EditDraft, type EditVariant, type FillCol, type OptionsResult, type RemovalCheck,
} from './model';
import { optionSetsStore } from './option-library-store';
import { phref } from './common';

type SecProps = { draft: EditDraft; set: (p: Partial<EditDraft>) => void; fe: (k: string) => string | undefined };
type RemoveAsk = { title: string; check: RemovalCheck; apply: () => void };

export function Variants({ draft, set, fe, known, get }: SecProps & { known: Set<string>; get: () => EditDraft }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const levels = levelsStore.use();
  const sets = optionSetsStore.use();
  const [ask, setAsk] = useState<RemoveAsk | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [fill, setFill] = useState<{ col: FillCol; scope: string; value: string; err: string | null }>({ col: 'price', scope: '', value: '', err: null });
  const options = draftOptions(draft);
  const physical = traits(draft.type).warehouse;
  const weighed = shipsWeighed(draft.type);
  const names = (v: EditVariant) => comboName(options, valuesOf(options, v))[lang];
  const count = comboCount(options);
  const tpl = suggestTemplate(draft.type, draft.category.en);

  const tooManyText = (n: number) => tx(`سيصبح عدد المتغيرات ${n} والحد ${MAX_VARIANTS}. احذف قيمة، أو اجعل الخيار الأقل أهمية منتجًا منفصلًا.`, `That makes ${n} variants; the limit is ${MAX_VARIANTS}. Remove a value, or make the least important option a separate product.`);
  /** Apply an options change; a refused change keeps everything as it was and says why. Undo for anything that drops rows. */
  const commit = (r: OptionsResult | { error: string; count?: number }, done?: string) => {
    if ('error' in r && r.error) {
      setMsg(r.error === 'tooMany' ? tooManyText(r.count ?? 0) : r.error === 'tooManyOptions' ? tx(`حتى ${MAX_OPTIONS} خيارات لكل منتج.`, `Up to ${MAX_OPTIONS} options per product.`)
        : r.error === 'repeated' ? tx('هذه القيمة موجودة في الخيار.', 'This value is already in the option.') : r.error === 'tooManyValues' ? tx('حتى 20 قيمة لكل خيار.', 'Up to 20 values per option.') : tx('اكتب قيمة أولًا.', 'Type a value first.'));
      return false;
    }
    setMsg(null);
    const before = get();
    set((r as OptionsResult).patch!);
    if (done) toast({ tone: 'info', text: done, action: { label: tx('تراجع', 'Undo'), run: () => set({ options: before.options, colors: before.colors, sizes: before.sizes, variants: before.variants, skip: before.skip }) } });
    return true;
  };
  /** Stock safety first: held or incoming units block; units on the shelf need a confirmation; otherwise go ahead with undo. */
  const guarded = (title: string, victims: EditVariant[], run: () => void) => {
    const check = checkRemoval(levels, victims);
    if (check.blocked.length || check.withStock.length) setAsk({ title, check, apply: run });
    else run();
  };
  const dropped = (r: OptionsResult) => (r.patch ? get().variants.filter((v) => !r.patch!.variants.some((x) => x.sku === v.sku)) : []);

  const applyTemplate = (t: { options: ProductOption[] }) => {
    let d = get();
    for (const o of t.options) { const r = addOption(d, o); if (!r.patch) return commit(r); d = { ...d, ...r.patch }; }
    commit({ patch: { options: d.options, colors: d.colors, sizes: d.sizes, variants: d.variants, skip: d.skip } });
  };
  const addBlank = () => commit(addOption(get(), { id: 'opt', name: { ar: '', en: '' }, display: 'text', values: [] }));
  const addFromSet = (id: string) => { const s = sets.find((x) => x.id === id); if (s) commit(addOption(get(), optionFromSet(s, draftOptions(get()).map((o) => o.id)))); };
  const dropOption = (oi: number) => {
    const r = removeOption(get(), oi);
    const o = draftOptions(get())[oi];
    const label = o.name[lang] || tx('الخيار', 'the option');
    guarded(tx(`احذف خيار «${label}»`, `Remove option “${label}”`), dropped(r), () => commit(r, tx(`حُذف خيار «${label}»`, `Removed option “${label}”`)));
  };
  const dropValue = (oi: number, vi: number) => {
    const val = options[oi].values[vi]?.v ?? '';
    const r = removeOptionValue(get(), oi, vi);
    guarded(tx(`احذف «${val}»`, `Remove “${val}”`), variantsWithOptionValue(get(), oi, vi), () => commit(r, tx(`حُذف «${val}» ومتغيراته`, `Removed “${val}” and its variants`)));
  };
  const removeRow = (i: number) => {
    const v = get().variants[i];
    guarded(tx(`احذف ${names(v)}`, `Remove ${names(v)}`), [v], () => {
      set(removeCombo(get(), i));
      toast({ tone: 'info', text: tx(`حُذف المتغير ${names(v)}`, `Removed variant ${names(v)}`), action: { label: tx('تراجع', 'Undo'), run: () => set(restoreCombo(get(), v)) } });
    });
  };
  const setV = (i: number, patch: Partial<EditVariant>) => set({ variants: draft.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  const cellErr = (k: string) => { const m = fe(k); return m ? <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{m}</p> : null; };
  const doFill = () => {
    const [kind, a, b] = fill.scope.split(':');
    const before = get().variants;
    const r = fillColumn(get(), fill.col, fill.value, kind === 'o' ? { opt: Number(a), value: b } : {}, known);
    if (r.error) {
      setFill({ ...fill, err: ({ money: tx('مبلغ أكبر من صفر', 'An amount above zero'), base: tx('أدخل SKU أساسيًا صالحًا أولًا', 'Enter a valid base SKU first'), weight: tx('بالغرام، من 1 إلى 30000', 'Grams, 1–30000'), compareAt: tx('يجب أن يكون أعلى من سعر كل متغير في النطاق', 'Must be above every variant price in scope'), stock: tx('عدد صحيح 0 أو أكثر', 'A whole number, 0 or more') } as Record<string, string>)[r.error] });
      return;
    }
    set({ variants: r.variants });
    setFill({ ...fill, err: null });
    const skippedNote = r.skipped ? (fill.col === 'sku' ? tx(` · ${r.skipped} محفوظة لم تتغير`, ` · ${r.skipped} saved ones kept`) : tx(` · ${r.skipped} لها مخزون: عدّله من المخزون`, ` · ${r.skipped} have stock: change it in Inventory`)) : '';
    toast({ tone: r.changed ? 'ok' : 'info', text: tx(`عُبّئ ${r.changed}`, `Filled ${r.changed}`) + skippedNote, action: r.changed ? { label: tx('تراجع', 'Undo'), run: () => set({ variants: before }) } : undefined });
  };
  const colorImg = (c: string) => imageForColor(draft.media, c);
  const colorAxis = options.find((o) => o.axis === 'color');
  const removed = (draft.skip ?? []).filter((k) => !draft.variants.some((v) => keyOfRow(draft, v) === k));
  const anyFresh = draft.variants.some((v) => !known.has(v.sku.trim()));
  const warn = variantWarnings(draft);
  const optional = fill.col === 'compareAt' || fill.col === 'cost' || fill.col === 'weight';

  return (
    <Card aria-labelledby="pe-h-var">
      <CardHeader id="pe-h-var" title={tx('الخيارات والمتغيرات', 'Options and variants')}
        hint={tx('حتى 3 خيارات بأي اسم، وكل تركيبة من قيمها متغير له SKU وسعر ومخزون. حذف متغير له طلبات سابقة لا يغيّر سجل تلك الطلبات.', 'Up to 3 options with any name; every combination of their values is a variant with its own SKU, price and stock. Removing a variant with past orders does not change those orders.')}
        action={<a href={phref('option-library')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300"><Library className="size-4" aria-hidden="true" />{tx('مكتبة الخيارات', 'Options library')}</a>} />
      <div className="space-y-4 px-5 pb-5">
        {options.map((o, oi) => (
          <OptionBlock key={o.id} o={o} oi={oi} draft={draft} fe={fe}
            onName={(name) => commit(updateOption(get(), oi, { name }))}
            onDisplay={(display) => commit(updateOption(get(), oi, { display }))}
            onAdd={(v) => commit(addOptionValue(get(), oi, o.display === 'swatch' && !o.axis ? { v, hex: '#888888' } : { v }))}
            onRemove={(vi) => dropValue(oi, vi)}
            onMove={(vi, dir) => commit(moveOptionValue(get(), oi, vi, dir))}
            onMeta={(vi, meta) => set(setValueMeta(get(), oi, vi, meta))}
            onDrop={() => dropOption(oi)} />
        ))}
        {msg && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-[13px] font-medium text-red-700 dark:text-red-300">{msg}</p>}
        {fe('opts') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tooManyText(count)}</p>}
        {options.length < MAX_OPTIONS && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border p-3">
            <span className="basis-full text-sm text-muted sm:basis-auto">{options.length ? tx('أضف خيارًا آخر:', 'Add another option:') : tx('هل يأتي المنتج بوزن أو حجم أو لون أو خامة مختلفة؟', 'Does it come in different weights, volumes, colours or materials?')}</span>
            {!options.length && tpl && <Button variant="secondary" size="sm" onClick={() => applyTemplate(tpl)}><Sparkles className="size-3.5" aria-hidden="true" />{tx(`قالب مقترح: ${tpl.name.ar}`, `Suggested: ${tpl.name.en}`)}</Button>}
            <Button variant="secondary" size="sm" onClick={addBlank}><Plus className="size-3.5" aria-hidden="true" />{tx('خيار بأي اسم', 'Custom option')}</Button>
            {!colorAxis && <Button variant="ghost" size="sm" onClick={() => commit(addOption(get(), axisOption('color')))}>{tx('اللون', 'Colour')}</Button>}
            {!options.some((x) => x.axis === 'size') && <Button variant="ghost" size="sm" onClick={() => commit(addOption(get(), axisOption('size')))}>{tx('المقاس', 'Size')}</Button>}
            {sets.length > 0 && (
              <span className="block w-48"><Select className="h-9 text-[13px]" aria-label={tx('أضف من المكتبة', 'Add from the library')} value="" onChange={(e) => { if (e.target.value) addFromSet(e.target.value); }}>
                <option value="">{tx('من المكتبة…', 'From the library…')}</option>
                {sets.map((s) => <option key={s.id} value={s.id}>{s.name[lang]} · {s.values.map((x) => (lang === 'en' ? x.en || x.v : x.v)).join('، ')}</option>)}
              </Select></span>
            )}
            {!options.length && (
              <span className="block w-44"><Select className="h-9 text-[13px]" aria-label={tx('قوالب', 'Templates')} value="" onChange={(e) => { const t = TEMPLATES[e.target.value as keyof typeof TEMPLATES]; if (t) applyTemplate(t); }}>
                <option value="">{tx('قوالب أخرى…', 'Other templates…')}</option>
                {Object.values(TEMPLATES).filter((t) => t.id !== tpl?.id).map((t) => <option key={t.id} value={t.id}>{t.name[lang]}</option>)}
              </Select></span>
            )}
          </div>
        )}
        {options.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted" aria-live="polite">
            <span>{tx(`${options.length} من ${MAX_OPTIONS} خيارات`, `${options.length} of ${MAX_OPTIONS} options`)}</span>
            <span>·</span>
            <span className={cn(count > MAX_VARIANTS * 0.8 && 'font-semibold text-amber-700 dark:text-amber-300')}>{tx(`${count} تركيبة من ${MAX_VARIANTS} كحد أقصى`, `${count} combinations of ${MAX_VARIANTS} max`)}</span>
          </p>
        )}
        {colorAxis && colorAxis.values.length > 0 && draft.media.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-surface-2 px-3 py-2.5">
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-fg">{tx('صورة كل لون', 'Image per colour')}<InfoHint>{tx('تظهر في المتجر عند اختيار اللون، وفي الجدول أدناه. بلا اختيار: الصورة الرئيسية.', 'Shown in the store when the colour is picked, and in the table below. None chosen: the main image.')}</InfoHint></span>
            {draft.colors.map((c) => {
              const own = draft.media.find((m) => (m.variant ?? '').toLowerCase() === c.toLowerCase());
              return (
                <label key={c} className="inline-flex items-center gap-2 text-xs text-muted">
                  <ProductImage src={colorImg(c) ? mediaSrc(colorImg(c)!) : undefined} alt="" size={28} />{colorText(c, lang)}
                  <span className="block w-36"><Select className="h-8 text-xs" value={own?.id ?? ''} aria-label={tx(`صورة اللون ${colorText(c, 'ar')}`, `Image for ${c}`)} onChange={(e) => set({ media: e.target.value ? setColorImage(draft.media, c, e.target.value) : draft.media.map((m) => (m.id === own?.id ? { ...m, variant: undefined } : m)) })}>
                    <option value="">{tx('الرئيسية', 'Main image')}</option>
                    {draft.media.map((m, i) => <option key={m.id} value={m.id}>{tx(`صورة ${i + 1}`, `Image ${i + 1}`)}{m.alt ? ` · ${m.alt.slice(0, 24)}` : ''}</option>)}
                  </Select></span>
                </label>
              );
            })}
          </div>
        )}
      </div>
      {draft.variants.length > 0 ? (
        <>
          <div className="flex flex-wrap items-end gap-2 border-t border-border px-5 py-3" role="group" aria-label={tx('عبّئ العمود', 'Fill a column')}>
            <span className="inline-flex h-10 items-center gap-1 text-[13px] font-semibold text-fg">{tx('عبّئ العمود', 'Fill a column')}<InfoHint>{tx('يكتب القيمة نفسها في كل المتغيرات أو في قيمة واحدة من خيار. السعر قبل الخصم والتكلفة والوزن: اتركه فارغًا ليعود كل صف لقيمة المنتج. SKU يُبنى من الأساس للمتغيرات الجديدة فقط، والكمية للـSKU الجديد فقط. تراجع من الإشعار.', 'Writes the same value to every variant, or to one value of an option. Compare-at, cost and weight: leave empty to return rows to the product’s value. SKU is rebuilt from the base for new variants only; quantity for new SKUs only. Undo from the notice.')}</InfoHint></span>
            <span className="block w-40"><Select className="h-10 text-[13px]" aria-label={tx('العمود', 'Column')} value={fill.col} onChange={(e) => setFill({ ...fill, col: e.target.value as FillCol, err: null })}>
              <option value="price">{tx('السعر', 'Price')}</option>
              <option value="compareAt">{tx('السعر قبل الخصم', 'Compare-at price')}</option>
              <option value="cost">{tx('التكلفة', 'Cost')}</option>
              {weighed && <option value="weight">{tx('الوزن (غ)', 'Weight (g)')}</option>}
              <option value="sku">{tx('SKU من الأساس', 'SKU from base')}</option>
              {physical && anyFresh && LOC_IDS.map((l) => <option key={l} value={`stock.${l}`}>{tx(`الكمية · ${LOCATIONS[l].ar}`, `Quantity · ${LOCATIONS[l].en}`)}</option>)}
            </Select></span>
            <span className="block w-48"><Select className="h-10 text-[13px]" aria-label={tx('النطاق', 'Scope')} value={fill.scope} onChange={(e) => setFill({ ...fill, scope: e.target.value })}>
              <option value="">{tx(`كل المتغيرات (${draft.variants.length})`, `All variants (${draft.variants.length})`)}</option>
              {options.map((o, oi) => o.values.map((x) => <option key={`${oi}:${x.v}`} value={`o:${oi}:${x.v}`}>{o.name[lang] || tx('خيار', 'Option')}: {o.axis === 'color' ? colorText(x.v, lang) : lang === 'en' ? x.en || x.v : x.v}</option>))}
            </Select></span>
            {fill.col !== 'sku' && <div><Input className="w-28" dir="ltr" inputMode={fill.col === 'price' || fill.col === 'compareAt' || fill.col === 'cost' ? 'decimal' : 'numeric'} aria-label={tx('قيمة التعبئة', 'Fill value')} aria-invalid={!!fill.err || undefined} placeholder={optional ? tx('فارغ = المنتج', 'empty = product') : fill.col === 'price' ? '0.00' : '0'} value={fill.value} onChange={(e) => setFill({ ...fill, value: e.target.value, err: null })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); doFill(); } }} /></div>}
            <Button variant="secondary" onClick={doFill}>{tx('عبّئ', 'Fill')}</Button>
            {fill.err && <p className="basis-full text-xs font-medium text-red-600 dark:text-red-400" role="alert">{fill.err}</p>}
          </div>
          <div className="scrollbar-thin relative overflow-x-auto border-t border-border">
            <table className="w-full min-w-[1040px] text-sm" aria-label={tx('جدول المتغيرات', 'Variants table')}>
              <thead><tr className="border-b border-border text-xs text-muted">
                <th scope="col" className="sticky start-0 z-10 bg-surface px-4 py-3 text-start font-semibold">{tx('المتغير', 'Variant')}</th>
                <th scope="col" className="px-2 py-3 text-start font-semibold">SKU</th>
                <th scope="col" className="px-2 py-3 text-start font-semibold">{tx('الباركود', 'Barcode')}</th>
                <th scope="col" className="px-2 py-3 text-start font-semibold">{tx('السعر', 'Price')}</th>
                <th scope="col" className="px-2 py-3 text-start font-semibold">{tx('قبل الخصم', 'Compare-at')}</th>
                <th scope="col" className="px-2 py-3 text-start font-semibold">{tx('التكلفة', 'Cost')}</th>
                <th scope="col" className="px-2 py-3 text-start font-semibold"><span className="inline-flex items-center gap-1">{tx('الهامش', 'Margin')}<InfoHint>{tx('(السعر − التكلفة) ÷ السعر، بتكلفة الصف أو تكلفة المنتج. قبل الشحن والرسوم.', '(Price − cost) ÷ price, using the row’s cost or the product’s. Before shipping and fees.')}</InfoHint></span></th>
                {weighed && <th scope="col" className="px-2 py-3 text-start font-semibold">{tx('الوزن (غ)', 'Weight (g)')}</th>}
                {physical && <th scope="col" className="px-2 py-3 text-start font-semibold"><span className="inline-flex items-center gap-1">{tx('المخزون لكل موقع', 'Stock per location')}<InfoHint>{tx('للمتغير الجديد: الكمية الأولية لكل موقع. للموجود: المتاح لكل موقع، ويُعدّل من المخزون بسبب.', 'New variant: initial quantity per location. Existing: available per location, changed in Inventory with a reason.')}</InfoHint></span></th>}
                <th scope="col" className="px-2 py-3"><span className="sr-only">{tx('حذف', 'Remove')}</span></th>
              </tr></thead>
              <tbody className="divide-y divide-border">
                {draft.variants.map((v, i) => {
                  const label = names(v);
                  const isFresh = !known.has(v.sku.trim());
                  const st = variantStock(levels, v.sku);
                  const ci = options.findIndex((o) => o.axis === 'color');
                  const vals = valuesOf(options, v);
                  const imgOpt = options.findIndex((o) => o.display === 'image' && !o.axis);
                  const imgId = imgOpt >= 0 ? options[imgOpt].values.find((x) => x.v === vals[imgOpt])?.media : undefined;
                  const img = (imgId && draft.media.find((m) => m.id === imgId)) || (ci >= 0 && vals[ci] ? colorImg(vals[ci]) : draft.media[0]);
                  const m = rowMargin(draft, v);
                  const cell = (k: 'compareAt' | 'cost' | 'weight' | 'barcode', w: string, ph: string, mode: 'decimal' | 'numeric', aria: string) => (
                    <td className="px-2 py-2"><input id={fieldId(`v.${i}.${k}`)} className={inputClass} style={{ width: w }} dir="ltr" inputMode={mode} value={v[k] ?? ''} placeholder={ph} aria-label={`${aria} · ${label}`} aria-invalid={!!fe(`v.${i}.${k}`) || undefined} onChange={(e) => setV(i, { [k]: e.target.value })} />{cellErr(`v.${i}.${k}`)}</td>
                  );
                  return (
                    <tr key={keyOfRow(draft, v) || v.sku} className="align-top">
                      <th scope="row" className="sticky start-0 z-10 bg-surface px-4 py-2.5 text-start font-semibold text-fg">
                        <span className="flex items-center gap-2.5 whitespace-nowrap"><ProductImage src={img ? mediaSrc(img) : undefined} alt="" size={36} /><bdi>{label}</bdi>{v.isNew && <Badge tone="sky" className="h-5 px-2 text-[10px]">{tx('جديد', 'New')}</Badge>}</span>
                      </th>
                      <td className="px-2 py-2"><input id={fieldId(`v.${i}.sku`)} className={inputClass} style={{ width: '10rem' }} dir="ltr" value={v.sku} aria-label={tx(`SKU لـ ${label}`, `SKU for ${label}`)} aria-invalid={!!fe(`v.${i}.sku`) || undefined} onChange={(e) => setV(i, { sku: e.target.value.toUpperCase() })} />{cellErr(`v.${i}.sku`)}</td>
                      {cell('barcode', '9rem', tx('اختياري', 'Optional'), 'numeric', tx('الباركود', 'Barcode'))}
                      <td className="px-2 py-2">
                        <input id={fieldId(`v.${i}.price`)} className={inputClass} style={{ width: '6.5rem' }} dir="ltr" inputMode="decimal" value={v.price} aria-label={tx(`سعر ${label}`, `Price for ${label}`)} aria-invalid={!!fe(`v.${i}.price`) || undefined} onChange={(e) => setV(i, { price: e.target.value })} />{cellErr(`v.${i}.price`)}
                        {warn[`v.${i}.belowCost`] && !fe(`v.${i}.price`) && <p className="mt-1 max-w-[6.5rem] text-xs font-medium text-amber-700 dark:text-amber-300">{tx('أقل من التكلفة', 'Below cost')}</p>}
                      </td>
                      {cell('compareAt', '6.5rem', draft.compareAt || '—', 'decimal', tx('السعر قبل الخصم', 'Compare-at price'))}
                      {cell('cost', '6.5rem', draft.cost || '—', 'decimal', tx('التكلفة', 'Cost'))}
                      <td className="px-2 py-2 pt-4 whitespace-nowrap tabular-nums">{m ? <span className={cn('font-semibold', m.amount < 0 ? 'text-red-600 dark:text-red-400' : 'text-fg')}><bdi dir="ltr">{m.pct}%</bdi><span className="ms-1.5 text-xs font-normal text-muted"><Money v={m.amount} /></span></span> : <span className="text-xs text-subtle">{tx('بلا تكلفة', 'No cost')}</span>}</td>
                      {weighed && cell('weight', '5.5rem', draft.weight || '—', 'numeric', tx('الوزن', 'Weight'))}
                      {physical && (
                        <td className="px-2 py-2">
                          {isFresh ? (
                            <div className="flex gap-2">
                              {LOC_IDS.map((loc) => (
                                <label key={loc} className="block">
                                  <span className="mb-0.5 block max-w-[4.5rem] truncate text-[10px] text-subtle">{LOCATIONS[loc][lang]}</span>
                                  <input id={fieldId(`v.${i}.stock.${loc}`)} className={inputClass} style={{ width: '4.5rem' }} dir="ltr" inputMode="numeric" value={v.stockBy[loc] ?? '0'} aria-label={tx(`كمية ${label} · ${LOCATIONS[loc].ar}`, `Quantity for ${label} · ${LOCATIONS[loc].en}`)} aria-invalid={!!fe(`v.${i}.stock.${loc}`) || undefined}
                                    onChange={(e) => setV(i, { stockBy: { ...v.stockBy, [loc]: e.target.value } })} />
                                  {cellErr(`v.${i}.stock.${loc}`)}
                                </label>
                              ))}
                            </div>
                          ) : (
                            <a href={sectionHref('inventory', '', { q: v.sku })} className="inline-flex flex-wrap gap-x-3 gap-y-0.5 pt-2 text-xs text-muted hover:text-fg" title={tx('افتح في المخزون', 'Open in Inventory')}>
                              {st.byLoc.map((b) => <span key={b.loc}>{LOCATIONS[b.loc][lang]} <span className={cn('font-semibold tabular-nums', b.available <= 0 ? 'text-red-600 dark:text-red-400' : 'text-fg')}>{b.available}</span></span>)}
                              {st.held > 0 && <span className="text-sky-700 dark:text-sky-300">{tx(`${st.held} محجوز`, `${st.held} held`)}</span>}
                            </a>
                          )}
                        </td>
                      )}
                      <td className="px-2 py-2 text-end"><IconBtn label={tx(`احذف المتغير ${label}`, `Remove variant ${label}`)} onClick={() => removeRow(i)}><Trash2 className="size-4" /></IconBtn></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-3">
            <span className="text-xs text-muted">{tx(`${draft.variants.length} متغيرات`, `${draft.variants.length} variants`)}{physical && anyFresh ? ` · ${tx('أدخل كمية الجديد لكل موقع', 'enter new stock per location')}` : ''}{tx(' · الخانات الفارغة تأخذ قيمة المنتج', ' · empty cells use the product’s value')}</span>
            {removed.length > 0 && (
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">{tx('محذوفة:', 'Removed:')}
                {removed.map((k) => {
                  const fresh = freshRow(draft, k);
                  if (!fresh) return null;
                  const n = comboName(options, valuesOf(options, fresh));
                  return <button key={k} type="button" onClick={() => set(restoreCombo(get(), fresh))} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1 font-medium text-fg hover:bg-border" aria-label={tx(`أعد ${n.ar}`, `Add back ${n.en}`)}><Plus className="size-3" aria-hidden="true" />{n[lang]}</button>;
                })}
              </span>
            )}
          </div>
        </>
      ) : <p className="px-5 pb-5 text-sm text-muted">{options.length ? tx('أضف قيمة واحدة على الأقل لكل خيار لتظهر المتغيرات.', 'Add at least one value to each option to see the variants.') : tx('بلا خيارات: سعر وSKU واحد.', 'No options: one price and one SKU.')}</p>}
      {ask && <RemoveModal ask={ask} onClose={() => setAsk(null)} />}
    </Card>
  );
}

const DISPLAYS: OptionDisplay[] = ['text', 'swatch', 'image'];

function OptionBlock({ o, oi, draft, fe, onName, onDisplay, onAdd, onRemove, onMove, onMeta, onDrop }: {
  o: ProductOption; oi: number; draft: EditDraft; fe: (k: string) => string | undefined;
  onName: (n: ProductOption['name']) => void; onDisplay: (d: OptionDisplay) => void; onAdd: (v: string) => boolean; onRemove: (vi: number) => void;
  onMove: (vi: number, dir: -1 | 1) => void; onMeta: (vi: number, meta: { en?: string; hex?: string; media?: string }) => void; onDrop: () => void;
}) {
  const tx = useTx();
  const { lang } = useLang();
  const [typed, setTyped] = useState('');
  const displayName = (d: OptionDisplay) => ({ text: tx('أزرار نصية', 'Text buttons'), swatch: tx('دوائر لون', 'Colour swatches'), image: tx('صور', 'Images') })[d];
  const add = () => { if (onAdd(typed)) setTyped(''); };
  const title = o.name[lang] || o.name.ar || o.name.en || tx(`الخيار ${oi + 1}`, `Option ${oi + 1}`);
  // Colour and size keep their storefront behaviour (images per colour, size charts), so their name and display are fixed.
  const locked = !!o.axis;
  return (
    <section aria-label={title} className="rounded-xl border border-border">
      <div className="flex flex-wrap items-end gap-3 border-b border-border px-3 py-3">
        {locked ? (
          <p className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-sm font-semibold text-fg">{title}<Badge tone="gray">{displayName(o.display)}</Badge>
            <InfoHint>{o.axis === 'color' ? tx('خيار اللون مرتبط بصورة كل لون ودوائر الألوان في المتجر.', 'The colour option is linked to images per colour and swatches in the store.') : tx('خيار المقاس مرتبط بجداول المقاسات ومساعد المقاس.', 'The size option is linked to size charts and the fit finder.')}</InfoHint></p>
        ) : (
          <>
            <Field id={fieldId(`opt.${oi}.name`)} label={tx('اسم الخيار بالعربية', 'Option name in Arabic')} error={fe(`opt.${oi}.name`)} className="min-w-36 flex-1">
              {(p) => <Input {...p} dir="rtl" lang="ar" placeholder={tx('مثل: الوزن', 'e.g. الوزن')} value={o.name.ar} onChange={(e) => onName({ ...o.name, ar: e.target.value })} />}
            </Field>
            <Field label={tx('بالإنجليزية', 'In English')} optional className="min-w-32 flex-1">
              {(p) => <Input {...p} dir="ltr" lang="en" placeholder="Weight" value={o.name.en} onChange={(e) => onName({ ...o.name, en: e.target.value })} />}
            </Field>
            <Field label={tx('طريقة العرض', 'Display')} className="w-40">
              {(p) => <Select {...p} value={o.display} onChange={(e) => onDisplay(e.target.value as OptionDisplay)}>{DISPLAYS.map((d) => <option key={d} value={d}>{displayName(d)}</option>)}</Select>}
            </Field>
          </>
        )}
        <Button variant="ghost" size="sm" onClick={onDrop}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف الخيار', 'Remove option')}</Button>
      </div>
      <div className="space-y-2 px-3 py-3">
        {o.values.length > 0 && (
          <ol className="flex flex-wrap gap-2" aria-label={tx(`قيم ${title}`, `${title} values`)}>
            {o.values.map((x, vi) => (
              <li key={`${x.v}-${vi}`} className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-xl bg-surface-2 py-1 ps-1 pe-1">
                <IconBtn small label={tx(`قدّم ${x.v}`, `Move ${x.v} earlier`)} disabled={vi === 0} onClick={() => onMove(vi, -1)}><ArrowLeft className="size-3.5 rtl:rotate-180" /></IconBtn>
                {o.display === 'swatch' && !o.axis && <span aria-hidden="true" className="size-5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20" style={{ background: x.hex && HEX_RE.test(x.hex) ? x.hex : 'transparent' }} />}
                <span className="px-1 text-sm font-semibold text-fg"><bdi>{o.axis === 'color' ? colorText(x.v, lang) : x.v}</bdi></span>
                {!o.axis && <input className={cn(inputClass, 'h-8 text-xs')} style={{ width: '6rem' }} dir="ltr" lang="en" placeholder={tx('بالإنجليزية', 'English')} aria-label={tx(`${x.v} بالإنجليزية`, `${x.v} in English`)} value={x.en ?? ''} onChange={(e) => onMeta(vi, { en: e.target.value })} />}
                {o.display === 'swatch' && !o.axis && (
                  <span className="inline-flex items-center gap-1.5">
                    <input type="color" className="h-8 w-9 cursor-pointer rounded border border-border bg-surface" aria-label={tx(`لون ${x.v}`, `Colour of ${x.v}`)} value={x.hex && HEX_RE.test(x.hex) ? x.hex : '#888888'} onChange={(e) => onMeta(vi, { hex: e.target.value })} />
                    <input id={fieldId(`opt.${oi}.hex.${vi}`)} className={cn(inputClass, 'h-8 text-xs')} style={{ width: '5.5rem' }} dir="ltr" aria-label={tx(`رمز لون ${x.v}`, `Hex for ${x.v}`)} aria-invalid={!!fe(`opt.${oi}.hex.${vi}`) || undefined} value={x.hex ?? ''} placeholder="#000000" onChange={(e) => onMeta(vi, { hex: e.target.value.trim() })} />
                  </span>
                )}
                {o.display === 'image' && !o.axis && (
                  draft.media.length ? (
                    <span className="inline-flex items-center gap-1.5">
                      <ProductImage src={(() => { const md = draft.media.find((m) => m.id === x.media); return md ? mediaSrc(md) : undefined; })()} alt="" size={28} />
                      <span className="block w-32"><Select className="h-8 text-xs" aria-label={tx(`صورة ${x.v}`, `Image for ${x.v}`)} value={x.media ?? ''} onChange={(e) => onMeta(vi, { media: e.target.value || undefined })}>
                        <option value="">{tx('بلا صورة', 'No image')}</option>
                        {draft.media.map((m, i) => <option key={m.id} value={m.id}>{tx(`صورة ${i + 1}`, `Image ${i + 1}`)}</option>)}
                      </Select></span>
                    </span>
                  ) : <span className="text-xs text-muted">{tx('ارفع صورًا للمنتج لتختار صورة لكل قيمة', 'Upload product images to pick one per value')}</span>
                )}
                {fe(`opt.${oi}.hex.${vi}`) && <span className="text-xs font-medium text-red-600 dark:text-red-400">{tx('رمز مثل #A0522D', 'A code like #A0522D')}</span>}
                <IconBtn small label={tx(`أخّر ${x.v}`, `Move ${x.v} later`)} disabled={vi === o.values.length - 1} onClick={() => onMove(vi, 1)}><ArrowRight className="size-3.5 rtl:rotate-180" /></IconBtn>
                <IconBtn small label={tx(`احذف ${x.v}`, `Remove ${x.v}`)} onClick={() => onRemove(vi)}><X className="size-3.5" /></IconBtn>
              </li>
            ))}
          </ol>
        )}
        <Field id={fieldId(`opt.${oi}.values`)} label={tx(`أضف قيمة إلى ${title}`, `Add a value to ${title}`)} error={fe(`opt.${oi}.values`)}>
          {(p) => (
            <div className="flex gap-2">
              <input {...p} className={inputClass} value={typed} placeholder={o.axis === 'color' ? tx('مثل: أسود ثم Enter', 'e.g. Black, then Enter') : o.axis === 'size' ? tx('مثل: M ثم Enter', 'e.g. M, then Enter') : tx('مثل: 500غ ثم Enter', 'e.g. 500g, then Enter')}
                onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
              <Button variant="secondary" onClick={add} aria-label={tx(`أضف القيمة إلى ${title}`, `Add the value to ${title}`)}><Plus className="size-4" aria-hidden="true" /></Button>
            </div>
          )}
        </Field>
      </div>
    </section>
  );
}

function IconBtn({ label, children, small, ...p }: { label: string; children: ReactNode; small?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" aria-label={label} title={label} className={cn('grid place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg disabled:opacity-30 [&_svg]:pointer-events-none', small ? 'size-7' : 'size-9 border border-border hover:bg-surface-2')} {...p}>{children}</button>;
}

export function RemoveModal({ ask, onClose }: { ask: RemoveAsk; onClose: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const { blocked, withStock } = ask.check;
  const label = (v: EditVariant) => (v.opts?.filter(Boolean).join(' / ') || [v.color && colorText(v.color, lang), v.size].filter(Boolean).join(' / ')) || v.sku;
  return (
    <Modal title={ask.title} onClose={onClose}
      description={blocked.length ? tx('لا يمكن الحذف الآن: طلبات أو تحويلات تعتمد على هذه القطع.', 'This can’t be removed yet: orders or transfers depend on these units.') : tx('تبقى القطع في المخزون تحت نفس SKU حتى تُخرجها بتعديل بسبب.', 'The units stay in Inventory under the same SKU until you adjust them out with a reason.')}
      footer={<><Button variant="secondary" onClick={onClose}>{blocked.length ? tx('حسنًا', 'OK') : tx('إلغاء', 'Cancel')}</Button>{!blocked.length && <Button variant="danger" onClick={() => { ask.apply(); onClose(); }}>{tx('احذف من المنتج', 'Remove from product')}</Button>}</>}>
      <ul className="divide-y divide-border rounded-xl border border-border text-sm">
        {blocked.map((b) => (
          <li key={b.v.sku} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <span><span className="font-semibold text-fg">{label(b.v)}</span> <span className="text-xs text-muted"><Ref>{b.v.sku}</Ref></span></span>
            <span className="text-xs font-medium text-red-700 dark:text-red-300">{b.why === 'held' ? tx(`${b.units} محجوزة لطلبات`, `${b.units} held for orders`) : tx(`${b.units} في تحويل وارد`, `${b.units} in an incoming transfer`)}</span>
            <a className="basis-full text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300" href={sectionHref('inventory', '', { q: b.v.sku })}>{tx('اعرض حالات المخزون', 'See stock states')}</a>
          </li>
        ))}
        {withStock.map((w) => (
          <li key={w.v.sku} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <span><span className="font-semibold text-fg">{label(w.v)}</span> <span className="text-xs text-muted"><Ref>{w.v.sku}</Ref></span></span>
            <span className="text-xs text-amber-700 dark:text-amber-300">{tx(`${w.onHand} قطعة على الرف`, `${w.onHand} units on the shelf`)}</span>
          </li>
        ))}
      </ul>
      {!blocked.length && <p className="text-xs text-muted">{tx('لن يُعرض المتغير للبيع بعد الحفظ. يمكنك إعادته من «محذوفة» قبل الحفظ أو بالتراجع.', 'The variant stops selling once saved. Add it back from “Removed” before saving, or with Undo.')}</p>}
    </Modal>
  );
}
