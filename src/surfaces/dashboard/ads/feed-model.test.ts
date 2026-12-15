import { describe, expect, it } from 'vitest';
import { productFixtures, type Product } from '../../merchant/catalog';
import { CURRENCY_DEFAULTS } from '../apps/free/currency-model';
import { DEFAULT_PREFS, checkFeed, checkItem, effectiveCurrency, feedAccess, feedCurrencies, feedPrice, feedXml, parseFeedQuery, previewFeedUrl, type FeedInput } from './feed-model';

const base = productFixtures()[1]; // p2: active physical, has a description
const item = (p: Partial<Product> = {}, x: Partial<FeedInput> = {}): FeedInput => ({ p: { ...base, barcode: '', brand: undefined, ...p }, photo: '/photos/p2.jpg', stock: 5, brand: null, ...x });
const feed = { token: 'tok123', on: true, rotatedAt: 0, by: '', fetches: 0 };
const cur = { ...CURRENCY_DEFAULTS, rates: { ...CURRENCY_DEFAULTS.rates, AED: { on: true, mode: 'manual' as const, rate: '1.02' } } };

describe('product feed pre-check', () => {
  it('rejects an item without an image or with price 0, with the field to fix', () => {
    const r = checkItem(item({ price: 0 }, { photo: undefined }), 'snap', DEFAULT_PREFS);
    expect(r.status).toBe('rejected');
    expect(r.problems).toEqual(['noImage', 'price0']);
  });
  it('asks Google and Meta for a GTIN or a brand, TikTok for a brand, Snapchat for neither', () => {
    expect(checkItem(item(), 'google', DEFAULT_PREFS).problems).toEqual(['noIds']);
    expect(checkItem(item(), 'meta', DEFAULT_PREFS).problems).toEqual(['noIds']);
    expect(checkItem(item(), 'tiktok', DEFAULT_PREFS).problems).toEqual(['noBrand']);
    expect(checkItem(item(), 'snap', DEFAULT_PREFS).status).toBe('ok');
    expect(checkItem(item({}, { brand: { ar: 'نوى', en: 'Nuwa' } }), 'google', DEFAULT_PREFS).status).toBe('ok');
    expect(checkItem(item({ barcode: '4006381333931' }), 'google', DEFAULT_PREFS).status).toBe('ok');
    expect(checkItem(item({ barcode: '4006381333932' }), 'google', DEFAULT_PREFS).problems).toEqual(['badGtin', 'noIds']);
  });
  it('flags a title over the platform limit in the feed language only', () => {
    const long = 'x'.repeat(160);
    expect(checkItem(item({ name: { ar: 'قصير', en: long } }), 'snap', DEFAULT_PREFS).problems).toEqual([]);
    expect(checkItem(item({ name: { ar: 'قصير', en: long } }), 'snap', { ...DEFAULT_PREFS, lang: 'en' }).problems).toEqual(['titleLong']);
    expect(checkItem(item({ name: { ar: 'قصير', en: long } }), 'meta', { ...DEFAULT_PREFS, lang: 'en' }).problems).toEqual(['noIds']); // Meta allows 200
  });
  it('applies the out-of-stock policy: leave out, or keep as out of stock', () => {
    expect(checkItem(item({}, { stock: 0 }), 'snap', DEFAULT_PREFS)).toMatchObject({ status: 'skipped', skip: 'outOfStock' });
    expect(checkItem(item({}, { stock: 0 }), 'snap', { ...DEFAULT_PREFS, oos: 'mark' }).status).toBe('ok');
  });
  it('leaves drafts, offline and digital products out without calling them rejections', () => {
    expect(checkItem(item({ status: 'draft' }), 'snap', DEFAULT_PREFS).skip).toBe('inactive');
    expect(checkItem(item({ channels: { online: false, market: true, app: true } }), 'snap', DEFAULT_PREFS).skip).toBe('offline');
    expect(checkItem(item({ type: 'service' }), 'snap', DEFAULT_PREFS).skip).toBe('digital');
    const c = checkFeed([item(), item({ id: 'x', price: 0 }), item({ id: 'y', status: 'draft' })], 'snap', DEFAULT_PREFS);
    expect([c.ok.length, c.rejected.length, c.skipped.length, c.counts.price0]).toEqual([1, 1, 1, 1]);
  });
});

describe('feed currency, access and file', () => {
  it('offers SAR plus Gulf currencies with a rate, and falls back to SAR when a rate disappears', () => {
    expect(feedCurrencies(null)).toEqual(['SAR']);
    expect(feedCurrencies(cur)).toEqual(['SAR', 'AED']);
    expect(effectiveCurrency({ ...DEFAULT_PREFS, currency: 'KWD' }, cur)).toBe('SAR');
    expect(feedPrice(29000, 'SAR', null)).toBe('290.00 SAR');
    expect(feedPrice(10200, 'AED', cur)).toBe('100.00 AED');
    expect(feedPrice(100, 'KWD', cur)).toBeNull();
  });
  it('answers a feed request only when on and with the current key', () => {
    expect(feedAccess(feed, 'google', 'tok123')).toBe('ok');
    expect(feedAccess(feed, 'google', 'old')).toBe('key');
    expect(feedAccess({ ...feed, on: false }, 'google', 'tok123')).toBe('off');
    expect(feedAccess(feed, 'amazon', 'tok123')).toBe('platform');
  });
  it('round-trips the preview URL settings and writes only passing items in Google RSS', () => {
    const url = previewFeedUrl('http://x/', 'tiktok', feed, { lang: 'en', currency: 'AED', oos: 'mark' });
    expect(url).toBe('http://x/#/store/feed/tiktok.xml?key=tok123&lang=en&cur=AED&oos=mark');
    expect(parseFeedQuery(new URLSearchParams(url.split('?')[1]))).toEqual({ lang: 'en', currency: 'AED', oos: 'mark' });
    const rows = checkFeed([item({}, { brand: { ar: 'نوى', en: 'Nuwa & Co' } }), item({ id: 'bad', sku: 'BAD-1', price: 0 })], 'google', DEFAULT_PREFS).rows;
    const xml = feedXml({ store: 'دار نُوى', base: 'https://s.lak.store', platform: 'google', prefs: DEFAULT_PREFS, rows, cur: null, imageBase: 'http://x' });
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain('<g:price>98.00 SAR</g:price>');
    expect(xml).toContain('<g:brand>نوى</g:brand>');
    expect(xml).toContain('<g:image_link>http://x/photos/p2.jpg</g:image_link>');
    expect(xml).not.toContain('BAD-1');
    expect(xml.match(/<item>/g)).toHaveLength(1);
  });
});
