// One chat (`#/m/chat/<caseId>`): the order it is about and what the customer is worth, the thread (messages, team
// notes, history), Arabic/English canned replies filled from the case, and a reply box. Sending previews exactly what
// reaches the customer, then records the reply with the dashboard's inbox actions (replyCase + the order's message log)
// — delivery is simulated. Status, priority and assignee change from a sheet, with undo.
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, ExternalLink, Lock, MessageSquareReply, Send, SlidersHorizontal, StickyNote, Truck, UserRound } from 'lucide-react';
import { useLang } from '../../../core/lang';
import type { Route } from '../../../core/router';
import { formatInt } from '../../../core/format';
import { CARRIERS, total } from '../../merchant/domain';
import { caseMessage, type NoticeChannel } from '../../merchant/ops';
import { cannedStore, productsStore, reviewsStore, settingsStore, teamStore } from '../../merchant/stores';
import {
  CASE_STATUSES, PRIORITIES, addCaseNote, assignCase, fillCanned, replyCase, replyProblem, setPriority, setStatus,
  type Case, type CaseStatus, type Priority,
} from '../../merchant/inbox';
import { caseContext, cannedFor, cannedVars, scriptMismatch, type CaseContext, type Sources } from '../../dashboard/inbox/model';
import { bodyPatch, draftBody, draftsStore, emptyDraft, saveCase, simStore, type ComposerDraft } from '../../dashboard/inbox/state';
import { PRIO_TONE, SlaChip, StatusBadge, useInboxText } from '../../dashboard/inbox/text';
import { PayBadge, ShipBadge, saveOrder, useActor } from '../../dashboard/orders/ui';
import { TODAY } from '../../dashboard/marketing/model';
import { Alert, Simulated, Textarea, useToast } from '../../../ds/kit';
import { Badge, EmptyState, Money, Ref, cn, useTx } from '../../../ds/ui';
import { BarButton, BigButton, Sheet, TopBar, Page } from '../kit';
import { mhref } from '../nav';
import { useCasePerms } from './perms';
import { addressFor, channelsFor, maskAddr, replyChannel, type Contact } from './model';

