// SMS app settings (`#/dashboard/apps/free/sms`): sender name with a simulated approval, which order events also go
// by SMS (the templates stay in Settings → Notifications; this app is what turns the SMS channel on), quiet hours,
// texts to all consenting customers or a saved segment with recipient and SMS-part counts, and results.
import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock3, ExternalLink, MessageSquareText, RefreshCw, Send, ShieldCheck, Unplug, XCircle } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { useReviewMode } from '../../../../core/review';
import { customersStore, logAction, noticeCtx, noticesStore, ordersStore, settingsStore } from '../../../merchant/stores';
import { ORDER_NOTICES, RETURN_NOTICES, noticeVars, renderNotice, smsParts, type NoticeEvent } from '../../../merchant/ops';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Money, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Modal, SaveBar, Select, Simulated, Switch, Textarea, useToast } from '../../../../ds/kit';
import { useNoticeName } from '../../orders/notices-ui';
import { freeAppsStore, saveAppSettings } from './registry';
import {
  SMS_MAX_PARTS, broadcastErrors, inQuiet, nextBroadcastId, normSender, reviewSender, riyadhHour, runDue, senderError, smsAudience, smsCost, smsSettingsOf, smsStats, withOptOut,
  type Broadcast, type SmsSettings,
} from './sms-model';
import { smsBroadcastsStore } from './marketing-state';
import { AppStates, HOURS, LabeledSwitch, Stat, Stats, hourLabel, useAppForm } from './integrations-ui';
import { useAudiences } from './marketing-ui';

const EVENTS: NoticeEvent[] = [...ORDER_NOTICES, ...RETURN_NOTICES];
type Form = SmsSettings & { channels: Record<string, boolean> };

export default function SmsApp() {
  return <AppStates><Screen /></AppStates>;
}

function Screen() {
  const tx = useTx();
  const toast = useToast();
  const apps = freeAppsStore.use();
  const notices = noticesStore.use();
  const saved = smsSettingsOf(apps);
  const base: Form = useMemo(() => ({ ...saved, channels: Object.fromEntries(EVENTS.map((e) => [e, !!notices.channels[e]?.sms])) }), [apps.sms, notices]); // eslint-disable-line react-hooks/exhaustive-deps
  const f = useAppForm<Form>('sms', base, { ar: 'إعدادات الرسائل النصية', en: 'SMS settings' });
  const d = f.draft;
  const sErr = d.sender.trim() ? senderError(d.sender) : null;
  const quietErr = d.quiet.on && d.quiet.from === d.quiet.to;
  const live = !!apps.sms?.on && saved.status === 'approved';
  // Scheduled texts go out when their time has come (checked whenever this screen is open).
  useEffect(() => {
    const tick = () => {
      const r = runDue(smsBroadcastsStore.get(), Date.now());
      if (!r.done.length) return;
      smsBroadcastsStore.set(r.list);
      logAction('apps', { ar: `أُرسلت ${r.done.length} رسالة نصية مجدولة`, en: `Sent ${r.done.length} scheduled text(s)` }, { target: 'sms' });
    };
    tick();
    const t = window.setInterval(tick, 20_000);
    return () => window.clearInterval(t);
  }, []);

  const save = () => {
    if (sErr || quietErr) return;
    const { channels, ...s } = d;
    const changed = saved.status !== 'none' && normSender(s.sender) !== normSender(saved.sender);
    const next: SmsSettings = { ...s, sender: normSender(s.sender), ...(changed ? { status: 'pending' as const, requestedAt: new Date().toISOString(), rejectReason: undefined } : {}) };
    f.commit(d, { ar: 'حفظ إعدادات الرسائل النصية', en: 'Saved SMS settings' }, () => {
      saveAppSettings('sms', next);
      noticesStore.set((n) => ({ ...n, channels: Object.fromEntries(Object.entries(n.channels).map(([e, c]) => [e, e in channels ? { ...c, sms: channels[e] } : c])) as typeof n.channels }));
    });
  };

  return (
    <div className="space-y-6">
      <Results live={live} />
      <Sender saved={saved} d={d} set={f.set} dirty={f.dirty} err={sErr} />
      <OrderTexts d={d} set={f.set} live={live} />
      <Quiet d={d} set={f.set} bad={quietErr} />
      <Broadcasts live={live} />
      <SaveBar dirty={f.dirty} saving={f.saving} onDiscard={() => { f.discard(); toast({ tone: 'info', text: tx('تُجوهلت التعديلات', 'Edits discarded') }); }} onSave={save}
        error={sErr || quietErr ? tx('صحّح الحقول المعلّمة قبل الحفظ', 'Fix the marked fields before saving') : undefined} />
    </div>
  );
}

