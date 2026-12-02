// Review requests (`#/dashboard/apps/free/reviewask`): delay after delivery, channel, message, and an optional reward
// (wallet credit or a single-use coupon) given for any review whatever its rating. Sending to due delivered orders is
// simulated; the link opens a real review page in the store whose reviews go to the existing moderation queue.
import { Gift, Star } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { customersStore, logAction, ordersStore, settingsStore } from '../../../merchant/stores';
import { walletSettingsStore } from '../../../merchant/wallet-store';
import { Badge, Card, CardHeader, InfoHint, LinkButton, Money, Ref, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Field, Select, Textarea, useToast } from '../../../../ds/kit';
import { freeAppsStore, type FreeAppId } from './registry';
import { ASK_DEFAULTS, askErrors, askResults, fillAsk, type AskError, type ReviewAskSettings } from './reviewask-model';
import { AFTER_DELAYS } from './after-delivery';
import { reviewAsksStore } from './marketing-state';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { AfterDueCard, StoreLink } from './marketing-ui';

export default function ReviewAskScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const walletOn = walletSettingsStore.use().enabled;
  const d = useAppDraft<ReviewAskSettings>(id, ASK_DEFAULTS, (x) => askErrors(x, walletOn));
  const s = d.draft;
  const errs = d.errs as AskError[];
  const asks = reviewAsksStore.use();
  const on = !!freeAppsStore.use().reviewask?.on;
  const store = settingsStore.use().store.name;
  const customers = customersStore.use();
  const orders = ordersStore.use();
  const r = askResults(asks);
  const errText: Record<AskError, string> = {
    textAr: tx('اكتب الرسالة بالعربية', 'Write the Arabic message'), textEn: tx('اكتب الرسالة بالإنجليزية', 'Write the English message'), link: tx('الرسالة تحتاج {link}', 'The message needs {link}'),
    vars: tx('متغير غير معروف', 'Unknown placeholder'), amount: tx('من ١ إلى ٥٠٠ ر.س', 'SAR 1 to 500'), pct: tx('من ١ إلى ٥٠٪', '1% to 50%'), valid: tx('من ٧ إلى ٣٦٥ يومًا', '7 to 365 days'),
    walletOff: tx('المحفظة متوقفة في متجرك', 'The wallet is off in your store'),
  };
  const setReward = (p: Partial<ReviewAskSettings['reward']>) => d.set({ reward: { ...s.reward, ...p } });

  const results = (
    <Results items={[
      { label: tx('طلبات تقييم أُرسلت', 'Requests sent'), value: r.sent, sim: true },
      { label: tx('ردّ عليها', 'Answered'), value: r.rate === null ? '—' : `${r.answered} · ${r.rate}${lang === 'ar' ? '٪' : '%'}` },
      { label: tx('متوسط التقييم', 'Average rating'), value: r.avg ?? '—' },
      { label: tx('مكافآت', 'Rewards'), value: <><Money v={r.rewards} />{r.coupons ? <span className="text-sm font-normal text-muted"> + {r.coupons} {tx('كود', 'codes')}</span> : null}</> },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="ra-when">
        <CardHeader id="ra-when" title={tx('متى وكيف', 'When and how')} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('بعد التسليم بـ', 'After delivery by')}>{(p) => <Select {...p} value={s.delayDays} onChange={(e) => d.set({ delayDays: Number(e.target.value) })}>{AFTER_DELAYS.map((n) => <option key={n} value={n}>{tx(`${n} ${n === 1 ? 'يوم' : n <= 10 ? 'أيام' : 'يومًا'}`, `${n} day${n > 1 ? 's' : ''}`)}</option>)}</Select>}</Field>
          <div><span className="mb-1.5 block text-sm font-medium text-fg">{tx('القناة', 'Channel')}</span><Segmented label={tx('القناة', 'Channel')} value={s.channel} onChange={(v) => d.set({ channel: v })} options={[{ value: 'email', label: tx('البريد', 'Email') }, { value: 'sms', label: 'SMS' }]} /></div>
          <Field label={tx('الرسالة بالعربية', 'Message (Arabic)')} hint="{customer} {order} {store} {link}" error={errs.includes('textAr') ? errText.textAr : errs.includes('link') ? errText.link : errs.includes('vars') ? errText.vars : null}>{(p) => <Textarea {...p} dir="rtl" value={s.text.ar} onChange={(e) => d.set({ text: { ...s.text, ar: e.target.value } })} />}</Field>
          <Field label={tx('الرسالة بالإنجليزية', 'Message (English)')} error={errs.includes('textEn') ? errText.textEn : null}>{(p) => <Textarea {...p} dir="ltr" value={s.text.en} onChange={(e) => d.set({ text: { ...s.text, en: e.target.value } })} />}</Field>
        </div>
      </Card>
      <Card aria-labelledby="ra-reward">
        <CardHeader id="ra-reward" title={tx('مكافأة الشكر', 'Thank-you reward')} hint={<InfoHint>{tx('تُعطى لكل تقييم مهما كان عدد النجوم، فلا تشتري تقييمات إيجابية. تصل فور الإرسال.', 'Given for every review whatever the stars, so it never buys good reviews. Arrives on sending.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <Segmented label={tx('المكافأة', 'Reward')} value={s.reward.kind} onChange={(v) => setReward({ kind: v })} options={[{ value: 'none', label: tx('بلا مكافأة', 'None') }, { value: 'wallet', label: tx('رصيد في المحفظة', 'Wallet credit') }, { value: 'coupon', label: tx('كود خصم', 'Discount code') }]} />
          {s.reward.kind === 'wallet' && (
            <>
              <Field label={tx('المبلغ (ر.س)', 'Amount (SAR)')} className="max-w-xs" error={errs.includes('amount') ? errText.amount : null}>{(p) => <NumInput {...p} value={s.reward.amount / 100} onChange={(n) => setReward({ amount: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
              {errs.includes('walletOff') && <Alert tone="warn" title={errText.walletOff}><a className="font-semibold underline" href={link('/dashboard/marketing/wallet')}>{tx('إعدادات المحفظة', 'Wallet settings')}</a></Alert>}
            </>
          )}
          {s.reward.kind === 'coupon' && <Field label={tx('نسبة الخصم ٪', 'Discount %')} className="max-w-xs" hint={tx('كود لاستخدام واحد لهذا العميل', 'A single-use code for this customer')} error={errs.includes('pct') ? errText.pct : null}>{(p) => <NumInput {...p} value={s.reward.pct} onChange={(n) => setReward({ pct: n })} />}</Field>}
          {s.reward.kind === 'coupon' && <Field label={tx('صالح لمدة (يوم)', 'Valid for (days)')} className="max-w-xs" error={errs.includes('valid') ? errText.valid : null}>{(p) => <NumInput {...p} value={s.reward.validDays} onChange={(n) => setReward({ validDays: n })} />}</Field>}
        </div>
      </Card>
      {on && <AfterDueCard app="reviewask" title={tx('طلبات مستحقة', 'Due requests')} hint={tx('طلبات سُلّمت ومضت عليها المدة ولم يُطلب تقييمها.', 'Delivered orders past the delay that weren’t asked yet.')} delayDays={d.saved.delayDays} channel={d.saved.channel}
        sent={new Set(asks.map((x) => x.orderRef))} blockedBy={d.dirty ? tx('احفظ التعديلات أولًا', 'Save your edits first') : null}
        onSend={(recs) => {
          reviewAsksStore.set((l) => [...recs, ...l]);
          const ok = recs.filter((x) => x.status === 'sent').length;
          logAction('apps', { ar: `أرسل ${ok} طلب تقييم`, en: `Sent ${ok} review request(s)` }, { target: 'reviewask' });
          toast({ tone: 'ok', text: tx(`أُرسل ${ok}، فشل ${recs.filter((x) => x.status === 'failed').length}، تُخطّي ${recs.filter((x) => x.status === 'skipped').length} (محاكاة)`, `${ok} sent, ${recs.filter((x) => x.status === 'failed').length} failed, ${recs.filter((x) => x.status === 'skipped').length} skipped (simulated)`) });
        }} />}
      {asks.length > 0 && (
        <Card aria-labelledby="ra-log">
          <CardHeader id="ra-log" title={tx('الطلبات المرسلة', 'Requests sent')} action={<LinkButton size="sm" variant="secondary" href={link('/dashboard/marketing/reviews')}><Star className="size-4" aria-hidden="true" />{tx('التقييمات', 'Reviews')}</LinkButton>} />
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {asks.slice(0, 20).map((a) => {
              const c = customers.find((x) => x.id === a.customerId);
              return (
                <li key={a.token} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <Ref>#{a.orderRef}</Ref>
                  <span className="min-w-0 flex-1 truncate text-fg">{c?.name[lang] ?? a.customerId}</span>
                  {a.answeredAt ? <Badge tone="green">{tx(`قيّم ${a.rating}★`, `Rated ${a.rating}★`)}</Badge> : a.status === 'sent' ? <Badge tone="sky">{tx('بانتظار الرد', 'Awaiting reply')}</Badge> : a.status === 'failed' ? <Badge tone="red">{tx('فشل الإرسال', 'Failed')}</Badge> : <Badge tone="gray">{tx('بلا عنوان', 'No address')}</Badge>}
                  {a.reward && <Badge tone="brand" icon={<Gift className="size-3.5" aria-hidden="true" />}>{a.reward.kind === 'wallet' ? <Money v={a.reward.amount} /> : <bdi dir="ltr">{a.reward.ref}</bdi>}</Badge>}
                  {a.status === 'sent' && !a.answeredAt && <StoreLink path={`/review/${a.token}`}>{tx('صفحة العميل', 'Customer’s page')}</StoreLink>}
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );

  const sample = orders.find((o) => o.ship === 'delivered') ?? orders[0];
  const body = fillAsk(s.text[lang], { customer: sample?.customer[lang].split(' ')[0] ?? '', store, order: `#${sample?.ref ?? ''}`, link: `lak.link/r/…` });
  const preview = (
    <PreviewFrame page={s.channel === 'email' ? tx('بريد', 'Email') : 'SMS'} note={tx('بيانات طلب مُسلَّم حقيقي من متجرك.', 'Filled with a real delivered order from your store.')}>
      <p className="whitespace-pre-wrap rounded-2xl bg-surface p-3 text-[13px] leading-relaxed text-fg shadow-sm" dir={lang === 'ar' ? 'rtl' : 'ltr'}>{body}</p>
      {s.reward.kind !== 'none' && <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Gift className="size-3.5" aria-hidden="true" />{s.reward.kind === 'wallet' ? tx(`مكافأة ${(s.reward.amount / 100) || 0} ر.س في المحفظة بعد التقييم`, `SAR ${(s.reward.amount / 100) || 0} wallet credit after reviewing`) : tx(`كود خصم ${s.reward.pct}٪ بعد التقييم`, `${s.reward.pct}% code after reviewing`)}</p>}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
