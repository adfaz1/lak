// Settings → Policies: the two extra legal pages and the checkout returns summary.
// - «الشكاوى والاقتراحات» (`#/store/page/complaints`): the merchant's text (starter template), response time, contact
//   details from store details, an optional form that opens a case in the service inbox, and the Ministry of
//   Commerce line (1900) when the merchant keeps it on.
// - «الرخص والسجل التجاري» (`#/store/page/licences`): public facts from the approved store verification only.
// - Returns summary (≤200 characters) shown in the checkout next to the order button.
// Starter texts are templates the merchant edits; LAK gives no legal advice.
import { useState } from 'react';
import { BadgeCheck, ExternalLink, Wand2 } from 'lucide-react';
import { link } from '../../../core/router';
import { logAction, settingsStore } from '../../merchant/stores';
import { verificationStore } from '../../merchant/verification-store';
import { STATUS_LABEL } from '../../merchant/verification';
import type { L } from '../../../core/lang';
import { Badge, Button, InfoHint, LinkButton, cn, useTx } from '../../../ds/ui';
import { Alert, Field, Input, Select, SaveBar, Switch, Textarea } from '../../../ds/kit';
import { returnDaysFrom } from '../../storefront/bridge';
import { LEGAL_MAX, RESPONSE_DAYS, SUMMARY_MAX, complaintsStarter, legalErrors, licenceFacts, returnsSummaryStarter, type LegalError, type LegalSettings } from './legal-model';
import { legalStore } from './stores';
import { LeaveGuard, Section, settingsHref, useSave } from './common';
import { useSessionDraft } from './drafts';
import { useUnsaved } from '../unsaved';

const LANG = { ar: ['العربية', 'Arabic'], en: ['الإنجليزية', 'English'] } as const;

function useErr() {
  const tx = useTx();
  return (e: LegalError | undefined) => e && ({
    short: tx('اكتب 40 حرفًا على الأقل', 'Write at least 40 characters'), long: tx(`${LEGAL_MAX} حرف كحد أقصى`, `${LEGAL_MAX} characters maximum`),
    placeholder: tx('استبدل النص بين [ ] بكلامك', 'Replace the text in [ ] with your own'), summaryLong: tx(`${SUMMARY_MAX} حرف كحد أقصى`, `${SUMMARY_MAX} characters maximum`),
    summaryPlaceholder: tx('استبدل النص بين [ ] بكلامك', 'Replace the text in [ ] with your own'), sbc: tx('أرقام فقط، من 5 إلى 15 رقمًا', 'Digits only, 5 to 15'),
  })[e];
}

