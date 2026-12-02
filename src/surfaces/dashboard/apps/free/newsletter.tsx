// Email newsletter (`#/dashboard/apps/free/newsletter`, `?c=<id>` opens one): a block editor (heading, text, product,
// button), audience = email-consenting customers or a saved segment of them, a live preview with the unsubscribe
// link, a test send to the store's own address, send now or schedule, and results. Sending, opens and clicks are
// simulated; orders are real orders placed after a visit through the newsletter's links.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, FlaskConical, Mail, Plus, Save, Send, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { customersStore, logAction, ordersStore, productsStore, settingsStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { Badge, Button, Card, CardHeader, EmptyState, Money, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Modal, Select, Simulated, Textarea, useToast } from '../../../../ds/kit';
import { useUnsaved } from '../../unsaved';
import { useSessionDraft } from '../../settings/drafts';
import { photoFor } from '../../../storefront/photos';
import { freeAppsStore, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import {
  NL_DEFAULTS, SUBJECT_MAX, campaignErrors, campaignOrders, dueCampaigns, engagement, newCampaign, nextBlockId, nextCampaignId, nlLink, recipientsOf, sendCampaign, unsubToken,
  type Block, type BlockKind, type Campaign, type CampaignError, type NewsletterSettings,
} from './newsletter-model';
import { campaignsStore, mkOrdersStore } from './marketing-state';
import { AppSaveBar, AppStates, Results, useAppDraft } from './store-kit';
import { useAudiences } from './marketing-ui';

const here = (c?: string) => link('/dashboard/apps/free/newsletter', c ? { c } : undefined);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Recipients of a campaign's audience now. */
function useReach() {
  const customers = customersStore.use();
  const aud = useAudiences();
  return (c: Pick<Campaign, 'audience'>) => recipientsOf(customers, c.audience.kind === 'segment' ? aud.matcher(`seg:${c.audience.id}`) ?? (() => false) : null);
}

export default function NewsletterScreen({ id }: { id: FreeAppId }) {
  const route = useRoute();
  const sel = route.query.get('c');
  const list = campaignsStore.use();
  const reachOf = useReach();
  // Scheduled newsletters go out when their time has come (checked while this screen is open).
  useEffect(() => {
    const tick = () => {
      const due = dueCampaigns(campaignsStore.get(), Date.now());
      if (!due.length) return;
      campaignsStore.set((l) => l.map((c) => (due.some((d) => d.id === c.id) ? sendCampaign(c, reachOf(c).reach.map((x) => x.id), Date.now()) : c)));
      logAction('apps', { ar: `أُرسلت ${due.length} نشرة مجدولة`, en: `Sent ${due.length} scheduled newsletter(s)` }, { target: 'newsletter' });
    };
    tick();
    const t = window.setInterval(tick, 20_000);
    return () => window.clearInterval(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const open = sel ? list.find((c) => c.id === sel) : undefined;
  return (
    <AppStates>
      {open ? (open.status === 'sent' ? <Report c={open} /> : <Editor key={open.id} saved={open} />) : <Home id={id} />}
    </AppStates>
  );
}

function Home({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const list = campaignsStore.use();
  const credited = mkOrdersStore.use();
  const orders = ordersStore.use().map((o) => ({ ref: o.ref, total: total(o) }));
  const sent = list.filter((c) => c.status === 'sent');
  const eng = sent.map(engagement);
  const ord = sent.map((c) => campaignOrders(c.id, credited, orders));
  const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
  const d = useAppDraft<NewsletterSettings>(id, NL_DEFAULTS, (x) => (!x.footer.ar.trim() || !x.footer.en.trim() ? ['footer'] : []));
  const storeName = settingsStore.use().store.name;
  const create = () => {
    const c = newCampaign(nextCampaignId(campaignsStore.get()), lang, 'me', Date.now());
    campaignsStore.set((l) => [c, ...l]);
    logAction('apps', { ar: `أنشأ مسودة نشرة ${c.id}`, en: `Created newsletter draft ${c.id}` }, { target: c.id });
    replace(here(c.id));
  };
  const status = (c: Campaign) => c.status === 'sent' ? <Badge tone="green">{tx('أُرسلت', 'Sent')}</Badge> : c.status === 'scheduled' ? <Badge tone="amber">{tx('مجدولة', 'Scheduled')}</Badge> : <Badge tone="gray">{tx('مسودة', 'Draft')}</Badge>;
  return (
    <div className="space-y-4">
      <Results items={[
        { label: tx('نشرات أُرسلت', 'Newsletters sent'), value: sent.length },
        { label: tx('فُتحت', 'Opened'), value: sum(eng.map((e) => e.opened)), sim: true, hint: tx('تقدير محاكى لكل مستلم', 'Simulated per recipient') },
        { label: tx('طلبات من الروابط', 'Orders from links'), value: sum(ord.map((o) => o.orders)), hint: tx('طلبات حقيقية بعد زيارة من رابط النشرة خلال ٧ أيام', 'Real orders after a visit from a newsletter link within 7 days') },
        { label: tx('مبيعاتها', 'Their sales'), value: <Money v={sum(ord.map((o) => o.revenue))} /> },
      ]} />
      <Card>
        <CardHeader id="nl-list" title={tx('النشرات', 'Newsletters')} action={<Button size="sm" onClick={create}><Plus className="size-4" aria-hidden="true" />{tx('نشرة جديدة', 'New newsletter')}</Button>} />
        {list.length === 0 ? <EmptyState icon={<Mail className="size-6" aria-hidden="true" />} title={tx('لا نشرات بعد', 'No newsletters yet')} action={<Button onClick={create}><Plus className="size-4" aria-hidden="true" />{tx('اكتب أول نشرة', 'Write your first one')}</Button>}>{tx('اكتبها بالكتل، عاينها، جرّبها على بريدك، ثم أرسلها.', 'Build it from blocks, preview, test on your own email, then send.')}</EmptyState> : (
          <ul className="divide-y divide-border px-5 pb-3">
            {list.map((c) => {
              const e = engagement(c);
              return (
                <li key={c.id}>
                  <a href={here(c.id)} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-surface-2">
                    <Ref>{c.id}</Ref>
                    <span className="min-w-0 flex-1 truncate font-medium text-fg">{c.name}</span>
                    {c.status === 'sent' && <span className="text-xs text-muted">{tx(`${e.sent} مستلم · ${e.opened} فتح`, `${e.sent} recipients · ${e.opened} opened`)}</span>}
                    {status(c)}
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader id="nl-set" title={tx('المرسل والتذييل', 'Sender and footer')} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('اسم المرسل', 'From name')} hint={tx(`فارغ = ${storeName}`, `Empty = ${storeName}`)}>{(p) => <Input {...p} value={d.draft.fromName} onChange={(e) => d.set({ fromName: e.target.value })} maxLength={40} />}</Field>
          <div className="hidden sm:block" />
          <Field label={tx('التذييل بالعربية', 'Footer (Arabic)')} error={!d.draft.footer.ar.trim() ? tx('مطلوب', 'Required') : null}>{(p) => <Textarea {...p} dir="rtl" value={d.draft.footer.ar} onChange={(e) => d.set({ footer: { ...d.draft.footer, ar: e.target.value } })} />}</Field>
          <Field label={tx('التذييل بالإنجليزية', 'Footer (English)')} error={!d.draft.footer.en.trim() ? tx('مطلوب', 'Required') : null}>{(p) => <Textarea {...p} dir="ltr" value={d.draft.footer.en} onChange={(e) => d.set({ footer: { ...d.draft.footer, en: e.target.value } })} />}</Field>
          <p className="text-xs text-muted sm:col-span-2">{tx('رابط إلغاء الاشتراك يُضاف تلقائيًا لكل رسالة ولا يمكن حذفه.', 'An unsubscribe link is added to every email automatically and can’t be removed.')}</p>
        </div>
      </Card>
      <AppSaveBar d={d} error={tx('اكتب التذييل باللغتين', 'Write the footer in both languages')} />
    </div>
  );
}

function Editor({ saved }: { saved: Campaign }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const store = settingsStore.use().store;
  const products = productsStore.use().filter((p) => p.status === 'active');
  const allProducts = productsStore.use();
  const aud = useAudiences();
  const reachOf = useReach();
  const [c, setC, clear] = useSessionDraft<Campaign>(`nl.${saved.id}`, saved);
  const dirty = !same(c, saved);
  useUnsaved(dirty, { ar: `النشرة ${saved.id}`, en: `Newsletter ${saved.id}` });
  const [tried, setTried] = useState(false);
  const [dialog, setDialog] = useState<'send' | 'test' | 'delete' | null>(null);
  const [when, setWhen] = useState<'now' | 'later'>(saved.status === 'scheduled' ? 'later' : 'now');
  const [at, setAt] = useState(saved.scheduledAt ? new Date(saved.scheduledAt - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '');
  const reach = reachOf(c);
  const atMs = when === 'later' && at ? new Date(at).getTime() : undefined;
  const errs = campaignErrors({ ...c, status: 'draft', scheduledAt: when === 'later' ? atMs ?? 0 : undefined }, { productIds: allProducts.map((p) => p.id), reach: reach.reach.length, now: Date.now() });
  const errText: Record<CampaignError, string> = {
    name: tx('سمِّ النشرة', 'Name the newsletter'), subject: tx('اكتب العنوان', 'Write the subject'), subjectLong: tx(`العنوان أطول من ${SUBJECT_MAX} حرفًا`, `Subject over ${SUBJECT_MAX} characters`), empty: tx('أضف كتلة واحدة على الأقل', 'Add at least one block'),
    blockText: tx('كتلة نصها فارغ', 'A block has no text'), product: tx('اختر المنتج في كتلة المنتج', 'Choose the product in the product block'), path: tx('رابط الزر غير صالح', 'The button link isn’t valid'),
    nobody: tx('لا مستلمين في هذا الجمهور', 'No recipients in this audience'), when: tx('اختر وقتًا قادمًا', 'Pick a future time'), tooMany: tx('كتل كثيرة جدًا', 'Too many blocks'),
  };
  const set = (p: Partial<Campaign>) => setC({ ...c, ...p, updatedAt: Date.now() });
  const setBlock = (bid: string, p: Partial<Block>) => set({ blocks: c.blocks.map((b) => (b.id === bid ? { ...b, ...p } : b)) });
  const move = (i: number, d: -1 | 1) => { const b = [...c.blocks]; const [x] = b.splice(i, 1); b.splice(i + d, 0, x); set({ blocks: b }); };
  const add = (kind: BlockKind) => set({ blocks: [...c.blocks, { id: nextBlockId(c.blocks), kind, text: kind === 'button' ? (c.lang === 'ar' ? 'تسوّق الآن' : 'Shop now') : '', ...(kind === 'button' ? { path: '/' } : {}), ...(kind === 'product' ? { productId: products[0]?.id } : {}) }] });
  const saveDraft = () => {
    campaignsStore.set((l) => l.map((x) => (x.id === c.id ? c : x)));
    clear();
    logAction('apps', { ar: `حفظ النشرة ${c.id}`, en: `Saved newsletter ${c.id}` }, { target: c.id });
    toast({ tone: 'ok', text: tx('حُفظت المسودة', 'Draft saved') });
  };
  const test = () => {
    const next = { ...c, tests: [{ to: store.email, at: Date.now() }, ...c.tests].slice(0, 5) };
    campaignsStore.set((l) => l.map((x) => (x.id === c.id ? next : x)));
    setC(next);
    logAction('apps', { ar: `أرسل تجربة النشرة ${c.id} إلى ${store.email}`, en: `Sent a test of ${c.id} to ${store.email}` }, { target: c.id });
    toast({ tone: 'ok', text: tx(`وصلت التجربة إلى ${store.email} (محاكاة)`, `Test sent to ${store.email} (simulated)`) });
    setDialog(null);
  };
  const send = () => {
    const now = Date.now();
    const next = atMs ? { ...c, status: 'scheduled' as const, scheduledAt: atMs } : sendCampaign(c, reach.reach.map((x) => x.id), now);
    campaignsStore.set((l) => l.map((x) => (x.id === c.id ? next : x)));
    clear();
    logAction('apps', atMs ? { ar: `جدول النشرة ${c.id} لـ${reach.reach.length} مستلمًا`, en: `Scheduled newsletter ${c.id} to ${reach.reach.length} recipients` } : { ar: `أرسل النشرة ${c.id} لـ${reach.reach.length} مستلمًا`, en: `Sent newsletter ${c.id} to ${reach.reach.length} recipients` }, { target: c.id });
    toast({ tone: 'ok', text: atMs ? tx('جُدولت النشرة', 'Newsletter scheduled') : tx(`أُرسلت النشرة لـ${reach.reach.length} (محاكاة)`, `Sent to ${reach.reach.length} (simulated)`) });
    setDialog(null);
  };
  const unschedule = () => { campaignsStore.set((l) => l.map((x) => (x.id === c.id ? { ...x, status: 'draft', scheduledAt: undefined } : x))); clear(); setWhen('now'); logAction('apps', { ar: `ألغى جدولة ${c.id}`, en: `Unscheduled ${c.id}` }, { target: c.id }); };
  const remove = () => { campaignsStore.set((l) => l.filter((x) => x.id !== c.id)); clear(); logAction('apps', { ar: `حذف المسودة ${c.id}`, en: `Deleted draft ${c.id}` }, { target: c.id }); replace(here()); };
  const audKey = c.audience.kind === 'segment' ? `seg:${c.audience.id}` : 'all';
  const blockLabel: Record<BlockKind, string> = { heading: tx('عنوان', 'Heading'), text: tx('نص', 'Text'), product: tx('منتج', 'Product'), button: tx('زر', 'Button') };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <a href={here()} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('← كل النشرات', '← All newsletters')}</a>
        <Ref>{c.id}</Ref>{saved.status === 'scheduled' && <Badge tone="amber">{tx('مجدولة', 'Scheduled')}</Badge>}
      </div>
      {saved.status === 'scheduled' && <Alert tone="info" title={tx('النشرة مجدولة', 'This newsletter is scheduled')} action={<Button size="sm" variant="secondary" onClick={unschedule}>{tx('ألغِ الجدولة', 'Unschedule')}</Button>}>{new Date(saved.scheduledAt!).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { timeZone: 'Asia/Riyadh', dateStyle: 'medium', timeStyle: 'short' })}</Alert>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader id="nl-basics" title={tx('الأساسيات', 'Basics')} />
            <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
              <Field label={tx('اسم داخلي', 'Internal name')} error={tried && errs.includes('name') ? errText.name : null}>{(p) => <Input {...p} value={c.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} />}</Field>
              <div><span className="mb-1.5 block text-sm font-medium text-fg">{tx('لغة النشرة', 'Language')}</span><Segmented label={tx('لغة النشرة', 'Language')} value={c.lang} onChange={(v) => set({ lang: v })} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} /></div>
              <Field className="sm:col-span-2" label={tx('عنوان الرسالة', 'Subject')} hint={`${[...c.subject].length}/${SUBJECT_MAX}`} error={tried && (errs.includes('subject') || errs.includes('subjectLong')) ? errText[errs.includes('subject') ? 'subject' : 'subjectLong'] : null}>
                {(p) => <Input {...p} dir={c.lang === 'ar' ? 'rtl' : 'ltr'} value={c.subject} onChange={(e) => set({ subject: e.target.value })} />}
              </Field>
              <Field className="sm:col-span-2" label={tx('الجمهور', 'Audience')} hint={tx(`يصل إلى ${reach.reach.length} · ${reach.noConsent} بلا موافقة على البريد لا يصلهم`, `Reaches ${reach.reach.length} · ${reach.noConsent} without email consent are left out`)} error={tried && errs.includes('nobody') ? errText.nobody : null}>
                {(p) => <Select {...p} value={audKey} onChange={(e) => set({ audience: e.target.value === 'all' ? { kind: 'consent' } : { kind: 'segment', id: e.target.value.slice(4) } })}>{aud.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}
              </Field>
            </div>
          </Card>
          <Card>
            <CardHeader id="nl-blocks" title={tx('المحتوى', 'Content')} />
            <ol className="space-y-3 px-5 pb-3">
              {c.blocks.map((b, i) => (
                <li key={b.id} className="rounded-xl border border-border p-3">
                  <div className="mb-2 flex items-center gap-1">
                    <Badge tone="brand">{blockLabel[b.kind]}</Badge>
                    <span className="flex-1" />
                    <Button size="sm" variant="ghost" aria-label={tx('لأعلى', 'Move up')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                    <Button size="sm" variant="ghost" aria-label={tx('لأسفل', 'Move down')} disabled={i === c.blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                    <Button size="sm" variant="ghost" aria-label={tx('احذف الكتلة', 'Remove block')} onClick={() => set({ blocks: c.blocks.filter((x) => x.id !== b.id) })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  </div>
                  {b.kind === 'heading' && <Input aria-label={blockLabel.heading} dir={c.lang === 'ar' ? 'rtl' : 'ltr'} value={b.text} onChange={(e) => setBlock(b.id, { text: e.target.value })} aria-invalid={tried && !b.text.trim()} />}
                  {b.kind === 'text' && <Textarea aria-label={blockLabel.text} dir={c.lang === 'ar' ? 'rtl' : 'ltr'} value={b.text} onChange={(e) => setBlock(b.id, { text: e.target.value })} aria-invalid={tried && !b.text.trim()} />}
                  {b.kind === 'product' && <Select aria-label={blockLabel.product} value={b.productId ?? ''} onChange={(e) => setBlock(b.id, { productId: e.target.value })}><option value="">{tx('اختر منتجًا', 'Choose a product')}</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name[lang]}</option>)}</Select>}
                  {b.kind === 'button' && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input aria-label={tx('نص الزر', 'Button text')} dir={c.lang === 'ar' ? 'rtl' : 'ltr'} value={b.text} onChange={(e) => setBlock(b.id, { text: e.target.value })} />
                      <Input aria-label={tx('يفتح في المتجر', 'Opens in the store')} dir="ltr" value={b.path ?? ''} onChange={(e) => setBlock(b.id, { path: e.target.value })} placeholder="/c/abayas" aria-invalid={tried && errs.includes('path')} />
                    </div>
                  )}
                </li>
              ))}
            </ol>
            {tried && (['empty', 'blockText', 'product', 'path', 'tooMany'] as CampaignError[]).filter((e) => errs.includes(e)).map((e) => <p key={e} className="px-5 pb-1 text-xs font-medium text-red-600 dark:text-red-400">{errText[e]}</p>)}
            <div className="flex flex-wrap gap-2 px-5 pb-5">
              {(['heading', 'text', 'product', 'button'] as BlockKind[]).map((k) => <Button key={k} size="sm" variant="secondary" onClick={() => add(k)}><Plus className="size-4" aria-hidden="true" />{blockLabel[k]}</Button>)}
            </div>
          </Card>
          <Card>
            <CardHeader id="nl-send" title={tx('الإرسال', 'Sending')} action={<Simulated />} />
            <div className="space-y-4 px-5 pb-5">
              <div className="flex flex-wrap items-end gap-3">
                <div><span className="mb-1.5 block text-sm font-medium text-fg">{tx('الموعد', 'When')}</span><Segmented label={tx('الموعد', 'When')} value={when} onChange={setWhen} options={[{ value: 'now', label: tx('الآن', 'Now') }, { value: 'later', label: tx('جدولة', 'Schedule') }]} /></div>
                {when === 'later' && <Field label={tx('التاريخ والوقت', 'Date and time')} error={tried && errs.includes('when') ? errText.when : null}>{(p) => <Input {...p} type="datetime-local" dir="ltr" value={at} onChange={(e) => setAt(e.target.value)} />}</Field>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={saveDraft} disabled={!dirty}><Save className="size-4" aria-hidden="true" />{tx('احفظ المسودة', 'Save draft')}</Button>
                <Button variant="secondary" onClick={() => { setTried(true); if (!errs.filter((e) => e !== 'nobody' && e !== 'when').length) setDialog('test'); }} disabled={!store.email}><FlaskConical className="size-4" aria-hidden="true" />{tx('أرسل تجربة لي', 'Send me a test')}</Button>
                <Button onClick={() => { setTried(true); if (!errs.length) setDialog('send'); }}>{when === 'later' ? <CalendarClock className="size-4" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}{when === 'later' ? tx('راجع وجدول', 'Review & schedule') : tx('راجع وأرسل', 'Review & send')}</Button>
                {saved.status === 'draft' && <Button variant="ghost" onClick={() => setDialog('delete')}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button>}
              </div>
              {tried && errs.length > 0 && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText[errs[0]]}</p>}
              {c.tests.length > 0 && <p className="text-xs text-muted">{tx('آخر تجربة إلى', 'Last test to')} <bdi dir="ltr">{c.tests[0].to}</bdi></p>}
            </div>
          </Card>
        </div>
        <div className="min-w-0 lg:sticky lg:top-20"><Preview c={c} sampleId={reach.reach[0]?.id} /></div>
      </div>
      {dialog === 'test' && (
        <Modal title={tx('رسالة تجربة', 'Test email')} description={tx('تصل إليك أنت، لا إلى العملاء.', 'It goes to you, not your customers.')} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={test}><FlaskConical className="size-4" aria-hidden="true" />{tx('أرسل التجربة', 'Send test')}</Button></>}>
          <p className="text-sm">{tx('إلى', 'To')}: <bdi dir="ltr" className="font-semibold">{store.email}</bdi></p>
        </Modal>
      )}
      {dialog === 'send' && (
        <Modal title={atMs ? tx('تأكيد الجدولة', 'Confirm schedule') : tx('تأكيد الإرسال', 'Confirm sending')} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={send}><Send className="size-4" aria-hidden="true" />{atMs ? tx('جدول', 'Schedule') : tx(`أرسل لـ${reach.reach.length}`, `Send to ${reach.reach.length}`)}</Button></>}>
          <ul className="space-y-1 text-sm">
            <li>{tx('العنوان', 'Subject')}: <span className="font-semibold">{c.subject}</span></li>
            <li>{tx('الجمهور', 'Audience')}: {aud.label(audKey)} · <Ref>{reach.reach.length}</Ref></li>
            {atMs && <li>{tx('الموعد', 'When')}: {new Date(atMs).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { timeZone: 'Asia/Riyadh', dateStyle: 'medium', timeStyle: 'short' })}</li>}
          </ul>
          <Alert tone="info">{tx('لا يمكن التراجع بعد الإرسال. الإرسال في هذه المعاينة محاكاة.', 'Sending can’t be undone. Sending is simulated in this preview.')}</Alert>
        </Modal>
      )}
      {dialog === 'delete' && (
        <Modal title={tx('حذف المسودة؟', 'Delete the draft?')} onClose={() => setDialog(null)}
          footer={<><Button variant="secondary" onClick={() => setDialog(null)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={remove}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button></>} />
      )}
    </div>
  );
}

/** The email as the recipient sees it, in the campaign's language. */
function Preview({ c, sampleId }: { c: Campaign; sampleId?: string }) {
  const tx = useTx();
  const store = settingsStore.use().store;
  const products = productsStore.use();
  const apps = settingsOf(freeAppsStore.use(), 'newsletter', NL_DEFAULTS);
  const L = c.lang;
  const m = (v: number) => (L === 'ar' ? `${(v / 100).toFixed(2)} ر.س` : `SAR ${(v / 100).toFixed(2)}`);
  return (
    <Card aria-labelledby="nl-pv">
      <CardHeader id="nl-pv" title={tx('معاينة الرسالة', 'Email preview')} />
      <div className="px-4 pb-4">
        <div className="overflow-hidden rounded-xl border border-border bg-white text-[#1d1b22]" dir={L === 'ar' ? 'rtl' : 'ltr'}>
          <div className="border-b border-black/10 px-4 py-2 text-xs text-black/60"><p className="truncate">{tx('من', 'From')}: {apps.fromName.trim() || store.name}</p><p className="truncate font-semibold text-black">{c.subject || tx('(بلا عنوان)', '(no subject)')}</p></div>
          <div className="space-y-3 px-4 py-4">
            {c.blocks.map((b) => {
              if (b.kind === 'heading') return <h3 key={b.id} className="text-lg font-bold">{b.text}</h3>;
              if (b.kind === 'text') return <p key={b.id} className="whitespace-pre-line text-sm leading-relaxed">{b.text}</p>;
              if (b.kind === 'button') return <a key={b.id} href={nlLink(b.path ?? '/', c.id)} target="_blank" rel="noopener" className="inline-block rounded-lg bg-[#4b2bd6] px-4 py-2 text-sm font-semibold text-white">{b.text}</a>;
              const p = products.find((x) => x.id === b.productId);
              if (!p) return <p key={b.id} className="text-xs text-black/50">{tx('منتج غير محدد', 'No product chosen')}</p>;
              const ph = photoFor(p.id, undefined, 'thumb');
              return (
                <a key={b.id} href={nlLink(`/p/${p.id}`, c.id)} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg border border-black/10 p-2">
                  {ph ? <img src={ph.src} alt="" className="size-16 rounded-md object-cover" /> : <span className="size-16 rounded-md bg-black/5" aria-hidden="true" />}
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{p.name[L]}</span><span className="text-sm">{m(p.price)}</span></span>
                </a>
              );
            })}
          </div>
          <div className="space-y-1 border-t border-black/10 px-4 py-3 text-[11px] text-black/55">
            <p>{apps.footer[L]}</p>
            <p>{sampleId ? <a className="underline" href={link(`/store/unsubscribe/${unsubToken(sampleId)}`)} target="_blank" rel="noopener">{L === 'ar' ? 'إلغاء الاشتراك' : 'Unsubscribe'}</a> : <span className="underline">{L === 'ar' ? 'إلغاء الاشتراك' : 'Unsubscribe'}</span>}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-muted">{tx('الروابط في المعاينة تفتح متجرك وتُنسب الطلبات للنشرة.', 'Links in the preview open your store and credit orders to this newsletter.')}</p>
      </div>
    </Card>
  );
}

function Report({ c }: { c: Campaign }) {
  const tx = useTx();
  const { lang } = useLang();
  const credited = mkOrdersStore.use();
  const orders = ordersStore.use().map((o) => ({ ref: o.ref, total: total(o) }));
  const e = engagement(c);
  const o = campaignOrders(c.id, credited, orders);
  const pct = (n: number) => (e.sent ? `${Math.round((n * 100) / e.sent)}${lang === 'ar' ? '٪' : '%'}` : '—');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <a href={here()} className="text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('← كل النشرات', '← All newsletters')}</a>
        <Ref>{c.id}</Ref><Badge tone="green">{tx('أُرسلت', 'Sent')}</Badge>
        <span className="text-xs text-muted">{new Date(c.sentAt!).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { timeZone: 'Asia/Riyadh', dateStyle: 'medium', timeStyle: 'short' })}</span>
      </div>
      <Results title={c.subject} items={[
        { label: tx('أُرسلت إلى', 'Sent to'), value: e.sent },
        { label: tx('فُتحت', 'Opened'), value: <>{e.opened} <span className="text-sm font-normal text-muted">{pct(e.opened)}</span></>, sim: true },
        { label: tx('نقرات', 'Clicked'), value: <>{e.clicked} <span className="text-sm font-normal text-muted">{pct(e.clicked)}</span></>, sim: true },
        { label: tx('طلبات من الروابط', 'Orders from links'), value: <>{o.orders} · <Money v={o.revenue} /></>, hint: tx('طلبات حقيقية من هذه الجلسة', 'Real orders from this session') },
      ]} />
      <div className="max-w-xl"><Preview c={c} sampleId={c.recipients?.[0]} /></div>
      <p className={cn('text-xs text-muted')}>{tx('النشرة المرسلة لا تُعدّل. أنشئ نشرة جديدة لمحتوى جديد.', 'A sent newsletter can’t be edited. Create a new one for new content.')}</p>
    </div>
  );
}
