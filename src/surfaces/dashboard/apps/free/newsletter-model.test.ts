import { describe, expect, it } from 'vitest';
import { campaignErrors, campaignOrders, dueCampaigns, engagement, newCampaign, nlLink, recipientsOf, sendCampaign, unsubCustomer, unsubToken, validPath } from './newsletter-model';
import { customerFixtures } from '../../../merchant/workspace';

const cs = customerFixtures();
describe('newsletter', () => {
  it('audience is email-consenting customers, optionally narrowed by a segment', () => {
    const all = recipientsOf(cs, null);
    expect(all.reach.every((c) => c.consent.email)).toBe(true);
    expect(all.reach.length + all.noConsent).toBe(cs.length);
    const riyadh = recipientsOf(cs, (c) => c.city.en === 'Riyadh');
    expect(riyadh.reach.every((c) => c.city.en === 'Riyadh' && c.consent.email)).toBe(true);
  });
  it('validates subject, blocks, products, button paths, audience and schedule', () => {
    const c = newCampaign('NL-201', 'ar', 'me', 0);
    expect(campaignErrors(c, { productIds: ['p1'], reach: 0, now: 10 })).toEqual(expect.arrayContaining(['subject', 'blockText', 'nobody']));
    const ok = { ...c, subject: 'جديد الموسم', blocks: [{ id: 'b1', kind: 'heading' as const, text: 'مرحبًا' }, { id: 'b2', kind: 'product' as const, text: '', productId: 'p1' }, { id: 'b3', kind: 'button' as const, text: 'تسوّق', path: '/c/abayas' }] };
    expect(campaignErrors(ok, { productIds: ['p1'], reach: 5, now: 10 })).toEqual([]);
    expect(campaignErrors({ ...ok, blocks: [{ id: 'b2', kind: 'product', text: '', productId: 'zz' }] }, { productIds: ['p1'], reach: 5, now: 10 })).toEqual(['product']);
    expect(campaignErrors({ ...ok, status: 'scheduled', scheduledAt: 5 }, { productIds: ['p1'], reach: 5, now: 10 })).toEqual(['when']);
    expect(validPath('/')).toBe(true);
    expect(validPath('/p/p1')).toBe(true);
    expect(validPath('https://evil.test')).toBe(false);
  });
  it('links carry the campaign, unsubscribe tokens are signed', () => {
    expect(nlLink('/p/p1', 'NL-201')).toBe('#/store/p/p1?nl=NL-201');
    expect(nlLink('/', 'NL-201')).toBe('#/store?nl=NL-201');
    expect(unsubCustomer(unsubToken('C-1001'))).toBe('C-1001');
    expect(unsubCustomer('C-1001.XXXX')).toBeNull();
  });
  it('sends, schedules and reports simulated opens with real attributed orders', () => {
    const c = { ...newCampaign('NL-201', 'ar', 'me', 0), status: 'scheduled' as const, scheduledAt: 100 };
    expect(dueCampaigns([c], 99)).toEqual([]);
    expect(dueCampaigns([c], 100)).toHaveLength(1);
    const s = sendCampaign(c, cs.map((x) => x.id), 100);
    const e = engagement(s);
    expect(e.sent).toBe(cs.length);
    expect(e.opened).toBeLessThanOrEqual(e.sent);
    expect(e.clicked).toBeLessThanOrEqual(e.opened);
    expect(campaignOrders('NL-201', { A: { src: 'nl', id: 'NL-201' }, B: { src: 'lb', id: 'NL-201' } }, [{ ref: 'A', total: 500 }, { ref: 'B', total: 900 }])).toEqual({ orders: 1, revenue: 500 });
  });
});