/** Returns summary at checkout: its own small save so it does not mix with the returns policy draft above it. */
export function ReturnsSummary() {
  const tx = useTx();
  const err = useErr();
  const s = settingsStore.use();
  const saved = legalStore.use();
  const langs = s.storeLangs;
  const [text, setText, clear] = useSessionDraft<L>('legal:summary', saved.returnsSummary);
  const [tried, setTried] = useState(false);
  const { saving, error, save } = useSave();
  const dirty = JSON.stringify(text) !== JSON.stringify(saved.returnsSummary);
  useUnsaved(dirty, { ar: 'ملخص الاسترجاع', en: 'Returns summary' });
  const errs = legalErrors({ ...saved, returnsSummary: text, complaints: { ...saved.complaints, on: false } }, langs);
  const bad = !!(errs.summaryAr || errs.summaryEn);
  const shown = (['ar', 'en'] as const).filter((l) => langs[l]);
  const days = returnDaysFrom(s.policies);
  const commit = () => {
    legalStore.set((x) => ({ ...x, returnsSummary: { ar: text.ar.trim(), en: text.en.trim() }, updatedAt: Date.now() }));
    logAction('settings', { ar: 'عدّل ملخص الاسترجاع في صفحة الدفع', en: 'Edited the returns summary shown at checkout' }, { before: saved.returnsSummary.ar, after: text.ar.trim() });
    clear(); setTried(false);
  };
  return (
    <Section id="po-sum" title={tx('ملخص الاسترجاع عند الدفع', 'Returns summary at checkout')}
      hint={<InfoHint>{tx('سطر أو سطران يراهما العميل بجانب زر إتمام الطلب، مع رابط للسياسة كاملة. اتركه فارغًا لإخفائه.', 'One or two lines the shopper sees next to the order button, with a link to the full policy. Leave empty to hide it.')}</InfoHint>}
      action={!text.ar && !text.en ? <Button size="sm" variant="ghost" onClick={() => setText(returnsSummaryStarter(days))}><Wand2 className="size-4" aria-hidden="true" />{tx('ابدأ من قالب', 'Start from a template')}</Button> : undefined}>
      <div className="grid gap-4 md:grid-cols-2">
        {shown.map((l) => {
          const n = [...text[l].trim()].length;
          const e = l === 'ar' ? errs.summaryAr : errs.summaryEn;
          return (
            <Field key={l} label={tx(`الملخص · ${LANG[l][0]}`, `Summary · ${LANG[l][1]}`)} error={(tried || n > SUMMARY_MAX) ? err(e) : null} hint={<span className={cn('tabular-nums', n > SUMMARY_MAX && 'text-red-600 dark:text-red-400')}>{n}/{SUMMARY_MAX}</span>}>
              {(f) => <Textarea {...f} rows={3} dir={l === 'ar' ? 'rtl' : 'ltr'} lang={l} value={text[l]} onChange={(ev) => setText({ ...text, [l]: ev.target.value })} data-summary={l} />}
            </Field>
          );
        })}
      </div>
      {(text.ar.trim() || text.en.trim()) && (
        <figure className="mt-4 rounded-xl border border-dashed border-border p-3">
          <figcaption className="mb-2 text-xs font-semibold text-muted">{tx('كما يظهر في الدفع', 'As shown at checkout')}</figcaption>
          <p className="rounded-lg bg-surface-2 px-3 py-2 text-[13px] leading-relaxed text-fg" dir="auto">{(text.ar.trim() || text.en.trim()).slice(0, SUMMARY_MAX)} <span className="font-semibold underline underline-offset-2">{tx('سياسة الاسترجاع', 'Returns policy')}</span></p>
        </figure>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {error && <p role="alert" className="me-auto text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
        {dirty && <Button size="sm" variant="ghost" onClick={() => { clear(); setTried(false); }}>{tx('تجاهل', 'Discard')}</Button>}
        <Button size="sm" disabled={!dirty || saving} onClick={() => { setTried(true); if (!bad) save(commit, tx('حُفظ الملخص ويظهر الآن في الدفع', 'Summary saved; it now shows at checkout')); }} data-save="summary">{saving ? tx('جارٍ الحفظ…', 'Saving…') : tx('احفظ الملخص', 'Save summary')}</Button>
      </div>
    </Section>
  );
}

export function ComplaintsEditor() {
  const tx = useTx();
  const err = useErr();
  const s = settingsStore.use();
  const saved = legalStore.use();
  const [d, setD, clear] = useSessionDraft<LegalSettings['complaints']>('legal:complaints', saved.complaints);
  const [tried, setTried] = useState(false);
  const { saving, error, save, clearError } = useSave();
  const dirty = JSON.stringify(d) !== JSON.stringify(saved.complaints);
  const errs = legalErrors({ ...saved, complaints: d }, s.storeLangs);
  const bad = !!(errs.complaintsAr || errs.complaintsEn);
  const shown = (['ar', 'en'] as const).filter((l) => s.storeLangs[l]);
  const set = (p: Partial<LegalSettings['complaints']>) => { setD({ ...d, ...p }); clearError(); };
  const onSave = () => {
    setTried(true);
    if (bad) return;
    save(() => {
      legalStore.set((x) => ({ ...x, complaints: { ...d, text: { ar: d.text.ar.trim(), en: d.text.en.trim() } }, updatedAt: Date.now() }));
      logAction('settings', d.on !== saved.complaints.on ? (d.on ? { ar: 'نشر صفحة الشكاوى والاقتراحات', en: 'Published the complaints and suggestions page' } : { ar: 'أخفى صفحة الشكاوى والاقتراحات', en: 'Hid the complaints and suggestions page' }) : { ar: 'عدّل صفحة الشكاوى والاقتراحات', en: 'Edited the complaints and suggestions page' }, { target: 'complaints' });
      clear(); setTried(false);
    }, d.on ? tx('حُفظت الصفحة وتظهر في المتجر', 'Page saved and shown in the store') : tx('حُفظت الصفحة؛ مخفية عن العملاء', 'Page saved; hidden from shoppers'));
  };
  return (
    <>
      <LeaveGuard dirty={dirty} />
      <Section id="po-cmp" title={<>{tx('الشكاوى والاقتراحات', 'Complaints and suggestions')}<Badge tone={saved.complaints.on ? 'green' : 'gray'}>{saved.complaints.on ? tx('منشورة', 'Published') : tx('مخفية', 'Hidden')}</Badge></>}
        action={<label className="flex items-center gap-2 text-sm font-medium text-fg"><Switch checked={d.on} onChange={(on) => set({ on })} label={tx('اعرضها في المتجر', 'Show in the store')} />{tx('اعرضها في المتجر', 'Show in the store')}</label>}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => set({ text: complaintsStarter(s.store.name, d.responseDays) })}><Wand2 className="size-4" aria-hidden="true" />{tx('املأ بقالب مبدئي', 'Fill with a starter template')}</Button>
            <span className="text-xs text-muted">{tx('قالب تعدّله بنفسك؛ ليس استشارة قانونية.', 'A template you edit yourself; not legal advice.')}</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {shown.map((l) => (
              <Field key={l} label={tx(`النص · ${LANG[l][0]}`, `Text · ${LANG[l][1]}`)} error={tried ? err(l === 'ar' ? errs.complaintsAr : errs.complaintsEn) : null} hint={<span className="tabular-nums">{d.text[l].trim().length}/{LEGAL_MAX}</span>}>
                {(f) => <Textarea {...f} rows={8} dir={l === 'ar' ? 'rtl' : 'ltr'} lang={l} value={d.text[l]} onChange={(e) => set({ text: { ...d.text, [l]: e.target.value } })} data-complaints={l} />}
              </Field>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('نرد خلال', 'We reply within')}>
              {(f) => <Select {...f} value={String(d.responseDays)} onChange={(e) => set({ responseDays: Number(e.target.value) })}>{RESPONSE_DAYS.map((n) => <option key={n} value={n}>{tx(n === 1 ? 'يوم عمل واحد' : n === 2 ? 'يومي عمل' : `${n} أيام عمل`, n === 1 ? '1 working day' : `${n} working days`)}</option>)}</Select>}
            </Field>
            <div className="space-y-2 pt-1 text-sm">
              <label className="flex items-center gap-2"><Switch checked={d.form} onChange={(form) => set({ form })} label={tx('نموذج يرسل للصندوق', 'Form that goes to the inbox')} />{tx('نموذج تصل رسائله لخدمة العملاء', 'A form whose messages reach customer service')}</label>
              <label className="flex items-center gap-2"><Switch checked={d.moc} onChange={(moc) => set({ moc })} label={tx('رقم وزارة التجارة', 'Ministry of Commerce line')} />{tx('اذكر رقم وزارة التجارة 1900', 'Mention the Ministry of Commerce line 1900')}</label>
            </div>
          </div>
          <p className="text-xs text-muted">{tx('بريد وجوال التواصل يُسحبان من بيانات المتجر:', 'Contact email and mobile come from store details:')} <bdi dir="ltr">{s.store.email}</bdi> · <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={settingsHref('store')}>{tx('عدّلها', 'Edit')}</a></p>
          <LinkButton size="sm" variant="ghost" href={link('/store/page/complaints')} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح في المتجر', 'Open in store')}</LinkButton>
        </div>
      </Section>
      <SaveBar dirty={dirty} saving={saving} error={error ?? (tried && bad ? tx('صحّح الحقول المعلّمة ثم احفظ', 'Fix the marked fields, then save') : undefined)} onSave={onSave} onDiscard={() => { clear(); setTried(false); clearError(); }} />
    </>
  );
}

export function LicencesEditor() {
  const tx = useTx();
  const err = useErr();
  const s = settingsStore.use();
  const v = verificationStore.use();
  const saved = legalStore.use();
  const [d, setD, clear] = useSessionDraft<LegalSettings['licences']>('legal:licences', saved.licences);
  const [tried, setTried] = useState(false);
  const { saving, error, save, clearError } = useSave();
  const dirty = JSON.stringify(d) !== JSON.stringify(saved.licences);
  const errs = legalErrors({ ...saved, licences: d, complaints: { ...saved.complaints, on: false } }, s.storeLangs);
  const facts = licenceFacts(v, { ...d, on: true });
  const set = (p: Partial<LegalSettings['licences']>) => { setD({ ...d, ...p }); clearError(); };
  const onSave = () => {
    setTried(true);
    if (errs.sbc) return;
    save(() => {
      legalStore.set((x) => ({ ...x, licences: { ...d, sbc: d.sbc.trim() }, updatedAt: Date.now() }));
      logAction('settings', d.on !== saved.licences.on ? (d.on ? { ar: 'نشر صفحة الرخص والسجل التجاري', en: 'Published the licences page' } : { ar: 'أخفى صفحة الرخص والسجل التجاري', en: 'Hid the licences page' }) : { ar: 'عدّل صفحة الرخص والسجل التجاري', en: 'Edited the licences page' }, { target: 'licences' });
      clear(); setTried(false);
    }, tx('حُفظت صفحة الرخص', 'Licences page saved'));
  };
  return (
    <>
      <LeaveGuard dirty={dirty} />
      <Section id="po-lic" title={<>{tx('الرخص والسجل التجاري', 'Licences and registration')}<Badge tone={saved.licences.on ? 'green' : 'gray'}>{saved.licences.on ? tx('منشورة', 'Published') : tx('مخفية', 'Hidden')}</Badge></>}
        action={<label className="flex items-center gap-2 text-sm font-medium text-fg"><Switch checked={d.on} onChange={(on) => set({ on })} label={tx('اعرضها في المتجر', 'Show in the store')} />{tx('اعرضها في المتجر', 'Show in the store')}</label>}>
        <div className="space-y-4">
          {facts.state === 'unverified' ? (
            <Alert tone="warn" title={tx(`التوثيق: ${STATUS_LABEL[v.status].ar}`, `Verification: ${STATUS_LABEL[v.status].en}`)} action={<LinkButton size="sm" variant="secondary" href={settingsHref('verification')}>{tx('افتح التوثيق', 'Open verification')}</LinkButton>}>
              {tx('تظهر بيانات السجل في المتجر بعد اعتماد التوثيق فقط. حتى ذلك الحين تقول الصفحة إن البيانات قيد التوثيق.', 'Registry details show in the store only after verification is approved. Until then the page says the details are being verified.')}
            </Alert>
          ) : (
            <div className="rounded-xl border border-border">
              <p className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-xs font-semibold text-muted"><BadgeCheck className="size-4 text-emerald-600" aria-hidden="true" />{tx('من التوثيق المعتمد: ما يراه العميل', 'From approved verification: what shoppers see')}</p>
              <dl className="divide-y divide-border text-sm" data-facts="">
                {facts.facts.map((f) => <div key={f.key} className="flex flex-wrap justify-between gap-2 px-4 py-2.5"><dt className="text-muted">{tx(f.label.ar, f.label.en)}</dt><dd className="font-semibold text-fg">{f.valueL ? tx(f.valueL.ar, f.valueL.en) : <bdi dir={f.ltr ? 'ltr' : undefined}>{f.value}</bdi>}</dd></div>)}
              </dl>
            </div>
          )}
          <p className="text-xs text-muted">{tx('لا نعرض رقم الهوية ولا الآيبان أبدًا.', 'The ID number and IBAN are never shown.')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm"><Switch checked={d.showVat} onChange={(showVat) => set({ showVat })} label={tx('اعرض الرقم الضريبي', 'Show the VAT number')} />{tx('اعرض الرقم الضريبي', 'Show the VAT number')}</label>
            <Field label={tx('رقم توثيق المتجر الإلكتروني', 'E-store registration number')} optional error={tried || errs.sbc ? err(errs.sbc) : null} hint={tx('من المركز السعودي للأعمال إن كان لديك', 'From the Saudi Business Center, if you have one')}>
              {(f) => <Input {...f} dir="ltr" inputMode="numeric" value={d.sbc} onChange={(e) => set({ sbc: e.target.value })} data-sbc="" />}
            </Field>
          </div>
          <LinkButton size="sm" variant="ghost" href={link('/store/page/licences')} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح في المتجر', 'Open in store')}</LinkButton>
        </div>
      </Section>
      <SaveBar dirty={dirty} saving={saving} error={error ?? (tried && errs.sbc ? tx('صحّح الحقول المعلّمة ثم احفظ', 'Fix the marked fields, then save') : undefined)} onSave={onSave} onDiscard={() => { clear(); setTried(false); clearError(); }} />
    </>
  );
}

export const LEGAL_TABS = ['complaints', 'licences'] as const;
export type LegalTab = (typeof LEGAL_TABS)[number];
export const LEGAL_NAME: Record<LegalTab, [string, string]> = { complaints: ['الشكاوى والاقتراحات', 'Complaints'], licences: ['الرخص والسجل', 'Licences'] };