function Results({ live }: { live: boolean }) {
  const tx = useTx();
  const stats = smsStats(ordersStore.use());
  const casts = smsBroadcastsStore.use().filter((b) => b.status === 'sent');
  const sum = (k: 'sent' | 'failed' | 'skipped') => stats.reduce((s, r) => s + r[k], 0);
  return (
    <Card>
      <CardHeader id="sms-res" title={tx('النتائج', 'Results')} hint={tx('رسائل الطلبات من سجل كل طلب. الإرسال نفسه محاكاة.', 'Order texts from each order’s record. Sending itself is simulated.')} action={live ? <Badge tone="green">{tx('يعمل', 'Live')}</Badge> : <Badge tone="gray">{tx('لا يُرسل', 'Not sending')}</Badge>} />
      <div className="px-5 pb-5">
        <Stats>
          <Stat label={tx('رسائل طلبات أُرسلت', 'Order texts sent')} value={sum('sent')} tone="ok" />
          <Stat label={tx('فشلت', 'Failed')} value={sum('failed')} tone={sum('failed') ? 'bad' : undefined} />
          <Stat label={tx('متخطاة', 'Skipped')} value={sum('skipped')} hint={tx('بلا جوال أو في ساعات الهدوء', 'No mobile, or quiet hours')} />
          <Stat label={tx('رسائل تسويقية', 'Marketing texts')} value={casts.reduce((s, b) => s + (b.sent ?? 0), 0)} hint={tx('مجموع المستلمين في كل الحملات المرسلة', 'Recipients across sent campaigns')} />
        </Stats>
      </div>
    </Card>
  );
}

function Status({ s }: { s: SmsSettings['status'] }) {
  const tx = useTx();
  if (s === 'approved') return <Badge tone="green" icon={<CheckCircle2 className="size-3.5" aria-hidden="true" />}>{tx('معتمد', 'Approved')}</Badge>;
  if (s === 'pending') return <Badge tone="amber" icon={<Clock3 className="size-3.5" aria-hidden="true" />}>{tx('قيد المراجعة', 'In review')}</Badge>;
  if (s === 'rejected') return <Badge tone="red" icon={<XCircle className="size-3.5" aria-hidden="true" />}>{tx('مرفوض', 'Rejected')}</Badge>;
  return <Badge tone="gray">{tx('لا اسم مرسل', 'No sender name')}</Badge>;
}

