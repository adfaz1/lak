// Tags & site verification (`#/dashboard/apps/free/tags`): ownership codes for Google Search Console, Bing, Yandex,
// Pinterest and Meta (bare code or the whole <meta> tag), which become real meta elements in the head of store pages;
// a Google Ads purchase conversion and a Tag Manager container. Conversions are recorded in a log with their payload
// instead of being sent (simulated: no Google script or request in this preview). Ad pixels (Meta, TikTok, Snap, X)
// live in Ads → Tracking and GA4 in the Google app; this screen links there instead of duplicating them.
import { useState } from 'react';
import { Copy, ExternalLink, FlaskConical, ShieldCheck, Tags as TagsIcon, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { logAction } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, LinkButton, Money, Ref, Segmented, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Modal, SaveBar, Simulated, useToast } from '../../../../ds/kit';
import { ordersStore } from '../../../storefront/state';
import { isSettled } from '../../../storefront/domain';
import { freeAppsStore, isOn, type FreeAppId } from './registry';
import { settingsOf } from './store-runtime';
import { AppStates, Stat, Stats, useAppForm } from './integrations-ui';
import { clearFired, firePurchase, firedStore } from './tags-store';
import {
  TAGS_DEFAULTS, VERIFY, VERIFY_KEYS, activeMetas, metaHtml, parseAds, parseGtm, parseVerify, tagsProblems,
  type CodeError, type TagsSettings, type VerifyKey,
} from './tags-model';

export default function Tags({ id }: { id: FreeAppId }) {
  return <AppStates><Screen id={id} /></AppStates>;
}

