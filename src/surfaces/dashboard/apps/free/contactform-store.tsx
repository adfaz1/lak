// The contact form on the store's own «Contact us» page (free app «contactform», only when installed and on). A sent
// message opens a case in the merchant's after-sale inbox; the shopper sees its number. The spam guard (hidden field,
// minimum time, per-session limit) runs before anything is created; blocked sends are counted for the merchant.
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Paperclip, Send, X } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { Button, Ref, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Select, Textarea } from '../../../../ds/kit';
import { customersStore, inboxStore, logAction, ordersStore } from '../../../merchant/stores';
import { H3, PANEL, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { mobileKey } from './livechat-model';
import {
  CF_DEFAULTS, FILE_TYPES, MAX_FILE, contactCase, isRequired, matchOrder, spamCheck, validateMessage,
  type CfError, type CfField, type CfSettings, type FileMeta, type SpamWhy,
} from './contactform-model';
import { photoThumb } from './photo-thumb';

/** This browser session's sends (for the hourly limit), blocked attempts, and attachments kept with each case. */
export interface ContactLog { sent: number[]; blocked: { at: number; why: SpamWhy }[]; files: Record<string, FileMeta & { thumb?: string }> }
export const contactLogStore = createStore.key('storefront.freeApps.contact')<ContactLog>(() => ({ sent: [], blocked: [], files: {} }));

/** On the contact page: the merchant's form while the app is on; nothing otherwise. */
export function StoreContactForm() {
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'contactform')) return null;
  return <ContactFormView s={settingsOf<CfSettings>(apps, 'contactform', CF_DEFAULTS)} />;
}

