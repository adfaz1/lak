// Contact forms (`#/dashboard/apps/free/contactform`): the form on the store's «Contact us» page — fields, topics and
// where each goes, consent and thank-you text, spam guard — with a live preview, and the messages it brought in (each
// one a real case in the service inbox). Counts come from those cases; blocked sends are this session's.
import { ArrowDown, ArrowUp, ExternalLink, Inbox, Paperclip, Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, Ref, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select, Switch } from '../../../../ds/kit';
import { inboxStore, teamStore } from '../../../merchant/stores';
import { contentStore } from '../../storefront/state';
import { servedPage } from '../../../storefront/bridge';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import {
  CF_CASE_TYPES, CF_DEFAULTS, CF_KINDS, MAX_FIELDS, MAX_TOPICS, cfProblems, cfStats, isContact, moveItem, nextFieldId, nextTopicId, topicOfCase,
  type CfCaseType, type CfField, type CfIssue, type CfKind, type CfSettings, type CfTopic,
} from './contactform-model';
import { ContactFormView, contactLogStore } from './contactform-store';

const problems = (s: CfSettings) => cfProblems(s).map((x) => ('id' in x ? `${x.code}:${x.id}` : x.code));

export default function ContactFormScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<CfSettings>(id, CF_DEFAULTS, problems);
  const s = d.draft;
  const issues: CfIssue[] = cfProblems(s);
  const has = (code: string, fid?: string) => issues.some((x) => x.code === code && (!fid || ('id' in x && x.id === fid)));
  const cases = inboxStore.use();
  const log = contactLogStore.use();
  const members = teamStore.use().members.filter((m) => m.status === 'active');
  const page = servedPage(contentStore.use().pages, 'contact');
  const on = isOn(freeAppsStore.use(), 'contactform');
  const now = Date.now();
  const st = cfStats(cases, now);
  const recent = cases.filter(isContact).sort((a, b) => b.openedAt - a.openedAt).slice(0, 8);
  const saved = d.saved;
  const topicName = (tid: string) => { const t = saved.topics.find((x) => x.id === tid) ?? CF_DEFAULTS.topics.find((x) => x.id === tid); return t ? t.label[lang] || t.label.ar : tid; };
  const kindName: Record<CfKind, string> = { text: tx('نص قصير', 'Short text'), email: tx('بريد إلكتروني', 'Email'), mobile: tx('جوال سعودي', 'Saudi mobile'), select: tx('قائمة اختيار', 'List'), textarea: tx('نص طويل', 'Long text'), order: tx('رقم الطلب', 'Order number'), file: tx('مرفق', 'Attachment') };
  const typeName: Record<CfCaseType, string> = { question: tx('سؤال', 'Question'), complaint: tx('شكوى', 'Complaint'), shipping: tx('شحن', 'Shipping'), return: tx('إرجاع', 'Return'), message: tx('رسالة عامة', 'General message') };
  const statusName = { new: tx('جديدة', 'New'), us: tx('بانتظارنا', 'Waiting on us'), customer: tx('بانتظار العميل', 'Waiting on customer'), carrier: tx('بانتظار الناقل', 'Waiting on carrier'), resolved: tx('محلولة', 'Resolved') };
  const setField = (i: number, patch: Partial<CfField>) => d.set({ fields: s.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const setTopic = (i: number, patch: Partial<CfTopic>) => d.set({ topics: s.topics.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  const firstError = issues[0] ? ({
    label: tx('لكل حقل اسم بالعربية (60 حرفًا كحد أقصى)', 'Every field needs an Arabic label (60 characters max)'), options: tx('قائمة الاختيار تحتاج خيارين على الأقل', 'A list needs at least two options'),
    topicLabel: tx('لكل موضوع اسم بالعربية', 'Every topic needs an Arabic name'), tooMany: tx(`${MAX_FIELDS} حقلًا كحد أقصى`, `${MAX_FIELDS} fields at most`), twoOrders: tx('حقل رقم طلب واحد فقط', 'Only one order-number field'),
    twoFiles: tx('مرفق واحد فقط', 'Only one attachment field'), noTopic: tx('أضف موضوعًا واحدًا على الأقل', 'Add at least one topic'), tooManyTopics: tx(`${MAX_TOPICS} مواضيع كحد أقصى`, `${MAX_TOPICS} topics at most`),
    success: tx('اكتب رسالة النجاح', 'Write the thank-you message'), minSeconds: tx('أقل وقت من 0 إلى 60 ثانية', 'Minimum time 0–60 seconds'), maxPerHour: tx('الحد من 1 إلى 50 رسالة', 'Limit 1–50 messages'),
  } as Record<string, string>)[issues[0].code] : undefined;

  const results = (
    <Results items={[
      { label: tx('رسائل وصلت', 'Messages received'), value: st.total, hint: tx('كل رسالة حالة في صندوق الخدمة', 'Each message is a case in the service inbox') },
      { label: tx('آخر 7 أيام', 'Last 7 days'), value: st.week },
      { label: tx('مرتبطة بطلب', 'Linked to an order'), value: st.linked, hint: tx('رقم الطلب طابق جوال المرسل', 'The order number matched the sender’s mobile') },
      { label: tx('محجوبة كإزعاج', 'Blocked as spam'), value: log.blocked.length, sim: true },
    ]} />
  );

  const settings = (
    <>
      {!page && <Alert tone="warn" title={tx('صفحة «تواصل معنا» غير منشورة', '“Contact us” page is not published')} action={<LinkButton size="sm" variant="secondary" href={link('/dashboard/storefront/pages')}>{tx('الصفحات', 'Pages')}</LinkButton>}>{tx('يظهر النموذج في صفحة تواصل معنا بمتجرك؛ انشرها ليراه العملاء.', 'The form shows on your store’s Contact page; publish it so shoppers see it.')}</Alert>}
      <Card aria-labelledby="cf-in">
        <CardHeader id="cf-in" title={tx('الرسائل الواردة', 'Incoming messages')} action={<div className="flex gap-2">{page && on && <LinkButton size="sm" variant="ghost" href={link('/store/page/contact')}><ExternalLink className="size-4" aria-hidden="true" />{tx('صفحة المتجر', 'Store page')}</LinkButton>}<LinkButton size="sm" variant="secondary" href={link('/dashboard/inbox')}><Inbox className="size-4" aria-hidden="true" />{tx('صندوق الخدمة', 'Inbox')}</LinkButton></div>} />
        {recent.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لم تصل رسائل من النموذج بعد.', 'No messages from the form yet.')}</p> : (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {recent.map((c) => {
              const file = log.files[c.id];
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <a className="font-medium text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/inbox/${c.id}`)}><Ref>{c.id}</Ref></a>
                  <span className="min-w-0 truncate">{c.customer[lang]}</span>
                  <Badge tone="sky">{topicName(topicOfCase(c))}</Badge>
                  {c.orderRef && <a className="text-xs text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${c.orderRef}`)}>#{c.orderRef}</a>}
                  {file && <span className="flex items-center gap-1 text-xs text-muted">{file.thumb ? <img src={file.thumb} alt="" className="size-6 rounded object-cover" /> : <Paperclip className="size-3.5" aria-hidden="true" />}<span className="max-w-32 truncate" dir="ltr">{file.name}</span></span>}
                  <Badge tone={c.status === 'resolved' ? 'green' : c.status === 'new' ? 'amber' : 'gray'} className="ms-auto">{statusName[c.status]}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card aria-labelledby="cf-topics">
        <CardHeader id="cf-topics" title={tx('المواضيع ووجهتها', 'Topics and where they go')} hint={<InfoHint>{tx('يختار العميل الموضوع؛ يحدد نوع الحالة والموظف، وهل يُطلب رقم الطلب ويُربط إن طابق جواله.', 'The shopper picks a topic; it sets the case type and team member, and whether the order number is asked and linked when the mobile matches.')}</InfoHint>} />
        <ul className="space-y-3 px-5 pb-4">
          {s.topics.map((t, i) => (
            <li key={t.id} className="space-y-3 rounded-xl border border-border p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx('الاسم بالعربية', 'Arabic name')} error={has('topicLabel', t.id) ? tx('مطلوب', 'Required') : null}>{(p) => <Input {...p} value={t.label.ar} onChange={(e) => setTopic(i, { label: { ...t.label, ar: e.target.value } })} />}</Field>
                <Field label={tx('الاسم بالإنجليزية', 'English name')} optional>{(p) => <Input {...p} dir="ltr" value={t.label.en} onChange={(e) => setTopic(i, { label: { ...t.label, en: e.target.value } })} />}</Field>
                <Field label={tx('نوع الحالة في الصندوق', 'Inbox case type')}>{(p) => <Select {...p} value={t.type} onChange={(e) => setTopic(i, { type: e.target.value as CfCaseType })}>{CF_CASE_TYPES.map((x) => <option key={x} value={x}>{typeName[x]}</option>)}</Select>}</Field>
                <Field label={tx('يُسند إلى', 'Assign to')}>{(p) => <Select {...p} value={t.assignee} onChange={(e) => setTopic(i, { assignee: e.target.value })}><option value="">{tx('بدون إسناد', 'Unassigned')}</option>{members.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}</Select>}</Field>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[13px]"><Switch checked={t.linkOrder} onChange={(v) => setTopic(i, { linkOrder: v })} label={tx('اطلب رقم الطلب واربطه', 'Ask for and link the order')} />{tx('اطلب رقم الطلب واربطه', 'Ask for and link the order')}</label>
                <Button size="sm" variant="ghost" className="ms-auto" disabled={s.topics.length <= 1} onClick={() => d.set({ topics: s.topics.filter((_, j) => j !== i) })}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button>
              </div>
            </li>
          ))}
        </ul>
        <div className="px-5 pb-5"><Button size="sm" variant="secondary" disabled={s.topics.length >= MAX_TOPICS} onClick={() => d.set({ topics: [...s.topics, { id: nextTopicId(s), label: { ar: '', en: '' }, type: 'message', linkOrder: false, assignee: '' }] })}><Plus className="size-4" aria-hidden="true" />{tx('أضف موضوعًا', 'Add a topic')}</Button></div>
      </Card>

      <Card aria-labelledby="cf-fields">
        <CardHeader id="cf-fields" title={tx('حقول النموذج', 'Form fields')} hint={<InfoHint>{tx('الاسم والجوال والرسالة أساسية ومطلوبة دائمًا. المرفق صورة أو PDF حتى 5 ميجابايت.', 'Name, mobile and message are core and always required. Attachments: an image or PDF up to 5 MB.')}</InfoHint>} />
        <ul className="space-y-3 px-5 pb-4">
          {s.fields.map((f, i) => (
            <li key={f.id} className="space-y-3 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={f.core ? 'brand' : 'gray'}>{kindName[f.kind]}{f.core ? ` · ${tx('أساسي', 'core')}` : ''}</Badge>
                <span className="ms-auto flex gap-1">
                  <Button size="sm" variant="ghost" aria-label={tx('انقل للأعلى', 'Move up')} disabled={i === 0} onClick={() => d.set({ fields: moveItem(s.fields, i, -1) })}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                  <Button size="sm" variant="ghost" aria-label={tx('انقل للأسفل', 'Move down')} disabled={i === s.fields.length - 1} onClick={() => d.set({ fields: moveItem(s.fields, i, 1) })}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                  {!f.core && <Button size="sm" variant="ghost" aria-label={tx('احذف الحقل', 'Delete field')} onClick={() => d.set({ fields: s.fields.filter((_, j) => j !== i) })}><Trash2 className="size-4" aria-hidden="true" /></Button>}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={tx('العنوان بالعربية', 'Arabic label')} error={has('label', f.id) ? tx('مطلوب، 60 حرفًا كحد أقصى', 'Required, 60 characters max') : null}>{(p) => <Input {...p} value={f.label.ar} onChange={(e) => setField(i, { label: { ...f.label, ar: e.target.value } })} />}</Field>
                <Field label={tx('العنوان بالإنجليزية', 'English label')} optional>{(p) => <Input {...p} dir="ltr" value={f.label.en} onChange={(e) => setField(i, { label: { ...f.label, en: e.target.value } })} />}</Field>
              </div>
              {f.kind === 'select' && (
                <Field label={tx('الخيارات (خيار في كل سطر: عربي | English)', 'Options (one per line: Arabic | English)')} error={has('options', f.id) ? tx('خياران على الأقل', 'At least two options') : null}>
                  {(p) => <textarea {...p} className="min-h-20 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm" value={f.options.map((o) => (o.en ? `${o.ar} | ${o.en}` : o.ar)).join('\n')}
                    onChange={(e) => setField(i, { options: e.target.value.split('\n').map((line) => { const [ar = '', en = ''] = line.split('|'); return { ar: ar.trim(), en: en.trim() }; }) })} />}
                </Field>
              )}
              <label className="flex items-center gap-2 text-[13px]"><Switch checked={f.required || !!f.core} disabled={f.core} onChange={(v) => setField(i, { required: v })} label={tx('مطلوب', 'Required')} />{tx('مطلوب', 'Required')}{f.kind === 'order' && <span className="text-xs text-muted">{tx('(ويصبح مطلوبًا تلقائيًا في مواضيع الطلبات)', '(and required automatically for order topics)')}</span>}</label>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2 px-5 pb-5">
          {(CF_KINDS.filter((k) => !(k === 'order' && s.fields.some((f) => f.kind === 'order')) && !(k === 'file' && s.fields.some((f) => f.kind === 'file')))).map((k) => (
            <Button key={k} size="sm" variant="secondary" disabled={s.fields.length >= MAX_FIELDS} onClick={() => d.set({ fields: [...s.fields, { id: nextFieldId(s), kind: k, label: { ar: kindName[k], en: '' }, required: false, options: k === 'select' ? [{ ar: '', en: '' }] : [] }] })}><Plus className="size-4" aria-hidden="true" />{kindName[k]}</Button>
          ))}
        </div>
      </Card>

      <Card aria-labelledby="cf-msg">
        <CardHeader id="cf-msg" title={tx('الموافقة ورسالة النجاح والحماية', 'Consent, thank-you and protection')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('نص الموافقة بالعربية', 'Consent (Arabic)')} hint={tx('اتركه فارغًا لإلغاء خانة الموافقة', 'Leave empty to remove the consent box')} optional>{(p) => <Input {...p} value={s.consent.ar} onChange={(e) => d.set({ consent: { ...s.consent, ar: e.target.value } })} />}</Field>
            <Field label={tx('نص الموافقة بالإنجليزية', 'Consent (English)')} optional>{(p) => <Input {...p} dir="ltr" value={s.consent.en} onChange={(e) => d.set({ consent: { ...s.consent, en: e.target.value } })} />}</Field>
            <Field label={tx('رسالة النجاح بالعربية', 'Thank-you (Arabic)')} error={has('success') ? tx('مطلوبة', 'Required') : null}>{(p) => <Input {...p} value={s.success.ar} onChange={(e) => d.set({ success: { ...s.success, ar: e.target.value } })} />}</Field>
            <Field label={tx('رسالة النجاح بالإنجليزية', 'Thank-you (English)')} optional>{(p) => <Input {...p} dir="ltr" value={s.success.en} onChange={(e) => d.set({ success: { ...s.success, en: e.target.value } })} />}</Field>
            <Field id="cf-min" label={tx('أقل وقت للتعبئة (ثوانٍ)', 'Minimum fill time (seconds)')} hint={tx('الإرسال الأسرع يُعدّ آليًا', 'Faster sends count as automated')} error={has('minSeconds') ? tx('من 0 إلى 60', '0 to 60') : null}>{(p) => <NumInput {...p} value={s.minSeconds} onChange={(n) => d.set({ minSeconds: n })} />}</Field>
            <Field id="cf-max" label={tx('رسائل في الساعة لكل زائر', 'Messages per hour per visitor')} error={has('maxPerHour') ? tx('من 1 إلى 50', '1 to 50') : null}>{(p) => <NumInput {...p} value={s.maxPerHour} onChange={(n) => d.set({ maxPerHour: n })} />}</Field>
          </div>
          <p className="text-xs text-muted">{tx('ومعها حقل مخفي يملؤه البرامج الآلية فقط، فتُحجب رسائلها.', 'Plus a hidden field only bots fill, so their messages are blocked.')}</p>
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('تواصل معنا', 'Contact us')} note={tx('معاينة فقط: الإرسال معطّل هنا.', 'Preview only: sending is off here.')}>
      <div className={'text-sm [&_section]:mt-0 [&_section]:border-0 [&_section]:p-0'}><ContactFormView s={s} preview /></div>
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={firstError} /></>);
}
