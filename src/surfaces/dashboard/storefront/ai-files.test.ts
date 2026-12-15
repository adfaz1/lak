import { describe, expect, it } from 'vitest';
import { contentFixture } from './content';
import { checkRobots, llmsIssue, llmsTxt, robotsBlocked, ruleMatches, unitsSold } from './ai-files';
import { robotsTxt } from './content';

const base = 'https://darnuwa.lak.store';
const codes = (t: string) => checkRobots(t, base).map((i) => `${i.level}:${i.code}`);

describe('robots.txt check', () => {
  it('accepts the default file with no issue', () => {
    expect(checkRobots(robotsTxt(base, true), base)).toEqual([]);
  });
  it('blocks hiding the whole store or product/category pages from every crawler', () => {
    expect(codes('User-agent: *\nDisallow: /')).toContain('block:blocksAll');
    expect(codes('User-agent: *\nDisallow: /*')).toContain('block:blocksAll');
    expect(codes(`User-agent: *\nDisallow: /p/\nDisallow: /cart\nDisallow: /checkout\nSitemap: ${base}/sitemap.xml`)).toEqual(['block:blocksProducts']);
    expect(codes(`User-agent: *\nDisallow: /c\nDisallow: /cart\nDisallow: /checkout\nSitemap: ${base}/sitemap.xml`)).toEqual(['block:blocksCategories']);
    expect(robotsBlocked(checkRobots('User-agent: *\nDisallow: /', base))).toBe(true);
  });
  it('lets the longest Allow rule open product pages again, and lets one bot be blocked on purpose', () => {
    expect(codes(`User-agent: *\nDisallow: /\nAllow: /p/\nAllow: /c/\nAllow: /$`)).not.toContain('block:blocksProducts');
    expect(codes(`User-agent: GPTBot\nDisallow: /\n\n${robotsTxt(base, true)}`)).toEqual([]);
  });
  it('reports syntax errors with their line', () => {
    const r = checkRobots('User-agent: *\nDisalow: /cart\nnonsense\nAllow cart', base);
    expect(r.filter((i) => i.level === 'block').map((i) => [i.code, i.line])).toEqual([['unknown', 2], ['syntax', 3], ['syntax', 4]]);
    expect(codes('Disallow: /cart')).toContain('block:noAgent');
    expect(codes('User-agent: *\nDisallow: cart')).toContain('block:badPath');
    expect(codes('')).toEqual(['block:empty']);
  });
  it('warns about an open cart, a missing or bad sitemap and Crawl-delay', () => {
    expect(codes('User-agent: *\nDisallow: /account\nCrawl-delay: 5\nSitemap: /sitemap.xml')).toEqual(['warn:cartOpen', 'warn:crawlDelay', 'warn:badSitemap']);
    expect(codes('User-agent: *\nDisallow: /cart\nDisallow: /checkout')).toEqual(['warn:noSitemap']);
  });
  it('matches * and $ like the major crawlers', () => {
    expect(ruleMatches('/p/*.jpg$', '/p/a.jpg')).toBe(true);
    expect(ruleMatches('/p/*.jpg$', '/p/a.jpg?x')).toBe(false);
    expect(ruleMatches('/cart', '/cart/1')).toBe(true);
  });
});

describe('llms.txt', () => {
  const fx = contentFixture(0);
  const input = {
    name: 'دار نُوى', base, lang: 'ar' as const, summary: 'عبايات مصنوعة في الرياض.', pages: fx.pages,
    categories: [{ id: 'fashion', name: { ar: 'أزياء', en: 'Fashion' } }],
    policies: [{ id: 'returns', name: { ar: 'سياسة الاسترجاع', en: 'Returns' }, live: true }, { id: 'privacy', name: { ar: 'الخصوصية', en: 'Privacy' }, live: false }],
    products: [{ slug: 'a', name: { ar: 'أ', en: 'A' }, price: 1000, sold: 1 }, { slug: 'b', name: { ar: 'ب', en: 'B' }, price: 29000, sold: 7 }],
    contact: { email: 'owner@darnuwa.test', phone: '+966 5x xxx 0123' },
  };
  it('is generated from published data only, best sellers first, in llmstxt layout', () => {
    const t = llmsTxt(input);
    expect(t.startsWith('# دار نُوى\n\n> عبايات مصنوعة في الرياض.')).toBe(true);
    expect(t).toContain(`- [من نحن](${base}/page/about)`);
    expect(t).toContain(`- [أزياء](${base}/c/fashion)`);
    expect(t).toContain('سياسة الاسترجاع');
    expect(t).not.toContain('الخصوصية');
    expect(t.indexOf('/p/b')).toBeLessThan(t.indexOf('/p/a'));
    expect(t).toContain('290 ر.س');
    expect(t).toContain('owner@darnuwa.test');
    expect(t).not.toContain('5x xxx'); // a placeholder phone is not published
    expect(llmsIssue(t)).toBeNull();
  });
  it('refuses an empty file or one without a title line', () => {
    expect(llmsIssue('  ')).toBe('empty');
    expect(llmsIssue('About the store')).toBe('title');
  });
  it('counts units sold from paid, not-cancelled orders by SKU or variant SKU', () => {
    const products = [{ id: 'p1', sku: 'A', variants: [{ sku: 'A-RED' }] }, { id: 'p2', sku: 'B', variants: [] }] as never;
    const o = (pay: string, items: { sku: string; qty: number }[], cancelled = false) => ({ pay, items, ...(cancelled ? { cancelled: {} } : {}) }) as never;
    expect(unitsSold([o('paid', [{ sku: 'A-RED', qty: 2 }, { sku: 'B', qty: 1 }]), o('failed', [{ sku: 'B', qty: 9 }]), o('paid', [{ sku: 'A', qty: 1 }], true)], products)).toEqual({ p1: 2, p2: 1 });
  });
});
