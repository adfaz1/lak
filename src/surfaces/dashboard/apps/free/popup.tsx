// Pop-up campaigns (`#/dashboard/apps/free/popup?c=<campaign>`): several pop-ups — sign-up, announcement, coupon reveal,
// exit-intent offer — each with its content, display rules (trigger, pages, device, new/returning, bag value,
// frequency), schedule and priority; only one shows at a time and never together with the prize wheel. Results per
// campaign from this session's real store visits, sign-ups, coupon uses and orders.
import { useState } from 'react';
import { Gift, Megaphone, Plus, Ticket, Trash2, LogOut } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link, replace, useRoute } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, Money, Ref, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Modal, Select, Switch, Textarea } from '../../../../ds/kit';
import { couponsStore, customersStore, ordersStore } from '../../../merchant/stores';
import { riyadhDate } from '../../../storefront/bridge';
import { useS } from '../../../storefront/kit';
import {
  CAMPAIGN_TYPES, CONVERSION, campaignOrders, campaignProblems, campaignState, migratePopup, newCampaign, popupAppProblems, popupStats, rate, showableCoupon,
  type CampaignError, type CampaignType, type PopupApp, type PopupCampaign,
} from './popup-model';
import { CampaignCard, offerText, popupCampaignLog } from './popup-store';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { storeAppsLog } from './store-runtime';
import { RulesEditor, usePageNames } from './overlay-ui';
import { freeAppsStore, type FreeAppId } from './registry';

const TYPE_ICON: Record<CampaignType, typeof Gift> = { signup: Gift, announce: Megaphone, coupon: Ticket, exit: LogOut };

