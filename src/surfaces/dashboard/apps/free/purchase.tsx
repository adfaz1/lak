// Supplier purchase orders (`#/dashboard/apps/free/purchase?tab=suggest|orders|suppliers&po=`): reorder suggestions
// from the real sales rate and stock, a draft per supplier, sending it (simulated message), and receiving it in full or
// in part into a chosen location — written to stock with a «received» stock-log line that names the order.
import { useMemo, useState } from 'react';
import { ClipboardList, PackageCheck, Pencil, Plus, Send, Trash2, Truck, Users, XCircle } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, navigate, useRoute } from '../../../../core/router';
import { currentActor, levelsStore, locationsStore, logAction, ordersStore, productsStore, settingsStore, stockLogStore } from '../../../merchant/stores';
import { nextAdjId } from '../../inventory/model';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Money, Ref, cn, useTx, type Tone } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Input, Modal, Select, Simulated, Tabs, Textarea, useToast } from '../../../../ds/kit';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates, NumInput } from './store-kit';
import { Stat, Stats } from './integrations-ui';
import {
  PURCHASE_DEFAULTS, cancel, draftFrom, expectedOn, nextPoId, nextSupplierId, poErrors, poTotal, poUnits, receive, salesRate, send, skuRows, suggestions, supplierErrors,
  type PoStatus, type PurchaseOrder, type PurchaseSettings, type Supplier,
} from './purchase-model';

const STATUS: Record<PoStatus, { ar: string; en: string; tone: Tone }> = {
  draft: { ar: 'مسودة', en: 'Draft', tone: 'gray' }, sent: { ar: 'أُرسل', en: 'Sent', tone: 'sky' }, partial: { ar: 'استلام جزئي', en: 'Partly received', tone: 'amber' },
  received: { ar: 'مستلم بالكامل', en: 'Received', tone: 'green' }, cancelled: { ar: 'ملغى', en: 'Cancelled', tone: 'red' },
};
type Tab = 'suggest' | 'orders' | 'suppliers';
const href = (q: Record<string, string | undefined>) => link('/dashboard/apps/free/purchase', q);

