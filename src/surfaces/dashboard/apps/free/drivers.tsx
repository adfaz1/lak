// Own delivery drivers (`#/dashboard/apps/free/drivers?tab=board|assign|drivers|cash|settings`): the day's board per
// driver (load, delivered, failed, cash on hand), handing ready orders to drivers one by one or in bulk with a
// suggestion by city and load, each driver's private link, cash settlement with a discrepancy flag, and settings.
// Orders, statuses and cash on delivery are the real ones from the orders section; only the customer's code message
// is simulated.
import { useMemo, useState } from 'react';
import { Banknote, Copy, ExternalLink, KeyRound, Pencil, Plus, Send, Truck, UserPlus, Users, Undo2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { formatMoney } from '../../../../core/format';
import { ordersStore } from '../../../merchant/stores';
import type { Order } from '../../../merchant/domain';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, LinkButton, Money, Ref, cn, useTx } from '../../../../ds/ui';
import { Alert, BulkBar, Checkbox, Field, FilterChip, Input, Modal, Simulated, Switch, Tabs, Textarea, useToast } from '../../../../ds/kit';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { orderAppsStore, holdOf } from './checkout-apps';
import { AppSaveBar, AppStates, NumInput, Results, useAppDraft } from './store-kit';
import {
  DRIVER_CITIES, DRIVER_DEFAULTS, FAIL_TEXT, assignBlock, cashOnHand, currentOf, driverDay, isOpen, planBulk, riyadhDayStart, riyals, settingsProblems, settleMath,
  settleProblems, showPhone, unsettled, type Delivery, type Driver, type DriverError, type DriverSettings, type ProofMode, type SettleError,
} from './drivers-model';
import { assignOrders, codDue, factsOf, linkFor, resetDriverLink, saveDriver, setDriverActive, settleDriver, unassign, driversStore, driverSettingsOf, type AssignResult } from './drivers-store';
import { STATE_TEXT } from './drivers-page';

type Tab = 'board' | 'assign' | 'drivers' | 'cash' | 'settings';
const TABS: Tab[] = ['board', 'assign', 'drivers', 'cash', 'settings'];
const href = (q: Record<string, string | undefined>) => link('/dashboard/apps/free/drivers', q);

