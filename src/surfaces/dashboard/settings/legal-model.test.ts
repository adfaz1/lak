import { describe, expect, it } from 'vitest';
import { notStartedFixture, verificationFixture } from '../../merchant/verification';
import { SUMMARY_MAX, checkoutSummary, complaintsStarter, legalErrors, legalFixture, licenceFacts } from './legal-model';
import { parseSocial } from './model';

const langs = { ar: true, en: true };
describe('legal pages', () => {
  it('limits the checkout returns summary to 200 characters and hides it when invalid', () => {
    const s = legalFixture();
    const long = 'ا'.repeat(SUMMARY_MAX + 1);
    expect(legalErrors({ ...s, returnsSummary: { ar: long, en: '' } }, langs)).toEqual({ summaryAr: 'summaryLong' });
    expect(checkoutSummary({ returnsSummary: { ar: long, en: '' } }, 'ar')).toBe('');
    expect(checkoutSummary({ returnsSummary: { ar: 'إرجاع خلال 7 أيام', en: '' } }, 'en')).toBe('إرجاع خلال 7 أيام');
    expect(checkoutSummary({ returnsSummary: { ar: '', en: '' } }, 'ar')).toBe('');
  });
  it('makes the merchant replace starter placeholders before publishing the complaints page', () => {
    const s = legalFixture();
    const starter = complaintsStarter('دار نُوى', 3);
    expect(legalErrors({ ...s, complaints: { ...s.complaints, on: true, text: starter } }, langs)).toEqual({ complaintsAr: 'placeholder', complaintsEn: 'placeholder' });
    const clean = { ar: starter.ar.replace(/\[[^\]]+\]/, 'نصعّد للمدير خلال يوم.'), en: starter.en.replace(/\[[^\]]+\]/, 'We escalate to the manager.') };
    expect(legalErrors({ ...s, complaints: { ...s.complaints, on: true, text: clean } }, langs)).toEqual({});
    expect(legalErrors({ ...s, complaints: { ...s.complaints, on: true, text: { ar: 'قصير', en: '' } } }, { ar: true, en: false })).toEqual({ complaintsAr: 'short' });
    expect(legalErrors({ ...s, complaints: { ...s.complaints, on: false, text: { ar: '', en: '' } } }, langs)).toEqual({});
  });
  it('shows public registry facts from approved verification only, never the ID or IBAN', () => {
    const on = { ...legalFixture().licences, on: true, sbc: '٠١٢٣٤٥٦' };
    const r = licenceFacts(verificationFixture(), on);
    expect(r.state).toBe('ready');
    expect(r.facts.map((f) => f.key)).toEqual(['entity', 'legalName', 'cr', 'vat', 'sbc']);
    expect(r.facts.find((f) => f.key === 'sbc')!.value).toBe('0123456');
    const all = JSON.stringify(r);
    expect(all).not.toContain('1000000008');
    expect(all).not.toContain('SA0380000000608010167519');
    expect(licenceFacts(verificationFixture(), { ...on, showVat: false }).facts.map((f) => f.key)).not.toContain('vat');
    expect(licenceFacts({ ...verificationFixture(), status: 'under_review' }, on).state).toBe('unverified');
    expect(licenceFacts(notStartedFixture(), on).state).toBe('unverified');
    expect(licenceFacts(verificationFixture(), { ...on, on: false }).state).toBe('off');
    expect(legalErrors({ ...legalFixture(), licences: { ...on, sbc: '12ab' } }, langs)).toEqual({ sbc: 'sbc' });
  });
});

describe('social account links (follow app rules)', () => {
  it('accepts profiles and handles, refuses posts and other networks', () => {
    expect(parseSocial('instagram', 'instagram.com/p/Cx12abc')).toEqual({ ok: false, error: 'profile' });
    expect(parseSocial('instagram', 'https://www.instagram.com/darnuwa/')).toEqual({ ok: true, url: 'https://www.instagram.com/darnuwa/' });
    expect(parseSocial('tiktok', 'tiktok.com/@darnuwa')).toEqual({ ok: true, url: 'https://tiktok.com/@darnuwa' });
    expect(parseSocial('youtube', 'https://youtube.com/watch?v=abc')).toEqual({ ok: false, error: 'profile' });
    expect(parseSocial('snapchat', '@darnuwa')).toEqual({ ok: true, url: 'https://snapchat.com/add/darnuwa' });
    expect(parseSocial('x', 'instagram.com/darnuwa')).toEqual({ ok: false, error: 'host' });
    expect(parseSocial('facebook', 'facebook.com/darnuwa.store')).toEqual({ ok: true, url: 'https://facebook.com/darnuwa.store' });
  });
});
