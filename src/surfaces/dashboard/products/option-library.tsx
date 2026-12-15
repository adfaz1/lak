// Options library (`#/dashboard/products/option-library`): reusable option sets (الوزن، الطحن، الحجم، الخامة…) with a
// display type and values in order. Adding a set to a product copies it, so editing or deleting a set never changes a
// saved product. Rules: merchant/variant-options.ts (validateOptionSet, optionFromSet, setUsage).
import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Library, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { HEX_RE, MAX_VALUES, setUsage, validateOptionSet, type OptionDisplay, type OptionSet, type OptionValue } from '../../merchant/variant-options';
import { can } from '../../merchant/perms';
import { logAction, productsStore } from '../../merchant/stores';
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, cn, useTx } from '../../../ds/ui';
import { Field, Input, Modal, PageHeader, Select, inputClass, useToast } from '../../../ds/kit';
import { useDashState, setDashState } from '../review';
import { useUnsaved } from '../unsaved';
import { CatalogNav, ReviewTools, phref, productCount, roleBadge, useRole } from './common';
import { optionSetsStore } from './option-library-store';
import { moveItem } from './model';

const blank = (): OptionSet => ({ id: '', name: { ar: '', en: '' }, display: 'text', values: [], version: 0 });
/** An unsaved set form survives leaving the page in this session. */
let kept: OptionSet | null = null;