export default function PopupScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const { m } = useS();
  const route = useRoute();
  const coupons = couponsStore.use();
  const orders = ordersStore.use();
  const customers = customersStore.use();
  const log = storeAppsLog.use();
  const counts = popupCampaignLog.use();
  const today = riyadhDate(Date.now());
  const raw = freeAppsStore.use()[id]?.settings;
  const d = useAppDraft<PopupApp>(id, migratePopup(raw), (a) => popupAppProblems(a, coupons, today));
  const app = migratePopup(d.draft as unknown as Record<string, unknown>);
  const list = app.campaigns;
  const selId = route.query.get('c');
  const sel = list.find((c) => c.id === selId) ?? list[0];
  const select = (cid: string) => replace(link(`/dashboard/apps/free/${id}`, { c: cid }));
  const [newType, setNewType] = useState<CampaignType>('announce');
  const [confirmDel, setConfirmDel] = useState(false);
  const pageNames = usePageNames();

  const setList = (next: PopupCampaign[]) => d.set({ campaigns: next } as Partial<PopupApp>);
  const patch = (cid: string, p: Partial<PopupCampaign>) => setList(list.map((c) => (c.id === cid ? { ...c, ...p } : c)));
  const add = () => {
    if (list.length >= 10) return;
    const n = Math.max(0, ...list.map((c) => Number(c.id.replace(/\D/g, '')) || 0)) + 1;
    const c = newCampaign(newType, `c${n}`, Math.min(99, Math.max(0, ...list.map((x) => x.priority)) + 1));
    const first = coupons.find((k) => showableCoupon(k, today));
    setList([...list, { ...c, name: typeName[newType], coupon: first?.code ?? '' }]);
    select(c.id);
  };
  const del = () => { if (!sel) return; setList(list.filter((c) => c.id !== sel.id)); setConfirmDel(false); select(list.find((c) => c.id !== sel.id)?.id ?? ''); };

  const typeName: Record<CampaignType, string> = { signup: tx('اشتراك بخصم', 'Sign-up with discount'), announce: tx('إعلان', 'Announcement'), coupon: tx('كشف كوبون', 'Coupon reveal'), exit: tx('عرض عند المغادرة', 'Exit-intent offer') };
  const stateBadge = (c: PopupCampaign) => {
    const s = campaignState(c, today);
    return <Badge tone={s === 'live' ? 'green' : s === 'scheduled' ? 'sky' : 'gray'}>{{ live: tx('تعمل', 'Live'), paused: tx('موقوفة', 'Paused'), scheduled: tx('مجدولة', 'Scheduled'), ended: tx('انتهت', 'Ended') }[s]}</Badge>;
  };
  const st = popupStats(log.signups, coupons, orders);
  const tot = list.reduce((a, c) => { const k = counts[c.id]; return { views: a.views + (k?.views ?? 0), closes: a.closes + (k?.closes ?? 0), conv: a.conv + (k?.conversions ?? 0) }; }, { views: 0, closes: 0, conv: 0 });

  const results = (
    <Results items={[
      { label: tx('مرات الظهور', 'Views'), value: tot.views, sim: true },
      { label: tx('تحويلات', 'Conversions'), value: tot.conv, sim: true, hint: tx(`أُغلقت ${tot.closes} مرة دون تحويل`, `Closed ${tot.closes} times without converting`) },
      { label: tx('اشتراكات', 'Sign-ups'), value: st.signups, hint: tx(`${st.newCustomers} عميل جديد`, `${st.newCustomers} new customers`) },
      { label: tx('مبيعات بأكواد الترحيب', 'Revenue with welcome codes'), value: <Money v={st.revenue} />, hint: tx(`${st.orders} طلب مدفوع`, `${st.orders} paid orders`) },
    ]} />
  );

  const campaignsCard = (
    <Card aria-labelledby="pc-list">
      <CardHeader id="pc-list" title={tx('الحملات', 'Campaigns')} hint={<InfoHint>{tx('تظهر نافذة واحدة فقط في كل مرة، والأولوية ١ أولًا. لا تظهر مع عجلة الجوائز معًا.', 'Only one pop-up at a time; priority 1 goes first. Never together with the prize wheel.')}</InfoHint>} />
      <ul className="divide-y divide-border border-y border-border">
        {list.map((c) => {
          const k = counts[c.id];
          const errs = campaignProblems(c, coupons, today);
          const Icon = TYPE_ICON[c.type];
          return (
            <li key={c.id} className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3', sel?.id === c.id && 'bg-brand-600/5')}>
              <Icon className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <button type="button" onClick={() => select(c.id)} aria-current={sel?.id === c.id || undefined} className="min-w-0 flex-1 text-start">
                <span className="block truncate text-sm font-semibold text-fg">{c.name || tx('بلا اسم', 'Untitled')}</span>
                <span className="block text-xs text-muted">{typeName[c.type]} · {tx('أولوية', 'Priority')} {c.priority} · {tx(`ظهرت ${k?.views ?? 0} · ${CONVERSION[c.type].ar} ${k?.conversions ?? 0} (${rate(k)}٪)`, `${k?.views ?? 0} views · ${k?.conversions ?? 0} ${CONVERSION[c.type].en.toLowerCase()} (${rate(k)}%)`)}</span>
              </button>
              {errs.length ? <Badge tone="red">{tx('تحتاج إكمال', 'Incomplete')}</Badge> : stateBadge(c)}
              <Switch checked={c.active} onChange={(v) => patch(c.id, { active: v })} label={tx(`تشغيل «${c.name}»`, `“${c.name}” on`)} />
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-end gap-2 p-5">
        <Field label={tx('حملة جديدة', 'New campaign')} className="min-w-0 flex-1">{(p) => <Select {...p} value={newType} onChange={(e) => setNewType(e.target.value as CampaignType)}>{CAMPAIGN_TYPES.map((t) => <option key={t} value={t}>{typeName[t]}</option>)}</Select>}</Field>
        <Button variant="secondary" onClick={add} disabled={list.length >= 10}><Plus className="size-4" aria-hidden="true" />{tx('أضف', 'Add')}</Button>
      </div>
      {list.length >= 10 && <p className="px-5 pb-4 text-xs text-muted">{tx('الحد ١٠ حملات.', 'Up to 10 campaigns.')}</p>}
    </Card>
  );

  const settings = (
    <>
      {campaignsCard}
      {sel ? <Editor key={sel.id} c={sel} patch={(p) => patch(sel.id, p)} typeName={typeName[sel.type]} onDelete={() => setConfirmDel(true)} today={today} /> : (
        <Card className="p-5 text-sm text-muted">{tx('لا حملات. أضف حملة من الأعلى.', 'No campaigns. Add one above.')}</Card>
      )}
      <Card aria-labelledby="pp-list">
        <CardHeader id="pp-list" title={tx('آخر المشتركين', 'Latest sign-ups')} hint={<InfoHint>{tx('يُضافون لقائمة العملاء مع موافقتهم، وهي نفس القائمة التي تجمع لها عجلة الجوائز.', 'Added to your customers with their consent — the same list the prize wheel collects to.')}</InfoHint>} />
        {log.signups.length ? (
          <ul className="divide-y divide-border px-5 pb-3">
            {[...log.signups].reverse().slice(0, 6).map((x) => {
              const c = customers.find((k) => k.id === x.customerId);
              const cp = coupons.find((k) => k.code === x.code);
              const from = list.find((k) => k.id === (x.campaign ?? 'welcome'));
              return (
                <li key={x.code} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
                  <a className="min-w-0 flex-1 truncate font-medium text-fg hover:underline" href={link(`/dashboard/customers/${x.customerId}`)}>{c?.name[lang] ?? x.customerId}</a>
                  <span className="text-xs text-muted">{from?.name ?? '—'} · {x.channel === 'email' ? tx('بريد ✓ موافق', 'Email ✓ consented') : tx('جوال ✓ موافق', 'Mobile ✓ consented')}</span>
                  <span className="text-xs"><Ref>{x.code}</Ref> · {cp && cp.used > 0 ? tx('مستخدم', 'Used') : tx('لم يُستخدم', 'Not used')}</span>
                </li>
              );
            })}
          </ul>
        ) : <p className="flex items-center gap-2 px-5 pb-5 text-sm text-muted"><Gift className="size-4" aria-hidden="true" />{tx('لا مشتركين بعد.', 'No sign-ups yet.')} <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/store')}>{tx('افتح المتجر', 'Open the store')}</a></p>}
      </Card>
    </>
  );

  const selOrders = sel ? campaignOrders(sel, log.signups, orders) : null;
  const preview = (
    <PreviewFrame page={sel ? pageNames[sel.rules.pages[0] ?? 'home'] : undefined} note={tx('معاينة فقط؛ لا يُنشأ كود ولا يُحسب ظهور منها.', 'Preview only; no code is created and nothing is counted.')}>
      {sel ? (
        <div className="space-y-3">
          <div className="grid min-h-72 place-items-center rounded-lg bg-black/30 p-3"><div className="w-full max-w-sm"><CampaignCard c={sel} preview onClose={() => undefined} /></div></div>
          {selOrders && <p className="text-xs text-muted">{sel.type === 'signup'
            ? tx(`طلبات مدفوعة بأكواد هذه الحملة: ${selOrders.orders} (${m(selOrders.revenue)})`, `Paid orders with this campaign’s codes: ${selOrders.orders} (${m(selOrders.revenue)})`)
            : sel.coupon ? tx(`طلبات مدفوعة بالكود ${sel.coupon} من أي مصدر: ${selOrders.orders} (${m(selOrders.revenue)})`, `Paid orders with ${sel.coupon} from any source: ${selOrders.orders} (${m(selOrders.revenue)})`) : null}</p>}
        </div>
      ) : null}
    </PreviewFrame>
  );

  const firstErr = d.errs[0];
  const errCampaign = firstErr && list.find((c) => firstErr.startsWith(`${c.id}:`));
  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={firstErr === '*:count' ? tx('الحد ١٠ حملات', 'Up to 10 campaigns') : errCampaign ? tx(`أكمل حملة «${errCampaign.name || '—'}»`, `Complete the “${errCampaign.name || '—'}” campaign`) : undefined} />
      {confirmDel && sel && (
        <Modal title={tx(`حذف حملة «${sel.name}»؟`, `Delete the “${sel.name}” campaign?`)} onClose={() => setConfirmDel(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirmDel(false)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={del}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button></>}>
          <p className="text-sm text-muted">{tx('تتوقف عن الظهور بعد الحفظ. المشتركون والأكواد التي أعطتها تبقى.', 'It stops showing once you save. Sign-ups and codes it gave stay.')}</p>
        </Modal>
      )}
    </>
  );
}

function Editor({ c, patch, typeName, onDelete, today }: { c: PopupCampaign; patch: (p: Partial<PopupCampaign>) => void; typeName: string; onDelete: () => void; today: string }) {
  const tx = useTx();
  const { lang } = useLang();
  const { m } = useS();
  const coupons = couponsStore.use();
  const errs = campaignProblems(c, coupons, today);
  const E: Partial<Record<CampaignError, string>> = {
    name: tx('اسم داخلي حتى ٤٠ حرفًا', 'An internal name up to 40 characters'), headline: tx('العنوان باللغتين (حتى ٨٠ حرفًا)', 'Headline in both languages (up to 80 characters)'),
    body: tx('النص حتى ٢٠٠ حرف', 'Text up to 200 characters'), pct: tx('الخصم من ١ إلى ٥٠٪', 'Discount 1–50%'), valid: tx('الصلاحية من ١ إلى ٩٠ يومًا', 'Validity 1–90 days'),
    coupon: tx('اختر كوبونًا فعّالًا من كوبوناتك', 'Choose one of your active coupons'), link: tx('رابط داخل المتجر يبدأ بـ /', 'A store link starting with /'),
    cta: tx('نص الزر باللغتين (حتى ٣٠ حرفًا)', 'Button text in both languages (up to 30 characters)'), dates: tx('تاريخ النهاية بعد البداية', 'The end date must be after the start'), priority: tx('الأولوية من ١ إلى ٩٩', 'Priority 1–99'),
  };
  const err = (k: CampaignError) => (errs.includes(k) ? E[k] ?? null : null);
  const usable = coupons.filter((k) => showableCoupon(k, today));
  return (
    <Card aria-labelledby="pc-edit">
      <CardHeader id="pc-edit" title={tx(`تعديل: ${c.name || '—'}`, `Edit: ${c.name || '—'}`)} hint={<Badge tone="brand">{typeName}</Badge>} />
      <div className="space-y-5 px-5 pb-5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_120px]">
          <Field label={tx('اسم الحملة (داخلي)', 'Campaign name (internal)')} error={err('name')}>{(p) => <Input {...p} value={c.name} onChange={(e) => patch({ name: e.target.value })} />}</Field>
          <Field label={<>{tx('الأولوية', 'Priority')}<InfoHint>{tx('١ تظهر أولًا عند اجتماع أكثر من نافذة.', '1 shows first when several are due.')}</InfoHint></>} error={err('priority')}>{(p) => <NumInput {...p} value={c.priority} onChange={(n) => patch({ priority: n })} />}</Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tx('العنوان بالعربية', 'Headline (Arabic)')} error={errs.includes('headline') && !c.headline.ar.trim() ? err('headline') : null}>{(p) => <Input {...p} dir="rtl" value={c.headline.ar} onChange={(e) => patch({ headline: { ...c.headline, ar: e.target.value } })} />}</Field>
          <Field label={tx('العنوان بالإنجليزية', 'Headline (English)')} error={errs.includes('headline') && !c.headline.en.trim() ? err('headline') : null}>{(p) => <Input {...p} dir="ltr" value={c.headline.en} onChange={(e) => patch({ headline: { ...c.headline, en: e.target.value } })} />}</Field>
          <Field label={tx('نص بالعربية', 'Text (Arabic)')} optional error={err('body')}>{(p) => <Textarea {...p} dir="rtl" rows={2} className="min-h-16" value={c.body.ar} onChange={(e) => patch({ body: { ...c.body, ar: e.target.value } })} />}</Field>
          <Field label={tx('نص بالإنجليزية', 'Text (English)')} optional>{(p) => <Textarea {...p} dir="ltr" rows={2} className="min-h-16" value={c.body.en} onChange={(e) => patch({ body: { ...c.body, en: e.target.value } })} />}</Field>
        </div>
        {c.type === 'signup' && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={tx('الخصم ٪', 'Discount %')} error={err('pct')}>{(p) => <NumInput {...p} value={c.pct} onChange={(n) => patch({ pct: n })} />}</Field>
              <Field label={tx('صالح (أيام)', 'Valid (days)')} error={err('valid')}>{(p) => <NumInput {...p} value={c.validDays} onChange={(n) => patch({ validDays: n })} />}</Field>
              <Field label={tx('حد أدنى (ر.س)', 'Min. spend (SAR)')} optional>{(p) => <NumInput {...p} value={Math.round(c.minSpend / 100)} onChange={(n) => patch({ minSpend: Number.isFinite(n) ? n * 100 : 0 })} />}</Field>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[13px] font-semibold text-fg">{tx('يطلب من الزائر', 'Ask the visitor for')}</span>
              <Segmented label={tx('قناة التواصل', 'Contact channel')} value={c.channel} onChange={(v) => patch({ channel: v })} options={[{ value: 'email', label: tx('البريد', 'Email') }, { value: 'mobile', label: tx('الجوال', 'Mobile') }]} />
            </div>
            <Alert tone="info">{tx('كل مشترك يحصل على كود خاص لمرة واحدة. مربع الموافقة غير محدد مسبقًا، ولا يُعطى الكود دونه.', 'Each sign-up gets its own single-use code. The consent box is never pre-ticked, and no code is given without it.')}</Alert>
          </div>
        )}
        {(c.type === 'coupon' || c.type === 'exit') && (
          <Field label={<>{tx('الكوبون المعروض', 'Coupon shown')}<InfoHint>{tx('من كوبوناتك الفعّالة في «التسويق». الكود نفسه يعمل في الدفع.', 'From your active coupons in Marketing. The same code works at checkout.')}</InfoHint></>} error={err('coupon')}
            hint={<a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/marketing', { tab: 'coupons' })}>{tx('أنشئ كوبونًا', 'Create a coupon')}</a>}>
            {(p) => <Select {...p} value={c.coupon} onChange={(e) => patch({ coupon: e.target.value })}><option value="">{tx('اختر', 'Choose')}</option>{usable.map((k) => <option key={k.code} value={k.code}>{k.code} · {offerText(k, lang, m)}</option>)}</Select>}
          </Field>
        )}
        {c.type === 'announce' && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={tx('الرابط في المتجر', 'Store link')} optional error={err('link')} hint={tx('مثل /search أو /c/abayas أو /p/p1', 'e.g. /search, /c/abayas or /p/p1')}>{(p) => <Input {...p} dir="ltr" value={c.link} onChange={(e) => patch({ link: e.target.value.trim() })} />}</Field>
            <Field label={tx('نص الزر بالعربية', 'Button (Arabic)')} error={errs.includes('cta') && !c.cta.ar.trim() ? err('cta') : null}>{(p) => <Input {...p} dir="rtl" value={c.cta.ar} onChange={(e) => patch({ cta: { ...c.cta, ar: e.target.value } })} />}</Field>
            <Field label={tx('نص الزر بالإنجليزية', 'Button (English)')} error={errs.includes('cta') && !c.cta.en.trim() ? err('cta') : null}>{(p) => <Input {...p} dir="ltr" value={c.cta.en} onChange={(e) => patch({ cta: { ...c.cta, en: e.target.value } })} />}</Field>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tx('تبدأ', 'Starts')} optional error={err('dates')}>{(p) => <Input {...p} type="date" dir="ltr" value={c.start} onChange={(e) => patch({ start: e.target.value })} />}</Field>
          <Field label={tx('تنتهي', 'Ends')} optional>{(p) => <Input {...p} type="date" dir="ltr" value={c.end} onChange={(e) => patch({ end: e.target.value })} />}</Field>
        </div>
        <div className="border-t border-border pt-4">
          <h3 className="mb-3 text-sm font-semibold text-fg">{tx('قواعد الظهور', 'Display rules')}</h3>
          <RulesEditor r={c.rules} onChange={(p) => patch({ rules: { ...c.rules, ...p } })} errs={errs} lockExit={c.type === 'exit'} idp={`pc-${c.id}`} />
        </div>
        <div className="flex justify-end border-t border-border pt-4">
          <Button variant="ghost" onClick={onDelete}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف الحملة', 'Delete campaign')}</Button>
        </div>
      </div>
    </Card>
  );
}