export default function Purchase({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const route = useRoute();
  const s = settingsOf<PurchaseSettings>(freeAppsStore.use(), id, PURCHASE_DEFAULTS);
  const tab = (['suggest', 'orders', 'suppliers'].includes(route.query.get('tab') ?? '') ? route.query.get('tab') : 'suggest') as Tab;
  const poId = route.query.get('po');
  const orders = ordersStore.use();
  const products = productsStore.use();
  const levels = levelsStore.use();
  const rows = useMemo(() => skuRows(products), [products]);
  const rate = useMemo(() => salesRate(orders, Date.now(), s.windowDays), [orders, s.windowDays]);
  const sugg = useMemo(() => suggestions(rows, levels, rate, s.pos, s), [rows, levels, rate, s]);
  const open = s.pos.filter((p) => p.status === 'sent' || p.status === 'partial');
  const po = poId ? s.pos.find((p) => p.id === poId) : undefined;

  return (
    <div className="space-y-4">
      <Card aria-labelledby="po-res">
        <CardHeader id="po-res" title={tx('النتائج', 'Results')} hint={<InfoHint>{tx(`معدل البيع من طلبات آخر ${s.windowDays} يومًا، والمخزون المتاح من كل المواقع.`, `Sales rate from the last ${s.windowDays} days of orders; available stock across all locations.`)}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('أصناف تحتاج طلبًا', 'SKUs to reorder')} value={sugg.length} tone={sugg.length ? 'bad' : 'ok'} />
            <Stat label={tx('تنفد خلال ٧ أيام', 'Run out within 7 days')} value={sugg.filter((x) => x.daysLeft !== null && x.daysLeft <= 7).length} />
            <Stat label={tx('طلبات مفتوحة', 'Open orders')} value={open.length} />
            <Stat label={tx('قيمة الوارد', 'Value on order')} value={<Money v={open.reduce((n, p) => n + p.lines.reduce((m, x) => m + (x.qty - x.received) * x.cost, 0), 0)} />} hint={tx('بسعر التكلفة', 'At cost')} />
          </Stats>
        </div>
      </Card>
      <Tabs label={tx('أقسام طلبات الشراء', 'Purchase order sections')} items={[
        { href: href({ tab: undefined }), label: tx('اقتراحات إعادة الطلب', 'Reorder suggestions'), current: tab === 'suggest', count: sugg.length },
        { href: href({ tab: 'orders' }), label: tx('طلبات الشراء', 'Purchase orders'), current: tab === 'orders', count: s.pos.length },
        { href: href({ tab: 'suppliers' }), label: tx('الموردون', 'Suppliers'), current: tab === 'suppliers', count: s.suppliers.length },
      ]} />
      {po ? <PoDetail id={id} s={s} po={po} /> : tab === 'suggest' ? <Suggest id={id} s={s} sugg={sugg} /> : tab === 'orders' ? <Orders s={s} /> : <Suppliers id={id} s={s} />}
    </div>
  );
}

function Suggest({ id, s, sugg }: { id: FreeAppId; s: PurchaseSettings; sugg: ReturnType<typeof suggestions> }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const locs = locationsStore.use().filter((l) => l.active);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [loc, setLoc] = useState(locs.find((l) => l.isDefault)?.id ?? locs[0]?.id ?? '');
  const assign = (productId: string, sup: string) => {
    saveAppSettings(id, { assign: { ...s.assign, [productId]: sup } });
    toast({ tone: 'ok', text: tx('رُبط المنتج بالمورد', 'Product linked to the supplier') });
  };
  const chosen = sugg.filter((x) => picked.has(x.sku));
  const groups = [...new Set(chosen.map((x) => x.supplier ?? ''))];
  const create = (sup: string) => {
    const at = new Date().toISOString();
    const by = currentActor().name;
    const po = draftFrom(nextPoId(s.pos), sup, loc, chosen.filter((x) => (x.supplier ?? '') === sup), at, by);
    saveAppSettings(id, { pos: [po, ...s.pos] });
    logAction('apps', { ar: `أنشأ مسودة طلب شراء ${po.id}`, en: `Created purchase order draft ${po.id}` }, { target: po.id });
    navigate(href({ tab: 'orders', po: po.id }));
  };
  if (!s.suppliers.length) return <Card><EmptyState icon={<Users className="size-6" aria-hidden="true" />} title={tx('أضف موردًا أولًا', 'Add a supplier first')} action={<a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={href({ tab: 'suppliers' })}>{tx('الموردون', 'Suppliers')}</a>}>{tx('الاقتراحات تحسب مدة التوريد من بيانات المورد.', 'Suggestions use each supplier’s lead time.')}</EmptyState></Card>;
  return (
    <Card aria-labelledby="sg-h">
      <CardHeader id="sg-h" title={tx('ما يجب طلبه الآن', 'What to order now')} hint={tx(`الكمية المقترحة تغطي مدة التوريد + ${s.coverDays} يومًا بعد الوصول، مطروحًا منها المتاح والوارد.`, `Suggested quantity covers lead time + ${s.coverDays} days after arrival, minus available and on-order stock.`)} />
      <div className="space-y-3 px-5 pb-5">
        {!sugg.length ? <EmptyState icon={<PackageCheck className="size-6" aria-hidden="true" />} title={tx('مخزونك يكفي. لا شيء يحتاج طلبًا', 'Stock is enough. Nothing to reorder')} /> : (
          <>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {sugg.map((x) => (
                <li key={x.sku} className={cn('grid gap-2 px-3 py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center', picked.has(x.sku) && 'bg-brand-500/[.04]')}>
                  <Checkbox label={tx(`اختر ${x.sku}`, `Pick ${x.sku}`)} checked={picked.has(x.sku)} onChange={(v) => setPicked((p) => { const n = new Set(p); if (v) n.add(x.sku); else n.delete(x.sku); return n; })} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-fg">{x.name[lang]}{x.variant && <span className="text-muted"> · {x.variant}</span>} <Ref>{x.sku}</Ref></p>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted tabular-nums">
                      <span>{tx(`يُباع ${x.perDay.toFixed(1)}/يوم`, `Sells ${x.perDay.toFixed(1)}/day`)}</span>
                      <span>{tx(`متاح ${x.avail}`, `${x.avail} available`)}</span>
                      {x.incoming > 0 && <span>{tx(`وارد ${x.incoming}`, `${x.incoming} on order`)}</span>}
                      <span className={cn(x.daysLeft !== null && x.daysLeft <= 7 && 'font-semibold text-red-700 dark:text-red-400')}>{tx(`يكفي ${x.daysLeft} يومًا`, `Lasts ${x.daysLeft} days`)}</span>
                      <span>{tx(`التوريد ${x.lead} أيام`, `Lead ${x.lead} days`)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select aria-label={tx('المورد', 'Supplier')} className="h-9 w-36 text-xs" value={x.supplier ?? ''} onChange={(e) => assign(x.productId, e.target.value)}>
                      <option value="">{tx('اختر المورد', 'Pick supplier')}</option>
                      {s.suppliers.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                    </Select>
                    <Badge tone="brand">{tx(`اطلب ${x.suggest}`, `Order ${x.suggest}`)}</Badge>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-end gap-3">
              <Field label={tx('الاستلام في', 'Receive into')} className="w-44">{(p) => <Select {...p} value={loc} onChange={(e) => setLoc(e.target.value)}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name[lang]}</option>)}</Select>}</Field>
              {!chosen.length ? <p className="pb-2 text-sm text-muted">{tx('اختر أصنافًا لإنشاء طلب شراء.', 'Pick SKUs to create a purchase order.')}</p> : groups.map((g) => g ? (
                <Button key={g} onClick={() => create(g)} disabled={!loc}><Plus className="size-4" aria-hidden="true" />{tx(`مسودة لـ ${s.suppliers.find((x) => x.id === g)?.name} (${chosen.filter((x) => x.supplier === g).length})`, `Draft for ${s.suppliers.find((x) => x.id === g)?.name} (${chosen.filter((x) => x.supplier === g).length})`)}</Button>
              ) : <p key="none" className="pb-2 text-sm text-amber-800 dark:text-amber-300">{tx(`${chosen.filter((x) => !x.supplier).length} صنفًا بلا مورد؛ اختر مورده أولًا.`, `${chosen.filter((x) => !x.supplier).length} SKUs have no supplier; pick one first.`)}</p>)}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function Orders({ s }: { s: PurchaseSettings }) {
  const tx = useTx();
  const { lang } = useLang();
  const locs = locationsStore.use();
  if (!s.pos.length) return <Card><EmptyState icon={<ClipboardList className="size-6" aria-hidden="true" />} title={tx('لا طلبات شراء بعد', 'No purchase orders yet')} action={<a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={href({ tab: undefined })}>{tx('من الاقتراحات', 'From suggestions')}</a>} /></Card>;
  return (
    <Card>
      <ul className="divide-y divide-border">
        {s.pos.map((p) => (
          <li key={p.id}>
            <a href={href({ tab: 'orders', po: p.id })} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 hover:bg-surface-2/50">
              <Ref>{p.id}</Ref><Badge tone={STATUS[p.status].tone}>{STATUS[p.status][lang]}</Badge>
              <span className="min-w-0 truncate text-sm font-medium text-fg">{s.suppliers.find((x) => x.id === p.supplier)?.name ?? '—'}</span>
              <span className="text-xs text-muted">{tx(`${p.lines.length} أصناف · ${poUnits(p)} قطعة`, `${p.lines.length} SKUs · ${poUnits(p)} units`)} · {locs.find((l) => l.id === p.loc)?.name[lang]}</span>
              <span className="ms-auto"><Money v={poTotal(p)} /></span>
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function PoDetail({ id, s, po }: { id: FreeAppId; s: PurchaseSettings; po: PurchaseOrder }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const locs = locationsStore.use().filter((l) => l.active);
  const store = settingsStore.use().store;
  const sup = s.suppliers.find((x) => x.id === po.supplier);
  const [dialog, setDialog] = useState<'send' | 'receive' | 'cancel' | null>(null);
  const [channel, setChannel] = useState<'email' | 'whatsapp'>(sup?.email ? 'email' : 'whatsapp');
  const [recv, setRecv] = useState<number[]>(() => po.lines.map((x) => x.qty - x.received));
  const [reason, setReason] = useState('');
  const errs = poErrors(po, s.suppliers, locs.map((l) => l.id));
  const draft = po.status === 'draft';
  const put = (next: PurchaseOrder) => saveAppSettings(id, { pos: s.pos.map((p) => (p.id === po.id ? next : p)) });
  const by = currentActor().name;
  const message = [
    tx(`السلام عليكم ${sup?.contact || sup?.name || ''}،`, `Hello ${sup?.contact || sup?.name || ''},`),
    tx(`نرجو توريد طلب الشراء ${po.id} من ${store.name} إلى ${locs.find((l) => l.id === po.loc)?.name.ar ?? ''}:`, `Please supply purchase order ${po.id} from ${store.name} to ${locs.find((l) => l.id === po.loc)?.name.en ?? ''}:`),
    ...po.lines.map((x) => `• ${x.sku} — ${x.name[lang]}${x.variant ? ` (${x.variant})` : ''} × ${x.qty}`),
    po.note && tx(`ملاحظة: ${po.note}`, `Note: ${po.note}`),
    tx('شكرًا لكم.', 'Thank you.'),
  ].filter(Boolean).join('\n');

  const doSend = () => {
    const n = send(po, new Date().toISOString(), by, channel);
    if (!n) return;
    put(n); setDialog(null);
    logAction('apps', { ar: `أرسل طلب الشراء ${po.id} للمورد (محاكاة)`, en: `Sent purchase order ${po.id} to the supplier (simulated)` }, { target: po.id });
    toast({ tone: 'ok', text: tx('سُجّل الإرسال. لم تُرسل رسالة فعلية في هذه المعاينة.', 'Recorded as sent. No real message leaves this preview.') });
  };
  const doReceive = () => {
    const levels = levelsStore.get();
    const first = Number(nextAdjId(stockLogStore.get()).slice(4));
    const r = receive(po, recv, levels, new Date().toISOString(), by, first);
    if (r.error) { toast({ tone: 'bad', text: r.error === 'notFound' ? tx('الصنف غير موجود في هذا الموقع', 'A SKU isn’t stocked at this location') : tx('راجع الكميات', 'Check the quantities') }); return; }
    levelsStore.set(r.levels);
    stockLogStore.set((lg) => [...[...r.logs].reverse(), ...lg]);
    put(r.po); setDialog(null);
    const units = recv.reduce((a, b) => a + b, 0);
    logAction('inventory', { ar: `استلم ${units} قطعة من طلب الشراء ${po.id}`, en: `Received ${units} units from purchase order ${po.id}` }, { target: po.id });
    toast({ tone: 'ok', text: tx(`أُضيفت ${units} قطعة للمخزون`, `${units} units added to stock`) });
  };
  const doCancel = () => {
    const n = cancel(po, new Date().toISOString(), by, reason.trim());
    if (!n) return;
    put(n); setDialog(null);
    logAction('apps', { ar: `ألغى طلب الشراء ${po.id}`, en: `Cancelled purchase order ${po.id}` }, { target: po.id });
  };
  const setLine = (i: number, patch: Partial<PurchaseOrder['lines'][number]>) => put({ ...po, lines: po.lines.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const recvBad = recv.some((q, i) => !Number.isInteger(q) || q < 0 || q > po.lines[i].qty - po.lines[i].received) || !recv.some((q) => q > 0);

  return (
    <div className="space-y-4">
      <Card aria-labelledby="pd-h">
        <CardHeader id="pd-h" title={<span className="flex flex-wrap items-center gap-2"><Ref>{po.id}</Ref><Badge tone={STATUS[po.status].tone}>{STATUS[po.status][lang]}</Badge></span>}
          hint={sup ? `${sup.name} · ${tx('يصل نحو', 'Expected around')} ${expectedOn(po, sup.leadDays) ?? tx(`${sup.leadDays} أيام بعد الإرسال`, `${sup.leadDays} days after sending`)}` : undefined}
          action={<a href={href({ tab: 'orders' })} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('كل الطلبات', 'All orders')}</a>} />
        <div className="space-y-4 px-5 pb-5">
          {draft && <p className="text-xs text-muted">{tx('المسودة تُحفظ مع كل تعديل.', 'The draft saves with every edit.')}</p>}
          <div className="flex flex-wrap gap-3">
            <Field label={tx('المورد', 'Supplier')} className="w-48">{(p) => <Select {...p} disabled={!draft} value={po.supplier} onChange={(e) => put({ ...po, supplier: e.target.value })}>{s.suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
            <Field label={tx('الاستلام في', 'Receive into')} className="w-44">{(p) => <Select {...p} disabled={!draft} value={po.loc} onChange={(e) => put({ ...po, loc: e.target.value })}>{locs.map((l) => <option key={l.id} value={l.id}>{l.name[lang]}</option>)}</Select>}</Field>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="bg-surface-2 text-xs text-muted"><tr><th className="px-3 py-2 text-start font-medium">{tx('الصنف', 'SKU')}</th><th className="px-3 py-2 text-start font-medium">{tx('الكمية', 'Qty')}</th><th className="px-3 py-2 text-start font-medium">{tx('التكلفة/قطعة', 'Unit cost')}</th><th className="px-3 py-2 text-end font-medium">{tx('المستلم', 'Received')}</th><th className="px-3 py-2 text-end font-medium">{tx('الإجمالي', 'Total')}</th>{draft && <th className="w-10" />}</tr></thead>
              <tbody className="divide-y divide-border">{po.lines.map((x, i) => (
                <tr key={x.sku}>
                  <td className="px-3 py-2"><p className="font-medium text-fg">{x.name[lang]}{x.variant && <span className="text-muted"> · {x.variant}</span>}</p><Ref>{x.sku}</Ref></td>
                  <td className="w-24 px-3 py-2">{draft ? <NumInput aria-invalid={!(x.qty >= 1) || undefined} value={x.qty} onChange={(n) => setLine(i, { qty: n })} /> : <Ref>{x.qty}</Ref>}</td>
                  <td className="w-28 px-3 py-2">{draft ? <NumInput aria-invalid={!(x.cost >= 0) || undefined} value={Math.round(x.cost / 100)} onChange={(n) => setLine(i, { cost: Number.isFinite(n) ? n * 100 : Number.NaN })} /> : <Money v={x.cost} />}</td>
                  <td className="px-3 py-2 text-end tabular-nums">{x.received}/{x.qty}</td>
                  <td className="px-3 py-2 text-end">{Number.isFinite(x.qty * x.cost) ? <Money v={x.qty * x.cost} /> : '—'}</td>
                  {draft && <td className="px-1"><button type="button" aria-label={tx(`احذف ${x.sku}`, `Remove ${x.sku}`)} onClick={() => put({ ...po, lines: po.lines.filter((_, j) => j !== i) })} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2"><Trash2 className="size-4" aria-hidden="true" /></button></td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
          <p className="flex justify-end gap-2 text-sm"><span className="text-muted">{tx('إجمالي التكلفة', 'Total cost')}</span><Money v={poTotal(po)} className="font-semibold" /></p>
          {draft && <Field label={tx('ملاحظة للمورد', 'Note to supplier')} optional>{(p) => <Textarea {...p} rows={2} value={po.note} onChange={(e) => put({ ...po, note: e.target.value })} />}</Field>}
          {draft && errs.length > 0 && <Alert tone="warn" title={errs.includes('empty') ? tx('أضف صنفًا واحدًا على الأقل', 'Add at least one SKU') : errs.includes('qty') ? tx('الكمية ١ فأكثر والتكلفة رقم صحيح', 'Quantity 1+ and cost a whole number') : tx('اختر المورد والموقع', 'Pick the supplier and location')} />}
          <div className="flex flex-wrap gap-2">
            {draft && <Button onClick={() => setDialog('send')} disabled={errs.length > 0}><Send className="size-4" aria-hidden="true" />{tx('عاين وأرسل للمورد', 'Preview & send')}</Button>}
            {(po.status === 'sent' || po.status === 'partial') && <Button onClick={() => { setRecv(po.lines.map((x) => x.qty - x.received)); setDialog('receive'); }}><Truck className="size-4" aria-hidden="true" />{tx('استلم البضاعة', 'Receive goods')}</Button>}
            {(draft || po.status === 'sent') && <Button variant="ghost" onClick={() => setDialog('cancel')}><XCircle className="size-4" aria-hidden="true" />{tx('ألغِ الطلب', 'Cancel order')}</Button>}
          </div>
        </div>
      </Card>
      <Card aria-labelledby="pd-log">
        <CardHeader id="pd-log" title={tx('سجل الطلب', 'Order history')} />
        <ol className="space-y-2 px-5 pb-5 text-sm">{[...po.log].reverse().map((e, i) => <li key={i} className="flex flex-wrap gap-x-2"><span className="text-fg">{e.what[lang]}</span><span className="text-xs text-muted">{e.by} · <Ref>{e.at.slice(0, 16).replace('T', ' ')}</Ref></span></li>)}</ol>
      </Card>

      {dialog === 'send' && (
        <Modal title={tx(`إرسال ${po.id} إلى ${sup?.name ?? ''}`, `Send ${po.id} to ${sup?.name ?? ''}`)} description={tx('هذا ما سيصل للمورد. الإرسال محاكاة في هذه المعاينة.', 'This is what the supplier receives. Sending is simulated in this preview.')} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={doSend}><Send className="size-4" aria-hidden="true" />{tx('أرسل', 'Send')}</Button></>}>
          <div className="flex flex-wrap items-center gap-3"><Simulated />
            <Field label={tx('القناة', 'Channel')} className="w-40">{(p) => <Select {...p} value={channel} onChange={(e) => setChannel(e.target.value as 'email' | 'whatsapp')}>{sup?.email && <option value="email">{tx('البريد', 'Email')}</option>}{sup?.phone && <option value="whatsapp">{tx('واتساب', 'WhatsApp')}</option>}</Select>}</Field>
            <p className="text-xs text-muted">{tx('إلى', 'To')} <Ref>{channel === 'email' ? sup?.email : sup?.phone}</Ref></p>
          </div>
          <pre className="whitespace-pre-wrap rounded-xl bg-surface-2 p-3 font-sans text-sm text-fg" dir="auto">{message}</pre>
          <p className="text-xs text-muted">{tx('الأسعار لا تُرسل للمورد؛ تبقى عندك لحساب التكلفة.', 'Prices are not sent; they stay with you for costing.')}</p>
        </Modal>
      )}
      {dialog === 'receive' && (
        <Modal title={tx(`استلام ${po.id}`, `Receive ${po.id}`)} description={tx(`تُضاف الكميات إلى «${locs.find((l) => l.id === po.loc)?.name.ar}» ويُسجَّل كل صنف في سجل المخزون.`, `Quantities are added to “${locs.find((l) => l.id === po.loc)?.name.en}” and each SKU is written to the stock log.`)} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={doReceive} disabled={recvBad}><PackageCheck className="size-4" aria-hidden="true" />{tx(`استلم ${recv.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)} قطعة`, `Receive ${recv.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)} units`)}</Button></>}>
          <ul className="space-y-2">
            {po.lines.map((x, i) => {
              const left = x.qty - x.received;
              const bad = !Number.isInteger(recv[i]) || recv[i] < 0 || recv[i] > left;
              return (
                <li key={x.sku} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-sm"><span className="block truncate text-fg">{x.name[lang]}{x.variant && ` · ${x.variant}`}</span><span className="text-xs text-muted">{tx(`متبقٍ ${left}`, `${left} left`)} · <Ref>{x.sku}</Ref></span></span>
                  <div className="w-24"><label className="sr-only" htmlFor={`rv-${i}`}>{tx('المستلم', 'Received')}</label><NumInput id={`rv-${i}`} value={recv[i]} aria-invalid={bad || undefined} onChange={(n) => setRecv((r) => r.map((v, j) => (j === i ? n : v)))} /></div>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted">{tx('اكتب صفرًا لما لم يصل بعد؛ يبقى الطلب «استلام جزئي».', 'Type 0 for what hasn’t arrived; the order stays “partly received”.')}</p>
        </Modal>
      )}
      {dialog === 'cancel' && (
        <Modal title={tx(`إلغاء ${po.id}؟`, `Cancel ${po.id}?`)} description={po.status === 'sent' ? tx('أبلغ المورد بنفسك؛ الإلغاء هنا لا يرسل له شيئًا.', 'Tell the supplier yourself; cancelling here sends nothing.') : undefined} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('رجوع', 'Back')}</Button><Button variant="danger" onClick={doCancel} disabled={!reason.trim()}>{tx('ألغِ الطلب', 'Cancel order')}</Button></>}>
          <Field label={tx('السبب', 'Reason')}>{(p) => <Input {...p} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        </Modal>
      )}
    </div>
  );
}

const blank = (): Supplier => ({ id: '', name: '', contact: '', email: '', phone: '', leadDays: 7 });
function Suppliers({ id, s }: { id: FreeAppId; s: PurchaseSettings }) {
  const tx = useTx();
  const toast = useToast();
  const products = productsStore.use();
  const [edit, setEdit] = useState<Supplier | null>(null);
  const [tried, setTried] = useState(false);
  const errs = edit ? supplierErrors(edit, s.suppliers) : [];
  const save = () => {
    setTried(true);
    if (!edit || errs.length) return;
    const isNew = !edit.id;
    const sup = { ...edit, id: edit.id || nextSupplierId(s.suppliers), name: edit.name.trim(), email: edit.email.trim(), phone: edit.phone.trim() };
    saveAppSettings(id, { suppliers: isNew ? [...s.suppliers, sup] : s.suppliers.map((x) => (x.id === sup.id ? sup : x)) });
    logAction('apps', isNew ? { ar: `أضاف المورد «${sup.name}»`, en: `Added supplier “${sup.name}”` } : { ar: `عدّل المورد «${sup.name}»`, en: `Edited supplier “${sup.name}”` }, { target: sup.id });
    setEdit(null); setTried(false);
    toast({ tone: 'ok', text: tx('حُفظ المورد', 'Supplier saved') });
  };
  const used = (sid: string) => s.pos.some((p) => p.supplier === sid && p.status !== 'cancelled' && p.status !== 'received');
  const remove = (x: Supplier) => {
    const assign = Object.fromEntries(Object.entries(s.assign).filter(([, v]) => v !== x.id));
    saveAppSettings(id, { suppliers: s.suppliers.filter((y) => y.id !== x.id), assign });
    logAction('apps', { ar: `حذف المورد «${x.name}»`, en: `Removed supplier “${x.name}”` }, { target: x.id });
  };
  const e = (k: Parameters<typeof errs.includes>[0]) => tried && errs.includes(k);
  return (
    <Card aria-labelledby="sp-h">
      <CardHeader id="sp-h" title={tx('الموردون', 'Suppliers')} action={<Button size="sm" onClick={() => { setEdit(blank()); setTried(false); }}><Plus className="size-4" aria-hidden="true" />{tx('أضف موردًا', 'Add supplier')}</Button>} />
      <div className="px-5 pb-5">
        {!s.suppliers.length ? <EmptyState icon={<Users className="size-6" aria-hidden="true" />} title={tx('لا موردين بعد', 'No suppliers yet')}>{tx('أضف المورد ومدة توريده لتظهر اقتراحات إعادة الطلب.', 'Add a supplier and their lead time to see reorder suggestions.')}</EmptyState> : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {s.suppliers.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
                <span className="font-medium text-fg">{x.name}</span>
                <span className="text-xs text-muted">{[x.contact, x.email, x.phone].filter(Boolean).join(' · ')}</span>
                <span className="text-xs text-muted">{tx(`توريد ${x.leadDays} أيام · ${products.filter((p) => s.assign[p.id] === x.id).length} منتجات`, `${x.leadDays}-day lead · ${products.filter((p) => s.assign[p.id] === x.id).length} products`)}</span>
                <span className="ms-auto flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => { setEdit(x); setTried(false); }}><Pencil className="size-3.5" aria-hidden="true" />{tx('عدّل', 'Edit')}</Button>
                  <Button size="sm" variant="ghost" disabled={used(x.id)} onClick={() => remove(x)} title={used(x.id) ? tx('له طلب مفتوح', 'Has an open order') : undefined}><Trash2 className="size-3.5" aria-hidden="true" />{tx('احذف', 'Remove')}</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {edit && (
        <Modal title={edit.id ? tx('تعديل المورد', 'Edit supplier') : tx('مورد جديد', 'New supplier')} onClose={() => setEdit(null)}
          footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={save}>{tx('احفظ المورد', 'Save supplier')}</Button></>}>
          <Field label={tx('اسم المورد', 'Supplier name')} error={e('name') ? tx('اكتب الاسم', 'Enter the name') : e('taken') ? tx('الاسم مستخدم', 'Name already used') : null}>{(p) => <Input {...p} value={edit.name} onChange={(ev) => setEdit({ ...edit, name: ev.target.value })} />}</Field>
          <Field label={tx('الشخص المسؤول', 'Contact person')} optional>{(p) => <Input {...p} value={edit.contact} onChange={(ev) => setEdit({ ...edit, contact: ev.target.value })} />}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('البريد', 'Email')} error={e('email') ? tx('بريد صحيح أو جوال على الأقل', 'A valid email or a phone at least') : null}>{(p) => <Input {...p} dir="ltr" type="email" value={edit.email} onChange={(ev) => setEdit({ ...edit, email: ev.target.value })} />}</Field>
            <Field label={tx('الجوال / واتساب', 'Phone / WhatsApp')} error={e('phone') ? tx('رقم غير صحيح', 'Invalid number') : null}>{(p) => <Input {...p} dir="ltr" inputMode="tel" value={edit.phone} onChange={(ev) => setEdit({ ...edit, phone: ev.target.value })} />}</Field>
          </div>
          <Field label={tx('مدة التوريد (أيام)', 'Lead time (days)')} error={e('lead') ? tx('من ١ إلى ١٢٠', '1 to 120') : null}>{(p) => <NumInput {...p} value={edit.leadDays} onChange={(n) => setEdit({ ...edit, leadDays: n })} />}</Field>
        </Modal>
      )}
    </Card>
  );
}