export default function DriversScreen({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const route = useRoute();
  const q = route.query.get('tab') ?? '';
  const tab: Tab = (TABS as string[]).includes(q) ? (q as Tab) : 'board';
  const data = driversStore.use();
  const orders = ordersStore.use();
  const apps = freeAppsStore.use();
  const recs = orderAppsStore.use();
  const on = isOn(apps, 'drivers');
  const since = riyadhDayStart(Date.now());
  const days = data.drivers.map((d) => driverDay(data.deliveries, d.id, since));
  const sum = (k: keyof ReturnType<typeof driverDay>) => days.reduce((s, x) => s + x[k], 0);
  const candidates = useMemo(() => orders.filter((o) => !assignBlock(factsOf(o, apps, recs), currentOf(data.deliveries, o.ref))), [orders, apps, recs, data.deliveries]);

  return (
    <div className="space-y-4">
      <Results items={[
        { label: tx('مناديب نشطون', 'Active drivers'), value: data.drivers.filter((d) => d.active).length },
        { label: tx('طلبات مع المناديب', 'Orders with drivers'), value: sum('open') },
        { label: tx('سُلّمت اليوم', 'Delivered today'), value: sum('delivered'), hint: tx('بتوقيت الرياض', 'Riyadh time') },
        { label: tx('نقد لدى المناديب', 'Cash with drivers'), value: <Money v={sum('cash')} />, hint: tx('حُصّل عند التسليم ولم يُسوَّ بعد', 'Collected on delivery, not settled yet') },
      ]} />
      <Tabs label={tx('أقسام المناديب', 'Driver sections')} items={[
        { href: href({}), label: tx('لوحة اليوم', 'Today'), current: tab === 'board' },
        { href: href({ tab: 'assign' }), label: tx('إسناد الطلبات', 'Assign orders'), current: tab === 'assign', count: candidates.length },
        { href: href({ tab: 'drivers' }), label: tx('المناديب', 'Drivers'), current: tab === 'drivers', count: data.drivers.length },
        { href: href({ tab: 'cash' }), label: tx('النقد والتسوية', 'Cash & settlement'), current: tab === 'cash' },
        { href: href({ tab: 'settings' }), label: tx('الإعدادات', 'Settings'), current: tab === 'settings' },
      ]} />
      {tab === 'board' ? <Board on={on} /> : tab === 'assign' ? <Assign on={on} candidates={candidates} /> : tab === 'drivers' ? <DriversTab /> : tab === 'cash' ? <Cash /> : <SettingsTab id={id} />}
    </div>
  );
}

const NoDrivers = () => {
  const tx = useTx();
  return <Card><EmptyState icon={<Users className="size-6" aria-hidden="true" />} title={tx('لا مناديب بعد', 'No drivers yet')}
    action={<LinkButton href={href({ tab: 'drivers', add: '1' })}><UserPlus className="size-4" aria-hidden="true" />{tx('أضف مندوبًا', 'Add a driver')}</LinkButton>}>{tx('أضف مناديبك بالاسم والجوال والمدن التي يغطونها، ثم أسند لهم الطلبات.', 'Add your drivers with name, mobile and cities, then hand them orders.')}</EmptyState></Card>;
};

/* ---------- Today's board ---------- */

function Board({ on }: { on: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const data = driversStore.use();
  const orders = ordersStore.use();
  const [settle, setSettle] = useState<Driver | null>(null);
  if (!data.drivers.length) return <NoDrivers />;
  const since = riyadhDayStart(Date.now());
  const live = data.deliveries.filter((d) => isOpen(d) && currentOf(data.deliveries, d.ref)?.id === d.id).sort((a, b) => b.at - a.at);
  const copy = (d: Driver) => {
    const url = `${window.location.origin}${window.location.pathname}${linkFor(d)}`;
    try { void navigator.clipboard?.writeText(url); toast({ tone: 'ok', text: tx('نُسخ رابط المندوب. أرسله له بنفسك.', 'Driver link copied. Send it to them yourself.') }); }
    catch { toast({ tone: 'info', text: url }); }
  };
  return (
    <div className="space-y-4">
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.drivers.map((d) => {
          const day = driverDay(data.deliveries, d.id, since);
          return (
            <li key={d.id}>
              <Card className="flex h-full flex-col gap-3 p-4" aria-label={d.name}>
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500/10 text-brand-700 dark:text-brand-300"><Truck className="size-5" aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{d.name}</p>
                    <p className="truncate text-xs text-muted"><bdi dir="ltr">{showPhone(d.phone)}</bdi> · {d.cities.map((c) => DRIVER_CITIES.find((x) => x.ar === c)?.[lang] ?? c).join('، ')}</p>
                  </div>
                  <Badge tone={d.active ? 'green' : 'gray'}>{d.active ? tx('نشط', 'Active') : tx('موقوف', 'Paused')}</Badge>
                </div>
                <dl className="grid grid-cols-4 gap-2 text-center">
                  {[[tx('معه الآن', 'Holding'), day.open], [tx('سُلّم', 'Delivered'), day.delivered], [tx('تعذّر', 'Failed'), day.failed]].map(([k, v]) => (
                    <div key={String(k)} className="rounded-lg bg-surface-2 px-1 py-2"><dt className="truncate text-[11px] text-muted">{k}</dt><dd className="text-base font-semibold tabular-nums">{v}</dd></div>
                  ))}
                  <div className="rounded-lg bg-surface-2 px-1 py-2"><dt className="truncate text-[11px] text-muted">{tx('نقد معه', 'Cash')}</dt><dd className="truncate text-[13px] font-semibold tabular-nums">{formatMoney(day.cash)}</dd></div>
                </dl>
                <div className="mt-auto flex flex-wrap gap-2">
                  <LinkButton size="sm" variant="secondary" href={linkFor(d)} aria-label={tx(`افتح صفحة ${d.name}`, `Open ${d.name}’s page`)}><ExternalLink className="size-4" aria-hidden="true" />{tx('صفحة المندوب', 'Driver page')}</LinkButton>
                  <Button size="sm" variant="ghost" onClick={() => copy(d)}><Copy className="size-4" aria-hidden="true" />{tx('انسخ الرابط', 'Copy link')}</Button>
                  {day.cash > 0 && <Button size="sm" onClick={() => setSettle(d)}><Banknote className="size-4" aria-hidden="true" />{tx('تسوية', 'Settle')}</Button>}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
      <Card aria-labelledby="dv-live">
        <CardHeader id="dv-live" title={tx('طلبات مع المناديب الآن', 'Orders with drivers now')} hint={<InfoHint>{tx('تتحدث حالة الطلب في قسم الطلبات مع كل خطوة يسجّلها المندوب.', 'The order’s status in Orders updates with every step the driver records.')}</InfoHint>} />
        {live.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لا طلبات مع المناديب الآن.', 'No orders with drivers right now.')}</p> : (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {live.map((x) => {
              const o = orders.find((y) => y.ref === x.ref);
              const dr = data.drivers.find((y) => y.id === x.driverId);
              const st = STATE_TEXT[x.state];
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <a className="font-medium text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${x.ref}`)}><Ref>#{x.ref}</Ref>{o && ` · ${o.customer[lang]}`}</a>
                  <span className="text-muted">{dr?.name}</span>
                  <Badge tone={st.tone}>{st[lang]}</Badge>
                  {x.state === 'failed' && x.reason && <span className="text-xs text-red-700 dark:text-red-400">{FAIL_TEXT[x.reason][lang]}</span>}
                  {x.cod > 0 && <span className="text-xs text-muted">{tx('تحصيل ', 'COD ')}<Money v={x.cod} /></span>}
                  {x.state === 'assigned' && on && <Button size="sm" variant="ghost" className="ms-auto" onClick={() => { unassign(x.ref); toast({ tone: 'info', text: tx(`أُلغي إسناد #${x.ref}`, `Unassigned #${x.ref}`) }); }}><Undo2 className="size-4" aria-hidden="true" />{tx('ألغِ الإسناد', 'Unassign')}</Button>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {settle && <SettleModal driver={settle} onClose={() => setSettle(null)} />}
    </div>
  );
}

/* ---------- Assigning orders ---------- */

function Assign({ on, candidates }: { on: boolean; candidates: Order[] }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const data = driversStore.use();
  const apps = freeAppsStore.use();
  const recs = orderAppsStore.use();
  const orders = ordersStore.use();
  const s = driverSettingsOf(apps);
  const state = route.query.get('state') ?? '';
  const city = route.query.get('city') ?? '';
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState('suggest');
  const [rowPick, setRowPick] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<{ refs: string[]; target: string } | null>(null);
  const setQ = (k: string, v: string) => { const p = Object.fromEntries(route.query); p[k] = v; replace(href(p)); };
  const rows = candidates
    .filter((o) => !state || (state === 'ready' ? factsOf(o, apps, recs).main === 'ready' : factsOf(o, apps, recs).main === 'processing'))
    .filter((o) => !city || (o.address?.city ?? o.city).ar.startsWith(city))
    .sort((a, b) => Number(factsOf(b, apps, recs).main === 'ready') - Number(factsOf(a, apps, recs).main === 'ready') || a.hoursAgo - b.hoursAgo);
  // Suggestion shown per row as if that order were assigned alone (the bulk plan spreads them when sent together).
  const single = (o: Order) => planBulk([{ ref: o.ref, city: o.address?.city ?? o.city }], data.drivers, data.deliveries, s.maxLoad)[o.ref];
  const held = orders.filter((o) => !o.cancelled && holdOf(recs[o.ref], apps) && ['processing', 'ready'].includes(factsOf(o, apps, recs).main));
  const active = data.drivers.filter((d) => d.active);
  const nameOf = (id?: string) => data.drivers.find((d) => d.id === id)?.name ?? '—';
  const run = (refs: string[], tgt: string) => {
    const r: AssignResult = assignOrders(refs, tgt);
    setConfirm(null); setPicked(new Set());
    toast({ tone: r.done.length ? 'ok' : 'info', text: r.done.length ? tx(`أُسند ${r.done.length} طلب. وصل كل عميل رمز التسليم (محاكاة).`, `${r.done.length} assigned. Each customer got their delivery code (simulated).`) + (r.skipped.length ? tx(` تُرك ${r.skipped.length}.`, ` ${r.skipped.length} skipped.`) : '') : tx('لم يُسند شيء: لا مندوب متاح', 'Nothing assigned: no driver available') });
  };
  if (!data.drivers.length) return <NoDrivers />;
  const preview = confirm ? confirm.refs.map((ref) => ({ ref, o: orders.find((o) => o.ref === ref)!, to: confirm.target === 'suggest' ? planBulk(confirm.refs.map((r) => { const o = orders.find((x) => x.ref === r)!; return { ref: r, city: o.address?.city ?? o.city }; }), data.drivers, data.deliveries, s.maxLoad)[ref]?.driverId : confirm.target })) : [];
  return (
    <div className="space-y-4">
      {!on && <Alert tone="warn" title={tx('التطبيق موقوف', 'The app is paused')}>{tx('لا يمكن إسناد طلبات جديدة حتى تشغّله.', 'You cannot assign orders until you resume it.')}</Alert>}
      {held.length > 0 && <Alert tone="info" title={tx(`${held.length} طلب معلّق لا يُسند`, `${held.length} held order(s) are not offered`)}>
        {tx('طلبات علّقها فلتر الطلبات المشبوهة أو تأكيد الدفع عند الاستلام. تظهر هنا بعد رفع التعليق: ', 'Held by the suspicious-order filter or COD confirmation. They appear here once released: ')}
        {held.slice(0, 6).map((o, i) => <span key={o.ref}>{i ? '، ' : ''}<a className="font-medium underline" href={link(`/dashboard/orders/${o.ref}`)}>#{o.ref}</a></span>)}
      </Alert>}
      <Card>
        <div className="flex flex-wrap items-center gap-2 p-4">
          <FilterChip label={tx('الحالة', 'State')} value={state} onChange={(v) => setQ('state', v)} options={[{ value: 'ready', label: tx('جاهز للاستلام', 'Ready for pickup') }, { value: 'processing', label: tx('قيد التجهيز', 'Being packed') }]} />
          <FilterChip label={tx('المدينة', 'City')} value={city} onChange={(v) => setQ('city', v)} options={DRIVER_CITIES.map((c) => ({ value: c.ar, label: c[lang] }))} />
          <p className="ms-auto text-xs text-muted">{tx('يُقترح المندوب الأقل حملًا ضمن مدينة الطلب، ثم الأقل حملًا خارجها.', 'Suggests the least-loaded driver covering the city, then the least-loaded elsewhere.')}</p>
        </div>
        {rows.length === 0 ? <EmptyState title={candidates.length ? tx('لا طلبات بهذه التصفية', 'No orders match these filters') : tx('لا طلبات جاهزة للتوصيل', 'No orders ready for delivery')}>{candidates.length ? null : tx('تظهر هنا الطلبات المدفوعة أو بالدفع عند الاستلام التي لم تُشحن بعد.', 'Paid or cash-on-delivery orders not shipped yet show here.')}</EmptyState> : (
          <ul className="divide-y divide-border border-t border-border">
            {rows.map((o) => {
              const f = factsOf(o, apps, recs);
              const sg = single(o);
              const choice = rowPick[o.ref] ?? sg?.driverId ?? '';
              return (
                <li key={o.ref} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
                  <Checkbox label={tx(`حدد #${o.ref}`, `Select #${o.ref}`)} checked={picked.has(o.ref)} onChange={(v) => setPicked((p) => { const n = new Set(p); if (v) n.add(o.ref); else n.delete(o.ref); return n; })} />
                  <div className="min-w-0 flex-1 basis-48">
                    <a className="font-semibold text-fg hover:text-brand-700" href={link(`/dashboard/orders/${o.ref}`)}><Ref>#{o.ref}</Ref> · {o.customer[lang]}</a>
                    <p className="truncate text-xs text-muted">{(o.address?.city ?? o.city)[lang]}{codDue(o) ? <> · {tx('تحصيل ', 'COD ')}<Money v={codDue(o)} /></> : ` · ${tx('مدفوع', 'Prepaid')}`}</p>
                  </div>
                  <Badge tone={f.main === 'ready' ? 'green' : 'amber'}>{f.main === 'ready' ? tx('جاهز', 'Ready') : tx('قيد التجهيز', 'Packing')}</Badge>
                  <span className="text-xs text-muted">{sg ? <>{tx('المقترح: ', 'Suggested: ')}<span className="font-semibold text-fg">{nameOf(sg.driverId)}</span>{sg.why === 'other' && ` (${tx('خارج منطقته', 'outside zone')})`}</> : tx('لا مندوب متاح', 'No driver free')}</span>
                  <div className="flex items-center gap-2">
                    <select aria-label={tx(`مندوب الطلب #${o.ref}`, `Driver for #${o.ref}`)} value={choice} onChange={(e) => setRowPick((x) => ({ ...x, [o.ref]: e.target.value }))} className="h-9 rounded-lg border border-border bg-surface px-2 text-[13px]">
                      <option value="">{tx('اختر', 'Choose')}</option>{active.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <Button size="sm" disabled={!on || !choice} onClick={() => setConfirm({ refs: [o.ref], target: choice })}>{tx('أسند', 'Assign')}</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {picked.size > 0 && (
        <BulkBar count={picked.size} scope={tx('طلبات محددة', 'selected orders')} onClear={() => setPicked(new Set())}>
          <select aria-label={tx('أسند إلى', 'Assign to')} value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 rounded-lg border border-border bg-surface px-2 text-[13px] text-fg">
            <option value="suggest">{tx('المندوب المقترح لكل طلب', 'Each order’s suggested driver')}</option>{active.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <Button size="sm" disabled={!on} onClick={() => setConfirm({ refs: [...picked].filter((r) => rows.some((o) => o.ref === r)), target })}><Send className="size-4" aria-hidden="true" />{tx('راجع وأسند', 'Review & assign')}</Button>
        </BulkBar>
      )}
      {confirm && (
        <Modal title={tx(`إسناد ${confirm.refs.length} طلب`, `Assign ${confirm.refs.length} order(s)`)} onClose={() => setConfirm(null)}
          description={tx('يصل كل عميل رمز تسليم يعطيه للمندوب عند الباب، ويُكتب الرمز في سجل الطلب.', 'Each customer gets a delivery code to give the driver at the door; the code is written on the order’s timeline.')}
          footer={<><Button variant="secondary" onClick={() => setConfirm(null)}>{tx('إلغاء', 'Cancel')}</Button><Button disabled={preview.some((p) => !p.to)} onClick={() => run(confirm.refs, confirm.target)}>{tx('أسند الآن', 'Assign now')}</Button></>}>
          <ul className="divide-y divide-border rounded-xl border border-border text-sm">
            {preview.map((p) => <li key={p.ref} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2"><Ref>#{p.ref}</Ref><span className="text-muted">{(p.o.address?.city ?? p.o.city)[lang]}</span><span className="ms-auto font-semibold">{p.to ? nameOf(p.to) : tx('لا مندوب متاح', 'No driver free')}</span></li>)}
          </ul>
          <p className="mt-3 text-sm">{tx('إجمالي التحصيل عند الاستلام: ', 'Cash to collect in total: ')}<Money v={preview.reduce((s2, p) => s2 + codDue(p.o), 0)} /></p>
          <p className="mt-1 flex items-center gap-2 text-xs text-muted">{tx('رسالة الرمز للعميل', 'The code message to the customer')} <Simulated /></p>
        </Modal>
      )}
    </div>
  );
}

/* ---------- Drivers ---------- */

interface DraftDriver { id?: string; name: string; phone: string; cities: string[]; active: boolean }
function DriversTab() {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const data = driversStore.use();
  const [edit, setEdit] = useState<DraftDriver | null>(route.query.get('add') ? { name: '', phone: '', cities: [], active: true } : null);
  const [reset, setReset] = useState<Driver | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setEdit({ name: '', phone: '', cities: [], active: true })}><Plus className="size-4" aria-hidden="true" />{tx('أضف مندوبًا', 'Add a driver')}</Button></div>
      {!data.drivers.length ? <NoDrivers /> : (
        <Card>
          <ul className="divide-y divide-border">
            {data.drivers.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="font-semibold">{d.name}</p>
                  <p className="text-xs text-muted"><bdi dir="ltr">{showPhone(d.phone)}</bdi> · {d.cities.map((c) => DRIVER_CITIES.find((x) => x.ar === c)?.[lang] ?? c).join('، ')}</p>
                </div>
                <span className="flex items-center gap-2 text-xs text-muted">{d.active ? tx('نشط', 'Active') : tx('موقوف', 'Paused')}<Switch checked={d.active} onChange={(v) => setDriverActive(d.id, v)} label={tx(`تفعيل ${d.name}`, `${d.name} active`)} /></span>
                <Button size="sm" variant="ghost" onClick={() => setEdit({ id: d.id, name: d.name, phone: `0${d.phone}`, cities: d.cities, active: d.active })}><Pencil className="size-4" aria-hidden="true" />{tx('تعديل', 'Edit')}</Button>
                <Button size="sm" variant="ghost" onClick={() => setReset(d)}><KeyRound className="size-4" aria-hidden="true" />{tx('رابط جديد', 'New link')}</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {edit && <DriverModal draft={edit} onClose={(saved) => { setEdit(null); if (saved) toast({ tone: 'ok', text: tx('حُفظ المندوب', 'Driver saved') }); if (route.query.get('add')) replace(href({ tab: 'drivers' })); }} />}
      {reset && (
        <Modal title={tx(`رابط جديد لـ «${reset.name}»؟`, `New link for “${reset.name}”?`)} onClose={() => setReset(null)}
          footer={<><Button variant="secondary" onClick={() => setReset(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={() => { resetDriverLink(reset.id); setReset(null); toast({ tone: 'ok', text: tx('صدر رابط جديد وتوقف القديم', 'New link issued; the old one stopped') }); }}>{tx('أصدر رابطًا جديدًا', 'Issue a new link')}</Button></>}>
          <p className="text-sm text-muted">{tx('يتوقف الرابط القديم فورًا (هاتف مفقود أو مندوب غادر). أرسل الجديد للمندوب بنفسك.', 'The old link stops at once (lost phone or a driver who left). Send the new one yourself.')}</p>
        </Modal>
      )}
    </div>
  );
}

function DriverModal({ draft, onClose }: { draft: DraftDriver; onClose: (saved: boolean) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const [d, setD] = useState(draft);
  const [errs, setErrs] = useState<DriverError[]>([]);
  const save = () => { const r = saveDriver(d); if (r.errors.length) setErrs(r.errors); else onClose(true); };
  const err = (k: DriverError) => errs.includes(k);
  return (
    <Modal title={d.id ? tx('تعديل المندوب', 'Edit driver') : tx('مندوب جديد', 'New driver')} onClose={() => onClose(false)}
      footer={<><Button variant="secondary" onClick={() => onClose(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={save}>{tx('احفظ', 'Save')}</Button></>}>
      <div className="space-y-4">
        <Field label={tx('الاسم', 'Name')} error={err('name') ? tx('من حرفين إلى 40 حرفًا', '2 to 40 characters') : null}>{(p) => <Input {...p} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />}</Field>
        <Field label={tx('الجوال', 'Mobile')} hint={tx('جوال سعودي، يُقبل 05 أو +966 أو الأرقام العربية', 'Saudi mobile: 05, +966 or Arabic digits')} error={err('phone') ? tx('جوال سعودي صحيح يبدأ بـ 05', 'A valid Saudi mobile starting 05') : err('phoneTaken') ? tx('هذا الجوال لمندوب آخر', 'Another driver has this mobile') : null}>
          {(p) => <Input {...p} value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} inputMode="tel" dir="ltr" placeholder="05XXXXXXXX" />}
        </Field>
        <fieldset>
          <legend className="text-[13px] font-semibold">{tx('المدن التي يغطيها', 'Cities covered')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {DRIVER_CITIES.map((c) => {
              const onC = d.cities.includes(c.ar);
              return <label key={c.ar} className={cn('inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px]', onC ? 'border-brand-400 bg-brand-500/10 text-brand-700 dark:text-brand-300' : 'border-border')}>
                <input type="checkbox" className="sr-only" checked={onC} onChange={(e) => setD({ ...d, cities: e.target.checked ? [...d.cities, c.ar] : d.cities.filter((x) => x !== c.ar) })} />{c[lang]}
              </label>;
            })}
          </div>
          {err('cities') && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{tx('اختر مدينة واحدة على الأقل', 'Choose at least one city')}</p>}
        </fieldset>
        <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm font-medium">{tx('نشط ويستقبل طلبات', 'Active and taking orders')}<Switch checked={d.active} onChange={(v) => setD({ ...d, active: v })} label={tx('نشط', 'Active')} /></label>
      </div>
    </Modal>
  );
}

/* ---------- Cash and settlement ---------- */

function Cash() {
  const tx = useTx();
  const { lang } = useLang();
  const data = driversStore.use();
  const [settle, setSettle] = useState<Driver | null>(null);
  if (!data.drivers.length) return <NoDrivers />;
  const flagText = (diff: number) => { const f = settleMath(0, diff).flag; return f === 'ok' ? { t: tx('مطابق', 'Matches'), tone: 'green' as const } : f === 'short' ? { t: tx('عجز', 'Short'), tone: 'red' as const } : { t: tx('زيادة', 'Over'), tone: 'amber' as const }; };
  return (
    <div className="space-y-4">
      <Card aria-labelledby="dv-cash">
        <CardHeader id="dv-cash" title={tx('النقد لدى المناديب', 'Cash held by drivers')} hint={<InfoHint>{tx('مجموع ما حصّله كل مندوب عند التسليم ولم يسلّمه للمتجر بعد.', 'What each driver collected on delivery and has not handed over yet.')}</InfoHint>} />
        <ul className="divide-y divide-border px-5 pb-3 text-sm">
          {data.drivers.map((d) => {
            const list = unsettled(data.deliveries, d.id);
            const cash = cashOnHand(data.deliveries, d.id);
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <span className="font-semibold">{d.name}</span>
                <span className="text-xs text-muted">{list.length ? list.map((x) => `#${x.ref}`).join('، ') : tx('لا نقد غير مسوّى', 'Nothing to settle')}</span>
                <Money v={cash} className="ms-auto font-semibold" />
                <Button size="sm" disabled={!cash} onClick={() => setSettle(d)}><Banknote className="size-4" aria-hidden="true" />{tx('تسوية', 'Settle')}</Button>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card aria-labelledby="dv-st">
        <CardHeader id="dv-st" title={tx('سجل التسويات', 'Settlements')} />
        {data.settlements.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لم تُسجّل تسويات بعد.', 'No settlements yet.')}</p> : (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {data.settlements.map((st) => {
              const fl = flagText(st.diff);
              return (
                <li key={st.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                  <Ref>{st.id}</Ref><span className="font-medium">{data.drivers.find((d) => d.id === st.driverId)?.name}</span>
                  <span className="text-xs text-muted">{new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(st.at)} · {st.by}</span>
                  <span className="text-xs">{tx('المتوقع ', 'Expected ')}<Money v={st.expected} /> · {tx('المستلم ', 'Received ')}<Money v={st.received} /></span>
                  <Badge tone={fl.tone} className="ms-auto">{fl.t}{st.diff ? ` ${formatMoney(Math.abs(st.diff))}` : ''}</Badge>
                  {st.note && <p className="basis-full text-xs text-muted">{st.note}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {settle && <SettleModal driver={settle} onClose={() => setSettle(null)} />}
    </div>
  );
}

function SettleModal({ driver, onClose }: { driver: Driver; onClose: () => void }) {
  const tx = useTx();
  const toast = useToast();
  const data = driversStore.use();
  const expected = cashOnHand(data.deliveries, driver.id);
  const list: Delivery[] = unsettled(data.deliveries, driver.id);
  const [text, setText] = useState((expected / 100).toFixed(2));
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const received = riyals(text);
  const errs: SettleError[] = settleProblems(expected, received, note);
  const m = Number.isFinite(received) ? settleMath(expected, received) : null;
  const save = () => {
    setTried(true);
    if (errs.length) return;
    const r = settleDriver(driver.id, received, note);
    if (!r.errors.length) { toast({ tone: m?.flag === 'ok' ? 'ok' : 'info', text: m?.flag === 'ok' ? tx('سُجّلت التسوية مطابقة', 'Settlement recorded: matches') : tx('سُجّلت التسوية مع فرق، وظهرت في السجل', 'Settlement recorded with a difference; it is flagged in the log') }); onClose(); }
  };
  return (
    <Modal title={tx(`تسوية نقد «${driver.name}»`, `Settle “${driver.name}” cash`)} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={save}>{tx('سجّل التسوية', 'Record settlement')}</Button></>}>
      <div className="space-y-4 text-sm">
        <p>{tx('المتوقع من ', 'Expected from ')}{list.length}{tx(' طلب: ', ' order(s): ')}<Money v={expected} className="font-semibold" /></p>
        <p className="text-xs text-muted">{list.map((x) => `#${x.ref}`).join('، ')}</p>
        <Field label={tx('المبلغ المستلم (ر.س)', 'Amount received (SAR)')} error={tried && errs.includes('amount') ? tx('مبلغ صحيح بالريال', 'A valid amount in riyals') : null}>
          {(p) => <Input {...p} value={text} onChange={(e) => setText(e.target.value)} inputMode="decimal" dir="ltr" />}
        </Field>
        {m && <p className={cn('rounded-xl px-3 py-2 font-medium', m.flag === 'ok' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/10 text-red-700 dark:text-red-400')} role="status">
          {m.flag === 'ok' ? tx('مطابق للمحصّل', 'Matches what was collected') : m.flag === 'short' ? <>{tx('عجز ', 'Short by ')}<Money v={-m.diff} /></> : <>{tx('زيادة ', 'Over by ')}<Money v={m.diff} /></>}
        </p>}
        <Field label={tx('ملاحظة', 'Note')} optional={m?.flag === 'ok'} error={tried && errs.includes('note') ? tx('اكتب سبب الفرق', 'Explain the difference') : null}>
          {(p) => <Textarea {...p} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" />}
        </Field>
      </div>
    </Modal>
  );
}

/* ---------- Settings ---------- */

function SettingsTab({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const d = useAppDraft<DriverSettings>(id, DRIVER_DEFAULTS, settingsProblems);
  const s = d.draft;
  const opts: { v: ProofMode; t: string; h: string }[] = [
    { v: 'otp', t: tx('رمز العميل فقط', 'Customer code only'), h: tx('لا يُعدّ الطلب مسلّمًا إلا برمز العميل.', 'A delivery counts only with the customer’s code.') },
    { v: 'otpOrPhoto', t: tx('الرمز أو صورة', 'Code or photo'), h: tx('إن لم يتوفر الرمز يرفق المندوب صورة للطلب عند الباب.', 'Without the code, the driver adds a photo at the door.') },
  ];
  return (
    <>
      <Card aria-labelledby="dv-set">
        <CardHeader id="dv-set" title={tx('إثبات التسليم والحمل', 'Proof of delivery & load')} />
        <div className="space-y-4 px-5 pb-5">
          <fieldset className="grid gap-2 sm:grid-cols-2">
            <legend className="sr-only">{tx('إثبات التسليم', 'Proof of delivery')}</legend>
            {opts.map((o) => (
              <label key={o.v} className={cn('flex cursor-pointer gap-3 rounded-xl border p-3 text-sm', s.proof === o.v ? 'border-brand-400 bg-brand-500/5' : 'border-border')}>
                <input type="radio" name="dv-proof" checked={s.proof === o.v} onChange={() => d.set({ proof: o.v })} className="mt-0.5 accent-brand-600" />
                <span><span className="font-semibold">{o.t}</span><span className="block text-xs text-muted">{o.h}</span></span>
              </label>
            ))}
          </fieldset>
          <Field id="dv-max" label={tx('أقصى طلبات مفتوحة لكل مندوب', 'Most open orders per driver')} hint={tx('لا يُقترح مندوب بلغ هذا الحد.', 'A driver at this load is not suggested.')} error={d.errs.length ? tx('من 1 إلى 50', 'From 1 to 50') : null}>
            {(p) => <NumInput {...p} value={s.maxLoad} onChange={(n) => d.set({ maxLoad: n })} />}
          </Field>
        </div>
      </Card>
      <AppSaveBar d={d} error={tx('أقصى الحمل من 1 إلى 50', 'Max load from 1 to 50')} />
    </>
  );
}


