// Store legal pages written in Settings → Policies (dashboard/settings/legal.tsx):
// `#/store/page/complaints` — the merchant's complaints text, contact details, reply time and a form that opens a case
// in the service inbox; `#/store/page/licences` — public registry facts from the approved store verification only.
import { useState } from 'react';
import { BadgeCheck, Check, Mail, Phone } from 'lucide-react';
import { Badge, Button, cn } from '../../../ds/ui';
import { Field, Input, Select, Textarea } from '../../../ds/kit';
import { customersStore, inboxStore, logAction, settingsStore } from '../../merchant/stores';
import { verificationStore } from '../../merchant/verification-store';
import { openFromStore, REPLY_MAX } from '../../merchant/inbox';
import { legalStore } from '../../dashboard/settings/stores';
import { licenceFacts } from '../../dashboard/settings/legal-model';
import { Crumbs, H1, H3, PANEL, WRAP, to, useS } from '../kit';
import { EMAIL_RE } from '../domain';

const MIN = 10;

export function ComplaintsPage() {
  const { t, lang } = useS();
  const ar = lang === 'ar';
  const c = legalStore.use().complaints;
  const store = settingsStore.use().store;
  const text = c.text[lang].trim() || c.text[ar ? 'en' : 'ar'].trim();
  const [kind, setKind] = useState<'complaint' | 'suggestion'>('complaint');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [order, setOrder] = useState('');
  const [msg, setMsg] = useState('');
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const contactOk = EMAIL_RE.test(contact.trim()) || /^\+?[0-9٠-٩\s]{9,15}$/.test(contact.trim());
  const e = {
    name: !name.trim() ? (ar ? 'اكتب اسمك' : 'Enter your name') : null,
    contact: !contactOk ? (ar ? 'بريد أو رقم جوال صحيح لنرد عليك' : 'A valid email or mobile so we can reply') : null,
    msg: msg.trim().length < MIN ? (ar ? `اكتب ${MIN} أحرف على الأقل` : `Write at least ${MIN} characters`) : msg.length > REPLY_MAX ? (ar ? `${REPLY_MAX} حرف كحد أقصى` : `${REPLY_MAX} characters maximum`) : null,
  };
  const submit = () => {
    setTried(true);
    if (e.name || e.contact || e.msg) return;
    const ref = order.replace(/[^0-9]/g, '');
    const cust = customersStore.get().find((x) => x.email?.toLowerCase() === contact.trim().toLowerCase());
    const base = openFromStore(inboxStore.get(), { orderRef: ref, customer: { ar: name.trim(), en: name.trim() }, customerId: cust?.id, topic: kind === 'complaint' ? 'item' : 'other', text: `${msg.trim()}\n\n${ar ? 'للتواصل' : 'Contact'}: ${contact.trim()}`, lang }, Date.now());
    const cs = { ...base, type: kind === 'complaint' ? 'complaint' as const : 'message' as const, orderRef: ref || undefined, subject: kind === 'complaint' ? { ar: 'شكوى من صفحة الشكاوى', en: 'Complaint from the complaints page' } : { ar: 'اقتراح من صفحة الشكاوى', en: 'Suggestion from the complaints page' } };
    inboxStore.set((l) => [cs, ...l]);
    logAction('orders', { ar: `وصلت ${kind === 'complaint' ? 'شكوى' : 'اقتراح'} من صفحة الشكاوى (${cs.id})`, en: `A ${kind} arrived from the complaints page (${cs.id})` }, { target: cs.id });
    setSent(cs.id); setMsg(''); setTried(false);
  };
  return (
    <div className={cn(WRAP, 'max-w-3xl py-6 sm:py-10')} data-legal="complaints">
      <Crumbs items={[{ label: t.home, href: to() }, { label: ar ? 'الشكاوى والاقتراحات' : 'Complaints and suggestions' }]} />
      <h1 className={H1}>{ar ? 'الشكاوى والاقتراحات' : 'Complaints and suggestions'}</h1>
      <div className="mt-6 space-y-4 text-[15px] leading-loose text-fg/90">{text.split(/\n+/).map((p, i) => <p key={i} dir="auto">{p}</p>)}</div>
      <section aria-labelledby="sf-cmp-c" className={cn(PANEL, 'mt-8 space-y-3 p-5 sm:p-6')}>
        <h2 id="sf-cmp-c" className={H3}>{ar ? 'طرق التواصل' : 'How to reach us'}</h2>
        <ul className="space-y-2 text-sm">
          {store.email && <li className="flex items-center gap-2"><Mail className="size-4 text-muted" aria-hidden="true" /><a href={`mailto:${store.email}`} className="underline-offset-2 hover:underline"><bdi dir="ltr">{store.email}</bdi></a></li>}
          {store.phone && <li className="flex items-center gap-2"><Phone className="size-4 text-muted" aria-hidden="true" /><bdi dir="ltr">{store.phone}</bdi></li>}
          <li className="text-muted">{ar ? `نرد خلال ${c.responseDays === 1 ? 'يوم عمل واحد' : c.responseDays === 2 ? 'يومي عمل' : `${c.responseDays} أيام عمل`}.` : `We reply within ${c.responseDays} working day${c.responseDays === 1 ? '' : 's'}.`}</li>
          {c.moc && <li className="text-muted">{ar ? 'إن لم تُحل شكواك معنا، يمكنك التواصل مع وزارة التجارة على الرقم 1900.' : 'If we can’t resolve your complaint, you can contact the Ministry of Commerce on 1900.'}</li>}
        </ul>
      </section>
      {c.form && (
        <section aria-labelledby="sf-cmp-f" className={cn(PANEL, 'mt-6 space-y-4 p-5 sm:p-6')}>
          <h2 id="sf-cmp-f" className={H3}>{ar ? 'أرسل لنا' : 'Write to us'}</h2>
          {sent && <p role="status" className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-sm text-emerald-800 dark:text-emerald-300" data-sent={sent}><Check className="size-4" aria-hidden="true" />{ar ? `وصلتنا رسالتك. رقمها ${sent}.` : `We received your message. Its number is ${sent}.`}</p>}
          <form noValidate className="grid gap-4 sm:grid-cols-2" onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
            <Field label={ar ? 'النوع' : 'Type'}>{(p) => <Select {...p} value={kind} onChange={(ev) => setKind(ev.target.value as typeof kind)}><option value="complaint">{ar ? 'شكوى' : 'Complaint'}</option><option value="suggestion">{ar ? 'اقتراح' : 'Suggestion'}</option></Select>}</Field>
            <Field label={ar ? 'رقم الطلب' : 'Order number'} optional>{(p) => <Input {...p} dir="ltr" inputMode="numeric" value={order} onChange={(ev) => setOrder(ev.target.value)} />}</Field>
            <Field label={ar ? 'الاسم' : 'Name'} error={tried ? e.name : null}>{(p) => <Input {...p} autoComplete="name" value={name} onChange={(ev) => setName(ev.target.value)} />}</Field>
            <Field label={ar ? 'البريد أو الجوال' : 'Email or mobile'} error={tried ? e.contact : null}>{(p) => <Input {...p} dir="ltr" value={contact} onChange={(ev) => setContact(ev.target.value)} />}</Field>
            <Field className="sm:col-span-2" label={ar ? 'الرسالة' : 'Message'} error={tried ? e.msg : null} hint={<span className="tabular-nums">{msg.length}/{REPLY_MAX}</span>}>{(p) => <Textarea {...p} rows={4} dir="auto" value={msg} onChange={(ev) => setMsg(ev.target.value)} />}</Field>
            <div className="sm:col-span-2"><Button type="submit" size="lg">{ar ? 'أرسل' : 'Send'}</Button></div>
          </form>
        </section>
      )}
    </div>
  );
}

export function LicencesPage() {
  const { t, lang, d } = useS();
  const ar = lang === 'ar';
  const s = legalStore.use().licences;
  const v = verificationStore.use();
  const r = licenceFacts(v, s);
  return (
    <div className={cn(WRAP, 'max-w-3xl py-6 sm:py-10')} data-legal="licences">
      <Crumbs items={[{ label: t.home, href: to() }, { label: ar ? 'الرخص والسجل التجاري' : 'Licences and registration' }]} />
      <h1 className={H1}>{ar ? 'الرخص والسجل التجاري' : 'Licences and registration'}</h1>
      {r.state === 'ready' ? (
        <>
          <p className="mt-3"><Badge tone="green" icon={<BadgeCheck className="size-3.5" aria-hidden="true" />}>{ar ? 'بيانات موثّقة لدى «لك»' : 'Details verified by LAK'}{r.verifiedAt ? ` · ${d(r.verifiedAt)}` : ''}</Badge></p>
          <dl className={cn(PANEL, 'mt-6 divide-y divide-border text-[15px]')}>
            {r.facts.map((f) => <div key={f.key} className="flex flex-wrap justify-between gap-2 px-5 py-3.5"><dt className="text-muted">{f.label[lang]}</dt><dd className="font-semibold">{f.valueL ? f.valueL[lang] : <bdi dir={f.ltr ? 'ltr' : undefined}>{f.value}</bdi>}</dd></div>)}
          </dl>
        </>
      ) : <p className="mt-6 text-muted">{ar ? 'بيانات السجل التجاري لهذا المتجر قيد التوثيق وستظهر هنا بعد اعتمادها.' : 'This store’s registration details are being verified and will show here once approved.'}</p>}
    </div>
  );
}
