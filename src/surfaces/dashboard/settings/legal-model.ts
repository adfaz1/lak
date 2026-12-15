// Legal pages beyond the four policies (Settings → Policies): «الشكاوى والاقتراحات» (complaints and suggestions) and
// «الرخص والسجل التجاري» (licences and commercial registration), plus a returns summary of at most 200 characters
// shown at checkout. Pure rules, no React.
// The licence page reads its data from store verification (merchant/verification.ts) and shows only public registry
// facts (entity, legal name, CR / freelance / charity licence number, VAT number) — never the ID number or IBAN — and
// only once verification is approved. Starter texts are merchant-editable templates, not legal advice.
import type { L } from '../../merchant/domain';
import { ENTITY_LABEL, type Verification } from '../../merchant/verification';
import { toLatin } from '../../merchant/growth';

export const SUMMARY_MAX = 200;
export const LEGAL_MIN = 40;
export const LEGAL_MAX = 4000;
export const RESPONSE_DAYS = [1, 2, 3, 5, 7] as const;

export interface LegalSettings {
  /** One-paragraph returns summary shown at checkout, per language; empty = not shown. */
  returnsSummary: L;
  complaints: { on: boolean; text: L; responseDays: number; form: boolean; moc: boolean };
  licences: { on: boolean; showVat: boolean; sbc: string; note: L };
  updatedAt: number | null;
}
export const legalFixture = (): LegalSettings => ({
  returnsSummary: { ar: '', en: '' },
  complaints: { on: false, text: { ar: '', en: '' }, responseDays: 3, form: true, moc: true },
  licences: { on: false, showVat: true, sbc: '', note: { ar: '', en: '' } },
  updatedAt: null,
});

/** Starter text the merchant edits; placeholders in [brackets] must be replaced before publishing. */
export function complaintsStarter(store: string, days: number): L {
  return {
    ar: `نرحّب بملاحظاتك في ${store}، فهي تساعدنا على التحسّن.\n\nلتقديم شكوى أو اقتراح استخدم النموذج في هذه الصفحة أو راسلنا على بريد التواصل، واذكر رقم الطلب إن وُجد.\n\nنرد خلال ${days} أيام عمل كحد أقصى، ونبلغك بما تم.\n\n[اكتب هنا أي خطوة إضافية تتبعها، مثل التصعيد لمدير المتجر]`,
    en: `We welcome your feedback at ${store}; it helps us improve.\n\nTo send a complaint or a suggestion, use the form on this page or email us, and include your order number if you have one.\n\nWe reply within ${days} working days at most and tell you what was done.\n\n[Add any extra step you follow here, such as escalation to the store manager]`,
  };
}
export const returnsSummaryStarter = (days: number): L => ({
  ar: `يمكنك إرجاع المنتج غير المستخدم بحالته الأصلية خلال ${days} أيام من الاستلام. التفاصيل في سياسة الاسترجاع.`,
  en: `You can return an unused item in its original condition within ${days} days of delivery. Details are in the returns policy.`,
});
/** Any "[ ... ]" placeholder left from a starter text. */
export const hasPlaceholder = (s: string) => /\[[^\]\n]{3,}\]/.test(s);

export type LegalError = 'short' | 'long' | 'placeholder' | 'summaryLong' | 'summaryPlaceholder' | 'sbc';
/** Problems that block saving the legal settings, per language shown in the store. */
export function legalErrors(s: LegalSettings, langs: { ar: boolean; en: boolean }): Partial<Record<'complaintsAr' | 'complaintsEn' | 'summaryAr' | 'summaryEn' | 'sbc', LegalError>> {
  const e: Partial<Record<'complaintsAr' | 'complaintsEn' | 'summaryAr' | 'summaryEn' | 'sbc', LegalError>> = {};
  for (const l of ['ar', 'en'] as const) {
    if (!langs[l]) continue;
    const key = l === 'ar' ? 'Ar' : 'En';
    const sum = s.returnsSummary[l].trim();
    if ([...sum].length > SUMMARY_MAX) e[`summary${key}`] = 'summaryLong';
    else if (hasPlaceholder(sum)) e[`summary${key}`] = 'summaryPlaceholder';
    if (s.complaints.on) {
      const t = s.complaints.text[l].trim();
      if (t.length < LEGAL_MIN) e[`complaints${key}`] = 'short';
      else if (t.length > LEGAL_MAX) e[`complaints${key}`] = 'long';
      else if (hasPlaceholder(t)) e[`complaints${key}`] = 'placeholder';
    }
  }
  if (s.licences.sbc.trim() && !/^\d{5,15}$/.test(toLatin(s.licences.sbc).replace(/\s/g, ''))) e.sbc = 'sbc';
  return e;
}

