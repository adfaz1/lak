import { describe, expect, it } from 'vitest';
import { SHOWCASE_MIN, showcase } from './showcase';
import { ogIssues, shareImage } from '../dashboard/storefront/identity';
import { identityFixture } from '../merchant/workspace';

const ps = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));
describe('homepage showcase rows', () => {
  it('never shows a product without a photo and fills the row from the next photographed ones', () => {
    const has = (id: string) => id !== 'b' && id !== 'd';
    const r = showcase(ps, 4, has);
    expect(r.shown.map((p) => p.id)).toEqual(['a', 'c', 'e', 'f']);
    expect(r.skipped.map((p) => p.id)).toEqual(['b', 'd']);
  });
  it('hides the row when fewer than two products have a photo', () => {
    expect(SHOWCASE_MIN).toBe(2);
    expect(showcase(ps, 4, (id) => id === 'a').shown).toEqual([]);
    expect(showcase(ps, 4, () => true).skipped).toEqual([]);
  });
});

describe('share image', () => {
  const hero = { id: 's2', kind: 'hero' as const, visible: true, heading: 'x' };
  it('uses the uploaded share image, else the hero picture, else the logo', () => {
    expect(shareImage({ ...identityFixture(), og: 'm:o1' }, [hero])).toEqual({ ref: 'm:o1', source: 'og' });
    expect(shareImage(identityFixture(), [{ ...hero, image: 'm:h1' }])).toEqual({ ref: 'm:h1', source: 'hero' });
    expect(shareImage(identityFixture(), [hero])).toEqual({ ref: 'p:p1', source: 'hero' });
    expect(shareImage({ ...identityFixture(), logo: 'm:l1' }, [{ ...hero, visible: false }])).toEqual({ ref: 'm:l1', source: 'logo' });
    expect(shareImage(identityFixture(), [])).toEqual({ ref: null, source: 'none' });
  });
  it('flags small or badly shaped share images', () => {
    expect(ogIssues(1200, 630)).toEqual([]);
    expect(ogIssues(500, 262)).toEqual(['small']);
    expect(ogIssues(1000, 1000)).toEqual(['ratio']);
  });
});