function Sender({ saved, d, set, dirty, err }: { saved: SmsSettings; d: Form; set: (p: Partial<Form>) => void; dirty: boolean; err: string | null }) {
  const tx = useTx();
  const toast = useToast();
  const review = useReviewMode();
  const [forceReject, setForceReject] = useState(false);
  const canRequest = !dirty && !!saved.sender.trim() && !senderError(saved.sender);
  const errText: Record<string, string> = { chars: tx('أحرف وأرقام إنجليزية فقط', 'English letters and digits only'), length: tx('من ٣ إلى ١١ حرفًا', '3 to 11 characters'), letter: tx('يحتاج حرفًا واحدًا على الأقل', 'Needs at least one letter'), empty: '' };
  const request = () => {
    saveAppSettings('sms', { status: 'pending', requestedAt: new Date().toISOString(), rejectReason: undefined });
    logAction('apps', { ar: `طلب اعتماد اسم المرسل ${saved.sender}`, en: `Requested sender name ${saved.sender}` }, { target: 'sms' });
    toast({ tone: 'info', text: tx('أُرسل الاسم للمراجعة (محاكاة)', 'Sent for review (simulated)') });
  };
  const check = () => {
    const r = forceReject ? { status: 'rejected' as const, reason: 'generic' as const } : reviewSender(saved.sender);
    saveAppSettings('sms', r.status === 'approved' ? { status: 'approved', rejectReason: undefined } : { status: 'rejected', rejectReason: r.reason });
    logAction('apps', { ar: `نتيجة مراجعة اسم المرسل: ${r.status === 'approved' ? 'معتمد' : 'مرفوض'}`, en: `Sender name review: ${r.status}` }, { target: 'sms' });
    toast({ tone: r.status === 'approved' ? 'ok' : 'bad', text: r.status === 'approved' ? tx('اعتُمد الاسم. الرسائل النصية تعمل الآن.', 'Approved. Texts are live.') : tx('رُفض الاسم. عدّله وأعد الطلب.', 'Rejected. Edit it and request again.') });
  };
  const remove = () => {
    saveAppSettings('sms', { status: 'none', rejectReason: undefined });
    logAction('apps', { ar: 'أوقف اسم المرسل', en: 'Removed the sender name' }, { target: 'sms' });
    toast({ tone: 'info', text: tx('توقفت الرسائل النصية', 'Texts stopped') });
  };
  return (
    <Card>
      <CardHeader id="sms-sender" title={tx('اسم المرسل', 'Sender name')} hint={tx('يظهر للعميل بدل الرقم. يعتمده مزوّد الرسائل وفق أنظمة الاتصالات؛ المراجعة هنا محاكاة.', 'Shown instead of a number. The SMS provider approves it under telecom rules; the review here is simulated.')}
        action={<div className="flex items-center gap-2"><Simulated /><Status s={saved.status} /></div>} />
      <div className="space-y-4 px-5 pb-5">
        <Field label={tx('اسم المرسل', 'Sender name')} hint={tx('٣–١١ حرفًا إنجليزيًا، مثل اسم متجرك', '3–11 English characters, e.g. your store name')} error={err ? errText[err] : null} className="max-w-sm">
          {(p) => <Input {...p} dir="ltr" maxLength={11} placeholder="DarNuwa" value={d.sender} onChange={(e) => set({ sender: e.target.value })} />}
        </Field>
        {saved.status === 'rejected' && <Alert tone="bad" title={tx('رُفض اسم المرسل', 'The sender name was rejected')}>{saved.rejectReason === 'brand' ? tx('يحمل اسم علامة أخرى. استخدم اسم متجرك.', 'It uses another brand’s name. Use your store name.') : tx('كلمة عامة مثل INFO أو OTP لا تُعتمد. استخدم اسمًا يعرّف بمتجرك.', 'Generic words like INFO or OTP aren’t approved. Use a name that identifies your store.')}</Alert>}
        <div className="flex flex-wrap items-center gap-2">
          {(saved.status === 'none' || saved.status === 'rejected') && <Button onClick={request} disabled={!canRequest}><ShieldCheck className="size-4" aria-hidden="true" />{saved.status === 'rejected' ? tx('أعد طلب الاعتماد', 'Request again') : tx('اطلب الاعتماد', 'Request approval')}</Button>}
          {saved.status === 'pending' && <Button variant="secondary" onClick={check}><RefreshCw className="size-4" aria-hidden="true" />{tx('تحقق من النتيجة', 'Check the result')}</Button>}
          {saved.status !== 'none' && <Button variant="ghost" onClick={remove}><Unplug className="size-4" aria-hidden="true" />{tx('أوقف الاسم', 'Remove name')}</Button>}
          {!canRequest && (saved.status === 'none' || saved.status === 'rejected') && <span className="text-xs text-muted">{dirty ? tx('احفظ الاسم أولًا', 'Save the name first') : tx('أدخل الاسم واحفظه', 'Enter and save the name')}</span>}
          {review && saved.status === 'pending' && <span className="ms-auto"><Switch checked={forceReject} onChange={setForceReject} label={tx('محاكاة: ارفض المراجعة', 'Simulate: reject the review')} /></span>}
        </div>
      </div>
    </Card>
  );
}

