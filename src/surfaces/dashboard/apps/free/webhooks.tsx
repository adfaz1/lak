// Webhooks (`#/dashboard/apps/free/webhooks?status=&ep=`): endpoints (https only) with the events they receive and a
// signing secret; a sample of each event's body built from the store's real records with its signature header; and a
// delivery log with retries. Events fire when orders, products or customers change while the app is on. Delivery is
// simulated: nothing leaves the browser (the review panel's «fail bulk actions» switch simulates a failing receiver).
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Copy, Eye, EyeOff, KeyRound, Pencil, Plus, RefreshCw, Send, Trash2, Webhook, XCircle } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { currentActor, customersStore, logAction, ordersStore, productsStore, settingsStore, testStore } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Ref, cn, useTx } from '../../../../ds/ui';
import { Alert, Checkbox, Field, FilterChip, Input, Modal, Select, Simulated, Switch, useToast } from '../../../../ds/kit';
import { freeAppsStore, isOn, saveAppSettings, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates } from './store-kit';
import { Stat, Stats } from './integrations-ui';
import { deliver, deliveriesStore, retry } from './webhooks-runtime';
import {
  EVENTS, EVENT_LABEL, MAX_ENDPOINTS, WEBHOOK_DEFAULTS, eventBody, maskSecret, newSecret, nextEndpointId, nextRetry, sampleEvent, sign, signatureHeader, urlError,
  type Endpoint, type EventType, type WebhookSettings,
} from './webhooks-model';

const URL_ERR = {
  empty: ['اكتب العنوان', 'Enter the address'], format: ['عنوان غير صحيح', 'Not a valid address'], https: ['يجب أن يبدأ بـ https://', 'Must start with https://'],
  private: ['عنوان داخلي لا يصل إليه الإنترنت', 'An internal address the internet can’t reach'], long: ['حتى ٣٠٠ حرف', 'Up to 300 characters'], taken: ['العنوان مضاف مسبقًا', 'Already added'],
} as const;