export default function OptionLibrary() {
  const tx = useTx();
  const { lang } = useLang();
  const state = useDashState();
  const role = useRole();
  const canEdit = can(role, 'product.edit');
  const sets = optionSetsStore.use();
  const products = productsStore.use();
  const toast = useToast();
  const [form, setForm] = useState<OptionSet | null>(kept);
  const [del, setDel] = useState<OptionSet | null>(null);
  const displayName = useDisplayName();
  const header = (
    <PageHeader back={{ href: phref(), label: tx('المنتجات', 'Products') }} title={tx('مكتبة الخيارات', 'Options library')}
      description={tx('خيارات جاهزة تضيفها لأي منتج بضغطة من محرر المنتج: الوزن، الطحن، الحجم، الخامة…', 'Ready-made options you add to any product in one click from the product editor: weight, grind, volume, material…')}
      meta={!canEdit ? roleBadge(tx) : undefined}
      actions={canEdit && <Button onClick={() => setForm(blank())}><Plus className="size-4" aria-hidden="true" />{tx('خيار جديد', 'New option')}</Button>} />
  );
  if (state === 'loading') return <div className="space-y-6" aria-busy="true">{header}<CatalogNav /><Skeleton className="h-72 rounded-2xl" /></div>;
  if (state === 'error') return <div className="space-y-6">{header}<CatalogNav /><Card><ErrorState as="h2" title={tx('تعذّر تحميل المكتبة', 'The library could not load')} onRetry={() => setDashState('live')}>{tx('لم يتغير شيء. المرجع SIM-OPL-503.', 'Nothing changed. Ref SIM-OPL-503.')}</ErrorState></Card></div>;
  const list = state === 'empty' ? [] : sets;
  const remove = (s: OptionSet) => {
    const at = optionSetsStore.get().findIndex((x) => x.id === s.id);
    optionSetsStore.set((l) => l.filter((x) => x.id !== s.id));
    logAction('products', { ar: `حذف الخيار ${s.name.ar} من المكتبة`, en: `Deleted library option ${s.name.en}` }, { target: s.id });
    setDel(null);
    toast({ tone: 'info', text: tx(`حُذف «${s.name.ar}» من المكتبة`, `Removed “${s.name.en}” from the library`), action: { label: tx('تراجع', 'Undo'), run: () => optionSetsStore.set((l) => (l.some((x) => x.id === s.id) ? l : [...l.slice(0, at), s, ...l.slice(at)])) } });
  };
  return (
    <div className="space-y-6">
      {header}
      <CatalogNav />
      <Card>
        {list.length === 0 ? (
          <EmptyState as="h2" icon={<Library className="size-6" aria-hidden="true" />} title={tx('المكتبة فارغة', 'The library is empty')}
            action={canEdit ? <Button onClick={() => setForm(blank())}>{tx('خيار جديد', 'New option')}</Button> : undefined}>{tx('أضف خيارًا تكرره كثيرًا، مثل الوزن بقيم 250غ و500غ و1كغ.', 'Add an option you repeat often, such as weight with 250 g, 500 g and 1 kg.')}</EmptyState>
        ) : (
          <ul className="divide-y divide-border" aria-label={tx('خيارات المكتبة', 'Library options')}>
            {list.map((s) => {
              const n = setUsage(s, products);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-fg">{s.name[lang]}<span className="text-[13px] font-normal text-muted">· {s.name[lang === 'ar' ? 'en' : 'ar']}</span><Badge tone="gray">{displayName(s.display)}</Badge></p>
                    <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label={tx('القيم', 'Values')}>
                      {s.values.map((x) => <li key={x.v} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[13px] font-medium text-fg">{s.display === 'swatch' && <span aria-hidden="true" className="size-3.5 rounded-full ring-1 ring-black/10" style={{ background: x.hex }} />}<bdi>{lang === 'en' ? x.en || x.v : x.v}</bdi></li>)}
                    </ul>
                  </div>
                  <span className="text-xs text-muted">{n ? tx(`في ${productCount(tx, n)}`, `On ${productCount(tx, n)}`) : tx('لم يُستخدم بعد', 'Not used yet')}</span>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <IconBtn label={tx(`عدّل ${s.name.ar}`, `Edit ${s.name.en}`)} onClick={() => setForm(s)}><Pencil className="size-4" /></IconBtn>
                      <IconBtn label={tx(`احذف ${s.name.ar}`, `Delete ${s.name.en}`)} onClick={() => setDel(s)}><Trash2 className="size-4" /></IconBtn>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <p className="text-sm text-muted">{tx('إضافة خيار من المكتبة تنسخه للمنتج؛ تعديله هنا لاحقًا لا يغيّر المنتجات المحفوظة.', 'Adding a library option copies it to the product; editing it here later does not change saved products.')}</p>
      <ReviewTools />
      {form && <SetForm initial={form} onClose={() => { kept = null; setForm(null); }} onKeep={(d) => { kept = d; }} />}
      {del && (
        <Modal title={tx(`احذف «${del.name.ar}» من المكتبة؟`, `Delete “${del.name.en}” from the library?`)} onClose={() => setDel(null)}
          description={tx('المنتجات التي تستخدمه تحتفظ بخياراتها ومتغيراتها كما هي.', 'Products that use it keep their options and variants as they are.')}
          footer={<><Button variant="secondary" onClick={() => setDel(null)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={() => remove(del)}>{tx('احذف', 'Delete')}</Button></>} />
      )}
    </div>
  );
}

function useDisplayName() {
  const tx = useTx();
  return (d: OptionDisplay) => ({ text: tx('أزرار نصية', 'Text buttons'), swatch: tx('دوائر لون', 'Colour swatches'), image: tx('صور', 'Images') })[d];
}

function IconBtn({ label, children, onClick, disabled }: { label: string; children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className="grid size-9 place-items-center rounded-lg border border-border text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-30 [&_svg]:pointer-events-none">{children}</button>;
}

function SetForm({ initial, onClose, onKeep }: { initial: OptionSet; onClose: () => void; onKeep: (d: OptionSet) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const sets = optionSetsStore.use();
  const displayName = useDisplayName();
  const [d, setD] = useState(initial);
  const [typed, setTyped] = useState('');
  const [tried, setTried] = useState(false);
  const [valueErr, setValueErr] = useState<string | null>(null);
  const orig = d.id ? sets.find((x) => x.id === d.id) : undefined;
  useUnsaved(JSON.stringify(d) !== JSON.stringify(orig ?? blank()), { ar: 'خيار المكتبة', en: 'Library option' });
  const set = (p: Partial<OptionSet>) => { const n = { ...d, ...p }; setD(n); onKeep(n); };
  const errs = validateOptionSet(d, sets);
  const msg = (k: string) => (tried && errs[k] ? ({
    name: tx('الاسم بالعربية والإنجليزية مطلوب', 'Name in Arabic and English is required'), nameTaken: tx('اسم مستخدم في المكتبة', 'Name already in the library'),
    values: tx('أضف قيمة واحدة على الأقل', 'Add at least one value'), valueRepeated: tx('قيمة مكررة', 'Repeated value'), hex: tx('رمز مثل #A0522D', 'A code like #A0522D'), tooManyValues: tx(`حتى ${MAX_VALUES} قيمة`, `Up to ${MAX_VALUES} values`),
  } as Record<string, string>)[errs[k]] : undefined);
  const add = () => {
    const v = typed.trim();
    if (!v) return;
    if (d.values.some((x) => x.v.trim().toLowerCase() === v.toLowerCase())) { setValueErr(tx('هذه القيمة موجودة.', 'This value is already there.')); return; }
    if (d.values.length >= MAX_VALUES) { setValueErr(tx(`حتى ${MAX_VALUES} قيمة.`, `Up to ${MAX_VALUES} values.`)); return; }
    set({ values: [...d.values, d.display === 'swatch' ? { v, hex: '#888888' } : { v }] });
    setTyped(''); setValueErr(null);
  };
  const setVal = (j: number, p: Partial<OptionValue>) => set({ values: d.values.map((x, i) => (i === j ? { ...x, ...p } : x)) });
  const save = () => {
    setTried(true);
    if (Object.keys(errs).length) return;
    const id = d.id || `os-${(d.name.en.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || Date.now().toString(36))}`;
    const uniq = sets.some((x) => x.id === id && x.id !== d.id) ? `${id}-${Date.now().toString(36)}` : id;
    const out: OptionSet = { ...d, id: uniq, name: { ar: d.name.ar.trim(), en: d.name.en.trim() }, values: d.values.map((x) => ({ ...x, v: x.v.trim(), ...(x.en ? { en: x.en.trim() } : {}) })), version: (orig?.version ?? 0) + 1 };
    optionSetsStore.set((l) => (orig ? l.map((x) => (x.id === orig.id ? out : x)) : [...l, out]));
    logAction('products', orig ? { ar: `عدّل خيار المكتبة ${out.name.ar}`, en: `Edited library option ${out.name.en}` } : { ar: `أضاف خيار المكتبة ${out.name.ar}`, en: `Added library option ${out.name.en}` }, { target: out.id, ...(orig ? { before: `v${orig.version}`, after: `v${out.version}` } : {}) });
    toast({ tone: 'ok', text: orig ? tx('حُفظ الخيار', 'Option saved') : tx(`أُضيف «${out.name.ar}» إلى المكتبة`, `“${out.name.en}” added to the library`) });
    onClose();
  };
  return (
    <Modal size="lg" title={orig ? tx('تعديل خيار المكتبة', 'Edit library option') : tx('خيار جديد في المكتبة', 'New library option')} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={save}>{tx('احفظ', 'Save')}</Button></>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field id="os-name-ar" label={tx('الاسم بالعربية', 'Name in Arabic')} error={msg('name')}>{(p) => <Input {...p} dir="rtl" lang="ar" placeholder="الوزن" value={d.name.ar} onChange={(e) => set({ name: { ...d.name, ar: e.target.value } })} />}</Field>
        <Field id="os-name-en" label={tx('الاسم بالإنجليزية', 'Name in English')}>{(p) => <Input {...p} dir="ltr" lang="en" placeholder="Weight" value={d.name.en} onChange={(e) => set({ name: { ...d.name, en: e.target.value } })} />}</Field>
        <Field id="os-display" label={tx('طريقة العرض', 'Display')}>{(p) => <Select {...p} value={d.display} onChange={(e) => set({ display: e.target.value as OptionDisplay, values: e.target.value === 'swatch' ? d.values.map((x) => ({ ...x, hex: x.hex ?? '#888888' })) : d.values })}>{(['text', 'swatch', 'image'] as const).map((x) => <option key={x} value={x}>{displayName(x)}</option>)}</Select>}</Field>
      </div>
      {d.display === 'image' && <p className="text-xs text-muted">{tx('تختار صورة كل قيمة من صور المنتج نفسه في محرره.', 'The image for each value is picked from the product’s own images in its editor.')}</p>}
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-fg">{tx('القيم بالترتيب الذي يراه العميل', 'Values, in the order shoppers see them')}</p>
        {d.values.length > 0 && (
          <ol className="space-y-1.5">
            {d.values.map((x, j) => (
              <li key={`${x.v}-${j}`} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface-2 px-2 py-1.5">
                <span className="flex gap-1">
                  <IconBtn label={tx(`قدّم ${x.v}`, `Move ${x.v} earlier`)} disabled={j === 0} onClick={() => set({ values: moveItem(d.values, j, -1) })}><ArrowUp className="size-3.5" /></IconBtn>
                  <IconBtn label={tx(`أخّر ${x.v}`, `Move ${x.v} later`)} disabled={j === d.values.length - 1} onClick={() => set({ values: moveItem(d.values, j, 1) })}><ArrowDown className="size-3.5" /></IconBtn>
                </span>
                <span className="min-w-16 text-sm font-semibold text-fg"><bdi>{x.v}</bdi></span>
                <input className={cn(inputClass, 'h-8 text-xs')} style={{ width: '7rem' }} dir="ltr" lang="en" placeholder={tx('بالإنجليزية', 'English')} aria-label={tx(`${x.v} بالإنجليزية`, `${x.v} in English`)} value={x.en ?? ''} onChange={(e) => setVal(j, { en: e.target.value })} />
                {d.display === 'swatch' && (
                  <span className="inline-flex items-center gap-1.5">
                    <input type="color" className="h-8 w-9 cursor-pointer rounded border border-border bg-surface" aria-label={tx(`لون ${x.v}`, `Colour of ${x.v}`)} value={x.hex && HEX_RE.test(x.hex) ? x.hex : '#888888'} onChange={(e) => setVal(j, { hex: e.target.value })} />
                    <input className={cn(inputClass, 'h-8 text-xs')} style={{ width: '6rem' }} dir="ltr" aria-label={tx(`رمز لون ${x.v}`, `Hex for ${x.v}`)} value={x.hex ?? ''} onChange={(e) => setVal(j, { hex: e.target.value.trim() })} />
                    {msg(`hex.${j}`) && <span className="text-xs font-medium text-red-600 dark:text-red-400">{msg(`hex.${j}`)}</span>}
                  </span>
                )}
                <span className="ms-auto"><button type="button" aria-label={tx(`احذف ${x.v}`, `Remove ${x.v}`)} title={tx(`احذف ${x.v}`, `Remove ${x.v}`)} onClick={() => set({ values: d.values.filter((_, i) => i !== j) })} className="grid size-7 place-items-center rounded-lg text-muted hover:bg-surface hover:text-fg"><X className="size-3.5" aria-hidden="true" /></button></span>
              </li>
            ))}
          </ol>
        )}
        <Field id="os-value" label={tx('أضف قيمة', 'Add a value')} error={valueErr ?? msg('values')}>
          {(p) => (
            <div className="flex gap-2">
              <input {...p} className={inputClass} value={typed} placeholder={tx('مثل: 500غ ثم Enter', 'e.g. 500g, then Enter')} onChange={(e) => { setTyped(e.target.value); setValueErr(null); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
              <Button variant="secondary" onClick={add} aria-label={tx('أضف القيمة', 'Add the value')}><Plus className="size-4" aria-hidden="true" /></Button>
            </div>
          )}
        </Field>
      </div>
      <p className="text-xs text-muted">{lang === 'ar' ? 'يظهر في محرر المنتج تحت «من المكتبة…».' : 'Appears in the product editor under “From the library…”.'}</p>
    </Modal>
  );
}
