// Refer a friend (`#/dashboard/apps/free/referral`): the friend's discount, the referrer's wallet reward and its limits.
// Codes are made by customers on `/store/refer` (or here for a customer). Rewards are credited to the wallet once the
// friend's order is delivered and the return window has passed; self-referrals earn nothing.
import { useEffect, useState } from 'react';
import { Gift, Link2, Users } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { customersStore, logAction, ordersStore } from '../../../merchant/stores';
import { walletSettingsStore, walletStore } from '../../../merchant/wallet-store';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Money, Ref, useTx } from '../../../../ds/ui';
import { Alert, Field, Select, Switch, useToast } from '../../../../ds/kit';
import { freeAppsStore, type FreeAppId } from './registry';
import { REF_DEFAULTS, refErrors, refResults, type RefError, type RefState, type ReferralSettings } from './referral-model';
import { referrersStore } from './marketing-state';
import { applyOfferToCodes, currentRows, ensureReferrer, returnDays, setCodesActive, syncReferralRewards } from './referral-run';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { StoreLink } from './marketing-ui';

export default function ReferralScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const walletOn = walletSettingsStore.use().enabled;
  const d = useAppDraft<ReferralSettings>(id, REF_DEFAULTS, (x) => refErrors(x, walletOn));
  const s = d.draft;
  const errs = d.errs as RefError[];
  const on = !!freeAppsStore.use().referral?.on;
  const refs = referrersStore.use();
  const customers = customersStore.use();
  const ledger = walletStore.use();
  ordersStore.use();
  const rows = currentRows();
  const res = refResults(rows, ledger);
  const [pick, setPick] = useState('');
  // Friend codes follow the app: paused with it, re-activated on resume; due rewards are credited.
  useEffect(() => { setCodesActive(on); if (on) syncReferralRewards(); }, [on]);
  // A saved offer applies to every existing code.
  useEffect(() => { applyOfferToCodes(d.saved); }, [d.saved.friendPct, d.saved.minSpend]); // eslint-disable-line react-hooks/exhaustive-deps
  const errText: Record<RefError, string> = {
    pct: tx('من ١ إلى ٥٠٪', '1% to 50%'), min: tx('مبلغ غير صحيح', 'Invalid amount'), reward: tx('من ١ إلى ٥٠٠ ر.س', 'SAR 1 to 500'), expiry: tx('من ٧ إلى ٧٣٠ يومًا', '7 to 730 days'),
    max: tx('من ١ إلى ١٠٠', '1 to 100'), walletOff: tx('المحفظة متوقفة في متجرك؛ المكافأة تُضاف لها', 'The wallet is off in your store; rewards go there'),
  };
  const stateText: Record<RefState, string> = {
    waiting: tx('بانتظار التوصيل', 'Waiting for delivery'), window: tx('في مدة الإرجاع', 'In the return window'), due: tx('مستحقة', 'Due'), credited: tx('أُضيفت', 'Credited'),
    void: tx('ملغى أو مسترد', 'Cancelled or refunded'), self: tx('دعوة ذاتية', 'Self-referral'), capped: tx('بلغ الحد', 'Limit reached'),
  };
  const tone = (st: RefState) => (st === 'credited' ? 'green' : st === 'self' || st === 'void' ? 'red' : st === 'capped' ? 'gray' : 'amber') as 'green' | 'red' | 'gray' | 'amber';
  const name = (cid?: string) => customers.find((c) => c.id === cid)?.name[lang] ?? cid ?? '—';
  const make = () => {
    const r = ensureReferrer(pick);
    if (!r) return;
    logAction('apps', { ar: `أنشأ رابط دعوة للعميل ${pick}`, en: `Created a referral link for ${pick}` }, { target: r.code });
    toast({ tone: 'ok', text: tx(`رابط العميل جاهز: ${r.code}`, `Customer link ready: ${r.code}`) });
    setPick('');
  };

  const results = (
    <Results items={[
      { label: tx('طلبات الأصدقاء', 'Friends’ orders'), value: res.orders },
      { label: tx('مبيعاتها', 'Their sales'), value: <Money v={res.sales} /> },
      { label: tx('مكافآت أُضيفت', 'Rewards credited'), value: <Money v={res.rewards} /> },
      { label: tx('دعوات ذاتية مُنعت', 'Self-referrals blocked'), value: res.blocked },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="rf-offer">
        <CardHeader id="rf-offer" title={tx('العرض', 'The offer')} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('خصم الصديق ٪', 'Friend’s discount %')} hint={tx('على أول طلب، مرة واحدة لكل عميل', 'On a first order, once per customer')} error={errs.includes('pct') ? errText.pct : null}>{(p) => <NumInput {...p} value={s.friendPct} onChange={(n) => d.set({ friendPct: n })} />}</Field>
          <Field label={tx('أقل مبلغ للطلب (ر.س)', 'Minimum order (SAR)')} error={errs.includes('min') ? errText.min : null}>{(p) => <NumInput {...p} value={s.minSpend / 100} onChange={(n) => d.set({ minSpend: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
          <Field label={tx('مكافأة الداعي في المحفظة (ر.س)', 'Referrer’s wallet reward (SAR)')} error={errs.includes('reward') ? errText.reward : null}>{(p) => <NumInput {...p} value={s.reward / 100} onChange={(n) => d.set({ reward: Number.isFinite(n) ? n * 100 : Number.NaN })} />}</Field>
          <Field label={tx('أقصى عدد مكافآت لكل عميل', 'Most rewards per customer')} error={errs.includes('max') ? errText.max : null}>{(p) => <NumInput {...p} value={s.maxRewards} onChange={(n) => d.set({ maxRewards: n })} />}</Field>
          <div className="space-y-2 sm:col-span-2">
            <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('للمكافأة تاريخ انتهاء', 'The reward expires')}</span><Switch checked={s.expiryDays !== null} onChange={(v) => d.set({ expiryDays: v ? 90 : null })} label={tx('للمكافأة تاريخ انتهاء', 'The reward expires')} /></label>
            {s.expiryDays !== null && <Field label={tx('صالحة لمدة (يوم)', 'Valid for (days)')} className="max-w-xs" error={errs.includes('expiry') ? errText.expiry : null}>{(p) => <NumInput {...p} value={s.expiryDays ?? 0} onChange={(n) => d.set({ expiryDays: n })} />}</Field>}
          </div>
          <p className="flex items-center gap-1 text-xs text-muted sm:col-span-2">{tx(`تُضاف المكافأة بعد التسليم وانتهاء مدة الإرجاع (${returnDays()} يومًا من سياسة الإرجاع).`, `The reward is added after delivery and the return window (${returnDays()} days, from your returns policy).`)}<InfoHint>{tx('الطلب الملغى أو المسترد لا يستحق مكافأة، ولا دعوة العميل لنفسه بالجوال أو البريد نفسه.', 'Cancelled or refunded orders earn nothing, nor does inviting yourself with the same mobile or email.')}</InfoHint></p>
          {errs.includes('walletOff') && <div className="sm:col-span-2"><Alert tone="warn" title={errText.walletOff}><a className="font-semibold underline" href={link('/dashboard/marketing/wallet')}>{tx('إعدادات المحفظة', 'Wallet settings')}</a></Alert></div>}
        </div>
      </Card>
      <Card aria-labelledby="rf-codes">
        <CardHeader id="rf-codes" title={tx('روابط العملاء', 'Customer links')} action={<StoreLink path="/refer">{tx('صفحة «ادعُ صديقًا»', '“Refer a friend” page')}</StoreLink>} />
        <div className="flex flex-wrap items-end gap-2 px-5 pb-3">
          <Field label={tx('أنشئ رابطًا لعميل', 'Create a link for a customer')} className="min-w-48 flex-1">{(p) => <Select {...p} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">{tx('اختر عميلًا', 'Choose a customer')}</option>{customers.filter((c) => !refs.some((r) => r.customerId === c.id)).map((c) => <option key={c.id} value={c.id}>{c.name[lang]}</option>)}</Select>}</Field>
          <Button variant="secondary" onClick={make} disabled={!pick || !on || !walletOn}><Link2 className="size-4" aria-hidden="true" />{tx('أنشئ', 'Create')}</Button>
        </div>
        {refs.length === 0 ? <EmptyState icon={<Users className="size-6" aria-hidden="true" />} title={tx('لا روابط بعد', 'No links yet')}>{tx('يحصل كل عميل مسجّل على رابطه من صفحة «ادعُ صديقًا» في متجرك.', 'Every signed-in customer gets their link from the “Refer a friend” page in your store.')}</EmptyState> : (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {refs.map((r) => {
              const mine = rows.filter((x) => x.referrerId === r.customerId);
              return (
                <li key={r.code} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <span className="min-w-0 flex-1 truncate text-fg">{name(r.customerId)}</span>
                  <Ref>{r.code}</Ref>
                  <Badge tone="gray">{tx(`${mine.length} طلب`, `${mine.length} orders`)}</Badge>
                  <StoreLink path={`/r/${r.code}`}>{tx('رابط الصديق', 'Friend link')}</StoreLink>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <Card aria-labelledby="rf-rows">
        <CardHeader id="rf-rows" title={tx('طلبات بالدعوة', 'Referred orders')} />
        {rows.length === 0 ? <p className="px-5 pb-5 text-sm text-muted">{tx('لا طلبات بكود دعوة بعد.', 'No orders with a referral code yet.')}</p> : (
          <ul className="divide-y divide-border px-5 pb-3 text-sm">
            {rows.map((r) => (
              <li key={r.orderRef} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <a href={link(`/dashboard/orders/${r.orderRef}`)} className="font-semibold text-brand-700 hover:underline dark:text-brand-300"><Ref>#{r.orderRef}</Ref></a>
                <span className="min-w-0 flex-1 truncate text-fg">{r.friend} <span className="text-muted">← {name(r.referrerId)}</span></span>
                <Money v={r.amount} />
                <Badge tone={tone(r.state)}>{stateText[r.state]}{r.state === 'window' && r.dueOn ? ` · ${r.dueOn}` : ''}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );

  const m = (v: number) => (lang === 'ar' ? `${Number.isFinite(v) ? v / 100 : 0} ر.س` : `SAR ${Number.isFinite(v) ? v / 100 : 0}`);
  const preview = (
    <PreviewFrame page="/refer">
      <div className="space-y-2 text-center">
        <Gift className="mx-auto size-8 text-brand-600" aria-hidden="true" />
        <p className="text-sm font-semibold text-fg">{tx(`صديقك يحصل على ${s.friendPct}٪`, `Your friend gets ${s.friendPct}% off`)}</p>
        <p className="text-xs text-muted">{tx(`وأنت تحصل على ${m(s.reward)} في محفظتك بعد وصول طلبه وانتهاء مدة الإرجاع`, `and you get ${m(s.reward)} in your wallet after their order arrives and the return window ends`)}</p>
        <p className="mx-auto w-fit rounded-lg bg-surface-2 px-3 py-1.5 text-xs" dir="ltr">…/store/r/F7K2QX</p>
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} />
    </>
  );
}