/** The returns summary a shopper sees at checkout in their language; '' when the merchant has none. */
export function checkoutSummary(s: Pick<LegalSettings, 'returnsSummary'> | undefined, lang: 'ar' | 'en'): string {
  if (!s) return '';
  const v = (s.returnsSummary[lang].trim() || s.returnsSummary[lang === 'ar' ? 'en' : 'ar'].trim());
  return [...v].length > SUMMARY_MAX || hasPlaceholder(v) ? '' : v;
}

export interface LicenceFact { key: 'entity' | 'legalName' | 'cr' | 'freelance' | 'charity' | 'vat' | 'sbc'; label: L; value: string; valueL?: L; ltr?: boolean }
export type LicenceState = 'ready' | 'unverified' | 'off';
/**
 * Public facts for the licences page, from the APPROVED verification only (what was reviewed, not a draft). Never the
 * owner's ID number or the IBAN. Returns 'unverified' while verification is not approved, so nothing unchecked is shown.
 */
export function licenceFacts(v: Verification, s: LegalSettings['licences']): { state: LicenceState; facts: LicenceFact[]; verifiedAt: number | null } {
  if (!s.on) return { state: 'off', facts: [], verifiedAt: null };
  if (v.status !== 'verified' || !v.form.entity) return { state: 'unverified', facts: [], verifiedAt: null };
  const f = v.form;
  const entity = f.entity as Exclude<typeof f.entity, ''>;
  const out: LicenceFact[] = [
    { key: 'entity', label: { ar: 'نوع الكيان', en: 'Entity type' }, value: ENTITY_LABEL[entity].ar, valueL: ENTITY_LABEL[entity] },
    { key: 'legalName', label: { ar: 'الاسم النظامي', en: 'Legal name' }, value: f.legalName.trim() },
  ];
  if ((f.entity === 'sole' || f.entity === 'company') && f.crNumber.trim()) out.push({ key: 'cr', label: { ar: 'رقم السجل التجاري', en: 'Commercial registration no.' }, value: toLatin(f.crNumber).replace(/\s/g, ''), ltr: true });
  if (f.entity === 'individual' && f.licenceNumber.trim()) out.push({ key: 'freelance', label: { ar: 'رقم وثيقة العمل الحر', en: 'Freelance licence no.' }, value: toLatin(f.licenceNumber).replace(/\s/g, ''), ltr: true });
  if (f.entity === 'charity' && f.licenceNumber.trim()) out.push({ key: 'charity', label: { ar: 'رقم ترخيص الجهة', en: 'Licence no.' }, value: toLatin(f.licenceNumber).replace(/\s/g, ''), ltr: true });
  if (s.showVat && f.vatRegistered && f.vatNumber.trim()) out.push({ key: 'vat', label: { ar: 'الرقم الضريبي', en: 'VAT number' }, value: toLatin(f.vatNumber).replace(/\s/g, ''), ltr: true });
  const sbc = toLatin(s.sbc).replace(/\s/g, '');
  if (/^\d{5,15}$/.test(sbc)) out.push({ key: 'sbc', label: { ar: 'رقم توثيق المتجر الإلكتروني (المركز السعودي للأعمال)', en: 'E-store registration no. (Saudi Business Center)' }, value: sbc, ltr: true });
  const verifiedAt = v.history.find((h) => h.status === 'verified')?.at ?? null;
  return { state: 'ready', facts: out, verifiedAt };
}