const fmtTime = (lang: 'ar' | 'en', at: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Riyadh' }).format(at);
const contactOf = (ctx: CaseContext): Contact => ({ email: ctx.order?.contact?.email ?? ctx.customer?.email, phone: ctx.order?.contact?.phone ?? ctx.customer?.phone });

export function CaseScreen({ id, all, src, now, route }: { id: string; all: Case[]; src: Sources; now: number; route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const T = useInboxText();
  const perms = useCasePerms();
  const [sheet, setSheet] = useState<'manage' | null>(null);
  const f = route.query.get('f') ?? undefined;
  const back = { href: mhref('chat', { f }), label: tx('كل المحادثات', 'All chats') };
  const c = all.find((x) => x.id === id);
  if (!perms.manage) return <><TopBar title={tx('المحادثة', 'Chat')} back={back} /><Page><div className="px-4"><EmptyState as="h2" icon={<Lock className="size-6" aria-hidden="true" />} title={tx('المحادثات ليست ضمن دورك', 'Chats are not part of your role')} /></div></Page></>;
  if (!c) return (
    <><TopBar title={tx('المحادثة', 'Chat')} back={back} />
      <Page><div className="px-4"><EmptyState as="h2" title={tx('لا محادثة بهذا الرقم', 'No chat with this number')} action={<a className="font-semibold text-brand-700 dark:text-brand-300" href={back.href}>{back.label}</a>}><Ref>{id}</Ref></EmptyState></div></Page></>
  );
  const ctx = caseContext(c, all, src);
  return (
    <>
      <TopBar back={back} title={c.customer[lang]} sub={<>{c.subject[lang]} · <Ref>{c.id}</Ref></>}
        actions={<BarButton label={tx('الحالة والمسؤول', 'Status and owner')} onClick={() => setSheet('manage')} data-m-manage=""><SlidersHorizontal className="size-5" aria-hidden="true" /></BarButton>} />
      <Page className="pt-3">
        <div className="flex flex-wrap items-center gap-1.5 px-4" data-m-case-status={c.status}>
          <StatusBadge s={c.status} /><SlaChip c={c} now={now} />
          {(c.priority === 'urgent' || c.priority === 'high') && <Badge tone={PRIO_TONE[c.priority]}>{T.prio(c.priority)}</Badge>}
          <span className="text-xs text-muted">{T.type(c.type)}{c.ship && ` · ${T.issue(c.ship.issue)}`} · {c.lang === 'ar' ? tx('يقرأ العربية', 'Reads Arabic') : tx('يقرأ الإنجليزية', 'Reads English')}</span>
        </div>
        <Context c={c} ctx={ctx} />
        <Thread c={c} />
        {perms.reply ? <Composer c={c} ctx={ctx} /> : (
          <p className="mx-4 flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-muted"><Lock className="size-4 shrink-0" aria-hidden="true" />{tx('الرد على العملاء يحتاج دور المالك أو التجهيز أو التسويق.', 'Replying to customers needs the owner, fulfilment or marketing role.')}</p>
        )}
        <p className="px-4 text-xs text-muted">{tx(`نفس المحادثة في لوحة التحكم: `, 'Same case in the dashboard: ')}<a className="font-semibold text-brand-700 dark:text-brand-300" href={`#/dashboard/inbox/${c.id}`}>{tx('افتحها هناك', 'open it there')}</a></p>
      </Page>
      {sheet === 'manage' && <ManageSheet c={c} onClose={() => setSheet(null)} />}
    </>
  );
}

/* ---------- Order and customer context ---------- */

function Context({ c, ctx }: { c: Case; ctx: CaseContext }) {
  const tx = useTx();
  const { lang } = useLang();
  const o = ctx.order;
  const v = ctx.value;
  const stat = (label: string, value: ReactNode) => <div className="min-w-0"><dt className="truncate text-[11px] text-muted">{label}</dt><dd className="text-sm font-semibold tabular-nums text-fg">{value}</dd></div>;
  const parcel = o?.fulfilments.filter((x) => !x.voided).at(-1);
  return (
    <section aria-label={tx('سياق المحادثة', 'Chat context')} className="mx-4 overflow-hidden rounded-2xl border border-border bg-surface" data-m-context>
      {o ? (
        <a href={mhref(`orders/${o.ref}`)} className="flex items-center gap-3 border-b border-border px-4 py-3 no-underline active:bg-surface-2" data-m-order-link={o.ref}>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[15px] font-bold text-fg">{tx('الطلب', 'Order')} <Ref>#{o.ref}</Ref></span>
            <span className="mt-1 flex flex-wrap gap-1"><PayBadge o={o} /><ShipBadge o={o} /></span>
            <span className="mt-1 block truncate text-xs text-muted">{tx(`${o.items.reduce((s, i) => s + i.qty, 0)} قطعة`, `${o.items.reduce((s, i) => s + i.qty, 0)} item(s)`)} · {o.items.map((i) => i.name[lang]).join('، ')}{parcel ? ` · ${CARRIERS[parcel.carrier ?? 'a'].name[lang]}` : ''}</span>
          </span>
          <span className="shrink-0 text-end"><Money v={total(o)} className="text-sm font-bold text-fg" /><span className="mt-1 flex items-center justify-end gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300">{tx('افتح', 'Open')}<ExternalLink className="size-3" aria-hidden="true" /></span></span>
        </a>
      ) : <p className="border-b border-border px-4 py-3 text-sm text-muted">{tx('لا طلب مرتبط بهذه المحادثة.', 'No order is linked to this chat.')}</p>}
      <div className="px-4 py-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted"><UserRound className="size-3.5" aria-hidden="true" />{tx('قيمة العميل', 'Customer value')}{ctx.customer && <span className="font-normal">· {ctx.customer.city[lang]}</span>}</p>
        <dl className="grid grid-cols-4 gap-2" data-m-value>
          {stat(tx('الطلبات', 'Orders'), formatInt(v.orders))}
          {stat(tx('أنفق', 'Spent'), <Money v={v.spent} />)}
          {stat(tx('المتوسط', 'Avg.'), v.aov === null ? '—' : <Money v={v.aov} />)}
          {stat(tx('مفتوحة أخرى', 'Other open'), formatInt(v.openCases))}
        </dl>
        {v.refunded > 0 && <p className="mt-2 text-xs text-muted">{tx('مستردات سابقة: ', 'Refunded before: ')}<Money v={v.refunded} /></p>}
        {c.actions.length > 0 && <p className="mt-2 text-xs text-muted">{tx('بدأ من المحادثة: ', 'Started from this chat: ')}{c.actions.map((a) => a.ref ?? a.kind).join('، ')}</p>}
      </div>
    </section>
  );
}

/* ---------- Thread ---------- */

function Thread({ c }: { c: Case }) {
  const tx = useTx();
  const { lang } = useLang();
  const T = useInboxText();
  const endRef = useRef<HTMLLIElement>(null);
  const items: { at: number; key: string; node: ReactNode }[] = [];
  for (const m of c.messages) {
    const mine = m.from === 'store';
    const carrier = m.from === 'carrier';
    items.push({ at: m.at, key: m.id, node: (
      <li className={cn('flex', mine ? 'justify-end' : 'justify-start')} data-m-msg={m.from}>
        <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2.5', mine ? cn('rounded-ee-md text-white', m.status === 'failed' ? 'bg-red-700' : 'bg-brand-600') : carrier ? 'rounded-es-md border border-sky-500/30 bg-sky-500/10' : 'rounded-es-md bg-surface-2')}>
          <p className={cn('whitespace-pre-line break-words text-[15px] leading-relaxed', mine ? 'text-white' : 'text-fg')} dir="auto" lang={m.lang}>{m.text}</p>
          <p className={cn('mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px]', mine ? 'text-white/80' : 'text-muted')}>
            {carrier && <Truck className="size-3" aria-hidden="true" />}
            <span>{mine ? m.by ?? tx('المتجر', 'Store') : carrier ? CARRIERS[m.by as 'a' | 'b']?.name[lang] ?? tx('الناقل', 'Carrier') : c.customer[lang].split(' ')[0]}</span>
            {m.channel && <><span aria-hidden="true">·</span><span>{T.channel(m.channel)}</span></>}
            <span aria-hidden="true">·</span><time dateTime={new Date(m.at).toISOString()}>{fmtTime(lang, m.at)}</time>
            {mine && <><span aria-hidden="true">·</span><span>{m.status === 'failed' ? tx('لم يُرسل', 'Not sent') : tx('أُرسل (محاكاة)', 'Sent (simulated)')}</span></>}
          </p>
        </div>
      </li>
    ) });
  }
  for (const n of c.notes) items.push({ at: n.at, key: n.id, node: (
    <li className="rounded-2xl border border-dashed border-amber-500/50 bg-amber-500/10 px-3.5 py-2.5" data-m-note="">
      <p className="mb-1 flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-300"><StickyNote className="size-3" aria-hidden="true" /><span className="font-semibold">{tx('ملاحظة داخلية · لا يراها العميل', 'Internal note · customer can’t see it')}</span></p>
      <p className="whitespace-pre-line break-words text-sm text-fg" dir="auto">{n.text}</p>
      <p className="mt-1 text-[11px] text-muted">{n.by} · {fmtTime(lang, n.at)}</p>
    </li>
  ) });
  const evText = (what: string, detail?: string) => {
    if (what.startsWith('status:')) return tx(`الحالة: ${T.status(what.slice(7) as CaseStatus)}`, `Status: ${T.status(what.slice(7) as CaseStatus)}`);
    if (what.startsWith('priority:')) return tx(`الأولوية: ${T.prio(what.slice(9) as Priority)}`, `Priority: ${T.prio(what.slice(9) as Priority)}`);
    return ({ assigned: tx(`أُسندت إلى ${detail}`, `Assigned to ${detail}`), unassigned: tx('أُزيل المسؤول', 'Unassigned'), escalated: tx(`صُعّدت للناقل · ${detail}`, `Escalated to carrier · ${detail}`), repliedClosed: tx('رُدّ وأُغلقت', 'Replied and resolved'), replyFailed: tx('تعذّر إرسال رد', 'A reply was not sent'), publicReply: tx('نُشر رد علني', 'Public reply posted') } as Record<string, string>)[what];
  };
  for (const [i, e] of c.log.entries()) {
    const t = evText(e.what, e.detail);
    if (t) items.push({ at: e.at, key: `ev${i}`, node: <li className="flex items-center gap-2 text-[11px] text-muted"><span className="h-px flex-1 bg-border" aria-hidden="true" /><span className="text-center">{t} · {e.by === 'customer' ? tx('العميل', 'customer') : e.by}</span><span className="h-px flex-1 bg-border" aria-hidden="true" /></li> });
  }
  items.sort((a, b) => a.at - b.at);
  const n = c.messages.length + c.notes.length;
  useEffect(() => { if (n > 1 && location.hash.includes('#/m/chat/')) endRef.current?.scrollIntoView({ block: 'nearest' }); }, [n]);
  return (
    <section aria-label={tx('المحادثة', 'Conversation')} className="px-4">
      <ol className="space-y-3" data-m-thread>{items.map((x) => <Fragment key={x.key}>{x.node}</Fragment>)}<li ref={endRef} aria-hidden="true" /></ol>
    </section>
  );
}

/* ---------- Reply box ---------- */

function Composer({ c, ctx }: { c: Case; ctx: CaseContext }) {
  const tx = useTx();
  const { lang: ui } = useLang();
  const T = useInboxText();
  const toast = useToast();
  const who = useActor();
  const canned = cannedStore.use();
  const drafts = draftsStore.use();
  const store = settingsStore.use().store.name;
  const sim = simStore.use();
  const product = c.productId ? productsStore.get().find((p) => p.id === c.productId)?.name : undefined;
  const d = drafts[c.id] ?? emptyDraft();
  const [tried, setTried] = useState(false);
  const [sheet, setSheet] = useState<'canned' | 'preview' | null>(null);
  const set = (p: Partial<ComposerDraft>) => draftsStore.set((x) => ({ ...x, [c.id]: { ...(x[c.id] ?? emptyDraft()), ...p } }));
  const lang = d.lang ?? c.lang;
  const channel = replyChannel(c, d.channel);
  const contact = contactOf(ctx);
  const to = channel === 'store' ? undefined : addressFor(contact, channel);
  const options = cannedFor(canned, c.type);
  // The fields (customer's name…) are filled in the language of the text, not the one shown before the switch.
  const varsIn = (l: 'ar' | 'en') => cannedVars(c, l, store, product, `${location.origin}${location.pathname}#/store/track/`);
  const vars = varsIn(lang);
  const insert = (cid: string, l = lang) => { const x = canned.find((k) => k.id === cid); if (x) set({ text: fillCanned(x.body[l], varsIn(l)), canned: cid, lang: l, mode: 'reply' }); };
  const switchLang = (l: 'ar' | 'en') => {
    const x = d.canned ? canned.find((k) => k.id === d.canned) : undefined;
    // Unchanged canned text (also one filled with the other language's fields by an older build) swaps over.
    if (x && (['ar', 'en'] as const).some((v) => d.text === fillCanned(x.body[lang], varsIn(v)))) insert(x.id, l); else set({ lang: l });
  };
  const body = draftBody(d);
  const problem = d.mode === 'reply' ? replyProblem(d.text) : !body.trim() ? 'empty' : null;
  const noAddr = d.mode === 'reply' && channel !== 'store' && !to;
  const isQuestion = c.type === 'question' && channel === 'store';
  const review = c.sourceId ? reviewsStore.get().find((r) => r.id === c.sourceId) : undefined;

  const go = () => {
    setTried(true);
    if (problem) return;
    if (d.mode === 'note') {
      saveCase(addCaseNote(c, body, who.name, Date.now()), { ar: `ملاحظة داخلية على ${c.id}`, en: `Internal note on ${c.id}` });
      set({ note: '' }); setTried(false);
      toast({ tone: 'ok', text: tx('أُضيفت الملاحظة؛ لا يراها العميل', 'Note added; the customer does not see it') });
      return;
    }
    if (noAddr) return;
    setTried(false);
    setSheet('preview');
  };

  /** Same steps as the dashboard's reply dialog (dashboard/inbox/modals.tsx ReplyModal): nothing leaves the browser. */
  const send = () => {
    const now = Date.now();
    const text = d.text.trim();
    if (isQuestion) {
      if (review) reviewsStore.set((l) => l.map((r) => (r.id === review.id ? { ...r, reply: { text, by: who.name, at: TODAY }, status: 'published', log: [...r.log, { what: 'replied', by: who.name, at: TODAY }] } : r)));
      saveCase(replyCase(c, { text, lang, channel: 'email', status: 'sent', close: true }, who.name, now), { ar: `ردّ على السؤال ${c.sourceId} ونُشر في صفحة المنتج`, en: `Answered question ${c.sourceId}; published on the product page` });
      draftsStore.set((x) => ({ ...x, [c.id]: { ...emptyDraft(), note: x[c.id]?.note } }));
      setSheet(null);
      toast({ tone: 'ok', text: tx('نُشرت الإجابة في صفحة المنتج', 'Answer published on the product page') });
      return;
    }
    const ch = channel as NoticeChannel;
    const status = !to || sim.failSend ? 'failed' : 'sent';
    let next = replyCase(c, { text, lang, channel: ch, status, close: d.close }, who.name, now);
    if (ctx.order) saveOrder(caseMessage(ctx.order, { channel: ch, lang, to, subject: lang === 'ar' ? `بخصوص طلبك #${ctx.order.ref}` : `About your order #${ctx.order.ref}`, body: text, fail: sim.failSend, caseId: c.id }, who, now));
    if (status === 'sent' && c.type === 'review' && d.publicToo && review) {
      reviewsStore.set((l) => l.map((r) => (r.id === review.id ? { ...r, reply: { text, by: who.name, at: TODAY }, log: [...r.log, { what: 'replied', by: who.name, at: TODAY }] } : r)));
      next = { ...next, log: [...next.log, { what: 'publicReply', by: who.name, at: now }] };
    }
    saveCase(next, status === 'sent' ? { ar: `ردّ على ${c.id} عبر ${T.channel(ch)}`, en: `Replied to ${c.id} by ${ch}` } : { ar: `تعذّر إرسال رد ${c.id}`, en: `Reply to ${c.id} failed` });
    setSheet(null);
    if (status === 'sent') {
      draftsStore.set((x) => ({ ...x, [c.id]: { ...emptyDraft(), note: x[c.id]?.note } }));
      toast({ tone: 'ok', text: d.close ? tx('أُرسل الرد (محاكاة) وأُغلقت المحادثة', 'Reply sent (simulated); chat resolved') : tx('أُرسل الرد (محاكاة)؛ بانتظار العميل', 'Reply sent (simulated); waiting on the customer') });
    } else toast({ tone: 'bad', text: tx('لم يقبل مزوّد الرسائل الرد؛ النص محفوظ، أعد المحاولة.', 'The message provider did not accept it; your text is kept, try again.') });
  };

  const err = tried && problem ? ({ empty: tx('اكتب نصًا', 'Write something'), long: tx('النص أطول من 1000 حرف', 'Longer than 1000 characters'), vars: tx('عبّئ المتغيرات بين { }', 'Fill in the {placeholders}') } as Record<string, string>)[problem] : null;
  const chip = 'inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-semibold text-fg';

  return (
    <section aria-label={tx('الرد', 'Reply')} className="mx-4 space-y-3 rounded-2xl border border-border bg-surface p-3" data-m-composer>
      <div role="group" aria-label={tx('نوع الكتابة', 'Writing')} className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {(['reply', 'note'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={d.mode === m} onClick={() => { set({ mode: m }); setTried(false); }}
            className={cn('min-h-10 rounded-lg text-[13px] font-semibold', d.mode === m ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>
            {m === 'reply' ? tx('رد للعميل', 'Reply to customer') : tx('ملاحظة داخلية', 'Internal note')}
          </button>
        ))}
      </div>
      {d.mode === 'reply' && (
        <div className="flex flex-wrap gap-2">
          {options.length > 0 && <button type="button" className={cn(chip, 'border-brand-300 text-brand-700 dark:border-brand-500/40 dark:text-brand-300')} onClick={() => setSheet('canned')} data-m-canned-open=""><MessageSquareReply className="size-4" aria-hidden="true" />{tx('ردود جاهزة', 'Canned replies')}</button>}
          <label className={cn(chip, 'relative')}>
            <span>{channel === 'store' ? tx('صفحة المنتج', 'Product page') : T.channel(channel)}</span><ChevronDown className="size-3.5 text-muted" aria-hidden="true" />
            <select aria-label={tx('القناة', 'Channel')} className="absolute inset-0 cursor-pointer opacity-0" value={channel} onChange={(e) => set({ channel: e.target.value })}>
              {channelsFor(c).map((x) => <option key={x} value={x}>{x === 'store' ? tx('صفحة المنتج (علني)', 'Product page (public)') : T.channel(x)}</option>)}
            </select>
          </label>
          <label className={cn(chip, 'relative')}>
            <span>{lang === 'ar' ? 'العربية' : 'English'}</span><ChevronDown className="size-3.5 text-muted" aria-hidden="true" />
            <select aria-label={tx('لغة الرد', 'Reply language')} className="absolute inset-0 cursor-pointer opacity-0" value={lang} onChange={(e) => switchLang(e.target.value as 'ar' | 'en')}>
              <option value="ar">العربية</option><option value="en">English</option>
            </select>
          </label>
        </div>
      )}
      {noAddr && <p className="text-xs font-medium text-red-700 dark:text-red-400">{tx(`لا ${T.channel(channel)} لهذا العميل؛ اختر قناة أخرى.`, `No ${T.channel(channel).toLowerCase()} for this customer; pick another channel.`)}</p>}
      {d.mode === 'reply' && to && <p className="text-xs text-muted">{tx('إلى ', 'To ')}<bdi dir="ltr">{maskAddr(to)}</bdi>{lang !== c.lang && <span className="text-amber-700 dark:text-amber-300"> · {tx('ليست لغة العميل', 'not the customer’s language')}</span>}</p>}
      <div>
        <label htmlFor={`m-reply-${c.id}`} className="sr-only">{d.mode === 'reply' ? tx('نص الرد', 'Reply text') : tx('ملاحظة للفريق فقط', 'Note for the team only')}</label>
        <Textarea id={`m-reply-${c.id}`} aria-invalid={!!err || undefined} dir={d.mode === 'reply' ? (lang === 'ar' ? 'rtl' : 'ltr') : 'auto'} value={body} onChange={(e) => set(bodyPatch(d, e.target.value))}
          placeholder={d.mode === 'reply' ? tx('اكتب ردك أو اختر ردًا جاهزًا…', 'Write a reply or pick a canned one…') : tx('ملاحظة للفريق — لا يراها العميل', 'Note for the team — the customer won’t see it')}
          className={cn('min-h-28 text-[15px]', d.mode === 'note' && 'border-amber-500/40 bg-amber-500/5')} />
        {err && <p className="mt-1 text-sm font-medium text-red-600 dark:text-red-400" role="alert">{err}</p>}
        {d.mode === 'reply' && scriptMismatch(d.text, lang) && <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{tx('النص بلغة غير لغة الرد المختارة.', 'The text is not in the chosen reply language.')}</p>}
      </div>
      {d.mode === 'reply' && channel !== 'store' && (
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-fg">
          <span>{tx('أغلق المحادثة بعد الإرسال', 'Resolve after sending')}</span>
          <input type="checkbox" className="size-5 accent-brand-600" checked={d.close} onChange={(e) => set({ close: e.target.checked })} />
        </label>
      )}
      {d.mode === 'reply' && c.type === 'review' && review && (
        <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-fg">
          <span>{tx('انشره ردًا علنيًا تحت التقييم أيضًا', 'Also post as a public reply under the review')}</span>
          <input type="checkbox" className="size-5 accent-brand-600" checked={d.publicToo} onChange={(e) => set({ publicToo: e.target.checked })} />
        </label>
      )}
      <div className="flex gap-2">
        {body && <BigButton tone="secondary" className="flex-none px-4" onClick={() => { set(d.mode === 'note' ? { note: '' } : { text: '', canned: undefined }); setTried(false); }}>{tx('امسح', 'Clear')}</BigButton>}
        <BigButton onClick={go} disabled={noAddr} data-m-send="">
          {d.mode === 'reply' ? <><Send className="size-5 rtl:-scale-x-100" aria-hidden="true" />{isQuestion ? tx('عاين وانشر', 'Preview & publish') : tx('عاين وأرسل', 'Preview & send')}</> : <><StickyNote className="size-5" aria-hidden="true" />{tx('أضف الملاحظة', 'Add note')}</>}
        </BigButton>
      </div>

      {sheet === 'canned' && (
        <Sheet title={tx('ردود جاهزة', 'Canned replies')} onClose={() => setSheet(null)}>
          <p className="mb-3 text-xs text-muted">{tx(`تُعبّأ باسم العميل ورقم الطلب، بلغة الرد (${lang === 'ar' ? 'العربية' : 'الإنجليزية'}). تقدر تعدّل النص قبل الإرسال.`, `Filled with the customer’s name and order number, in the reply language (${lang === 'ar' ? 'Arabic' : 'English'}). You can edit before sending.`)}</p>
          <ul className="space-y-2" data-m-canned-list>
            {options.map((o) => {
              const body = fillCanned(o.body[lang], vars);
              return (
                <li key={o.id}>
                  <button type="button" data-m-canned={o.id} onClick={() => { insert(o.id); setSheet(null); }} className="w-full rounded-2xl border border-border bg-surface px-4 py-3 text-start active:bg-surface-2">
                    <span className="block text-[15px] font-semibold text-fg">{o.title[ui]}</span>
                    <span className="mt-1 line-clamp-3 block text-[13px] leading-relaxed text-muted" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>{body}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Sheet>
      )}

      {sheet === 'preview' && (
        <Sheet title={isQuestion ? tx('معاينة الإجابة', 'Preview the answer') : tx('معاينة الرد', 'Preview the reply')} onClose={() => setSheet(null)}
          footer={<><BigButton tone="secondary" onClick={() => setSheet(null)}>{tx('عدّل', 'Edit')}</BigButton><BigButton onClick={send} data-m-confirm-send=""><Send className="size-5 rtl:-scale-x-100" aria-hidden="true" />{isQuestion ? tx('انشر', 'Publish') : tx('أرسل', 'Send')}</BigButton></>}>
          <dl className="mb-3 grid grid-cols-3 gap-2 text-sm">
            <div><dt className="text-xs text-muted">{tx('إلى', 'To')}</dt><dd className="font-medium text-fg">{c.customer[ui]}</dd></div>
            <div><dt className="text-xs text-muted">{tx('القناة', 'Channel')}</dt><dd className="font-medium text-fg">{isQuestion ? tx('صفحة المنتج', 'Product page') : T.channel(channel)}{to && <span className="block text-xs text-muted"><bdi dir="ltr">{maskAddr(to)}</bdi></span>}</dd></div>
            <div><dt className="text-xs text-muted">{tx('اللغة', 'Language')}</dt><dd className="font-medium text-fg">{lang === 'ar' ? 'العربية' : 'English'}</dd></div>
          </dl>
          <div className="rounded-2xl border border-border bg-surface-2 p-4" dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
            <p className="mb-2 text-xs text-muted">{isQuestion ? tx('كما تظهر للمتسوقين', 'As shoppers see it') : tx('ما يصل للعميل', 'What the customer receives')}</p>
            <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-fg" data-m-preview-text>{d.text.trim()}</p>
            {!isQuestion && <p className="mt-3 text-xs text-muted">— {store}</p>}
          </div>
          {scriptMismatch(d.text, lang) && <div className="mt-3"><Alert tone="warn">{tx('الرد ليس بلغة العميل.', 'The reply is not in the customer’s language.')}</Alert></div>}
          <ul className="mt-3 space-y-1 text-xs text-muted">
            {!isQuestion && <li>{d.close ? tx('تُغلق المحادثة بعد الإرسال.', 'The chat closes after sending.') : tx('تصير «بانتظار العميل» (تبويب «بانتظار غيرك») وتتوقف المهلة.', 'It becomes “waiting on customer” (the “Waiting on others” tab) and the clock pauses.')}</li>}
            {!isQuestion && ctx.order && <li>{tx(`يُسجّل في رسائل الطلب #${ctx.order.ref}.`, `Logged in order #${ctx.order.ref}’s messages.`)}</li>}
            {isQuestion && <li>{tx('تُنشر الإجابة مع السؤال في صفحة المنتج وتُغلق المحادثة.', 'The answer is published with the question on the product page and the chat closes.')}</li>}
          </ul>
          <p className="mt-3 flex items-center gap-2"><Simulated /><span className="text-xs text-muted">{tx('معاينة: لا يُرسل شيء فعليًا للعميل.', 'Preview: nothing actually reaches the customer.')}</span></p>
        </Sheet>
      )}
    </section>
  );
}

/* ---------- Status, priority and owner ---------- */

function ManageSheet({ c, onClose }: { c: Case; onClose: () => void }) {
  const tx = useTx();
  const T = useInboxText();
  const toast = useToast();
  const who = useActor();
  const members = teamStore.use().members.filter((m) => m.status === 'active');
  const change = (next: Case, ar: string, en: string) => {
    if (next === c) return;
    saveCase(next, { ar, en });
    toast({ tone: 'ok', text: tx(ar, en), action: { label: tx('تراجع', 'Undo'), run: () => saveCase(c, { ar: `تراجع في ${c.id}`, en: `Undo on ${c.id}` }) } });
  };
  const row = 'flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-start text-[15px] text-fg active:bg-surface-2 disabled:opacity-50';
  return (
    <Sheet title={tx('الحالة والمسؤول', 'Status and owner')} onClose={onClose}>
      <h3 className="mb-1 text-xs font-semibold text-muted">{tx('الحالة', 'Status')}</h3>
      <ul className="mb-4" data-m-status-list>
        {CASE_STATUSES.map((s) => (
          <li key={s}>
            <button type="button" className={row} disabled={s === 'carrier' && !c.ship?.ticket} aria-pressed={c.status === s} data-m-status={s}
              onClick={() => { change(setStatus(c, s, who.name, Date.now()), `${c.id}: ${T.status(s)}`, `${c.id}: ${T.status(s)}`); onClose(); }}>
              <span className="flex-1">{T.status(s)}{s === 'carrier' && !c.ship?.ticket && <span className="block text-xs text-muted">{tx('بعد التصعيد للناقل من لوحة التحكم', 'After escalating to the carrier from the dashboard')}</span>}</span>
              {c.status === s && <CheckCircle2 className="size-5 text-brand-600" aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
      <h3 className="mb-1 text-xs font-semibold text-muted">{tx('الأولوية', 'Priority')}</h3>
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-surface-2 p-1">
        {PRIORITIES.map((p) => <button key={p} type="button" aria-pressed={c.priority === p} onClick={() => change(setPriority(c, p, who.name, Date.now()), `${c.id}: أولوية ${T.prio(p)}`, `${c.id}: ${T.prio(p)} priority`)}
          className={cn('min-h-11 rounded-lg text-[13px] font-semibold', c.priority === p ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>{T.prio(p)}</button>)}
      </div>
      <h3 className="mb-1 text-xs font-semibold text-muted">{tx('المسؤول', 'Owner')}</h3>
      <ul>
        {[{ id: '', name: '' }, ...members].map((m) => (
          <li key={m.id || 'none'}>
            <button type="button" className={row} aria-pressed={(c.assignee ?? '') === m.name} data-m-assign={m.name || '-'}
              onClick={() => change(assignCase(c, m.name || undefined, who.name, Date.now()), m.name ? `أُسندت ${c.id} إلى ${m.name}` : `${c.id} بلا مسؤول`, m.name ? `${c.id} assigned to ${m.name}` : `${c.id} unassigned`)}>
              <span className="flex-1">{m.name ? (m.name === who.name ? tx(`${m.name} (أنا)`, `${m.name} (me)`) : m.name) : tx('بلا مسؤول', 'Nobody')}</span>
              {(c.assignee ?? '') === m.name && <CheckCircle2 className="size-5 text-brand-600" aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