function OrderTexts({ d, set, live }: { d: Form; set: (p: Partial<Form>) => void; live: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const name = useNoticeName();
  const notices = noticesStore.use();
  const orders = ordersStore.use();
  const sample = orders.find((o) => o.ref === '10477') ?? orders[0];
  const [pv, setPv] = useState<NoticeEvent>('shipped');
  const body = sample ? renderNotice(notices.templates[pv].body[lang], noticeVars(sample, noticeCtx(sample), lang)) : '';
  const count = EVENTS.filter((e) => d.channels[e]).length;
  return (
    <Card>
      <CardHeader id="sms-msgs" title={tx('رسائل حالة الطلب', 'Order status texts')} hint={tx('نفس قوالب «إشعارات العملاء» تصل نصيًا. رسائل الطلب خدمية، تصل لكل عميل له جوال.', 'The same customer-notification templates, by text. Order texts are service messages and reach every customer with a mobile.')}
        action={<Badge tone={count ? 'brand' : 'gray'}>{tx(`${count} حالة`, `${count} events`)}</Badge>} />
      {!live && <div className="px-5 pb-3"><Alert tone="warn">{tx('لا تُرسل رسائل نصية حتى يُعتمد اسم المرسل والتطبيق مفعّل.', 'No texts go out until the sender name is approved and the app is on.')}</Alert></div>}
      <div className="grid gap-5 px-5 pb-5 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <ul className="divide-y divide-border rounded-xl border border-border">
          {EVENTS.map((e) => (
            <li key={e} className={cn('flex items-center gap-3 px-4 py-2.5', pv === e && 'bg-surface-2')}>
              <button type="button" className="min-w-0 flex-1 text-start text-sm text-fg hover:underline" onClick={() => setPv(e)} aria-pressed={pv === e}>{name(e)}</button>
              <Switch checked={!!d.channels[e]} onChange={(v) => set({ channels: { ...d.channels, [e]: v } })} label={tx(`SMS: ${name(e)}`, `SMS: ${name(e)}`)} />
            </li>
          ))}
        </ul>
        <div className="space-y-3">
          <p className="text-xs font-medium text-muted">{tx('معاينة', 'Preview')} · {name(pv)} · <Ref>#{sample?.ref}</Ref></p>
          <div className="rounded-2xl bg-surface-2 p-3" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <p className="mb-1.5 text-[11px] font-semibold text-muted" dir="ltr">{d.sender.trim() || 'SENDER'}</p>
            <p className="whitespace-pre-wrap break-words rounded-2xl rounded-ss-sm bg-surface px-3 py-2 text-[13px] leading-relaxed text-fg shadow-sm">{body}</p>
          </div>
          <p className="text-xs text-muted">{tx(`${[...body].length} حرفًا · ${smsParts(body)} جزء`, `${[...body].length} characters · ${smsParts(body)} part(s)`)} <InfoHint>{tx('العربية ٧٠ حرفًا للجزء الواحد (٦٧ عند التقسيم)، الإنجليزية ١٦٠ (١٥٣).', 'Arabic: 70 characters per part (67 when split); English: 160 (153).')}</InfoHint></p>
          <a href={link('/dashboard/settings/notifications', { tab: 'customers', event: pv })} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300">{tx('عدّل نص الرسالة', 'Edit the message text')}<ExternalLink className="size-3.5" aria-hidden="true" /></a>
        </div>
      </div>
    </Card>
  );
}

function Quiet({ d, set, bad }: { d: Form; set: (p: Partial<Form>) => void; bad: boolean }) {
  const tx = useTx();
  return (
    <Card>
      <CardHeader id="sms-quiet" title={tx('ساعات الهدوء', 'Quiet hours')} hint={tx('الرسائل التسويقية لا تُرسل فيها أبدًا.', 'Marketing texts never go out in them.')} />
      <div className="space-y-4 px-5 pb-5">
        <div className="flex flex-wrap items-end gap-3">
          <span className="pb-2"><LabeledSwitch checked={d.quiet.on} onChange={(v) => set({ quiet: { ...d.quiet, on: v } })} label={tx('ساعات هدوء', 'Quiet hours')} /></span>
          <Field label={tx('من', 'From')} className="w-28">{(p) => <Select {...p} disabled={!d.quiet.on} value={d.quiet.from} onChange={(e) => set({ quiet: { ...d.quiet, from: Number(e.target.value) } })}>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</Select>}</Field>
          <Field label={tx('إلى', 'To')} className="w-28" error={bad ? tx('اختر وقتين مختلفين', 'Pick two different times') : null}>{(p) => <Select {...p} disabled={!d.quiet.on} value={d.quiet.to} onChange={(e) => set({ quiet: { ...d.quiet, to: Number(e.target.value) } })}>{HOURS.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</Select>}</Field>
          <span className="pb-2 text-xs text-muted">{tx('بتوقيت الرياض', 'Riyadh time')}</span>
        </div>
        <LabeledSwitch checked={d.quietOrders} onChange={(v) => set({ quietOrders: v })} label={tx('أوقف رسائل حالة الطلب أيضًا في ساعات الهدوء', 'Hold order texts in quiet hours too')} />
      </div>
    </Card>
  );
}

function Broadcasts({ live }: { live: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const customers = customersStore.use();
  const list = smsBroadcastsStore.use();
  const saved = smsSettingsOf(freeAppsStore.use());
  const store = settingsStore.use().store.name;
  const aud = useAudiences();
  const [key, setKey] = useState('all');
  const [tl, setTl] = useState<'ar' | 'en'>(lang);
  const [text, setText] = useState('');
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [at, setAt] = useState('');
  const [tried, setTried] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const match = aud.matcher(key);
  const a = smsAudience(customers, match ?? (() => true));
  const full = withOptOut(`${store}: ${text.trim()}`, tl);
  const parts = text.trim() ? smsParts(full) : 0;
  const atMs = when === 'later' && at ? new Date(at).getTime() : null;
  const quietNow = inQuiet(saved.quiet, riyadhHour(Date.now()));
  const errs = broadcastErrors({ text, parts, reach: a.reach.length, live, quietNow, at: when === 'later' ? (atMs ?? 0) : null, now: Date.now() });
  const sched = when === 'later' && atMs ? inQuiet(saved.quiet, riyadhHour(atMs)) : false;
  const errText: Record<string, string> = {
    notLive: tx('اعتمد اسم المرسل أولًا', 'Get the sender name approved first'), empty: tx('اكتب نص الرسالة', 'Write the text'), long: tx(`أكثر من ${SMS_MAX_PARTS} أجزاء؛ اختصر النص`, `More than ${SMS_MAX_PARTS} parts; shorten it`),
    nobody: tx('لا أحد في هذا الجمهور يقبل الرسائل', 'No one in this audience accepts texts'), quiet: tx('الآن ضمن ساعات الهدوء؛ جدولها لوقت لاحق', 'It’s quiet hours now; schedule it for later'), when: tx('اختر وقتًا قادمًا', 'Pick a future time'),
  };
  const go = () => {
    const now = Date.now();
    const b: Broadcast = { id: nextBroadcastId(list), text: full, lang: tl, audience: aud.label(key), recipients: a.reach.map((c) => c.id), parts, cost: smsCost(a.reach.length, parts), status: atMs ? 'scheduled' : 'sent', at: atMs ?? now, by: 'me' };
    const r = atMs ? b : runDue([{ ...b, status: 'scheduled' }], now).done[0];
    smsBroadcastsStore.set((l) => [r, ...l]);
    logAction('apps', { ar: atMs ? `جدول رسالة نصية لـ${a.reach.length} عميلًا` : `أرسل رسالة نصية لـ${a.reach.length} عميلًا`, en: atMs ? `Scheduled a text to ${a.reach.length} customers` : `Sent a text to ${a.reach.length} customers` }, { target: r.id });
    toast({ tone: 'ok', text: atMs ? tx('جُدولت الرسالة', 'Text scheduled') : tx(`أُرسلت ${r.sent}، فشلت ${r.failed} (محاكاة)`, `${r.sent} sent, ${r.failed} failed (simulated)`) });
    setConfirm(false); setText(''); setTried(false); setAt('');
  };
  const cancel = (id: string) => {
    smsBroadcastsStore.set((l) => l.map((b) => (b.id === id && b.status === 'scheduled' ? { ...b, status: 'cancelled' } : b)));
    logAction('apps', { ar: `ألغى رسالة نصية مجدولة ${id}`, en: `Cancelled scheduled text ${id}` }, { target: id });
  };
  const fmt = (ms: number) => new Date(ms).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <Card>
      <CardHeader id="sms-cast" title={tx('رسالة لشريحة من العملاء', 'Text a customer segment')} hint={tx('للموافقين على الرسائل فقط. يُضاف اسم المتجر في البداية وسطر إلغاء الاشتراك في النهاية.', 'Consenting customers only. Your store name is added at the start and an opt-out line at the end.')} action={<Simulated />} />
      <div className="grid gap-5 px-5 pb-5 lg:grid-cols-[1fr_minmax(0,20rem)]">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('الجمهور', 'Audience')}>{(p) => <Select {...p} value={key} onChange={(e) => setKey(e.target.value)}>{aud.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}</Field>
            <div><span className="mb-1.5 block text-sm font-medium text-fg">{tx('لغة الرسالة', 'Language')}</span><Segmented label={tx('لغة الرسالة', 'Language')} value={tl} onChange={setTl} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} /></div>
          </div>
          <Field label={tx('النص', 'Text')} error={tried && (errs.includes('empty') || errs.includes('long')) ? errText[errs.includes('empty') ? 'empty' : 'long'] : null}>
            {(p) => <Textarea {...p} dir={tl === 'ar' ? 'rtl' : 'ltr'} value={text} onChange={(e) => setText(e.target.value)} placeholder={tl === 'ar' ? 'وصلت تشكيلة الشتاء، خصم ١٠٪ حتى الخميس' : 'The winter range is in, 10% off until Thursday'} />}
          </Field>
          <div className="flex flex-wrap items-end gap-3">
            <div><span className="mb-1.5 block text-sm font-medium text-fg">{tx('موعد الإرسال', 'When')}</span><Segmented label={tx('موعد الإرسال', 'When')} value={when} onChange={setWhen} options={[{ value: 'now', label: tx('الآن', 'Now') }, { value: 'later', label: tx('لاحقًا', 'Later') }]} /></div>
            {when === 'later' && <Field label={tx('التاريخ والوقت', 'Date and time')} error={tried && errs.includes('when') ? errText.when : null}>{(p) => <Input {...p} type="datetime-local" dir="ltr" value={at} onChange={(e) => setAt(e.target.value)} />}</Field>}
          </div>
          {sched && <Alert tone="warn">{tx('الوقت المختار ضمن ساعات الهدوء.', 'The chosen time is in quiet hours.')}</Alert>}
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => { setTried(true); if (!errs.length && !sched) setConfirm(true); }} disabled={!live}><Send className="size-4" aria-hidden="true" />{when === 'later' ? tx('راجع وجدول', 'Review & schedule') : tx('راجع وأرسل', 'Review & send')}</Button>
            {(tried || !live) && errs.filter((e) => e !== 'empty' && e !== 'long' && e !== 'when').map((e) => <span key={e} className="text-xs text-muted">{errText[e]}</span>)}
          </div>
        </div>
        <div className="space-y-3">
          <dl className="grid grid-cols-2 gap-3">
            <Stat label={tx('يصلهم', 'Will receive')} value={a.reach.length} />
            <Stat label={tx('أجزاء لكل رسالة', 'Parts each')} value={parts} />
            <Stat label={tx('بلا موافقة', 'No consent')} value={a.noConsent} />
            <Stat label={tx('تكلفة تقديرية', 'Estimated cost')} value={<Money v={smsCost(a.reach.length, parts)} />} hint={tx('سعر استرشادي للجزء من المزوّد؛ لا يُخصم شيء هنا', 'Indicative per-part provider price; nothing is charged here')} />
          </dl>
          <div className="rounded-2xl bg-surface-2 p-3" dir={tl === 'ar' ? 'rtl' : 'ltr'} aria-label={tx('معاينة الرسالة', 'Text preview')}>
            <p className="mb-1.5 text-[11px] font-semibold text-muted" dir="ltr">{saved.sender || 'SENDER'}</p>
            <p className="whitespace-pre-wrap break-words rounded-2xl rounded-ss-sm bg-surface px-3 py-2 text-[13px] leading-relaxed text-fg shadow-sm">{text.trim() ? full : tx('اكتب النص لترى المعاينة', 'Write the text to see a preview')}</p>
          </div>
        </div>
      </div>
      <div className="border-t border-border px-5 py-4">
        <h3 className="mb-2 text-sm font-semibold text-fg">{tx('الرسائل السابقة', 'Past texts')}</h3>
        {list.length === 0 ? <EmptyState icon={<MessageSquareText className="size-6" aria-hidden="true" />} title={tx('لم تُرسل رسالة بعد', 'No texts yet')} /> : (
          <ul className="divide-y divide-border text-sm">
            {list.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <Ref>{b.id}</Ref>
                <span className="min-w-0 flex-1 truncate text-fg">{b.audience}</span>
                <span className="text-xs text-muted">{fmt(b.at)}</span>
                {b.status === 'sent' ? <Badge tone="green">{tx(`أُرسلت ${b.sent} · فشلت ${b.failed}`, `${b.sent} sent · ${b.failed} failed`)}</Badge>
                  : b.status === 'scheduled' ? <><Badge tone="amber">{tx(`مجدولة · ${b.recipients.length}`, `Scheduled · ${b.recipients.length}`)}</Badge><Button size="sm" variant="ghost" onClick={() => cancel(b.id)}>{tx('ألغِ', 'Cancel')}</Button></>
                  : <Badge tone="gray">{tx('ملغاة', 'Cancelled')}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {confirm && (
        <Modal title={when === 'later' ? tx('تأكيد الجدولة', 'Confirm schedule') : tx('تأكيد الإرسال', 'Confirm sending')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={go}><Send className="size-4" aria-hidden="true" />{when === 'later' ? tx('جدول', 'Schedule') : tx(`أرسل لـ${a.reach.length}`, `Send to ${a.reach.length}`)}</Button></>}>
          <ul className="space-y-1 text-sm text-fg">
            <li>{tx('الجمهور', 'Audience')}: {aud.label(key)} · <Ref>{a.reach.length}</Ref></li>
            <li>{tx('الأجزاء', 'Parts')}: <Ref>{parts}</Ref> · {tx('التكلفة التقديرية', 'Estimated cost')}: <Money v={smsCost(a.reach.length, parts)} /></li>
            {atMs && <li>{tx('الموعد', 'When')}: {fmt(atMs)}</li>}
          </ul>
          <p className="whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-[13px]" dir={tl === 'ar' ? 'rtl' : 'ltr'}>{full}</p>
        </Modal>
      )}
    </Card>
  );
}
