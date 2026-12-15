// «فروعنا ونقاط الاستلام» (`#/dashboard/apps/free/locator`): branches with address, coordinates from a pasted Google
// Maps link, phone, weekly hours and pickup; the store page `#/store/branches` shows them with open-now, directions and
// the shopper's nearest branch. Pickup is connected to the checkout's own pickup methods, not duplicated.
import { useState } from 'react';
import { Copy, ExternalLink, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { link } from '../../../../core/router';
import { useLang } from '../../../../core/lang';
import { locationsStore, logAction, settingsStore } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, LinkButton, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, Input, Modal, SaveBar, Select, Switch, useToast } from '../../../../ds/kit';
import { useUnsaved } from '../../unsaved';
import { setupOf } from '../../settings/shipping-model';
import { freeAppsStore, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf, storeAppsLog } from './store-runtime';
import { AppStates, PreviewFrame, Results } from './store-kit';
import { useKeyDraft } from './key-draft';
import { BranchCard, usePickupLocs } from './locator-store';
import {
  LOCATOR_DEFAULTS, SA_WEEK, branchErrors, nextBranchId, parseCoords, storeBranches,
  type Branch, type BranchError, type CoordError, type LocatorSettings, type Week,
} from './locator-model';

const DAY_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The branch form being edited (restored when the merchant leaves and comes back). */
interface Edit { branch: Branch; coords: string; isNew: boolean }
const editStore = createStore.key('dashboard.freeApps.locator.edit')<Edit | null>(() => null);

