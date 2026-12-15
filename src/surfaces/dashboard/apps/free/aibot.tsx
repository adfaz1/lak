// Auto-reply assistant settings (`#/dashboard/apps/free/aibot`): which questions it answers and from what data, its
// tone and messages, when it answers, a test chat that runs the real engine on the store's data, the conversation log
// and the resolution rate computed from it. It answers inside the store's live chat (free app «livechat»).
import { useEffect, useRef, useState } from 'react';
import { Bot, Inbox, MessageCircle, RotateCcw, Send, TriangleAlert } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, FilterChip, Input, Switch, Textarea } from '../../../../ds/kit';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { CHAT_DEFAULTS, isOpen } from './livechat-model';
import { useMinute } from './livechat-store';
import { AppLayout, AppSaveBar, Results, useAppDraft } from './store-kit';
import { BOT_DEFAULTS, BOT_START, GREETINGS, INTENT_NAME, BOT_TEXT_MAX, SWITCHABLE, botProblems, botStats, convIntent, convOutcome, last4, respond, type BotError, type BotIntent, type BotSettings, type BotState, type ConvOutcome } from './aibot-model';
import { botLogStore, botSuggestStore, recordTurn, useBotData } from './aibot-run';
import type { L } from '../../../merchant/domain';

const OUT_TONE: Record<ConvOutcome, 'green' | 'amber' | 'gray'> = { resolved: 'green', handover: 'amber', open: 'gray' };
const QUICK: L[] = [
  { ar: 'وين طلبي؟', en: 'Where is my order?' }, { ar: 'كم التوصيل للرياض؟', en: 'How much is delivery to Riyadh?' }, { ar: 'أبي أرجع منتج', en: 'I want to return an item' },
  { ar: 'وش طرق الدفع؟', en: 'How can I pay?' }, { ar: 'عندكم عباية سوداء؟', en: 'Do you have the black abaya?' }, { ar: 'أبي موظف', en: 'Talk to a person' },
];