export function ContactFormView({ s, preview }: { s: CfSettings; preview?: boolean }) {
  const tx = useTx();
  const { lang, l } = useS();
  const [topicId, setTopicId] = useState('');
  const [values, setValues] = useState<Record<string, string>>({});
  const [file, setFile] = useState<(FileMeta & { thumb?: string }) | null>(null);
  const [consented, setConsented] = useState(false);
  const [honey, setHoney] = useState('');
  const [tried, setTried] = useState(false);
  const [blocked, setBlocked] = useState<SpamWhy | null>(null);
  const [done, setDone] = useState<{ id: string; order?: string } | null>(null);
  const started = useRef(Date.now());
  useEffect(() => { started.current = Date.now(); }, [done]);
  const topic = s.topics.find((t) => t.id === topicId);
  const errs = validateMessage(s, { topicId, values, file, consented });
  const shown = tried ? errs : {};
  const errText = (e: CfError | undefined): string | null => e ? ({
    required: tx('مطلوب', 'Required'), email: tx('بريد إلكتروني صحيح', 'A valid email'), mobile: tx('جوال سعودي يبدأ بـ 05', 'A Saudi mobile starting 05'),
    order: tx('رقم الطلب بالأرقام فقط', 'The order number in digits'), option: tx('اختر من القائمة', 'Choose from the list'), long: tx('النص أطول من المسموح', 'Too long'),
    fileSize: tx('الملف أكبر من 5 ميجابايت', 'The file is over 5 MB'), fileType: tx('صورة (JPG أو PNG أو WEBP) أو PDF فقط', 'An image (JPG, PNG, WEBP) or PDF only'),
    topic: tx('اختر الموضوع', 'Choose a topic'), consent: tx('وافق لنتمكن من الرد عليك', 'Agree so we can reply'),
  })[e] : null;

  const pick = async (f: File | undefined) => {
    if (!f) { setFile(null); return; }
    const meta = { name: f.name, size: f.size, type: f.type };
    setFile(meta);
    if (f.size <= MAX_FILE) { const thumb = await photoThumb(f); if (thumb) setFile({ ...meta, thumb }); }
  };

  const submit = () => {
    setTried(true); setBlocked(null);
    if (preview || Object.keys(errs).length || !topic && s.topics.length) return;
    const now = Date.now();
    const why = spamCheck(s, { honeypot: honey, startedAt: started.current, now, sent: contactLogStore.get().sent });
    if (why) { contactLogStore.set((x) => ({ ...x, blocked: [...x.blocked, { at: now, why }].slice(-200) })); setBlocked(why); return; }
    const mobileF = s.fields.find((f) => f.kind === 'mobile');
    const orderF = s.fields.find((f) => f.kind === 'order');
    const emailF = s.fields.find((f) => f.kind === 'email');
    const mobile = mobileF ? values[mobileF.id] ?? '' : '';
    const order = topic!.linkOrder && orderF ? matchOrder(ordersStore.get(), customersStore.get(), values[orderF.id] ?? '', mobile) : null;
    // Link an existing customer by mobile or email; nobody new is added to the customer list from this form.
    const key = mobileKey(mobile);
    const email = emailF ? (values[emailF.id] ?? '').trim().toLowerCase() : '';
    const cust = customersStore.get().find((c) => (key && mobileKey(c.phone) === key) || (email && c.email.toLowerCase() === email));
    const c = contactCase(inboxStore.get(), { s, topic: topic!, values, file, order, customerId: cust?.id, lang }, now);
    inboxStore.set((list) => [c, ...list]);
    contactLogStore.set((x) => ({ ...x, sent: [...x.sent, now].slice(-50), files: file ? { ...x.files, [c.id]: file } : x.files }));
    logAction('apps', { ar: `رسالة من نموذج التواصل فتحت الحالة ${c.id}${order ? ` للطلب #${order.ref}` : ''}`, en: `A contact-form message opened case ${c.id}${order ? ` for order #${order.ref}` : ''}` }, { target: c.id });
    setDone({ id: c.id, order: order?.ref });
    setValues({}); setFile(null); setConsented(false); setTopicId(''); setTried(false);
  };

  if (done) return (
    <section aria-labelledby="cf-done" className={cn(PANEL, 'mt-8 space-y-3 p-5 sm:p-6')} data-free-app="contactform">
      <h2 id="cf-done" className={cn(H3, 'flex items-center gap-2')}><CheckCircle2 className="size-5 text-emerald-600" aria-hidden="true" />{tx('أُرسلت رسالتك', 'Message sent')}</h2>
      <p className="text-sm">{l(s.success)}</p>
      <p className="text-sm">{tx('رقم المرجع: ', 'Reference: ')}<Ref>{done.id}</Ref></p>
      {done.order && <p className="text-[13px] text-muted">{tx(`رُبطت رسالتك بطلبك #${done.order}.`, `Linked to your order #${done.order}.`)}</p>}
      <Button variant="secondary" onClick={() => setDone(null)}>{tx('أرسل رسالة أخرى', 'Send another message')}</Button>
    </section>
  );

  const field = (f: CfField) => {
    const req = isRequired(f, topic);
    const set = (v: string) => setValues((x) => ({ ...x, [f.id]: v }));
    const v = values[f.id] ?? '';
    const label = <>{l(f.label) || f.label.ar}{req && <span aria-hidden="true" className="text-red-600">*</span>}</>;
    if (f.kind === 'file') return (
      <Field key={f.id} label={label} optional={!req} error={errText(shown[f.id])} hint={tx('صورة أو PDF حتى 5 ميجابايت', 'An image or PDF up to 5 MB')} className="sm:col-span-2">
        {(p) => (
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-3 text-sm font-medium hover:border-brand-300">
              <Paperclip className="size-4" aria-hidden="true" />{tx('اختر ملفًا', 'Choose a file')}
              <input {...p} type="file" accept={FILE_TYPES.join(',')} className="sr-only" disabled={preview} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {file && <span className="flex min-w-0 items-center gap-2 text-[13px]">
              {file.thumb && <img src={file.thumb} alt="" className="size-10 rounded-lg object-cover" />}
              <span className="truncate" dir="ltr">{file.name}</span><span className="text-muted">{Math.max(1, Math.round(file.size / 1024))} KB</span>
              <button type="button" onClick={() => setFile(null)} aria-label={tx('أزل الملف', 'Remove the file')} className="grid size-8 place-items-center rounded-lg hover:bg-surface-2"><X className="size-4" aria-hidden="true" /></button>
            </span>}
          </div>
        )}
      </Field>
    );
    const wide = f.kind === 'textarea';
    return (
      <Field key={f.id} label={label} optional={!req} error={errText(shown[f.id])} className={cn(wide && 'sm:col-span-2')}
        hint={f.kind === 'order' && topic?.linkOrder ? tx('نربط رسالتك بالطلب إذا طابق جوالك جوال الطلب', 'We link your message to the order when your mobile matches it') : undefined}>
        {(p) => f.kind === 'textarea' ? <Textarea {...p} dir="auto" value={v} onChange={(e) => set(e.target.value)} maxLength={1200} />
          : f.kind === 'select' ? <Select {...p} value={v} onChange={(e) => set(e.target.value)}><option value="">{tx('اختر…', 'Choose…')}</option>{f.options.filter((o) => o.ar.trim()).map((o, i) => <option key={i} value={o.ar}>{l(o) || o.ar}</option>)}</Select>
            : <Input {...p} value={v} onChange={(e) => set(e.target.value)} maxLength={140}
              type={f.kind === 'email' ? 'email' : f.kind === 'mobile' ? 'tel' : 'text'} inputMode={f.kind === 'mobile' || f.kind === 'order' ? 'numeric' : undefined}
              dir={f.kind === 'email' || f.kind === 'mobile' || f.kind === 'order' ? 'ltr' : 'auto'}
              autoComplete={f.kind === 'email' ? 'email' : f.kind === 'mobile' ? 'tel' : f.id === 'name' ? 'name' : 'off'}
              placeholder={f.kind === 'mobile' ? '05XXXXXXXX' : f.kind === 'order' ? '#10482' : undefined} />}
      </Field>
    );
  };

  return (
    <section aria-labelledby="cf-h" className={cn(PANEL, 'mt-8 space-y-5 p-5 sm:p-6')} data-free-app="contactform">
      <div>
        <h2 id="cf-h" className={H3}>{tx('راسلنا', 'Write to us')}</h2>
        <p className="mt-0.5 text-[13px] text-muted">{tx('تصل رسالتك لفريق خدمة العملاء مباشرة.', 'Your message goes straight to our customer service team.')}</p>
      </div>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        {s.topics.length > 0 && (
          <Field label={<>{tx('الموضوع', 'Topic')}<span aria-hidden="true" className="text-red-600">*</span></>} error={errText(shown.topic)}>
            {(p) => <Select {...p} value={topicId} onChange={(e) => setTopicId(e.target.value)}><option value="">{tx('اختر…', 'Choose…')}</option>{s.topics.map((t) => <option key={t.id} value={t.id}>{l(t.label) || t.label.ar}</option>)}</Select>}
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">{s.fields.map(field)}</div>
        {/* Honeypot: hidden from people and assistive tech; automated senders fill it. */}
        <div aria-hidden="true" className="sr-only">
          <label>Website<input tabIndex={-1} autoComplete="off" name="website" value={honey} onChange={(e) => setHoney(e.target.value)} /></label>
        </div>
        {s.consent.ar.trim() && (
          <div>
            <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" checked={consented} onChange={(e) => setConsented(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-brand-600" />{l(s.consent) || s.consent.ar}</label>
            {shown.consent && <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{errText(shown.consent)}</p>}
          </div>
        )}
        {blocked && <Alert tone="warn" title={blocked === 'rate' ? tx('أرسلت عدة رسائل خلال ساعة', 'You sent several messages this hour') : blocked === 'tooFast' ? tx('أُرسل النموذج بسرعة كبيرة', 'The form was sent too quickly') : tx('تعذّر إرسال الرسالة', 'The message could not be sent')}>
          {blocked === 'rate' ? tx('حاول بعد قليل، أو تابع رسالتك السابقة برقم مرجعها.', 'Try again later, or follow up with your earlier reference.') : blocked === 'tooFast' ? tx('راجع رسالتك ثم أرسلها مرة أخرى.', 'Check your message, then send it again.') : tx('أعد تحميل الصفحة وحاول مجددًا.', 'Reload the page and try again.')}
        </Alert>}
        <Button type="submit" disabled={preview}><Send className="size-4 rtl:-scale-x-100" aria-hidden="true" />{tx('أرسل الرسالة', 'Send message')}</Button>
      </form>
    </section>
  );
}
