// Satisfaction survey (`#/dashboard/apps/free/nps`): the one question, delay after delivery, channel and the score at
// or below which an inbox case opens. Sending is simulated; answers come from the real survey page in the store.
// Results: NPS from real answers, the split, and the cases opened.
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { customersStore, logAction, settingsStore } from '../../../merchant/stores';
import { Badge, Card, CardHeader, InfoHint, Ref, Segmented, useTx } from '../../../../ds/ui';
import { Field, Select, Switch, Input, useToast } from '../../../../ds/kit';
import { freeAppsStore, type FreeAppId } from './registry';
import { NPS_DEFAULTS, fillQuestion, groupOf, npsErrors, npsScore, type NpsError, type NpsSettings } from './nps-model';
import { AFTER_DELAYS } from './after-delivery';
import { npsStore } from './marketing-state';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { AfterDueCard, StoreLink } from './marketing-ui';

export default function NpsScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const d = useAppDraft<NpsSettings>(id, NPS_DEFAULTS, npsErrors);
  const s = d.draft;
  const errs = d.errs as NpsError[];
  const list = npsStore.use();
  const on = !!freeAppsStore.use().nps?.on;
  const store = settingsStore.use().store.name;
  const customers = customersStore.use();
  const r = npsScore(list);
  const cases = list.filter((x) => x.caseId).length;
  const errText: Record<NpsError, string> = { qAr: tx('اكتب السؤال بالعربية', 'Write the Arabic question'), qEn: tx('اكتب السؤال بالإنجليزية', 'Write the English question'), long: tx('١٤٠ حرفًا كحد أقصى', '140 characters at most'), caseAt: tx('من ٠ إلى ٨', '0 to 8') };

  const results = (
    <Results items={[
      { label: 'NPS', value: r.nps === null ? '—' : r.nps, hint: tx('نسبة المروّجين (٩–١٠) ناقص نسبة المنتقدين (٠–٦)، من الإجابات الفعلية', '% promoters (9–10) minus % detractors (0–6), from real answers') },
      { label: tx('إجابات', 'Answers'), value: `${r.answers} / ${r.sent}`, hint: tx('من الاستبيانات المرسلة (الإرسال محاكاة)', 'Of surveys sent (sending is simulated)') },
      { label: tx('مروّجون · محايدون · منتقدون', 'Promoters · passives · detractors'), value: <span className="text-base">{r.promoters} · {r.passives} · {r.detractors}</span> },
      { label: tx('حالات في صندوق الخدمة', 'Inbox cases'), value: cases },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="np-q">
        <CardHeader id="np-q" title={tx('السؤال', 'The question')} hint={<InfoHint>{tx('سؤال واحد من ٠ إلى ١٠، و{store} يُستبدل باسم متجرك.', 'One 0–10 question; {store} becomes your store name.')}</InfoHint>} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('بالعربية', 'Arabic')} error={errs.includes('qAr') ? errText.qAr : null}>{(p) => <Input {...p} dir="rtl" value={s.question.ar} onChange={(e) => d.set({ question: { ...s.question, ar: e.target.value } })} />}</Field>
          <Field label={tx('بالإنجليزية', 'English')} error={errs.includes('qEn') ? errText.qEn : errs.includes('long') ? errText.long : null}>{(p) => <Input {...p} dir="ltr" value={s.question.en} onChange={(e) => d.set({ question: { ...s.question, en: e.target.value } })} />}</Field>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 sm:col-span-2"><span className="text-sm font-medium text-fg">{tx('اسأل عن السبب (اختياري للعميل)', 'Ask for the reason (optional for the customer)')}</span><Switch checked={s.askReason} onChange={(v) => d.set({ askReason: v })} label={tx('اسأل عن السبب', 'Ask for the reason')} /></label>
        </div>
      </Card>
      <Card aria-labelledby="np-when">
        <CardHeader id="np-when" title={tx('متى ولمن', 'When and to whom')} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('بعد التسليم بـ', 'After delivery by')}>{(p) => <Select {...p} value={s.delayDays} onChange={(e) => d.set({ delayDays: Number(e.target.value) })}>{AFTER_DELAYS.map((n) => <option key={n} value={n}>{tx(`${n} ${n === 1 ? 'يوم' : n <= 10 ? 'أيام' : 'يومًا'}`, `${n} day${n > 1 ? 's' : ''}`)}</option>)}</Select>}</Field>
          <div><span className="mb-1.5 block text-sm font-medium text-fg">{tx('القناة', 'Channel')}</span><Segmented label={tx('القناة', 'Channel')} value={s.channel} onChange={(v) => d.set({ channel: v })} options={[{ value: 'email', label: tx('البريد', 'Email') }, { value: 'sms', label: 'SMS' }]} /></div>
          <Field label={tx('افتح حالة متابعة عند تقييم', 'Open a follow-up case at a score of')} hint={tx('أو أقل، في صندوق خدمة العملاء', 'or lower, in the service inbox')} error={errs.includes('caseAt') ? errText.caseAt : null}>
            {(p) => <Select {...p} value={s.caseAt} onChange={(e) => d.set({ caseAt: Number(e.target.value) })}>{Array.from({ length: 9 }, (_, n) => <option key={n} value={n}>{n}</option>)}</Select>}
          </Field>
        </div>
      </Card>
      {on && <AfterDueCard app="nps" title={tx('استبيانات مستحقة', 'Due surveys')} hint={tx('طلبات سُلّمت ومضت عليها المدة ولم يُرسل لها الاستبيان.', 'Delivered orders past the delay that weren’t surveyed yet.')} delayDays={d.saved.delayDays} channel={d.saved.channel}
        sent={new Set(list.map((x) => x.orderRef))} blockedBy={d.dirty ? tx('احفظ التعديلات أولًا', 'Save your edits first') : null}
        onSend={(recs) => {
          npsStore.set((l) => [...recs, ...l]);
          const ok = recs.filter((x) => x.status === 'sent').length;
          logAction('apps', { ar: `أرسل ${ok} استبيان رضا`, en: `Sent ${ok} satisfaction survey(s)` }, { target: 'nps' });
          toast({ tone: 'ok', text: tx(`أُرسل ${ok} (محاكاة)`, `${ok} sent (simulated)`) });
        }} />}
      {list.length > 0 && (
        <Card aria-labelledby="np-log">
          <CardHeader id="np-log" title={tx('الاستبيانات', 'Surveys')} />
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {list.slice(0, 20).map((x) => (
              <li key={x.token} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <Ref>#{x.orderRef}</Ref>
                <span className="min-w-0 flex-1 truncate text-fg">{customers.find((c) => c.id === x.customerId)?.name[lang] ?? x.customerId}{x.comment ? <span className="block truncate text-xs text-muted">{x.comment}</span> : null}</span>
                {typeof x.score === 'number' ? <Badge tone={groupOf(x.score) === 'promoter' ? 'green' : groupOf(x.score) === 'passive' ? 'amber' : 'red'}>{x.score}/10</Badge>
                  : x.status === 'sent' ? <Badge tone="sky">{tx('بانتظار الرد', 'Awaiting reply')}</Badge> : x.status === 'failed' ? <Badge tone="red">{tx('فشل الإرسال', 'Failed')}</Badge> : <Badge tone="gray">{tx('بلا عنوان', 'No address')}</Badge>}
                {x.caseId && <a href={link(`/dashboard/inbox/${x.caseId}`)} className="text-[13px] font-semibold text-brand-700 hover:underline dark:text-brand-300"><Ref>{x.caseId}</Ref></a>}
                {x.status === 'sent' && typeof x.score !== 'number' && <StoreLink path={`/nps/${x.token}`}>{tx('صفحة العميل', 'Customer’s page')}</StoreLink>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );

  const preview = (
    <PreviewFrame page="/nps">
      <p className="text-sm font-semibold text-fg">{fillQuestion(s.question[lang], store)}</p>
      <div className="mt-3 grid grid-cols-6 gap-1 sm:grid-cols-11" aria-hidden="true">{Array.from({ length: 11 }, (_, n) => <span key={n} className="grid h-8 place-items-center rounded-md border border-border bg-surface text-xs tabular-nums">{n}</span>)}</div>
      <p className="mt-3 text-xs text-muted">{tx(`تقييم ${s.caseAt} أو أقل يفتح حالة متابعة.`, `A score of ${s.caseAt} or lower opens a follow-up case.`)}</p>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