export default function AibotScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<BotSettings>(id, BOT_DEFAULTS, botProblems);
  const s = d.draft;
  const errs = d.errs as BotError[];
  const apps = freeAppsStore.use();
  const data = useBotData();
  const log = botLogStore.use();
  const sug = botSuggestStore.use();
  const st = botStats(log);
  const chatOn = isOn(apps, 'livechat');
  const errText: Record<BotError, string> = {
    none: tx('شغّل موضوعًا واحدًا على الأقل', 'Turn on at least one topic'), greeting: tx('اكتب الترحيب باللغتين', 'Write the greeting in both languages'),
    handover: tx('اكتب رسالة التحويل باللغتين', 'Write the hand-over message in both languages'), handoverAway: tx('اكتب رسالة خارج الدوام باللغتين', 'Write the away message in both languages'),
    long: tx(`النص أطول من ${BOT_TEXT_MAX} حرفًا`, `Longer than ${BOT_TEXT_MAX} characters`), vars: tx('المتغير الوحيد المسموح {store}', 'The only placeholder allowed is {store}'),
  };
  const pct = (x: number) => `${Math.round(x * 100)}${lang === 'ar' ? '٪' : '%'}`;

  /** Where each topic's answer comes from, and whether that source is ready. */
  const source: Partial<Record<BotIntent, { text: string; warn?: string; href?: string }>> = {
    order: { text: tx(`${data.orders.length} طلبًا في المتجر · يتحقق بآخر ٤ أرقام من الجوال`, `${data.orders.length} store orders · verified by the mobile’s last 4 digits`) },
    shipping: { text: tx(`${data.shipMethods.length} طرق توصيل و${data.zones.length} مناطق من إعدادات الشحن`, `${data.shipMethods.length} delivery methods and ${data.zones.length} zones from shipping settings`), href: '/dashboard/settings/shipping' },
    returns: data.returnsPolicy ? { text: tx(`سياسة الإرجاع المنشورة · ${data.returnDays} يومًا`, `Published returns policy · ${data.returnDays} days`), href: '/dashboard/settings/policies' } : { text: '', warn: tx('سياسة الإرجاع غير منشورة: يحوّل السؤال لموظف', 'Returns policy not published: questions go to a person'), href: '/dashboard/settings/policies' },
    payment: data.methods.length ? { text: tx(`${data.methods.length} طرق دفع مفعّلة`, `${data.methods.length} payment methods on`), href: '/dashboard/settings/payments' } : { text: '', warn: tx('لا طرق دفع مفعّلة', 'No payment methods on'), href: '/dashboard/settings/payments' },
    product: { text: tx(`${data.products.length} منتجًا معروضًا · النافد يُقال نافدًا`, `${data.products.length} products on sale · sold out said honestly`) },
    hours: data.hours ? { text: tx('من تطبيق «ساعات العمل والإجازات»', 'From the “Hours & holidays” app') } : data.chat ? { text: tx('من ساعات الدردشة المباشرة', 'From live-chat hours'), href: '/dashboard/apps/free/hours' } : { text: '', warn: tx('لا ساعات محددة: يحوّل لموظف', 'No hours set: goes to a person'), href: '/dashboard/apps/free/hours' },
    faq: isOn(apps, 'faq') ? { text: tx(`${data.faq.length} سؤالًا من تطبيق «الأسئلة الشائعة»`, `${data.faq.length} entries from the “FAQ” app`), href: '/dashboard/apps/free/faq' } : { text: '', warn: tx('تطبيق «الأسئلة الشائعة» غير مفعّل', 'The “FAQ” app is not on'), href: '/dashboard/apps/free/faq' },
    greeting: { text: tx('أول رسالة في المحادثة', 'The first message in a chat') },
  };

  const results = (
    <Results items={[
      { label: tx('محادثات المتجر', 'Store chats'), value: st.convs, sim: true, hint: tx('من أسئلة المتسوقين في هذه الجلسة؛ محادثات التجربة لا تُحسب', 'Shopper questions this session; test chats are not counted') },
      { label: tx('حلّها المساعد', 'Solved by the assistant'), value: st.resolved },
      { label: tx('حُوّلت لموظف', 'Handed to a person'), value: st.handover },
      { label: tx('نسبة الحل الآلي', 'Automatic resolution rate'), value: st.rate === null ? '—' : pct(st.rate), sim: true, hint: tx('المحلولة ÷ (المحلولة + المحوّلة)', 'Solved ÷ (solved + handed over)') },
    ]} />
  );

  const settings = (
    <>
      {!chatOn && (
        <Alert tone="warn" title={tx('يرد المساعد داخل نافذة الدردشة في المتجر', 'The assistant replies inside the store chat window')}>
          {tx('شغّل تطبيق «الدردشة المباشرة» ليظهر للمتسوقين. التجربة أدناه تعمل الآن.', 'Turn on the “Live chat” app so shoppers see it. The test below works now.')}{' '}
          <a className="font-semibold underline" href={link('/dashboard/apps/free/livechat')}>{tx('الدردشة المباشرة', 'Live chat')}</a>
        </Alert>
      )}
      <Card aria-labelledby="ab-topics">
        <CardHeader id="ab-topics" title={tx('ماذا يجيب', 'What it answers')} hint={<InfoHint>{tx('كل إجابة من بيانات متجرك الحية. ما لا يعرفه يحوّله لموظف ولا يخمّن.', 'Every answer comes from your live store data. What it does not know goes to a person; it never guesses.')}</InfoHint>} />
        <ul className="divide-y divide-border px-5 pb-3">
          {SWITCHABLE.map((i) => {
            const src = source[i];
            return (
              <li key={i} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-fg">{INTENT_NAME[i][lang]}</span>
                  {src?.warn ? <span className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300"><TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" />{src.warn}{src.href && <a className="font-semibold underline" href={link(src.href)}>{tx('أصلح', 'Fix')}</a>}</span>
                    : <span className="block text-xs text-muted">{src?.text}</span>}
                </span>
                <Switch checked={s.intents[i] !== false} onChange={(v) => d.set({ intents: { ...s.intents, [i]: v } })} label={INTENT_NAME[i][lang]} />
              </li>
            );
          })}
        </ul>
        {errs.includes('none') && <p className="px-5 pb-4 text-xs font-medium text-red-600 dark:text-red-400">{errText.none}</p>}
      </Card>
      <Card aria-labelledby="ab-voice">
        <CardHeader id="ab-voice" title={tx('الأسلوب والرسائل', 'Tone & messages')} hint={<InfoHint>{tx('اكتب {store} ليظهر اسم متجرك.', 'Write {store} to show your store name.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-fg">{tx('الأسلوب بالعربية', 'Arabic tone')}</span>
            <Segmented label={tx('الأسلوب', 'Tone')} value={s.tone} onChange={(v) => d.set({ tone: v, ...(s.greeting.ar === GREETINGS[s.tone].ar ? { greeting: GREETINGS[v] } : {}) })} options={[{ value: 'friendly', label: tx('ودّي باللهجة', 'Friendly, dialect') }, { value: 'formal', label: tx('رسمي', 'Formal') }]} />
          </div>
          {([['greeting', tx('الترحيب', 'Greeting')], ['handover', tx('عند التحويل لموظف (في الدوام)', 'Hand-over (in hours)')], ['handoverAway', tx('عند التحويل خارج الدوام', 'Hand-over (away)')]] as const).map(([k, label]) => (
            <fieldset key={k} className="space-y-2">
              <legend className="mb-1 text-[13px] font-semibold text-fg">{label}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label={tx('بالعربية', 'Arabic')} error={errs.includes(k) && !s[k].ar.trim() ? errText[k] : null}>{(p) => <Textarea {...p} dir="rtl" value={s[k].ar} maxLength={BOT_TEXT_MAX + 40} onChange={(e) => d.set({ [k]: { ...s[k], ar: e.target.value } } as Partial<BotSettings>)} className="min-h-20" />}</Field>
                <Field label={tx('بالإنجليزية', 'English')} error={errs.includes(k) && !s[k].en.trim() ? errText[k] : null}>{(p) => <Textarea {...p} dir="ltr" value={s[k].en} maxLength={BOT_TEXT_MAX + 40} onChange={(e) => d.set({ [k]: { ...s[k], en: e.target.value } } as Partial<BotSettings>)} className="min-h-20" />}</Field>
              </div>
            </fieldset>
          ))}
          {(errs.includes('long') || errs.includes('vars')) && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText[errs.includes('long') ? 'long' : 'vars']}</p>}
        </div>
      </Card>
      <Card aria-labelledby="ab-when">
        <CardHeader id="ab-when" title={tx('متى يرد', 'When it replies')} hint={<InfoHint>{tx('ساعات الدوام هي ساعات الدردشة المباشرة.', 'Office hours are the live-chat hours.')}</InfoHint>} />
        <div className="space-y-3 px-5 pb-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3">
            <span className="text-sm font-medium text-fg">{tx('يرد المساعد', 'The assistant replies')}</span>
            <Segmented label={tx('يرد المساعد', 'The assistant replies')} value={s.mode} onChange={(v) => d.set({ mode: v })} options={[{ value: 'always', label: tx('دائمًا أولًا', 'Always first') }, { value: 'offHours', label: tx('خارج الدوام فقط', 'Only when away') }]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3">
            <span className="text-sm font-medium text-fg">{tx('يحوّل لموظف بعد سؤال لم يفهمه', 'Hand over after questions it did not get')}</span>
            <Segmented label={tx('عدد المحاولات', 'Tries')} value={String(s.unknownTries) as '1' | '2'} onChange={(v) => d.set({ unknownTries: Number(v) as 1 | 2 })} options={[{ value: '1', label: tx('مرة', 'Once') }, { value: '2', label: tx('مرتين', 'Twice') }]} />
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3">
            <span className="text-sm font-medium text-fg">{tx('رد مقترح لرسائل واتساب في صندوق الخدمة', 'Suggested reply for WhatsApp messages in the inbox')} <InfoHint>{tx('يظهر فوق خانة الرد؛ لا يُرسل شيء إلا بعد مراجعتك.', 'Shown above the reply box; nothing is sent until you review it.')}</InfoHint></span>
            <Switch checked={s.inboxSuggest} onChange={(v) => d.set({ inboxSuggest: v })} label={tx('رد مقترح في صندوق الخدمة', 'Suggested reply in the inbox')} />
          </label>
        </div>
      </Card>
    </>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={<TestChat s={s} />} />
      <ConvLog />
      {sug.used > 0 && <p className="text-xs text-muted">{tx(`استخدمت ${sug.used} ردًا مقترحًا في صندوق الخدمة هذه الجلسة.`, `You used ${sug.used} suggested replies in the inbox this session.`)}</p>}
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}

/** A chat with the real engine, on the draft settings and the store's live data. Nothing reaches a shopper. */
function TestChat({ s }: { s: BotSettings }) {
  const tx = useTx();
  const { lang } = useLang();
  const data = useBotData();
  const apps = freeAppsStore.use();
  const now = useMinute();
  const chatHoursOpen = isOpen(settingsOf(apps, 'livechat', CHAT_DEFAULTS), now);
  const [office, setOffice] = useState<'open' | 'away'>(chatHoursOpen ? 'open' : 'away');
  const [turns, setTurns] = useState<{ q: string; a: string; intent: BotIntent; handover: boolean }[]>([]);
  const [state, setState] = useState<BotState>(BOT_START);
  const [conv, setConv] = useState<string>();
  const [text, setText] = useState('');
  const sample = data.orders.find((o) => last4(o.contact.phone));
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = endRef.current?.parentElement; if (el) el.scrollTop = el.scrollHeight; }, [turns.length]);
  const ask = (q: string) => {
    if (!q.trim()) return;
    const r = respond(q, state, data, s, { now: Date.now(), officeOpen: office === 'open', lang });
    setConv(recordTurn(conv, 'test', q, r));
    setState(r.state);
    setTurns((t) => [...t, { q: q.trim(), a: r.text, intent: r.intent, handover: r.outcome === 'handover' }]);
    setText('');
  };
  const reset = () => { setTurns([]); setState(BOT_START); setConv(undefined); };
  const greet = s.greeting[lang].replace(/\{store\}/g, data.store[lang]);
  return (
    <Card aria-labelledby="ab-test" className="overflow-hidden">
      <CardHeader id="ab-test" title={tx('جرّب المساعد', 'Try the assistant')} hint={<InfoHint>{tx('يشغّل المحرك الحقيقي على بيانات متجرك وإعداداتك قبل الحفظ. لا يصل شيء لعميل ولا تُنشأ حالة.', 'Runs the real engine on your store data and unsaved settings. Nothing reaches a shopper and no case is created.')}</InfoHint>}
        action={turns.length ? <Button size="sm" variant="ghost" onClick={reset}><RotateCcw className="size-4" aria-hidden="true" />{tx('محادثة جديدة', 'New chat')}</Button> : undefined} />
      <div className="space-y-3 px-4 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented label={tx('الوقت في التجربة', 'Time in the test')} value={office} onChange={setOffice} options={[{ value: 'open', label: tx('في الدوام', 'In hours') }, { value: 'away', label: tx('خارج الدوام', 'Away') }]} />
          {sample && <span className="text-xs text-muted">{tx('جرّب الطلب', 'Try order')} <Ref>{sample.ref}</Ref> · {tx('آخر ٤', 'last 4')} <Ref>{last4(sample.contact.phone)}</Ref></span>}
        </div>
        <div className="scrollbar-thin h-80 space-y-2 overflow-y-auto rounded-xl border border-border bg-bg p-3 text-sm" aria-live="polite">
          <p dir="auto" className="max-w-[85%] rounded-2xl rounded-ss-sm bg-surface-2 px-3 py-2">{greet}</p>
          {turns.map((t, i) => (
            <div key={i} className="space-y-2">
              <div className="flex justify-end"><p dir="auto" className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-se-sm bg-brand-600 px-3 py-2 text-white">{t.q}</p></div>
              <div className="flex flex-col items-start">
                <p dir="auto" className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-ss-sm bg-surface-2 px-3 py-2">{t.a}</p>
                <span className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted"><Bot className="size-3" aria-hidden="true" />{INTENT_NAME[t.intent][lang]}{t.handover && <> · <Inbox className="size-3" aria-hidden="true" />{tx('في المتجر تُنشأ حالة في صندوق الخدمة', 'In the store this opens an inbox case')}</>}</span>
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map((q) => <button key={q.en} type="button" onClick={() => ask(q[lang])} className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted hover:text-fg">{q[lang]}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
          <Input aria-label={tx('سؤال العميل', 'Shopper’s question')} placeholder={tx('اكتب كأنك عميل…', 'Type as a shopper…')} value={text} onChange={(e) => setText(e.target.value)} className="min-w-0 flex-1" />
          <Button type="submit" aria-label={tx('أرسل', 'Send')}><Send className="size-4 rtl:-scale-x-100" aria-hidden="true" /></Button>
        </form>
      </div>
    </Card>
  );
}

/** Every conversation with its main question, whether it was solved or handed over, and the inbox case. */
function ConvLog() {
  const tx = useTx();
  const { lang } = useLang();
  const log = botLogStore.use();
  const [src, setSrc] = useState('all');
  const [out, setOut] = useState('all');
  const rows = log.filter((c) => (src === 'all' || c.source === src) && (out === 'all' || convOutcome(c) === out)).slice(0, 25);
  const t = (ms: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }).format(ms);
  const OUT: Record<ConvOutcome, string> = { resolved: tx('حلّها المساعد', 'Solved'), handover: tx('حُوّلت لموظف', 'Handed over'), open: tx('لم تكتمل', 'Unfinished') };
  return (
    <Card aria-labelledby="ab-log" className="mt-4">
      <CardHeader id="ab-log" title={tx('سجل المحادثات', 'Conversation log')} action={<LinkButton size="sm" variant="secondary" href={link('/dashboard/inbox')}><Inbox className="size-4" aria-hidden="true" />{tx('صندوق الخدمة', 'Inbox')}</LinkButton>} />
      <div className="flex flex-wrap gap-2 px-5 pb-3">
        <FilterChip label={tx('المصدر', 'Source')} value={src} onChange={setSrc} options={[{ value: 'all', label: tx('الكل', 'All') }, { value: 'store', label: tx('المتجر', 'Store') }, { value: 'test', label: tx('تجربة', 'Test') }]} />
        <FilterChip label={tx('النتيجة', 'Outcome')} value={out} onChange={setOut} options={[{ value: 'all', label: tx('الكل', 'All') }, { value: 'resolved', label: OUT.resolved }, { value: 'handover', label: OUT.handover }, { value: 'open', label: OUT.open }]} />
      </div>
      {rows.length ? (
        <ul className="divide-y divide-border px-5 pb-3">
          {rows.map((c) => {
            const o = convOutcome(c);
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="flex flex-wrap items-center gap-2"><Ref>{c.id}</Ref><Badge tone={c.source === 'test' ? 'gray' : 'sky'}>{c.source === 'test' ? tx('تجربة', 'Test') : tx('المتجر', 'Store')}</Badge><span className="text-xs text-muted">{t(c.at)} · {tx(`${c.turns.length} رسائل`, `${c.turns.length} messages`)}</span></span>
                  <span className="mt-0.5 block truncate text-muted" dir="auto">{c.turns[0]?.q}</span>
                </span>
                <span className="text-xs text-muted">{INTENT_NAME[convIntent(c)][lang]}</span>
                <Badge tone={OUT_TONE[o]}>{OUT[o]}</Badge>
                {c.caseId && <a className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/inbox/${c.caseId}`)}>{c.caseId}</a>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={cn('flex items-center gap-2 px-5 pb-5 text-sm text-muted')}><MessageCircle className="size-4" aria-hidden="true" />{log.length ? tx('لا محادثات بهذه التصفية.', 'No conversations match.') : tx('لا محادثات بعد. جرّب المساعد أعلاه أو اسأل من دردشة المتجر.', 'No conversations yet. Try the assistant above or ask in the store chat.')} {!log.length && <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/store')}>{tx('افتح المتجر', 'Open the store')}</a>}</p>
      )}
    </Card>
  );
}
