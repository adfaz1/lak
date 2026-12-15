// Edit an order after it was created (`#/dashboard/orders/<ref>/edit`): quantities, items (stock re-checked and held
// for the extra units only), shipping, discount and address, with a before/after of every total incl. VAT. A higher
// total on a paid order opens a simulated payment link for the difference; a lower one opens the refund flow
// pre-filled. The draft is kept in this session, so leaving and coming back restores it.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, Ban, Hourglass, Link2, Lock, PackagePlus, Pencil, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { createStore } from '../../../core/store';
import { navigate } from '../../../core/router';
import { levelsStore, logAction, ordersStore, productsStore, settingsStore, testStore } from '../../merchant/stores';
import { CITIES, formatMoney, type Order } from '../../merchant/domain';
import { Alert, Field, Input, Modal, PageHeader, SaveBar, Select, Simulated, Textarea, useToast } from '../../../ds/kit';
import { Badge, Button, Card, CardHeader, EmptyState, LinkButton, Money, ProductImage, Ref, cn, useTx } from '../../../ds/ui';
import { skuPhoto } from '../model/media';
import { useUnsaved } from '../unsaved';
import { orderPerms, skuOptions } from './model';
import { applyEdit, draftFrom, editBlock, editQuote, orderFingerprint, type EditBlock, type EditDraft, type EditError, type ShipMode, type Totals } from './edit-model';
import { Qty, ohref, saveOrder, useActor } from './ui';

/** Unsaved edits per order ref, kept for this session. */
export const editDraftsStore = createStore.key('dashboard.orders.editDrafts')<Record<string, EditDraft>>(() => ({}));

/** Why an order cannot be edited, and what to do instead. */
export function useEditBlockText() {
  const tx = useTx();
  return (b: EditBlock): [string, string] => (({
    cancelled: [tx('الطلب ملغى', 'The order is cancelled'), tx('لا يُعدّل طلب ملغى. كرّره لإنشاء طلب جديد بنفس المنتجات.', 'A cancelled order cannot change. Repeat it to create a new one with the same items.')],
    shipped: [tx('شُحن الطلب', 'The order has shipped'), tx('بعد الشحن يكون التغيير بمرتجع أو استبدال، لا بتعديل.', 'After shipping, changes go through a return or exchange, not an edit.')],
    labelled: [tx('صدر ملصق الشحن', 'A shipping label was issued'), tx('ألغِ الملصق أولًا ليعود الطلب للتجهيز، ثم عدّله.', 'Void the label first so the order is back to fulfil, then edit it.')],
    digital: [tx('سُلّم رقميًا أو مجدول', 'Delivered digitally or scheduled'), tx('الأكواد والروابط أُرسلت، والحجوزات مؤكدة؛ لا تُعدّل.', 'Codes and links were sent and bookings are confirmed; they do not change.')],
    returns: [tx('على الطلب مرتجع', 'The order has a return'), tx('أكمل المرتجع أو الاستبدال من صفحته بدل التعديل.', 'Finish the return or exchange from its page instead.')],
    refunds: [tx('على الطلب استرداد سابق', 'The order already has a refund'), tx('الاسترداد مربوط بالمنتجات؛ أي تغيير آخر يكون بمرتجع.', 'That refund is tied to the items; further changes go through a return.')],
    verifying: [tx('الدفع بانتظار تحقق المزوّد', 'Payment pending provider check'), tx('انتظر تأكيد المزوّد ثم عدّل، حتى لا يتغير المبلغ أثناء التحقق.', 'Wait for the provider to confirm, so the amount does not change mid-check.')],
    cancelRequest: [tx('العميل طلب الإلغاء', 'The customer asked to cancel'), tx('وافق على الإلغاء أو ارفضه أولًا.', 'Approve or decline the cancel request first.')],
    pos: [tx('بيع من نقطة البيع', 'A point-of-sale sale'), tx('يُعدّل من الكاشير بمرتجع أو استبدال.', 'Change it at the counter with a return or exchange.')],
    wholesale: [tx('طلب جملة', 'A wholesale order'), tx('يُعدّل من عرض السعر في قسم الجملة.', 'Change it from the quote in Wholesale.')],
  }) as Record<EditBlock, [string, string]>)[b];
}