export default function Locator({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const s = settingsOf<LocatorSettings>(freeAppsStore.use(), id, LOCATOR_DEFAULTS);
  const page = useKeyDraft(id, 'page', { footer: LOCATOR_DEFAULTS.footer, title: LOCATOR_DEFAULTS.title }, (x) => (!x.title.ar.trim() || !x.title.en.trim() ? ['title'] : []));
  const shipping = settingsStore.use().shipping;
  const locs = locationsStore.use();
  const pickupLocs = usePickupLocs();
  const pickupMethods = setupOf(shipping).methods.filter((m) => m.cat === 'pickup');
  const edit = editStore.use();
  const log = storeAppsLog.use();
  const live = storeBranches(s);
  const [del, setDel] = useState<Branch | null>(null);
  const now = Date.now();

  const write = (branches: Branch[], what: { ar: string; en: string }) => {
    saveAppSettings(id, { branches });
    logAction('apps', what, { target: id });
  };
  const startNew = () => editStore.set({ isNew: true, coords: '', branch: { id: nextBranchId(s.branches), name: '', city: '', district: '', address: '', lat: null, lng: null, phone: '', hours: SA_WEEK(), pickup: false, active: true } });
  const startEdit = (b: Branch) => editStore.set({ isNew: false, coords: b.lat !== null ? `${b.lat}, ${b.lng}` : '', branch: structuredClone(b) });
  const unconnected = s.branches.filter((b) => b.active && b.pickup && !(b.loc && pickupLocs.has(b.loc)));
  const url = `${location.origin}${location.pathname}#/store/branches`;

  return (
    <div className="space-y-4">
      <Results items={[
        { label: tx('فروع منشورة', 'Published branches'), value: live.length },
        { label: tx('بإحداثيات', 'With coordinates'), value: live.filter((b) => b.lat !== null).length, hint: tx('الفرع بلا إحداثيات لا يدخل في «أقرب فرع»', 'A branch without coordinates is left out of “nearest branch”') },
        { label: tx('استلام عند الدفع', 'Pickup at checkout'), value: live.filter((b) => b.pickup && b.loc && pickupLocs.has(b.loc)).length },
        { label: tx('زيارات الصفحة', 'Page views'), value: log.shown.locator ?? 0, sim: true },
      ]} />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-4">
          <Card aria-labelledby="lc-br">
            <CardHeader id="lc-br" title={tx('الفروع', 'Branches')} action={<Button size="sm" onClick={startNew}><Plus className="size-4" aria-hidden="true" />{tx('أضف فرعًا', 'Add branch')}</Button>} />
            {s.branches.length === 0 ? (
              <EmptyState icon={<MapPin className="size-6" aria-hidden="true" />} title={tx('لا فروع بعد', 'No branches yet')} action={<Button onClick={startNew}><Plus className="size-4" aria-hidden="true" />{tx('أضف أول فرع', 'Add your first branch')}</Button>}>
                {tx('أضف فرعك بعنوانه وموقعه على الخريطة وأوقاته؛ تظهر صفحة «فروعنا» في متجرك فورًا.', 'Add a branch with its address, map location and hours; the “Our branches” page appears in your store at once.')}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-border px-5 pb-3">
                {s.branches.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-3 py-3" data-branch-row={b.id}>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">{b.name}{!b.active && <Badge>{tx('موقوف', 'Paused')}</Badge>}{b.lat === null && <Badge tone="amber">{tx('بلا إحداثيات', 'No coordinates')}</Badge>}{b.pickup && (b.loc && pickupLocs.has(b.loc) ? <Badge tone="green">{tx('استلام عند الدفع', 'Pickup at checkout')}</Badge> : <Badge tone="amber">{tx('الاستلام غير مربوط', 'Pickup not connected')}</Badge>)}</p>
                      <p className="truncate text-xs text-muted">{[b.district, b.city].filter(Boolean).join('، ')}{b.phone && <> · <bdi dir="ltr">{b.phone}</bdi></>}</p>
                    </div>
                    <Switch checked={b.active} label={tx(`إظهار ${b.name} في المتجر`, `Show ${b.name} in the store`)} onChange={(v) => write(s.branches.map((x) => (x.id === b.id ? { ...x, active: v } : x)), v ? { ar: `أظهر الفرع ${b.name}`, en: `Showed branch ${b.name}` } : { ar: `أخفى الفرع ${b.name}`, en: `Hid branch ${b.name}` })} />
                    <Button size="sm" variant="ghost" onClick={() => startEdit(b)} aria-label={tx(`عدّل ${b.name}`, `Edit ${b.name}`)}><Pencil className="size-4" aria-hidden="true" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => setDel(b)} aria-label={tx(`احذف ${b.name}`, `Delete ${b.name}`)}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card aria-labelledby="lc-pk">
            <CardHeader id="lc-pk" title={tx('الاستلام من الفرع', 'Pickup from a branch')} hint={<InfoHint>{tx('الاستلام يعمل من طرق الشحن في متجرك. الفرع يظهر «استلام عند الدفع» فقط إن كان موقع طريقة استلام مفعّلة.', 'Pickup runs from your store’s shipping methods. A branch shows “pickup at checkout” only when it is the location of an active pickup method.')}</InfoHint>}
              action={<LinkButton size="sm" variant="secondary" href={link('/dashboard/settings/shipping', { tab: 'methods' })}>{tx('طرق الشحن', 'Shipping methods')}</LinkButton>} />
            <div className="space-y-3 px-5 pb-5 text-sm">
              {pickupMethods.length === 0 ? <p className="text-muted">{tx('لا طريقة استلام في إعدادات الشحن.', 'No pickup method in shipping settings.')}</p> : (
                <ul className="space-y-2">{pickupMethods.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2">
                    <span className="min-w-0">{m.name[lang]} · <span className="text-muted">{locs.find((l) => l.id === m.pickupLoc)?.name[lang] ?? '—'}</span></span>
                    {m.on && m.pickupLoc && !pickupLocs.has(m.pickupLoc) ? <Badge tone="amber">{tx('الموقع لا يسمح بالاستلام', 'Location doesn’t allow pickup')}</Badge> : <Badge tone={m.on ? 'green' : 'gray'}>{m.on ? tx('مفعّلة في الدفع', 'On at checkout') : tx('غير مفعّلة', 'Off')}</Badge>}
                  </li>
                ))}</ul>
              )}
              {unconnected.length > 0 && <Alert tone="warn" title={tx('فروع فيها استلام غير مربوط بالدفع', 'Branches with pickup not connected to checkout')}>
                {tx(`${unconnected.map((b) => b.name).join('، ')}: اربط كل فرع بموقع المخزون الخاص به، واسمح بالاستلام في ذلك الموقع (المخزون ← المواقع)، وفعّل طريقة استلام له من إعدادات الشحن. حتى ذلك لا نَعِد العميل بالاستلام.`, `${unconnected.map((b) => b.name).join(', ')}: link each branch to its inventory location allow pickup at that location (Inventory → Locations), and turn on a pickup method for it in shipping settings. Until then we don’t promise pickup to shoppers.`)}
              </Alert>}
            </div>
          </Card>

          <Card aria-labelledby="lc-pg">
            <CardHeader id="lc-pg" title={tx('صفحة الفروع', 'Branches page')} action={<LinkButton size="sm" variant="secondary" href={link('/store/branches')} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح الصفحة', 'Open page')}</LinkButton>} />
            <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
              <Field label={tx('العنوان بالعربية', 'Title in Arabic')} error={!page.draft.title.ar.trim() ? tx('اكتب عنوانًا', 'Enter a title') : null}>{(p) => <Input {...p} value={page.draft.title.ar} onChange={(e) => page.set({ title: { ...page.draft.title, ar: e.target.value } })} />}</Field>
              <Field label={tx('العنوان بالإنجليزية', 'Title in English')} error={!page.draft.title.en.trim() ? tx('اكتب عنوانًا', 'Enter a title') : null}>{(p) => <Input {...p} dir="ltr" value={page.draft.title.en} onChange={(e) => page.set({ title: { ...page.draft.title, en: e.target.value } })} />}</Field>
              <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 sm:col-span-2"><span className="text-sm font-medium text-fg">{tx('رابط في تذييل المتجر', 'Link in the store footer')}</span><Switch checked={page.draft.footer} onChange={(v) => page.set({ footer: v })} label={tx('رابط في تذييل المتجر', 'Link in the store footer')} /></label>
              <div className="flex min-w-0 items-center gap-2 sm:col-span-2">
                <bdi dir="ltr" className="min-w-0 flex-1 truncate rounded-lg bg-surface-2 px-3 py-2 text-xs text-muted">{url}</bdi>
                <Button size="sm" variant="secondary" onClick={async () => { try { await navigator.clipboard.writeText(url); toast({ tone: 'ok', text: tx('نُسخ الرابط', 'Link copied') }); } catch { toast({ tone: 'bad', text: tx('تعذّر النسخ', 'Couldn’t copy') }); } }}><Copy className="size-4" aria-hidden="true" />{tx('انسخ', 'Copy')}</Button>
              </div>
            </div>
          </Card>
        </div>
        <div className="min-w-0 lg:sticky lg:top-20">
          <PreviewFrame page={page.draft.title[lang]} note={tx('الحالة «مفتوح الآن» محسوبة بتوقيت الرياض.', '“Open now” uses Riyadh time.')}>
            {live.length === 0 ? <p className="py-10 text-center text-sm text-muted">{tx('أضف فرعًا ظاهرًا ليظهر هنا.', 'Add a visible branch to see it here.')}</p> : (
              <div className="space-y-3">{live.slice(0, 2).map((b) => <BranchCard key={b.id} b={b} now={now} preview pickupInCheckout={!!b.loc && pickupLocs.has(b.loc)} />)}
                {live.length > 2 && <p className="text-center text-xs text-muted">{tx(`و${live.length - 2} فروع أخرى`, `and ${live.length - 2} more`)}</p>}</div>
            )}
          </PreviewFrame>
        </div>
      </div>
      {edit && <BranchForm edit={edit} all={s.branches} onSave={(b, isNew) => {
        write(isNew ? [...s.branches, b] : s.branches.map((x) => (x.id === b.id ? b : x)), isNew ? { ar: `أضاف الفرع ${b.name}`, en: `Added branch ${b.name}` } : { ar: `عدّل الفرع ${b.name}`, en: `Edited branch ${b.name}` });
        editStore.set(null);
        toast({ tone: 'ok', text: tx('حُفظ الفرع ويظهر في صفحة الفروع.', 'Branch saved; it shows on the branches page.') });
      }} />}
      {del && <Modal title={tx(`حذف ${del.name}؟`, `Delete ${del.name}?`)} description={tx('يختفي من صفحة الفروع. لا يؤثر على المخزون ولا على طرق الشحن.', 'It disappears from the branches page. Inventory and shipping methods are not affected.')} onClose={() => setDel(null)}
        footer={<><Button variant="secondary" onClick={() => setDel(null)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={() => { write(s.branches.filter((x) => x.id !== del.id), { ar: `حذف الفرع ${del.name}`, en: `Deleted branch ${del.name}` }); setDel(null); }}>{tx('احذف', 'Delete')}</Button></>} />}
      <SaveBar dirty={page.dirty} error={page.errs.length ? tx('اكتب عنوان الصفحة باللغتين', 'Enter the page title in both languages') : undefined} onSave={page.save} onDiscard={page.discard} />
    </div>
  );
}

function BranchForm({ edit, all, onSave }: { edit: Edit; all: Branch[]; onSave: (b: Branch, isNew: boolean) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const locs = locationsStore.use().filter((l) => l.active);
  const b = edit.branch;
  const [tried, setTried] = useState(false);
  const set = (p: Partial<Branch>) => editStore.set({ ...edit, branch: { ...b, ...p } });
  const parsed = edit.coords.trim() ? parseCoords(edit.coords) : null;
  const coordErr = parsed && 'error' in parsed ? parsed.error : null;
  const errs = branchErrors(b, all, locs.map((l) => l.id));
  useUnsaved(true, { ar: 'فرع لم يُحفظ', en: 'An unsaved branch' });
  const days = lang === 'ar' ? DAY_AR : DAY_EN;
  const setDay = (i: number, d: Week[number]) => set({ hours: b.hours.map((x, j) => (j === i ? d : x)) });
  const cErr: Record<CoordError, string> = {
    empty: '', short: tx('الرابط المختصر لا يحوي الإحداثيات. افتحه في المتصفح وانسخ الرابط الطويل، أو اضغط مطولًا على الموقع في خرائط Google وانسخ الإحداثيات.', 'Short links don’t carry coordinates. Open it in the browser and copy the long link, or long-press the spot in Google Maps and copy the coordinates.'),
    notFound: tx('لم نجد إحداثيات في النص. الصق رابط Google Maps الكامل أو «24.7136, 46.6753».', 'No coordinates found. Paste the full Google Maps link or “24.7136, 46.6753”.'),
    range: tx('الإحداثيات خارج النطاق (خط العرض أولًا ثم خط الطول).', 'Coordinates out of range (latitude first, then longitude).'),
  };
  const e = (k: BranchError) => tried && errs.includes(k);
  const save = () => {
    setTried(true);
    if (errs.length || coordErr) return;
    onSave({ ...b, name: b.name.trim(), city: b.city.trim(), district: b.district.trim(), address: b.address.trim(), phone: b.phone.trim(), loc: b.pickup ? b.loc : undefined }, edit.isNew);
  };
  return (
    <Modal size="lg" title={edit.isNew ? tx('فرع جديد', 'New branch') : tx(`تعديل ${b.name}`, `Edit ${b.name}`)} onClose={() => editStore.set(null)}
      footer={<><Button variant="secondary" onClick={() => editStore.set(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={save}>{tx('احفظ الفرع', 'Save branch')}</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tx('اسم الفرع', 'Branch name')} error={e('name') ? tx('اكتب اسم الفرع', 'Enter the branch name') : e('taken') ? tx('يوجد فرع بالاسم نفسه', 'A branch already has this name') : null}>{(p) => <Input {...p} value={b.name} onChange={(ev) => set({ name: ev.target.value })} />}</Field>
        <Field label={tx('المدينة', 'City')} error={e('city') ? tx('اكتب المدينة', 'Enter the city') : null}>{(p) => <Input {...p} value={b.city} onChange={(ev) => set({ city: ev.target.value })} />}</Field>
        <Field label={tx('الحي', 'District')} optional>{(p) => <Input {...p} value={b.district} onChange={(ev) => set({ district: ev.target.value })} />}</Field>
        <Field label={tx('الهاتف', 'Phone')} optional error={e('phone') ? tx('رقم هاتف غير صحيح', 'Invalid phone number') : null}>{(p) => <Input {...p} dir="ltr" inputMode="tel" value={b.phone} onChange={(ev) => set({ phone: ev.target.value })} />}</Field>
        <Field className="sm:col-span-2" label={tx('العنوان', 'Address')} optional>{(p) => <Input {...p} value={b.address} onChange={(ev) => set({ address: ev.target.value })} />}</Field>
        <Field className="sm:col-span-2" label={tx('الموقع على الخريطة', 'Map location')} optional error={coordErr && coordErr !== 'empty' ? cErr[coordErr] : null}
          hint={parsed && !('error' in parsed) ? <span className="text-emerald-700 dark:text-emerald-300">{tx('الإحداثيات', 'Coordinates')}: <bdi dir="ltr">{parsed.lat}, {parsed.lng}</bdi></span> : tx('الصق رابط الموقع من Google Maps أو الإحداثيات', 'Paste the Google Maps link or the coordinates')}>
          {(p) => <Input {...p} dir="ltr" placeholder="https://www.google.com/maps/place/…  /  24.7136, 46.6753" value={edit.coords} onChange={(ev) => { const v = ev.target.value; const r = v.trim() ? parseCoords(v) : null; editStore.set({ ...edit, coords: v, branch: { ...b, ...(r && !('error' in r) ? { lat: r.lat, lng: r.lng } : !v.trim() ? { lat: null, lng: null } : {}) } }); }} />}
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="flex w-full items-center justify-between gap-2 text-[13px] font-semibold text-fg">{tx('أوقات العمل (بتوقيت الرياض)', 'Opening hours (Riyadh time)')}
          <Button size="sm" variant="ghost" onClick={() => set({ hours: b.hours.map(() => b.hours[0].map((x) => ({ ...x }))) })}>{tx('طبّق الأحد على الكل', 'Copy Sunday to all')}</Button></legend>
        {e('hours') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('تحقق من الأوقات: الفتح والإغلاق مختلفان وبصيغة 24 ساعة.', 'Check the hours: opening and closing differ, in 24-hour format.')}</p>}
        <ul className="divide-y divide-border rounded-xl border border-border">
          {b.hours.map((d, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <span className="w-20 shrink-0 text-sm text-fg">{days[i]}</span>
              <Checkbox checked={d.length > 0} label={tx(`${days[i]} مفتوح`, `${days[i]} open`)} onChange={(on) => setDay(i, on ? [{ open: '09:00', close: '22:00' }] : [])} />
              {d.length === 0 ? <span className="text-xs text-muted">{tx('مغلق', 'Closed')}</span> : d.map((sh, k) => (
                <span key={k} className="flex items-center gap-1">
                  <Input type="time" aria-label={tx(`${days[i]} يفتح`, `${days[i]} opens`)} className="h-9 w-[6.5rem] px-2" dir="ltr" value={sh.open} onChange={(ev) => setDay(i, d.map((x, j) => (j === k ? { ...x, open: ev.target.value } : x)))} />
                  <span className="text-muted">–</span>
                  <Input type="time" aria-label={tx(`${days[i]} يغلق`, `${days[i]} closes`)} className="h-9 w-[6.5rem] px-2" dir="ltr" value={sh.close} onChange={(ev) => setDay(i, d.map((x, j) => (j === k ? { ...x, close: ev.target.value } : x)))} />
                </span>
              ))}
              {d.length === 1 && <Button size="sm" variant="ghost" onClick={() => setDay(i, [...d, { open: '16:00', close: '23:00' }])}>{tx('+ فترة', '+ shift')}</Button>}
              {d.length === 2 && <Button size="sm" variant="ghost" onClick={() => setDay(i, d.slice(0, 1))}>{tx('− فترة', '− shift')}</Button>}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{tx('إغلاق قبل الفتح يعني بعد منتصف الليل (مثل 16:00–02:00).', 'Closing before opening means after midnight (e.g. 16:00–02:00).')}</p>
      </fieldset>
      <div className="space-y-3 rounded-xl bg-surface-2 p-3">
        <label className="flex items-center justify-between gap-3"><span className="text-sm font-medium text-fg">{tx('يُستلم منه الطلب', 'Orders can be collected here')}</span><Switch checked={b.pickup} onChange={(v) => set({ pickup: v })} label={tx('يُستلم منه الطلب', 'Orders can be collected here')} /></label>
        {b.pickup && (
          <Field label={tx('موقع المخزون لهذا الفرع', 'This branch’s inventory location')} error={e('loc') ? tx('الموقع لم يعد موجودًا', 'That location no longer exists') : null} hint={tx('الاستلام عند الدفع يعمل عبر طريقة استلام لهذا الموقع في إعدادات الشحن.', 'Checkout pickup works through a pickup method for this location in shipping settings.')}>
            {(p) => <Select {...p} value={b.loc ?? ''} onChange={(ev) => set({ loc: ev.target.value || undefined })}>
              <option value="">{tx('غير مربوط', 'Not linked')}</option>
              {locs.map((l) => <option key={l.id} value={l.id}>{l.name[lang]}{l.pickup ? '' : tx(' (الاستلام غير مفعّل للموقع)', ' (pickup off for this location)')}</option>)}
            </Select>}
          </Field>
        )}
      </div>
      <label className={cn('flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-3')}><span className="text-sm font-medium text-fg">{tx('ظاهر في المتجر', 'Visible in the store')}</span><Switch checked={b.active} onChange={(v) => set({ active: v })} label={tx('ظاهر في المتجر', 'Visible in the store')} /></label>
    </Modal>
  );
}