function Screen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const apps = freeAppsStore.use();
  const on = isOn(apps, id);
  const saved = settingsOf<TagsSettings>(apps, id, TAGS_DEFAULTS);
  const f = useAppForm<TagsSettings>(id, saved, { ar: 'إعدادات «الوسوم وإثبات الملكية»', en: '“Tags & site verification” settings' });
  const s = f.draft;
  const errs = tagsProblems(s);
  const [tried, setTried] = useState(false);
  const fired = firedStore.use();
  const storeOrders = ordersStore.use();
  const [confirm, setConfirm] = useState(false);
  const live = activeMetas(saved);
  const real = fired.filter((x) => !x.test);
  const adsFired = real.filter((x) => x.tag === 'google_ads');
  const value = adsFired.reduce((n, x) => n + Number(x.payload.value ?? 0), 0);
  const lastOrder = [...storeOrders].filter((o) => isSettled(o.pay.state)).sort((a, b) => b.at - a.at)[0];
  const savedAds = parseAds(saved.ads);
  const savedGtm = parseGtm(saved.gtm);
  const convReady = (!!savedAds.id && !savedAds.error) || (!!savedGtm.id && !savedGtm.error);

  const setVerify = (k: VerifyKey, v: string) => f.set({ verify: { ...s.verify, [k]: v } });
  const save = () => {
    setTried(true);
    if (Object.keys(errs).length) { toast({ tone: 'bad', text: tx('صحّح الحقول المعلّمة أولًا.', 'Fix the marked fields first.') }); return; }
    // Store the normalised values: bare codes, AW-ID/label, upper-case GTM ID.
    const verify = Object.fromEntries(VERIFY_KEYS.map((k) => [k, parseVerify(k, s.verify[k] ?? '').code])) as Record<VerifyKey, string>;
    const a = parseAds(s.ads);
    const next: TagsSettings = { ...s, verify, ads: a.id ? `${a.id}/${a.label}` : '', gtm: parseGtm(s.gtm).id };
    const n = VERIFY_KEYS.filter((k) => verify[k]).length;
    f.commit(next, { ar: `حفظ «الوسوم»: ${n} وسم تحقق${next.ads ? '، تحويل Google Ads' : ''}${next.gtm ? `، ${next.gtm}` : ''}`, en: `Saved “Tags”: ${n} verification tag(s)${next.ads ? ', Google Ads conversion' : ''}${next.gtm ? `, ${next.gtm}` : ''}` });
    setTried(false);
  };
  const copy = (text: string) => { void navigator.clipboard?.writeText(text).then(() => toast({ tone: 'ok', text: tx('نُسخ', 'Copied') }), () => toast({ tone: 'bad', text: tx('تعذّر النسخ؛ حدّده وانسخه يدويًا', 'Couldn’t copy; select and copy it by hand') })); };
  const test = () => {
    if (!lastOrder) return;
    const out = firePurchase(lastOrder, saved, true);
    logAction('apps', { ar: `أرسل تحويلًا تجريبيًا للطلب ${lastOrder.ref} (محاكاة)`, en: `Sent a test conversion for order ${lastOrder.ref} (simulated)` }, { target: id });
    toast({ tone: out.length ? 'ok' : 'info', text: out.length ? tx('سُجّل التحويل التجريبي في السجل أدناه.', 'Test conversion logged below.') : tx('لا وسم تحويل محفوظ بعد.', 'No conversion tag saved yet.') });
  };

  const errText = (k: VerifyKey): string | null => {
    const e = errs[k] as CodeError | undefined;
    if (!e || (!tried && !(s.verify[k] ?? '').trim())) return null;
    const p = parseVerify(k, s.verify[k] ?? '');
    if (e === 'other_meta') return p.belongs ? tx(`هذا وسم ${VERIFY[p.belongs].label.ar}؛ ضعه في خانته.`, `This is the ${VERIFY[p.belongs].label.en} tag; put it in its own box.`) : tx(`هذا وسم «${p.meta || '?'}» وليس وسم ${VERIFY[k].label.ar}.`, `This is a “${p.meta || '?'}” tag, not the ${VERIFY[k].label.en} one.`);
    if (e === 'many') return tx('الصق وسمًا واحدًا فقط.', 'Paste one tag only.');
    if (e === 'not_meta') return tx('الصق الرمز أو وسم <meta> فقط، لا سكربت.', 'Paste the code or the <meta> tag only, not a script.');
    return tx(`الرمز لا يطابق صيغة ${VERIFY[k].label.ar}.`, `The code doesn’t match the ${VERIFY[k].label.en} format.`);
  };
  const adsErr = errs.ads ? (errs.ads === 'label' ? tx('أضف «تسمية التحويل» بعد الشرطة: AW-123456789/AbCdEfGh', 'Add the conversion label after the slash: AW-123456789/AbCdEfGh') : tx('معرّف Google Ads يبدأ بـ AW- ثم ٩ إلى ١١ رقمًا.', 'A Google Ads ID is AW- followed by 9 to 11 digits.')) : null;
  const gtmErr = errs.gtm ? tx('معرّف الحاوية بصيغة GTM-XXXXXXX.', 'A container ID looks like GTM-XXXXXXX.') : null;

  return (
    <div className="space-y-4">
      {!on && <Alert tone="warn" title={tx('التطبيق موقوف: أُزيلت الوسوم من صفحات المتجر', 'The app is paused: tags are removed from store pages')}>{tx('تعود عند التشغيل. محركات البحث قد تفشل في إعادة التحقق أثناء الإيقاف.', 'They return when you resume. Search engines may fail to re-verify while paused.')}</Alert>}
      <Card aria-labelledby="tg-res">
        <CardHeader id="tg-res" title={tx('النتائج', 'Results')} hint={<InfoHint>{tx('وسوم التحقق حقيقية في رأس صفحات المتجر. التحويلات من طلبات متجرك الفعلية، وتُسجَّل بدل إرسالها (محاكاة).', 'Verification tags are real in the head of store pages. Conversions come from your real store orders and are logged instead of sent (simulated).')}</InfoHint>} />
        <div className="px-5 pb-5">
          <Stats>
            <Stat label={tx('وسوم تحقق في المتجر', 'Verification tags live')} value={`${on ? live.length : 0}/${VERIFY_KEYS.length}`} tone={on && live.length ? 'ok' : undefined} />
            <Stat label={tx('تحويلات شراء', 'Purchase conversions')} value={<span className="inline-flex items-center gap-2">{adsFired.length}<Simulated /></span>} />
            <Stat label={tx('قيمتها', 'Their value')} value={<Money v={Math.round(value * 100)} />} />
            <Stat label={tx('دفعات طبقة البيانات', 'Data-layer pushes')} value={real.filter((x) => x.tag === 'gtm').length} hint={tx('شراء يُدفع إلى window.dataLayer في المتجر عند ضبط حاوية Tag Manager.', 'Purchases pushed to window.dataLayer in the store when a Tag Manager container is set.')} />
          </Stats>
        </div>
      </Card>

      <Card aria-labelledby="tg-ver">
        <CardHeader id="tg-ver" title={tx('إثبات ملكية المتجر', 'Prove you own the store')} hint={tx('الصق الرمز وحده أو وسم <meta> كاملًا كما تعطيك الخدمة.', 'Paste the code alone or the whole <meta> tag the service gives you.')} />
        <div className="space-y-4 px-5 pb-5">
          {VERIFY_KEYS.map((k) => {
            const p = parseVerify(k, s.verify[k] ?? '');
            const e = errText(k);
            return (
              <div key={k} className="space-y-1.5">
                <Field label={<span className="flex flex-wrap items-center gap-2">{VERIFY[k].label[lang]}<Ref>{VERIFY[k].meta}</Ref>{p.code && !p.error && saved.verify[k] === p.code && on && <Badge tone="green" icon={<ShieldCheck className="size-3.5" aria-hidden="true" />}>{tx('في المتجر', 'Live')}</Badge>}</span>} error={e} hint={VERIFY[k].where[lang]}>{(fp) => (
                  <Input {...fp} dir="ltr" spellCheck={false} autoComplete="off" value={s.verify[k] ?? ''} placeholder={`<meta name="${VERIFY[k].meta}" content="…" />`} onChange={(ev) => setVerify(k, ev.target.value)} />
                )}</Field>
                {e && p.error === 'other_meta' && p.belongs && p.belongs !== k && (
                  <Button size="sm" variant="secondary" onClick={() => f.set({ verify: { ...s.verify, [k]: '', [p.belongs!]: s.verify[k] } })}>{tx(`انقله إلى ${VERIFY[p.belongs].label.ar}`, `Move it to ${VERIFY[p.belongs].label.en}`)}</Button>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card aria-labelledby="tg-conv">
        <CardHeader id="tg-conv" title={tx('وسوم التحويل', 'Conversion tags')} action={<Simulated />} hint={<InfoHint>{tx('في هذه المعاينة لا يُحمَّل سكربت Google: يُسجَّل كل تحويل بحمولته في السجل بدل إرساله.', 'No Google script loads in this preview: each conversion is logged with its payload instead of being sent.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <Field label={tx('تحويل الشراء في Google Ads', 'Google Ads purchase conversion')} error={adsErr} hint={tx('من Google Ads ← الأهداف ← التحويلات ← إعداد الوسم: قيمة send_to، أو الصق مقتطف الحدث كاملًا.', 'From Google Ads → Goals → Conversions → Tag setup: the send_to value, or paste the whole event snippet.')}>{(fp) => (
            <Input {...fp} dir="ltr" spellCheck={false} value={s.ads} placeholder="AW-123456789/AbCdEfGhIj" onChange={(e) => f.set({ ads: e.target.value })} />
          )}</Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-semibold text-fg">{tx('قيمة التحويل', 'Conversion value')}</p>
            <Segmented label={tx('قيمة التحويل', 'Conversion value')} value={s.value} onChange={(v) => f.set({ value: v })}
              options={[{ value: 'total', label: tx('إجمالي الطلب', 'Order total') }, { value: 'net', label: tx('بلا ضريبة وشحن', 'Excl. VAT & delivery') }]} />
            <p className="text-xs text-subtle">{tx('بالريال، ومعها رقم الطلب كمعرّف عملية حتى لا يُحسب الطلب مرتين.', 'In SAR, with the order number as transaction ID so an order never counts twice.')}</p>
          </div>
          <Field label={tx('حاوية Google Tag Manager', 'Google Tag Manager container')} optional error={gtmErr} hint={tx('تُدفع page_view وpurchase إلى window.dataLayer في المتجر؛ سكربت الحاوية لا يُحمَّل في المعاينة.', 'page_view and purchase are pushed to window.dataLayer in the store; the container script isn’t loaded in the preview.')}>{(fp) => (
            <Input {...fp} dir="ltr" spellCheck={false} value={s.gtm} placeholder="GTM-XXXXXXX" onChange={(e) => f.set({ gtm: e.target.value })} />
          )}</Field>
          <ul className="space-y-1 rounded-xl bg-surface-2 p-3 text-sm text-muted">
            <li>{tx('بكسلات Meta وTikTok وSnapchat وX: ', 'Meta, TikTok, Snapchat and X pixels: ')}<a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/ads/tracking')}>{tx('الإعلانات ← أدوات التتبع', 'Ads → Tracking')}</a></li>
            <li>{tx('Google Analytics 4 وMerchant Center: ', 'Google Analytics 4 and Merchant Center: ')}<a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/apps/free/google')}>{tx('تطبيق Google', 'Google app')}</a></li>
          </ul>
        </div>
      </Card>

      <Card aria-labelledby="tg-head">
        <CardHeader id="tg-head" title={tx('ما يُضاف إلى رأس صفحات المتجر', 'What’s added to the head of store pages')} hint={tx('المحفوظ فقط. تحقّق منه بفتح المتجر وعرض مصدر الصفحة.', 'Saved values only. Check it by opening the store and inspecting the page.')}
          action={<LinkButton size="sm" variant="ghost" href={link('/store')}><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح المتجر', 'Open the store')}</LinkButton>} />
        <div className="px-5 pb-5">
          {!live.length ? <p className="text-sm text-muted">{tx('لا وسوم تحقق محفوظة بعد.', 'No verification tags saved yet.')}</p> : (
            <div className="space-y-2">
              <pre className="scrollbar-thin overflow-x-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-relaxed text-fg" dir="ltr">{live.map((m) => metaHtml(m.key, m.content)).join('\n')}</pre>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="secondary" onClick={() => copy(live.map((m) => metaHtml(m.key, m.content)).join('\n'))}><Copy className="size-4" aria-hidden="true" />{tx('انسخ', 'Copy')}</Button>
                {!on && <span className="text-xs text-amber-800 dark:text-amber-300">{tx('موقوف: غير موجودة في المتجر الآن.', 'Paused: not in the store right now.')}</span>}
              </div>
            </div>
          )}
        </div>
      </Card>

      <Card aria-labelledby="tg-log">
        <CardHeader id="tg-log" title={tx('سجل التحويلات', 'Conversion log')} action={<Simulated />}
          hint={tx('يُسجَّل تحويل عند تأكيد طلب من المتجر (مدفوع، أو دفع عند الاستلام).', 'A conversion is logged when a store order is confirmed (paid, or cash on delivery placed).')} />
        <div className="space-y-3 px-5 pb-5">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" disabled={!lastOrder || !convReady || !on} onClick={test}><FlaskConical className="size-4" aria-hidden="true" />{tx('أرسل تحويلًا تجريبيًا', 'Send a test conversion')}</Button>
            {fired.length > 0 && <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}><Trash2 className="size-4" aria-hidden="true" />{tx('امسح السجل', 'Clear log')}</Button>}
            <span className="text-xs text-muted">{!convReady ? tx('احفظ وسم تحويل أولًا.', 'Save a conversion tag first.') : !lastOrder ? tx('يحتاج طلبًا مؤكدًا من المتجر لاستخدام قيمته.', 'Needs a confirmed store order to use its value.') : tx(`يستخدم الطلب ${lastOrder.ref}`, `Uses order ${lastOrder.ref}`)}</span>
          </div>
          {!fired.length ? <EmptyState icon={<TagsIcon className="size-6" aria-hidden="true" />} title={tx('لا تحويلات بعد', 'No conversions yet')} action={<LinkButton variant="secondary" href={link('/store')}>{tx('افتح المتجر', 'Open the store')}</LinkButton>}>{tx('اطلب من متجرك وأكمل الدفع ليظهر تحويل الشراء هنا بقيمة الطلب الفعلية.', 'Order from your store and complete checkout to see the purchase conversion here with the real order value.')}</EmptyState> : (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {fired.slice(0, 30).map((x) => (
                <li key={x.id} className="space-y-2 px-4 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Badge tone={x.tag === 'google_ads' ? 'sky' : 'brand'}>{x.tag === 'google_ads' ? 'Google Ads' : 'dataLayer'}</Badge>
                    <Ref>{x.event}</Ref><span className="text-fg">{tx('الطلب', 'Order')} <Ref>{x.ref}</Ref></span>
                    {x.test && <Badge tone="gray">{tx('تجريبي', 'Test')}</Badge>}
                    <span className="ms-auto text-xs tabular-nums text-muted">{new Date(x.at).toLocaleTimeString('en-GB')}</span>
                  </div>
                  <p className="text-xs text-muted">{tx('محاكاة: سُجّل في السجل بدل الإرسال', 'Simulated: logged instead of sent')}</p>
                  <pre className="scrollbar-thin max-h-48 overflow-auto rounded-lg bg-surface-2 p-3 text-[11px] leading-relaxed text-fg" dir="ltr">{JSON.stringify(x.payload, null, 2)}</pre>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <SaveBar dirty={f.dirty} saving={f.saving} error={tried && Object.keys(errs).length ? tx('صحّح الحقول المعلّمة', 'Fix the marked fields') : undefined} onSave={save} onDiscard={() => { f.discard(); setTried(false); }} />
      {confirm && (
        <Modal title={tx('مسح سجل التحويلات؟', 'Clear the conversion log?')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button variant="danger" onClick={() => { clearFired(); logAction('apps', { ar: 'مسح سجل تحويلات «الوسوم»', en: 'Cleared the “Tags” conversion log' }, { target: id }); setConfirm(false); }}><Trash2 className="size-4" aria-hidden="true" />{tx('امسح', 'Clear')}</Button></>}>
          <p className="text-sm text-muted">{tx('يُحذف السجل من هذه المعاينة فقط؛ الطلبات لا تتأثر. الطلب نفسه لن يُسجَّل مرة أخرى.', 'The log is removed from this preview only; orders are untouched. The same order won’t be logged again.')}</p>
        </Modal>
      )}
    </div>
  );
}
