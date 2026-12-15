import { describe, expect, it } from 'vitest';
import { TAGS_DEFAULTS, activeMetas, addFired, conversionValue, metaHtml, parseAds, parseGtm, parseVerify, purchaseTags, tagsProblems, type Fired, type TagsSettings } from './tags-model';

const G = 'm0WIkN7c1mV6_hC6tqH2s1xg8kEo5mJm8eLwQXo3fbc';
describe('verification codes', () => {
  it('accepts a bare code or the whole meta tag', () => {
    expect(parseVerify('google', G)).toEqual({ code: G });
    expect(parseVerify('google', `<meta name="google-site-verification" content="${G}" />`)).toEqual({ code: G });
    expect(parseVerify('google', `<meta content='${G}' name='google-site-verification'>`)).toEqual({ code: G });
    expect(parseVerify('bing', '<meta name="msvalidate.01" content="6E1A3B5C7D9F0A2B4C6D8E0F1A3B5C7D" />').code).toBe('6E1A3B5C7D9F0A2B4C6D8E0F1A3B5C7D');
    expect(parseVerify('yandex', ' "3a9b1c2d4e5f6071" ')).toEqual({ code: '3a9b1c2d4e5f6071' });
    expect(parseVerify('pinterest', '<meta name="p:domain_verify" content="0f1e2d3c4b5a69788796a5b4c3d2e1f0"/>').code).toBe('0f1e2d3c4b5a69788796a5b4c3d2e1f0');
    expect(parseVerify('facebook', '<meta name="facebook-domain-verification" content="k3j9x0q2w8e7r6t5y4u1i0o9p8a7s6" />')).toEqual({ code: 'k3j9x0q2w8e7r6t5y4u1i0o9p8a7s6' });
    expect(parseVerify('google', '')).toEqual({ code: '' });
  });
  it('rejects wrong formats', () => {
    expect(parseVerify('bing', '12345').error).toBe('format');
    expect(parseVerify('yandex', 'zzzzzzzzzzzzzzzz').error).toBe('format');
    expect(parseVerify('facebook', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234').error).toBe('format');
    expect(parseVerify('google', 'has spaces in it ok').error).toBe('format');
    expect(parseVerify('google', '<script>x</script>').error).toBe('not_meta');
  });
  it('says whose tag was pasted in the wrong box', () => {
    const p = parseVerify('google', '<meta name="msvalidate.01" content="6E1A3B5C7D9F0A2B4C6D8E0F1A3B5C7D" />');
    expect(p).toMatchObject({ error: 'other_meta', belongs: 'bing', meta: 'msvalidate.01' });
    expect(parseVerify('google', '<meta name="robots" content="noindex">')).toMatchObject({ error: 'other_meta', belongs: undefined });
    expect(parseVerify('google', `<meta name="google-site-verification" content="${G}"><meta name="x" content="y">`).error).toBe('many');
  });
  it('builds the exact head element', () => {
    expect(metaHtml('pinterest', 'abc')).toBe('<meta name="p:domain_verify" content="abc" />');
  });
});

describe('Google Ads & Tag Manager', () => {
  it('reads send_to or a pasted snippet', () => {
    expect(parseAds('AW-123456789/AbC-dEfG_hI')).toEqual({ id: 'AW-123456789', label: 'AbC-dEfG_hI' });
    expect(parseAds("gtag('event', 'conversion', {'send_to': 'AW-987654321/xYz12345', 'value': 1.0});")).toEqual({ id: 'AW-987654321', label: 'xYz12345' });
    expect(parseAds('aw-١٢٣٤٥٦٧٨٩/AbCdEfGh')).toEqual({ id: 'AW-123456789', label: 'AbCdEfGh' });
    expect(parseAds('')).toEqual({ id: '', label: '' });
  });
  it('rejects missing label or bad id', () => {
    expect(parseAds('AW-123456789').error).toBe('label');
    expect(parseAds('AW-12/abcdefgh').error).toBe('id');
    expect(parseAds('G-ABC123').error).toBe('id');
  });
  it('GTM container', () => {
    expect(parseGtm('gtm-ab12cd3')).toEqual({ id: 'GTM-AB12CD3' });
    expect(parseGtm('GTM-')).toEqual({ id: '', error: 'format' });
    expect(parseGtm('')).toEqual({ id: '' });
  });
});

describe('settings & purchase', () => {
  const s: TagsSettings = { ...TAGS_DEFAULTS, verify: { ...TAGS_DEFAULTS.verify, google: G, bing: 'bad' }, ads: 'AW-123456789/AbCdEfGh', gtm: 'GTM-AB12CD3' };
  it('problems by field and only valid metas are added', () => {
    expect(tagsProblems(s)).toEqual({ bing: 'format' });
    expect(activeMetas(s)).toEqual([{ key: 'google', name: 'google-site-verification', content: G }]);
    expect(tagsProblems(TAGS_DEFAULTS)).toEqual({});
  });
  const totals = { subtotal: 50000, discount: 0, shipping: 2500, codFee: 1000, total: 53500, vat: 6978, donation: 0 };
  it('conversion value in riyals', () => {
    expect(conversionValue(totals, 'total')).toBe(535);
    expect(conversionValue(totals, 'net')).toBe(430.22);
    expect(conversionValue({ ...totals, total: 53600, donation: 100 }, 'total')).toBe(535);
  });
  it('fires Google Ads and data-layer purchase with the real order', () => {
    const t = purchaseTags(s, { ref: 'LK-1001', totals, lines: [{ productId: 'p1', qty: 2, unit: 25000 }] });
    expect(t[0]).toEqual({ tag: 'google_ads', payload: { event: 'conversion', send_to: 'AW-123456789/AbCdEfGh', value: 535, currency: 'SAR', transaction_id: 'LK-1001' } });
    expect(t[1].payload).toMatchObject({ event: 'purchase', container: 'GTM-AB12CD3', ecommerce: { transaction_id: 'LK-1001', value: 535, tax: 69.78, shipping: 25, items: [{ item_id: 'p1', quantity: 2, price: 250 }] } });
    expect(purchaseTags(TAGS_DEFAULTS, { ref: 'x', totals, lines: [] })).toEqual([]);
  });
  it('one conversion per order and tag; tests always log', () => {
    const f = (p: Partial<Fired>): Fired => ({ id: Math.random().toString(36), at: 1, tag: 'google_ads', event: 'purchase', ref: 'LK-1', payload: {}, ...p });
    let log = addFired([], [f({})]);
    const same = addFired(log, [f({})]);
    expect(same).toBe(log);
    log = addFired(log, [f({ ref: 'LK-2' }), f({ test: true })]);
    expect(log.length).toBe(3);
  });
});
