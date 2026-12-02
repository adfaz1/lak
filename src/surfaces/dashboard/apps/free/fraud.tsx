// Suspicious order filter settings (`#/dashboard/apps/free/fraud`): repeat orders from one mobile, COD above an amount,
// blocked mobiles and emails, delivery city vs. the customer's city. Effect: a matching new online order is tagged,
// noted and held from fulfilment until released or cancelled on its page. Held orders are listed here and offered to
// the work centre through `heldWork` (checkout-apps.ts). A dry run shows what the rules would flag in recent orders.
import { ShieldAlert } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Card, CardHeader, InfoHint, Money, Ref, useTx } from '../../../../ds/ui';
import { Field, Switch, Textarea } from '../../../../ds/kit';
import { customersStore, ordersStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { FRAUD_DEFAULTS, FRAUD_REASONS, fraudProblems, fraudStats, parseBlocked, screen, type FraudError, type FraudSettings } from './fraud-model';
import { REASON_TEXT, orderAppsStore } from './checkout-apps';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { freeAppsStore, isOn, type FreeAppId } from './registry';

export default function FraudScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<FraudSettings>(id, FRAUD_DEFAULTS, fraudProblems);
  const s = d.draft;
  const errs = d.errs as FraudError[];
  const orders = ordersStore.use();
  const customers = customersStore.use();
  const recs = Object.values(orderAppsStore.use()).filter((r) => r.fraud);
  const on = isOn(freeAppsStore.use(), 'fraud');
  const st = fraudStats(recs.map((r) => r.fraud!));
  const held = recs.filter((r) => r.fraud!.state === 'held');
  const now = Date.now();
  // Dry run on the 60 newest online orders with the draft rules (nothing is tagged).
  const recent = orders.filter((o) => o.channel === 'online' && !o.cancelled).slice(0, 60);
  const dry = recent.map((o) => ({ o, r: screen(o, s, { orders, customers, now }) })).filter((x) => x.r.length);
  const bad = parseBlocked(s);
  const errText: Record<FraudError, string> = {
    repeatN: tx('من 2 إلى 20 طلبًا', 'From 2 to 20 orders'), repeatHours: tx('من ساعة إلى 168 ساعة', 'From 1 to 168 hours'), codAmount: tx('مبلغ من ريال فأكثر', 'An amount of 1 SAR or more'),
    phones: tx(`جوال غير صحيح: ${bad.badPhones[0] ?? ''}`, `Not a valid mobile: ${bad.badPhones[0] ?? ''}`), emails: tx(`بريد غير صحيح: ${bad.badEmails[0] ?? ''}`, `Not a valid email: ${bad.badEmails[0] ?? ''}`), nothing: tx('فعّل قاعدة واحدة على الأقل', 'Turn on at least one rule'),
  };

  const results = (
    <Results items={[
      { label: tx('طلبات وُسمت', 'Orders flagged'), value: st.flagged },
      { label: tx('معلّقة الآن', 'Held now'), value: st.held },
      { label: tx('أُفرج عنها', 'Released'), value: st.released },
      { label: tx('أُلغيت', 'Cancelled'), value: st.cancelled },
    ]} />
  );

  const rule = (k: 'repeat' | 'codOver' | 'city', title: string, body?: React.ReactNode) => (
    <li className="space-y-3 py-3">
      <label className="flex items-center justify-between gap-3"><span className="text-sm font-medium text-fg">{title}</span><Switch checked={s[k]} onChange={(v) => d.set({ [k]: v } as Partial<FraudSettings>)} label={title} /></label>
      {s[k] && body}
    </li>
  );
  const settings = (
    <>
      <Card aria-labelledby="fr-r">
        <CardHeader id="fr-r" title={tx('القواعد', 'Rules')} hint={<InfoHint>{tx('تُفحص الطلبات الإلكترونية الجديدة مرة واحدة عند وصولها. المطابق يُوسم ويُعلّق تجهيزه.', 'New online orders are checked once on arrival. A match is tagged and held from fulfilment.')}</InfoHint>} />
        <ul className="divide-y divide-border px-5 pb-2">
          {rule('repeat', tx('طلبات متكررة من الجوال نفسه', 'Repeat orders from one mobile'), (
            <div className="grid grid-cols-2 gap-3">
              <Field id="fr-n" label={tx('عدد الطلبات', 'Orders')} error={errs.includes('repeatN') ? errText.repeatN : null}>{(p) => <NumInput {...p} value={s.repeatN} onChange={(n) => d.set({ repeatN: n })} />}</Field>
              <Field id="fr-h" label={tx('خلال (ساعات)', 'Within (hours)')} error={errs.includes('repeatHours') ? errText.repeatHours : null}>{(p) => <NumInput {...p} value={s.repeatHours} onChange={(n) => d.set({ repeatHours: n })} />}</Field>
            </div>
          ))}
          {rule('codOver', tx('دفع عند الاستلام فوق مبلغ', 'Cash on delivery above an amount'), (
            <Field id="fr-c" label={tx('المبلغ (ر.س)', 'Amount (SAR)')} error={errs.includes('codAmount') ? errText.codAmount : null}>{(p) => <NumInput {...p} value={Number.isFinite(s.codAmount) ? s.codAmount / 100 : NaN} onChange={(n) => d.set({ codAmount: Number.isFinite(n) ? n * 100 : NaN })} />}</Field>
          ))}
          {rule('city', tx('مدينة التوصيل تختلف عن مدينة العميل', 'Delivery city differs from the customer’s city'), <p className="text-xs text-muted">{tx('للعملاء المسجلين بمدينة في ملفهم فقط.', 'Only for customers whose record has a city.')}</p>)}
        </ul>
      </Card>
      <Card aria-labelledby="fr-b">
        <CardHeader id="fr-b" title={tx('قائمة الحظر', 'Block list')} hint={<InfoHint>{tx('سطر لكل جوال أو بريد. الطلب المطابق يُعلّق للمراجعة ولا يُرفض تلقائيًا.', 'One mobile or email per line. A match is held for review, not rejected automatically.')}</InfoHint>} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field id="fr-p" label={tx('جوالات', 'Mobiles')} error={errs.includes('phones') ? errText.phones : null} hint="05XXXXXXXX">{(p) => <Textarea {...p} dir="ltr" rows={4} value={s.blockedPhones} onChange={(e) => d.set({ blockedPhones: e.target.value })} />}</Field>
          <Field id="fr-e" label={tx('بريد إلكتروني', 'Emails')} error={errs.includes('emails') ? errText.emails : null}>{(p) => <Textarea {...p} dir="ltr" rows={4} value={s.blockedEmails} onChange={(e) => d.set({ blockedEmails: e.target.value })} />}</Field>
        </div>
        {errs.includes('nothing') && <p className="px-5 pb-4 text-xs font-medium text-red-600 dark:text-red-400">{errText.nothing}</p>}
      </Card>
      <Card aria-labelledby="fr-dry">
        <CardHeader id="fr-dry" title={tx('تجربة على طلباتك', 'Dry run on your orders')} hint={<InfoHint>{tx(`آخر ${recent.length} طلبًا إلكترونيًا بالقواعد الحالية في المسودة. لا يُوسم شيء.`, `The latest ${recent.length} online orders against the draft rules. Nothing is tagged.`)}</InfoHint>} />
        <div className="space-y-2 px-5 pb-5">
          <p className="text-sm text-fg">{tx(`ستُعلّق ${dry.length} من ${recent.length}`, `Would hold ${dry.length} of ${recent.length}`)}</p>
          <ul className="flex flex-wrap gap-1.5">{FRAUD_REASONS.map((r) => { const n = dry.filter((x) => x.r.includes(r)).length; return n ? <li key={r}><Badge tone="amber">{REASON_TEXT[r][lang]} · {n}</Badge></li> : null; })}</ul>
          {dry.slice(0, 4).map((x) => <p key={x.o.ref} className="text-xs text-muted"><a className="text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${x.o.ref}`)}><Ref>#{x.o.ref}</Ref></a> · {x.r.map((r) => REASON_TEXT[r][lang]).join('، ')}</p>)}
        </div>
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page={tx('طلبات معلّقة', 'Held orders')} note={tx('تظهر أيضًا في مركز العمل اليومي.', 'Also offered to the daily work centre.')}>
      {!on && <p className="mb-2 text-xs text-muted">{tx('التطبيق موقوف: لا يُعلّق شيء ولا يُفحص الجديد.', 'Paused: nothing is held and new orders are not checked.')}</p>}
      {held.length ? <ul className="space-y-2 text-sm">{held.map((r) => { const o = orders.find((x) => x.ref === r.ref); return (
        <li key={r.ref} className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-2.5">
          <a className="flex items-center justify-between gap-2 font-medium text-brand-700 hover:underline dark:text-brand-300" href={link(`/dashboard/orders/${r.ref}`)}><span className="flex items-center gap-1.5"><ShieldAlert className="size-4 text-amber-600" aria-hidden="true" /><Ref>#{r.ref}</Ref></span>{o && <Money v={total(o)} />}</a>
          <p className="mt-1 text-xs text-muted">{r.fraud!.reasons.map((x) => REASON_TEXT[x][lang]).join('، ')}</p>
        </li>); })}</ul> : <p className="text-sm text-muted">{tx('لا طلبات معلّقة. حين يطابق طلب جديد قاعدة يظهر هنا.', 'No held orders. A new order that matches a rule shows here.')}</p>}
    </PreviewFrame>
  );

  return (<><AppLayout results={results} settings={settings} preview={preview} /><AppSaveBar d={d} error={errs.length ? errText[errs[0]] : undefined} /></>);
}