export default function EditOrder({ refId }: { refId: string }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const who = useActor();
  const perms = orderPerms(testStore.use().role);
  const o = ordersStore.use().find((x) => x.ref === refId);
  const drafts = editDraftsStore.use();
  const levels = levelsStore.use();
  const products = productsStore.use();
  const zones = settingsStore.use().zones;
  const options = useMemo(() => skuOptions(products, levels, undefined, true), [products, levels]);
  const blockText = useEditBlockText();
  const [review, setReview] = useState(false);
  const [tried, setTried] = useState(false);
  const [pick, setPick] = useState('');
  const fresh = useMemo(() => (o ? draftFrom(o) : undefined), [o]);
  const d = drafts[refId] ?? fresh;
  const stripBase = (x?: EditDraft) => (x ? JSON.stringify({ ...x, base: '' }) : '');
  const dirty = !!drafts[refId] && stripBase(drafts[refId]) !== stripBase(fresh);
  useUnsaved(dirty, { ar: `تعديل الطلب #${refId}`, en: `Edit of order #${refId}` });
  const back = { href: ohref(refId), label: `#${refId}` };

  if (!o || !d || !fresh) return (
    <div className="space-y-6"><PageHeader back={{ href: ohref(), label: tx('الطلبات', 'Orders') }} title={tx('طلب غير موجود', 'Order not found')} />
      <Card><EmptyState as="h2" title={<>{tx('لا يوجد طلب برقم ', 'No order ')}<Ref>#{refId}</Ref></>} /></Card></div>
  );
  if (!perms.fulfil) return (
    <div className="space-y-6"><PageHeader back={back} title={tx(`تعديل الطلب #${refId}`, `Edit order #${refId}`)} />
      <Card><EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('تعديل الطلبات يحتاج دور المالك أو التجهيز', 'Editing orders needs the owner or fulfilment role')} /></Card></div>
  );
  const block = editBlock(o);
  if (block) {
    const [title, hint] = blockText(block);
    return (
      <div className="space-y-6"><PageHeader back={back} title={tx(`تعديل الطلب #${refId}`, `Edit order #${refId}`)} />
        <Card><EmptyState as="h2" icon={<Ban className="size-6" aria-hidden="true" />} title={tx(`لا يمكن تعديله: ${title}`, `Cannot be edited: ${title}`)}
          action={<LinkButton href={ohref(refId)}>{tx('ارجع للطلب', 'Back to the order')}</LinkButton>}>{hint}</EmptyState></Card>
        {dirty && <Alert tone="warn" title={tx('لديك تعديل غير محفوظ لهذا الطلب', 'You have an unsaved edit for this order')} action={<Button size="sm" variant="secondary" onClick={() => editDraftsStore.set((x) => { const n = { ...x }; delete n[refId]; return n; })}>{tx('تجاهله', 'Discard it')}</Button>}>{tx('تغيّرت حالة الطلب فلم يعد التعديل ممكنًا.', 'The order changed, so the edit can no longer be applied.')}</Alert>}
      </div>
    );
  }

  const q = editQuote(o, d, options, zones);
  const stale = d.base !== orderFingerprint(o);
  const set = (p: Partial<EditDraft>) => editDraftsStore.set((x) => ({ ...x, [refId]: { ...(x[refId] ?? fresh), ...p } }));
  const discard = () => { editDraftsStore.set((x) => { const n = { ...x }; delete n[refId]; return n; }); setTried(false); };
  const err = (k: EditError) => tried && q.errors.includes(k);
  const setQty = (k: number, n: number) => set({ lines: d.lines.map((l, j) => (j === k ? { ...l, qty: String(n) } : l)) });
  const addLine = () => {
    if (!pick) return;
    const i = d.lines.findIndex((l) => l.sku === pick);
    if (i >= 0) setQty(i, (Number(d.lines[i].qty) || 0) + 1);
    else set({ lines: [...d.lines, { sku: pick, qty: '1' }] });
    setPick('');
  };
  const restore = (idx: number) => set({ lines: [...d.lines, { idx, sku: o.items[idx].sku, qty: String(o.items[idx].qty) }].sort((a, b) => (a.idx ?? 999) - (b.idx ?? 999)) });
  const toReview = () => { setTried(true); if (!q.errors.length && q.changed && !stale) setReview(true); };

  const save = () => {
    const r = applyEdit(o, d, options, zones, levelsStore.get(), who, Date.now());
    if (r.errors.length) { setReview(false); setTried(true); toast({ tone: 'bad', text: r.errors[0] === 'changed' ? tx('تغيّر الطلب أثناء التعديل؛ راجع ثم أعد المحاولة', 'The order changed while you edited; review and try again') : tx('لم يُحفظ: صحّح الحقول المعلّمة', 'Not saved: fix the marked fields') }); return; }
    levelsStore.set(r.levels);
    saveOrder(r.order);
    logAction('orders', { ar: `عدّل الطلب #${o.ref}: الإجمالي ${formatMoney(q.before.total)} ← ${formatMoney(q.after.total)} ر.س`, en: `Edited order #${o.ref}: total SAR ${formatMoney(q.before.total)} → ${formatMoney(q.after.total)}` },
      { target: o.ref, before: formatMoney(q.before.total), after: formatMoney(q.after.total) });
    discard();
    setReview(false);
    toast({ tone: 'ok', text: q.money === 'collect' ? tx(`حُفظ التعديل؛ أُنشئ رابط دفع للفرق ${formatMoney(q.balance)} ر.س`, `Edit saved; a payment link for SAR ${formatMoney(q.balance)} was created`)
      : q.money === 'refund' ? tx('حُفظ التعديل؛ راجع رد الفرق للعميل', 'Edit saved; review the refund of the difference') : tx('حُفظ التعديل', 'Edit saved') });
    navigate(ohref(o.ref, q.money === 'refund' ? { act: 'editRefund' } : undefined));
  };

  const shipLabel: Record<ShipMode, string> = { keep: tx('كما هو', 'As it is'), zone: tx('حسب منطقة المدينة', 'By the city’s zone'), free: tx('مجاني', 'Free'), custom: tx('مبلغ آخر', 'Other amount') };
  const moneyBox = <MoneyOutcome q={q} o={o} />;

  return (
    <div className="space-y-6 pb-24">
      <PageHeader back={back} title={tx(`تعديل الطلب #${o.ref}`, `Edit order #${o.ref}`)}
        description={tx('غيّر ما يلزم ثم راجع الفرق قبل الحفظ. لا يتغير شيء قبل «احفظ التعديل».', 'Change what you need, then review the difference. Nothing changes before “Save edit”.')}
        meta={dirty ? <span className="text-xs text-muted">{tx('التعديل محفوظ كمسودة في هذه الجلسة', 'The edit is kept as a draft in this session')}</span> : undefined} />

      {stale && <Alert tone="warn" title={tx('تغيّر الطلب منذ بدأت التعديل', 'The order changed since you started editing')} action={<Button size="sm" variant="secondary" onClick={discard}>{tx('ابدأ من حالته الآن', 'Start from its current state')}</Button>}>
        {tx('قد يكون تغيّر الدفع أو المنتجات. لا يُحفظ تعديل مبني على نسخة قديمة.', 'Payment or items may have changed. An edit based on an old version is never saved.')}</Alert>}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <Card aria-labelledby="h-ei">
            <CardHeader id="h-ei" title={tx('المنتجات', 'Items')} hint={tx('المنتجات الموجودة تبقى بالسعر الذي دفعه العميل؛ الجديدة بسعر اليوم. يُفحص المخزون للزيادة فقط.', 'Existing items keep the price the customer paid; new ones take today’s price. Stock is checked for the increase only.')} />
            <ul className="divide-y divide-border !border-t !border-border">
              {q.lines.map((l, k) => {
                const isNew = l.idx === undefined;
                const max = l.locked ? l.to : l.from + (l.avail ?? 999);
                return (
                  <li key={`${l.sku}-${l.idx ?? 'n'}`} className="space-y-2 px-5 py-4">
                    <div className="flex items-start gap-3">
                      <ProductImage src={skuPhoto(l.sku)} alt={l.name[lang]} size={48} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-fg">{l.name[lang]}{l.variant && <span className="font-normal text-muted"> · {l.variant[lang]}</span>}</p>
                        <p className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs text-muted"><Ref>{l.sku}</Ref>
                          {isNew && <Badge tone="brand">{tx('جديد · سعر اليوم', 'New · today’s price')}</Badge>}
                          {l.locked && <Badge tone="gray" icon={<Lock className="size-3" aria-hidden="true" />}>{tx('لا يُعدّل', 'Not editable')}</Badge>}
                          {!isNew && !l.locked && l.to !== l.from && <Badge tone="amber">{tx(`كان ${l.from}`, `was ${l.from}`)}</Badge>}
                          {l.avail !== null && !l.locked && <span>{tx(`متاح للزيادة ${l.avail}`, `${l.avail} more available`)}</span>}
                        </p>
                        {tried && l.error && <p role="alert" className="pt-1 text-xs font-medium text-red-600 dark:text-red-400">{l.error === 'stock' ? tx(`المتاح للزيادة ${l.avail ?? 0} فقط`, `Only ${l.avail ?? 0} more available`) : l.error === 'unavailable' ? tx('لم يعد معروضًا للبيع؛ لا يمكن زيادته', 'No longer for sale; it cannot be increased') : tx('كمية من 1؛ لحذف السطر استخدم زر الحذف', 'A quantity from 1; to drop the line use Remove')}</p>}
                      </div>
                      {!l.locked && <Button variant="ghost" size="sm" aria-label={tx(`احذف ${l.name.ar}`, `Remove ${l.name.en}`)} onClick={() => set({ lines: d.lines.filter((_, j) => j !== k) })}><Trash2 className="size-4" aria-hidden="true" /><span className="hidden sm:inline">{tx('احذف', 'Remove')}</span></Button>}
                    </div>
                    <div className="flex items-center justify-between gap-3 ps-[60px]">
                      {l.locked ? <span className="text-sm tabular-nums text-muted">× {l.to}</span>
                        : <Qty value={Number.isFinite(Number(d.lines[k].qty)) ? Number(d.lines[k].qty) : 0} max={max} invalid={tried && !!l.error} label={tx(`كمية ${l.name.ar}`, `quantity of ${l.name.en}`)} onChange={(n) => setQty(k, n)} />}
                      <span className="text-end"><Money v={l.amount} className="text-sm font-semibold text-fg" /><span className="block text-xs text-muted tabular-nums"><span dir="ltr" className="inline-flex items-baseline gap-1">{l.to} × <Money v={l.unit} /></span></span></span>
                    </div>
                  </li>
                );
              })}
              {q.removed.map((r) => (
                <li key={`rm-${r.idx}`} className="flex flex-wrap items-center gap-3 bg-red-500/5 px-5 py-3">
                  <Trash2 className="size-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  <span className="min-w-0 flex-1 text-sm text-fg"><span className="line-through decoration-red-500/60">{r.name[lang]}</span><span className="block text-xs text-muted">{tx(`سيُحذف ${r.from} ويُفك حجزه`, `${r.from} removed and released`)}</span></span>
                  <Button variant="ghost" size="sm" onClick={() => restore(r.idx!)}><Undo2 className="size-4" aria-hidden="true" />{tx('تراجع', 'Undo')}</Button>
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-border px-5 py-4">
              <div className="flex flex-wrap gap-2">
                <Select className="min-w-0 flex-1" value={pick} onChange={(e) => setPick(e.target.value)} aria-label={tx('أضف منتجًا', 'Add a product')}>
                  <option value="">{tx('أضف منتجًا أو متغيرًا…', 'Add a product or variant…')}</option>
                  {options.map((x) => <option key={x.sku} value={x.sku} disabled={x.total === 0}>{x.name[lang]}{x.variant ? ` · ${x.variant[lang]}` : ''} — {x.sku} ({x.total === 0 ? tx('نفد', 'sold out') : tx(`متاح ${x.total}`, `${x.total} available`)})</option>)}
                </Select>
                <Button variant="secondary" disabled={!pick} onClick={addLine}><PackagePlus className="size-4" aria-hidden="true" />{tx('أضف', 'Add')}</Button>
              </div>
              {err('lines') && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{tx('يبقى منتج واحد على الأقل. لإلغاء الطلب كله استخدم «ألغِ الطلب».', 'Keep at least one item. To drop the whole order use “Cancel order”.')}</p>}
            </div>
          </Card>

          <Card aria-labelledby="h-es">
            <CardHeader id="h-es" title={tx('الشحن والعنوان', 'Shipping & address')} />
            <div className="space-y-4 px-5 pb-5">
              {!q.ships ? <p className="text-sm text-muted">{tx('لا يحتاج الطلب شحنًا بعد التعديل؛ رسوم الشحن صفر.', 'After the edit nothing ships; shipping is zero.')}</p> : <>
                <fieldset>
                  <legend className="mb-2 text-[13px] font-semibold text-fg">{tx('رسوم الشحن', 'Shipping fee')}</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(['keep', 'zone', 'free', 'custom'] as ShipMode[]).map((m) => (
                      <label key={m} className={cn('flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-medium', d.ship === m ? 'border-brand-500 bg-brand-500/5 text-fg' : 'border-border text-muted hover:text-fg')}>
                        <input type="radio" name="ship" className="size-4 accent-brand-600" checked={d.ship === m} onChange={() => set({ ship: m })} />{shipLabel[m]}
                      </label>
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-muted">{d.ship === 'keep' ? <>{tx('الرسوم الحالية ', 'Current fee ')}<Money v={o.fee} /></> : d.ship === 'zone' ? (q.zone ? <>{q.zone.name[lang]} · <Money v={q.after.shipping} /></> : tx('لا منطقة شحن تغطي المدينة', 'No shipping zone covers the city')) : d.ship === 'free' ? tx('بلا رسوم شحن على العميل', 'No shipping charged to the customer') : null}</p>
                  {d.ship === 'custom' && <Field label={tx('المبلغ (ر.س، شامل الضريبة)', 'Amount (SAR, incl. VAT)')} error={err('shipFee') ? tx('مبلغ صحيح مثل 25 أو 25.50', 'A valid amount like 25 or 25.50') : null} className="mt-2 max-w-56">{(p) => <Input {...p} dir="ltr" inputMode="decimal" value={d.shipFee} onChange={(e) => set({ shipFee: e.target.value })} />}</Field>}
                  {err('zone') && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{tx('اختر مدينة تغطيها منطقة شحن، أو مبلغًا آخر', 'Choose a city a shipping zone covers, or another amount')}</p>}
                </fieldset>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={tx('المدينة', 'City')} error={err('city') ? tx('اختر المدينة', 'Choose the city') : null}>
                    {(p) => <Select {...p} value={d.city} onChange={(e) => set({ city: e.target.value })}>{!CITIES.some((c) => c.en === d.city) && <option value={d.city}>{(o.address?.city ?? o.city)[lang] || tx('اختر…', 'Choose…')}</option>}{CITIES.map((c) => <option key={c.en} value={c.en}>{c[lang]}</option>)}</Select>}
                  </Field>
                  <Field label={tx('العنوان', 'Address')} error={err('address') ? tx('اكتب الحي والشارع والمبنى', 'Enter district, street and building') : null}>{(p) => <Input {...p} value={d.address} onChange={(e) => set({ address: e.target.value })} placeholder={tx('الحي، الشارع، المبنى', 'District, street, building')} />}</Field>
                  <Field label={tx('ملاحظة العنوان', 'Address note')} optional className="sm:col-span-2">{(p) => <Input {...p} value={d.addressNote} onChange={(e) => set({ addressNote: e.target.value })} />}</Field>
                </div>
              </>}
            </div>
          </Card>

          <Card aria-labelledby="h-ed">
            <CardHeader id="h-ed" title={tx('الخصم وسبب التعديل', 'Discount & reason')} />
            <div className="grid gap-3 px-5 pb-5 sm:grid-cols-2">
              <Field label={tx('خصم (ر.س)', 'Discount (SAR)')} optional hint={o.coupon ? tx(`الحالي من الكوبون ${o.coupon}؛ تغييره يفصله عن الكوبون`, `Now from coupon ${o.coupon}; changing it detaches the coupon`) : tx('شامل الضريبة', 'VAT included')} error={err('discount') ? tx('مبلغ صحيح لا يتجاوز مجموع المنتجات', 'A valid amount up to the items subtotal') : null}>
                {(p) => <Input {...p} dir="ltr" inputMode="decimal" value={d.discount} onChange={(e) => set({ discount: e.target.value })} placeholder="0" />}
              </Field>
              <Field label={tx('سبب التعديل', 'Reason for the edit')} optional hint={tx('يظهر في سجل الطلب، لا يراه العميل', 'Shown in the order log, never to the customer')}>{(p) => <Textarea {...p} className="min-h-10" value={d.reason} onChange={(e) => set({ reason: e.target.value.slice(0, 200) })} placeholder={tx('مثال: العميل طلب مقاسًا أكبر', 'e.g. The customer asked for a larger size')} />}</Field>
            </div>
          </Card>
        </div>

        <aside className="min-w-0 space-y-6">
          <Card aria-labelledby="h-ediff" className="xl:sticky xl:top-20">
            <CardHeader id="h-ediff" title={tx('قبل وبعد', 'Before and after')} hint={tx('كل المبالغ شاملة ضريبة القيمة المضافة 15%.', 'All amounts include 15% VAT.')} />
            <div className="px-5 pb-5"><DiffTable before={q.before} after={q.after} /></div>
            <div className="border-t border-border px-5 py-4">{moneyBox}</div>
            <div className="border-t border-border px-5 py-4">
              <Button className="w-full" onClick={toReview} disabled={!q.changed || stale}><Pencil className="size-4" aria-hidden="true" />{tx('راجع التعديل', 'Review edit')}</Button>
              {!q.changed && <p className="mt-2 text-xs text-muted">{tx('لا تغيير بعد', 'No change yet')}</p>}
              {tried && q.errors.length > 0 && <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{q.errors.includes('locked') ? tx('سطر لا يُعدّل حُذف؛ تراجع عن حذفه', 'A non-editable line was removed; undo it') : tx('صحّح الحقول المعلّمة', 'Fix the marked fields')}</p>}
            </div>
          </Card>
        </aside>
      </div>

      <SaveBar dirty={dirty} onSave={toReview} onDiscard={discard} saveLabel={tx('راجع واحفظ', 'Review & save')}
        error={tried && q.errors.length ? tx('صحّح الحقول المعلّمة قبل الحفظ', 'Fix the marked fields before saving') : undefined} />

      {review && (
        <Modal size="lg" title={tx(`راجع تعديل #${o.ref}`, `Review the edit of #${o.ref}`)} onClose={() => setReview(false)}
          footer={<><Button variant="secondary" onClick={() => setReview(false)}>{tx('رجوع', 'Back')}</Button><Button onClick={save}>{tx('احفظ التعديل', 'Save edit')}</Button></>}>
          <div>
            <p className="mb-2 text-[13px] font-semibold text-fg">{tx('ما يتغير', 'What changes')}</p>
            <ul className="space-y-1.5 rounded-xl border border-border px-4 py-3 text-sm">
              {q.changedLines.map((c) => (
                <li key={c.sku} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-fg">{c.name[lang]}</span>
                  <span className="shrink-0 tabular-nums text-muted">{c.from === 0 ? <Badge tone="brand">{tx(`أُضيف × ${c.to}`, `added × ${c.to}`)}</Badge> : c.to === 0 ? <Badge tone="red">{tx(`حُذف × ${c.from}`, `removed × ${c.from}`)}</Badge> : <span dir="ltr">{c.from} → {c.to}</span>}</span></li>
              ))}
              {q.fields.includes('shipping') && <li className="flex justify-between gap-2"><span className="text-fg">{tx('الشحن', 'Shipping')}</span><span dir="ltr" className="inline-flex gap-1 text-muted"><Money v={q.before.shipping} /> → <Money v={q.after.shipping} /></span></li>}
              {q.fields.includes('discount') && <li className="flex justify-between gap-2"><span className="text-fg">{tx('الخصم', 'Discount')}</span><span dir="ltr" className="inline-flex gap-1 text-muted"><Money v={q.before.discount} /> → <Money v={q.after.discount} /></span></li>}
              {q.fields.includes('address') && <li className="flex justify-between gap-2"><span className="text-fg">{tx('العنوان', 'Address')}</span><span className="text-muted">{d.address} · {CITIES.find((c) => c.en === d.city)?.[lang]}</span></li>}
            </ul>
          </div>
          <DiffTable before={q.before} after={q.after} />
          {moneyBox}
          <p className="text-xs text-muted">{tx('يُحجز في المخزون ما زاد فقط ويُفك حجز ما حُذف. يُسجّل التعديل في سجل الطلب وسجل نشاط الحساب باسمك. لا تصل العميل رسالة تلقائية.', 'Only the extra units are held and removed ones released. The edit is logged on the order and in the account activity under your name. No message reaches the customer automatically.')}</p>
        </Modal>
      )}
    </div>
  );
}

function DiffTable({ before, after }: { before: Totals; after: Totals }) {
  const tx = useTx();
  const rows: [string, keyof Totals, boolean?][] = [[tx('المنتجات', 'Items'), 'subtotal'], [tx('الخصم', 'Discount'), 'discount'], [tx('الشحن', 'Shipping'), 'shipping'], [tx('منها ضريبة 15%', 'Incl. 15% VAT'), 'vat'], [tx('الإجمالي', 'Total'), 'total', true]];
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-xs text-muted"><th className="py-1.5 text-start font-medium" scope="col"><span className="sr-only">{tx('البند', 'Line')}</span></th><th className="py-1.5 text-end font-medium" scope="col">{tx('قبل', 'Before')}</th><th className="py-1.5 text-end font-medium" scope="col">{tx('بعد', 'After')}</th></tr></thead>
      <tbody>{rows.map(([label, k, strong]) => {
        const ch = before[k] !== after[k];
        return (
          <tr key={k} className={cn(strong && 'border-t border-border font-semibold', k === 'vat' && 'text-xs text-muted')}>
            <th scope="row" className={cn('py-1.5 text-start font-normal', strong ? 'text-fg font-semibold' : 'text-muted')}>{label}</th>
            <td className="py-1.5 text-end tabular-nums text-muted">{k === 'discount' && before[k] ? '−' : ''}<Money v={before[k]} /></td>
            <td className={cn('py-1.5 text-end tabular-nums', ch ? 'font-semibold text-fg' : 'text-muted')}>{k === 'discount' && after[k] ? '−' : ''}<Money v={after[k]} /></td>
          </tr>
        );
      })}</tbody>
    </table>
  );
}

function MoneyOutcome({ q, o }: { q: ReturnType<typeof editQuote>; o: Order }) {
  const tx = useTx();
  const Box = ({ tone, icon, title, children }: { tone: 'amber' | 'sky' | 'green' | 'gray'; icon: ReactNode; title: ReactNode; children: ReactNode }) => (
    <div className={cn('flex items-start gap-3 rounded-xl px-4 py-3', { amber: 'bg-amber-500/10', sky: 'bg-sky-500/10', green: 'bg-emerald-500/10', gray: 'bg-surface-2' }[tone])} role="status">
      <span className="mt-0.5 shrink-0 text-fg/70" aria-hidden="true">{icon}</span>
      <div className="min-w-0 text-sm"><p className="font-semibold text-fg">{title}</p><div className="mt-0.5 text-xs text-muted">{children}</div></div>
    </div>
  );
  if (q.money === 'collect') return <Box tone="amber" icon={<Link2 className="size-4" />} title={<span className="flex flex-wrap items-center gap-x-1.5">{tx('العميل يدفع الفرق', 'The customer pays the difference')} <Money v={q.balance} /></span>}>
    <span className="flex flex-wrap items-center gap-2">{tx('يُنشأ رابط دفع للفرق ويصبح الطلب «بانتظار دفع الفرق». لا يُجهّز قبل الدفع.', 'A payment link for the difference is created and the order reads “awaiting the difference”. Do not fulfil before it is paid.')}<Simulated /></span></Box>;
  if (q.money === 'refund') return <Box tone="sky" icon={<RotateCcw className="size-4" />} title={<span className="flex flex-wrap items-center gap-x-1.5">{tx('يُرد للعميل', 'Back to the customer')} <Money v={-q.balance} /></span>}>
    {tx('بعد الحفظ يُفتح الاسترداد معبّأً بالفرق، وتختار الوجهة (وسيلة الدفع أو المحفظة) قبل التأكيد.', 'After saving, the refund opens pre-filled with the difference; choose where it goes (payment method or wallet) before confirming.')}</Box>;
  if (q.money === 'even') return <Box tone="green" icon={<ArrowLeft className="size-4 rtl:rotate-180" />} title={tx('لا فرق في المبلغ', 'No difference in money')}>{tx('المدفوع يغطي الإجمالي الجديد تمامًا.', 'What was paid covers the new total exactly.')}</Box>;
  return <Box tone="gray" icon={<Hourglass className="size-4" />} title={tx('لم يُحصَّل مبلغ بعد', 'Nothing collected yet')}>
    {o.payment?.method === 'cod' || o.manual?.pay === 'cod' ? tx('يُحصّل الإجمالي الجديد عند الاستلام.', 'The new total is collected on delivery.') : tx('المبلغ المطلوب من العميل يصبح الإجمالي الجديد.', 'The amount asked from the customer becomes the new total.')}</Box>;
}