export default function Webhooks({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const apps = freeAppsStore.use();
  const s = settingsOf<WebhookSettings>(apps, id, WEBHOOK_DEFAULTS);
  const on = isOn(apps, id);
  const deliveries = deliveriesStore.use();
  const failSim = testStore.use().failBulk;
  const [edit, setEdit] = useState<Endpoint | null>(null);
  const [tried, setTried] = useState(false);
  const [reveal, setReveal] = useState<string | null>(null);
  const [del, setDel] = useState<Endpoint | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const by = currentActor().name;
  const put = (endpoints: Endpoint[]) => saveAppSettings(id, { endpoints });

  const statusF = route.query.get('status') ?? '';
  const epF = route.query.get('ep') ?? '';
  const setQ = (patch: Record<string, string | undefined>) => replace(link('/dashboard/apps/free/webhooks', { status: statusF || undefined, ep: epF || undefined, ...patch }));
  const mine = deliveries.filter((d) => s.endpoints.some((e) => e.id === d.endpoint));
  const shown = mine.filter((d) => (!statusF || d.status === statusF) && (!epF || d.endpoint === epF));
  const ok = mine.filter((d) => d.status === 'delivered').length;

  const err = edit ? urlError(edit.url, s.endpoints, edit.id || undefined) : null;
  const noEvents = !!edit && !edit.events.length;
  const saveEp = () => {
    setTried(true);
    if (!edit || err || noEvents) return;
    const isNew = !edit.id;
    const ep = { ...edit, id: edit.id || nextEndpointId(s.endpoints), url: edit.url.trim() };
    put(isNew ? [...s.endpoints, ep] : s.endpoints.map((x) => (x.id === ep.id ? ep : x)));
    logAction('apps', isNew ? { ar: `أضاف عنوان ويب هوك ${ep.url}`, en: `Added webhook endpoint ${ep.url}` } : { ar: `عدّل عنوان ويب هوك ${ep.url}`, en: `Edited webhook endpoint ${ep.url}` }, { target: ep.id });
    setEdit(null); setTried(false);
    toast({ tone: 'ok', text: isNew ? tx('أُضيف العنوان. انسخ المفتاح السري لنظامك.', 'Added. Copy the signing secret into your system.') : tx('حُفظ العنوان', 'Endpoint saved') });
    if (isNew) setReveal(ep.id);
  };
  const rotate = (e: Endpoint) => {
    put(s.endpoints.map((x) => (x.id === e.id ? { ...x, secret: newSecret() } : x)));
    logAction('apps', { ar: `جدّد المفتاح السري لـ ${e.url}`, en: `Rotated the signing secret for ${e.url}` }, { target: e.id });
    setReveal(e.id);
    toast({ tone: 'info', text: tx('مفتاح جديد. التوقيعات القادمة تستخدمه فقط.', 'New secret. Future signatures use it only.') });
  };
  const toggle = (e: Endpoint, v: boolean) => {
    put(s.endpoints.map((x) => (x.id === e.id ? { ...x, active: v } : x)));
    logAction('apps', v ? { ar: `فعّل ${e.url}`, en: `Enabled ${e.url}` } : { ar: `أوقف ${e.url}`, en: `Disabled ${e.url}` }, { target: e.id });
  };
  const test = (e: Endpoint, type: EventType) => {
    const ev = sampleEvent(type, ordersStore.get(), productsStore.get(), customersStore.get(), Date.now());
    if (!ev) { toast({ tone: 'bad', text: tx('لا بيانات من هذا النوع لإرسال مثال.', 'No record of this kind to send as a sample.') }); return; }
    const did = deliver(e, type, ev.data, true);
    setOpen(did);
    logAction('apps', { ar: `أرسل حدثًا تجريبيًا ${type} إلى ${e.url} (محاكاة)`, en: `Sent a test ${type} to ${e.url} (simulated)` }, { target: e.id });
  };
  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => toast({ tone: 'ok', text: tx('نُسخ', 'Copied') }), () => toast({ tone: 'bad', text: tx('تعذّر النسخ؛ حدّده وانسخه يدويًا', 'Couldn’t copy; select and copy it by hand') })); };

  return (
    <div className="space-y-4">
      <Card aria-labelledby="wh-res">
        <CardHeader id="wh-res" title={tx('النتائج', 'Results')} action={<Simulated />} hint={<InfoHint>{tx('الإرسال محاكاة: تُسجَّل كل محاولة بجسمها وتوقيعها دون أن تخرج من المتصفح.', 'Delivery is simulated: every attempt is logged with its body and signature without leaving the browser.')}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('عناوين مفعّلة', 'Active endpoints')} value={`${s.endpoints.filter((e) => e.active).length}/${s.endpoints.length}`} />
            <Stat label={tx('أحداث أُرسلت', 'Deliveries')} value={mine.length} />
            <Stat label={tx('وصلت', 'Delivered')} value={ok} tone={mine.length && ok === mine.length ? 'ok' : undefined} />
            <Stat label={tx('فشلت', 'Failed')} value={mine.length - ok} tone={mine.length - ok ? 'bad' : undefined} />
          </Stats>
          {failSim && <p className="mt-3 text-xs text-amber-800 dark:text-amber-300">{tx('وضع المراجعة: مفتاح «فشل الإجراءات» مفعّل، فيرد المستقبل بخطأ 500.', 'Review mode: “fail actions” is on, so the receiver answers 500.')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="wh-eps">
        <CardHeader id="wh-eps" title={tx('العناوين', 'Endpoints')} hint={tx('نرسل طلب POST بجسم JSON إلى كل عنوان عند وقوع الأحداث التي اخترتها.', 'We POST a JSON body to each endpoint when the events you chose happen.')}
          action={<Button size="sm" disabled={s.endpoints.length >= MAX_ENDPOINTS} onClick={() => { setEdit({ id: '', url: '', events: ['order.created', 'order.paid'], secret: newSecret(), active: true, createdAt: new Date().toISOString(), by, note: '' }); setTried(false); }}><Plus className="size-4" aria-hidden="true" />{tx('أضف عنوانًا', 'Add endpoint')}</Button>} />
        <div className="space-y-3 px-5 pb-5">
          {!on && <Alert tone="warn" title={tx('التطبيق موقوف: لا تُرسل أحداث حتى تشغّله.', 'The app is paused: no events are sent until you resume it.')} />}
          {!s.endpoints.length ? <EmptyState icon={<Webhook className="size-6" aria-hidden="true" />} title={tx('لا عناوين بعد', 'No endpoints yet')}>{tx('أضف عنوان نظامك (https) واختر الأحداث.', 'Add your system’s https address and pick events.')}</EmptyState> : (
            <ul className="space-y-3">
              {s.endpoints.map((e) => <EndpointCard key={e.id} e={e} shown={reveal === e.id} onReveal={() => setReveal(reveal === e.id ? null : e.id)} onCopy={copy} onRotate={() => rotate(e)} onToggle={(v) => toggle(e, v)} onEdit={() => { setEdit(e); setTried(false); }} onDelete={() => setDel(e)} onTest={(t) => test(e, t)} />)}
            </ul>
          )}
        </div>
      </Card>

      <SamplePreview endpoints={s.endpoints} />

      <Card aria-labelledby="wh-log">
        <CardHeader id="wh-log" title={tx('سجل الإرسال', 'Delivery log')} hint={tx(`إعادة المحاولة تلقائيًا بعد ${'١ و٥ و٣٠'} دقيقة، أو يدويًا من هنا.`, 'Automatic retries after 1, 5 and 30 minutes, or retry by hand here.')} />
        <div className="space-y-3 px-5 pb-5">
          <div className="flex flex-wrap gap-2">
            <FilterChip label={tx('الحالة', 'Status')} value={statusF} onChange={(v) => setQ({ status: v || undefined })} options={[{ value: 'delivered', label: tx('وصل', 'Delivered') }, { value: 'failed', label: tx('فشل', 'Failed') }]} />
            <FilterChip label={tx('العنوان', 'Endpoint')} value={epF} onChange={(v) => setQ({ ep: v || undefined })} options={s.endpoints.map((e) => ({ value: e.id, label: e.url.replace(/^https:\/\//, '') }))} />
          </div>
          {!mine.length ? <EmptyState icon={<Send className="size-6" aria-hidden="true" />} title={tx('لا أحداث مرسلة بعد', 'Nothing sent yet')}>{tx('أرسل حدثًا تجريبيًا، أو اطلب من المتجر لترى «طلب جديد» هنا.', 'Send a test, or place an order in the store to see “Order created” here.')}</EmptyState>
            : !shown.length ? <EmptyState title={tx('لا نتائج بهذا الفلتر', 'Nothing matches this filter')} action={<Button variant="secondary" onClick={() => setQ({ status: undefined, ep: undefined })}>{tx('امسح الفلاتر', 'Clear filters')}</Button>} /> : (
              <ul className="divide-y divide-border rounded-xl border border-border">
                {shown.slice(0, 50).map((d) => {
                  const ep = s.endpoints.find((x) => x.id === d.endpoint);
                  const last = d.attempts[d.attempts.length - 1];
                  const nr = nextRetry(d);
                  const exp = open === d.id;
                  return (
                    <li key={d.id} className="px-4 py-3 text-sm">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {d.status === 'delivered' ? <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" /> : <XCircle className="size-4 text-red-600" aria-hidden="true" />}
                        <Ref>{d.type}</Ref>{d.test && <Badge tone="gray">{tx('تجريبي', 'Test')}</Badge>}
                        <span className="min-w-0 truncate text-xs text-muted"><bdi dir="ltr">{ep?.url}</bdi></span>
                        <Badge tone={d.status === 'delivered' ? 'green' : 'red'}>{last.code}</Badge>
                        <span className="text-xs text-muted">{tx(`${d.attempts.length} محاولة`, `${d.attempts.length} attempt(s)`)} · <Ref>{last.ms}ms</Ref></span>
                        <span className="ms-auto flex items-center gap-1">
                          {d.status === 'failed' && <Button size="sm" variant="secondary" onClick={() => { retry(d.id, by); logAction('apps', { ar: `أعاد إرسال ${d.type}`, en: `Retried ${d.type}` }, { target: d.id }); }}><RefreshCw className="size-3.5" aria-hidden="true" />{tx('أعد المحاولة', 'Retry')}</Button>}
                          <Button size="sm" variant="ghost" aria-expanded={exp} onClick={() => setOpen(exp ? null : d.id)}>{exp ? tx('إخفاء', 'Hide') : tx('التفاصيل', 'Details')}</Button>
                        </span>
                      </div>
                      {d.status === 'failed' && nr && <p className="mt-1 text-xs text-muted">{tx('المحاولة التلقائية التالية', 'Next automatic retry')} <Ref>{new Date(nr).toISOString().slice(11, 16)}</Ref> UTC</p>}
                      {exp && (
                        <div className="mt-2 space-y-2">
                          <ul className="space-y-0.5 text-xs text-muted">{d.attempts.map((a, i) => <li key={i}><Ref>{a.at.slice(0, 19).replace('T', ' ')}</Ref> · {a.code} · {a.by === 'auto' ? tx('تلقائي', 'automatic') : a.by}</li>)}</ul>
                          <pre className="scrollbar-thin max-h-60 overflow-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-relaxed text-fg" dir="ltr">{`POST ${ep?.url ?? ''}\nContent-Type: application/json\nX-LAK-Event: ${d.type}\nX-LAK-Delivery: ${d.id}\nX-LAK-Signature: ${d.signature ?? '…'}\n\n${d.body}`}</pre>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
        </div>
      </Card>

      {edit && (
        <Modal size="lg" title={edit.id ? tx('تعديل العنوان', 'Edit endpoint') : tx('عنوان جديد', 'New endpoint')} onClose={() => setEdit(null)}
          footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={saveEp}>{tx('احفظ العنوان', 'Save endpoint')}</Button></>}>
          <Field label={tx('عنوان الاستقبال', 'Endpoint URL')} error={tried && err ? tx(URL_ERR[err][0], URL_ERR[err][1]) : null}>{(p) => <Input {...p} dir="ltr" inputMode="url" placeholder="https://example.com/lak/webhooks" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} />}</Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-fg">{tx('الأحداث', 'Events')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">{EVENTS.map((ev) => <label key={ev} className="flex cursor-pointer items-center gap-2 text-sm"><Checkbox label={EVENT_LABEL[ev][lang]} checked={edit.events.includes(ev)} onChange={(v) => setEdit({ ...edit, events: v ? EVENTS.filter((x) => x === ev || edit.events.includes(x)) : edit.events.filter((x) => x !== ev) })} /><span className="text-fg">{EVENT_LABEL[ev][lang]}</span><Ref>{ev}</Ref></label>)}</div>
            {tried && noEvents && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{tx('اختر حدثًا واحدًا على الأقل', 'Pick at least one event')}</p>}
          </fieldset>
          <Field label={tx('ملاحظة', 'Note')} optional>{(p) => <Input {...p} value={edit.note} placeholder={tx('نظام المخزون', 'Inventory system')} onChange={(e) => setEdit({ ...edit, note: e.target.value })} />}</Field>
          <p className="text-xs text-muted">{tx('بيانات الطلبات تتضمن اسم العميل ومدينته؛ أرسلها فقط لأنظمة تثق بها.', 'Order data includes the customer’s name and city; send it only to systems you trust.')}</p>
        </Modal>
      )}
      {del && (
        <Modal title={tx('حذف العنوان؟', 'Delete endpoint?')} description={<bdi dir="ltr">{del.url}</bdi>} onClose={() => setDel(null)}
          footer={<><Button variant="secondary" onClick={() => setDel(null)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={() => { put(s.endpoints.filter((x) => x.id !== del.id)); deliveriesStore.set((all) => all.filter((d) => d.endpoint !== del.id)); logAction('apps', { ar: `حذف عنوان ويب هوك ${del.url}`, en: `Deleted webhook endpoint ${del.url}` }, { target: del.id }); setDel(null); }}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button></>}>
          <p className="text-sm text-muted">{tx('تتوقف الأحداث فورًا ويُحذف سجل إرساله.', 'Events stop at once and its delivery log is removed.')}</p>
        </Modal>
      )}
    </div>
  );
}

function EndpointCard({ e, shown, onReveal, onCopy, onRotate, onToggle, onEdit, onDelete, onTest }: {
  e: Endpoint; shown: boolean; onReveal: () => void; onCopy: (t: string) => void; onRotate: () => void; onToggle: (v: boolean) => void; onEdit: () => void; onDelete: () => void; onTest: (t: EventType) => void;
}) {
  const tx = useTx();
  const { lang } = useLang();
  const [t, setT] = useState<EventType>(e.events[0] ?? 'order.created');
  return (
    <li className={cn('space-y-3 rounded-xl border p-4', e.active ? 'border-border' : 'border-dashed border-border opacity-80')}>
      <div className="flex flex-wrap items-center gap-3">
        <Switch checked={e.active} onChange={onToggle} label={tx(`تفعيل ${e.url}`, `Enable ${e.url}`)} />
        <bdi dir="ltr" className="min-w-0 flex-1 break-all text-sm font-semibold text-fg">{e.url}</bdi>
        <span className="flex gap-1"><Button size="sm" variant="ghost" onClick={onEdit}><Pencil className="size-3.5" aria-hidden="true" />{tx('عدّل', 'Edit')}</Button><Button size="sm" variant="ghost" onClick={onDelete}><Trash2 className="size-3.5" aria-hidden="true" />{tx('احذف', 'Delete')}</Button></span>
      </div>
      {e.note && <p className="text-xs text-muted">{e.note}</p>}
      <div className="flex flex-wrap gap-1.5">{e.events.map((ev) => <Badge key={ev} tone="sky">{EVENT_LABEL[ev][lang]}</Badge>)}</div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <KeyRound className="size-4 text-muted" aria-hidden="true" /><span className="text-muted">{tx('المفتاح السري', 'Signing secret')}</span>
        <code className="break-all rounded bg-surface-2 px-1.5 py-0.5 text-fg" dir="ltr">{shown ? e.secret : maskSecret(e.secret)}</code>
        <Button size="sm" variant="ghost" onClick={onReveal} aria-label={shown ? tx('إخفاء المفتاح', 'Hide secret') : tx('إظهار المفتاح', 'Show secret')}>{shown ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}</Button>
        <Button size="sm" variant="ghost" onClick={() => onCopy(e.secret)}><Copy className="size-3.5" aria-hidden="true" />{tx('انسخ', 'Copy')}</Button>
        <Button size="sm" variant="ghost" onClick={onRotate}><RefreshCw className="size-3.5" aria-hidden="true" />{tx('جدّد', 'Rotate')}</Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select aria-label={tx('الحدث التجريبي', 'Test event')} className="h-9 w-48 text-sm" value={t} onChange={(ev) => setT(ev.target.value as EventType)}>{EVENTS.map((ev) => <option key={ev} value={ev}>{EVENT_LABEL[ev][lang]}</option>)}</Select>
        <Button size="sm" variant="secondary" onClick={() => onTest(t)} disabled={!e.active}><Send className="size-3.5" aria-hidden="true" />{tx('أرسل حدثًا تجريبيًا', 'Send test event')}</Button>
      </div>
    </li>
  );
}

function SamplePreview({ endpoints }: { endpoints: Endpoint[] }) {
  const tx = useTx();
  const { lang } = useLang();
  const [t, setT] = useState<EventType>('order.created');
  const orders = ordersStore.use(), products = productsStore.use(), customers = customersStore.use();
  const slug = settingsStore.use().domain.slug;
  const ev = useMemo(() => sampleEvent(t, orders, products, customers, Date.now()), [t, orders, products, customers]);
  const body = ev ? eventBody(slug, ev) : '';
  const secret = endpoints[0]?.secret ?? 'whsec_example';
  const ts = useMemo(() => Math.floor(Date.now() / 1000), [body]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sig, setSig] = useState('');
  useEffect(() => { let live = true; if (body) void sign(secret, ts, body).then((h) => { if (live) setSig(signatureHeader(ts, h)); }).catch(() => setSig('')); return () => { live = false; }; }, [secret, ts, body]);
  return (
    <Card aria-labelledby="wh-sample">
      <CardHeader id="wh-sample" title={tx('مثال على الحدث', 'Sample event')} hint={tx('من أحدث سجل حقيقي في متجرك. تحقق من التوقيع: HMAC-SHA256 للنص «الوقت.الجسم» بمفتاحك السري.', 'From the newest real record in your store. Verify: HMAC-SHA256 of “timestamp.body” with your secret.')} />
      <div className="space-y-3 px-5 pb-5">
        <Field label={tx('الحدث', 'Event')} className="w-56">{(p) => <Select {...p} value={t} onChange={(e) => setT(e.target.value as EventType)}>{EVENTS.map((x) => <option key={x} value={x}>{EVENT_LABEL[x][lang]}</option>)}</Select>}</Field>
        {!ev ? <p className="text-sm text-muted">{tx('لا سجل من هذا النوع في متجرك بعد.', 'No record of this kind in your store yet.')}</p>
          : <pre className="scrollbar-thin max-h-80 overflow-auto rounded-xl bg-surface-2 p-3 text-[11px] leading-relaxed text-fg" dir="ltr" data-testid="webhook-sample">{`POST ${endpoints[0]?.url ?? 'https://example.com/lak/webhooks'}\nContent-Type: application/json\nX-LAK-Event: ${t}\nX-LAK-Signature: ${sig || '…'}\n\n${body}`}</pre>}
        {!endpoints.length && <p className="text-xs text-muted">{tx('التوقيع هنا بمفتاح مثال؛ أضف عنوانًا ليُوقَّع بمفتاحه.', 'Signed with an example secret; add an endpoint to sign with its own.')}</p>}
      </div>
    </Card>
  );
}
