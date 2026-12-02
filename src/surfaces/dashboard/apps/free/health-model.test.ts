import { describe, expect, it } from 'vitest';
import { checks, healthScore, ranked, type HealthInput } from './health-model';
import { domainFixture, policyFixtures, providerFixtures, statusFixture, storeFixture, zoneFixtures } from '../../../merchant/workspace';
import { productFixtures } from '../../../merchant/catalog';

const input = (over: Partial<HealthInput> = {}): HealthInput => ({
  status: statusFixture(), providers: providerFixtures(), zones: zoneFixtures(), policies: policyFixtures(), store: storeFixture(), domain: domainFixture(),
  logo: null, verification: 'under_review', products: productFixtures(), available: { p1: 10, p2: 0 }, ...over,
});

describe('store check-up', () => {
  it('reads the real setup', () => {
    const cs = checks(input());
    const by = (id: string) => cs.find((c) => c.id === id)!;
    expect(by('published').ok).toBe(true);
    expect(by('pay-online').ok).toBe(true); // cards are active in the fixture
    expect(by('pay-mada').ok).toBe(false); // pending
    expect(by('policy-returns').ok).toBe(true);
    expect(by('policy-privacy').ok).toBe(false);
    expect(by('img').items).toContain('p4');
    expect(by('stock').items).toEqual(['p2']);
    expect(by('kyc').ok).toBe(false);
    expect(by('contact').ok).toBe(false); // placeholder phone
  });
  it('ranks blockers first and weighs the score by impact', () => {
    const closed = checks(input({ status: { ...statusFixture(), accepting: false } }));
    const r = ranked(closed);
    expect(r[0].impact).toBe(3);
    expect(r.map((c) => c.impact)).toEqual([...r.map((c) => c.impact)].sort((a, b) => b - a));
    expect(healthScore(closed)).toBeLessThan(healthScore(checks(input())));
    expect(healthScore([])).toBe(100);
  });
  it('raises verification impact when the reviewer is waiting on the merchant', () => {
    expect(checks(input({ verification: 'needs_info' })).find((c) => c.id === 'kyc')!.impact).toBe(3);
    expect(checks(input({ verification: 'verified' })).find((c) => c.id === 'kyc')!.ok).toBe(true);
  });
});
