import { describe, expect, it } from 'vitest';
import { coverage, filterGallery, imageColors, norm, suggestAll, suggestColors, toggleColor } from './colorimages-model';

const imgs = [
  { id: 'a', colors: ['Black'] },
  { id: 'b', colors: [] as string[] },
  { id: 'c', colors: ['Navy'] },
  { id: 'd', colors: ['black', 'Navy'] },
];

describe('images by colour: gallery filter', () => {
  it('shows every image when no colour is picked', () => {
    expect(filterGallery(imgs, undefined, true).list.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('keeps the picked colour (any case) plus shared images, in order', () => {
    expect(filterGallery(imgs, 'Black', true).list.map((i) => i.id)).toEqual(['a', 'b', 'd']);
    expect(filterGallery(imgs, 'navy', true).list.map((i) => i.id)).toEqual(['b', 'c', 'd']);
  });
  it('drops images tied to no colour when sharing is off', () => {
    expect(filterGallery(imgs, 'Black', false).list.map((i) => i.id)).toEqual(['a', 'd']);
  });
  it('falls back to every image, flagged, when the colour has none of its own', () => {
    const r = filterGallery(imgs, 'White', true);
    expect(r.matched).toBe(false);
    expect(r.list).toHaveLength(4);
  });
  it('reads the app assignment over the editor’s single colour', () => {
    expect(imageColors({}, 'p1', { id: 'm1', variant: 'Black' })).toEqual(['Black']);
    expect(imageColors({ p1: { m1: ['Navy', 'Black'] } }, 'p1', { id: 'm1', variant: 'Black' })).toEqual(['Navy', 'Black']);
    expect(imageColors({ p1: { m1: [] } }, 'p1', { id: 'm1', variant: 'Black' })).toEqual([]);
    expect(imageColors({}, 'p1', { id: 'm1' })).toEqual([]);
  });
  it('ticks and unticks colours', () => {
    let e = toggleColor({}, 'm1', [], 'Black', true);
    expect(e.m1).toEqual(['Black']);
    e = toggleColor(e, 'm1', e.m1, 'black', true);
    expect(e.m1).toEqual(['Black']);
    e = toggleColor(e, 'm1', e.m1, 'BLACK', false);
    expect(e.m1).toEqual([]);
  });
  it('counts coverage', () => {
    expect(coverage(imgs, ['Black', 'Navy', 'White'])).toEqual({ assigned: 3, unassigned: 1, bare: ['White'] });
  });
});

describe('images by colour: auto-suggest', () => {
  const colors = ['Black', 'Navy', 'Tan'];
  it('matches English and Arabic names, spellings and the definite article', () => {
    expect(suggestColors('Black embroidered abaya, front view', colors)).toEqual(['Black']);
    expect(suggestColors('عباية سوداء من الخلف', colors)).toEqual(['Black']);
    expect(suggestColors('العباية باللون الأسود', colors)).toEqual(['Black']);
    expect(suggestColors('abaya_navy-02.jpg', colors)).toEqual(['Navy']);
    expect(suggestColors('عباية كحلية', colors)).toEqual(['Navy']);
    expect(suggestColors('حقيبة بني فاتح', colors)).toEqual(['Tan']);
  });
  it('finds several colours in one text and ignores words inside other words', () => {
    expect(suggestColors('Black and navy side by side', colors)).toEqual(['Black', 'Navy']);
    expect(suggestColors('blackberry stain', colors)).toEqual([]);
    expect(suggestColors('Stand detail', colors)).toEqual([]);
  });
  it('uses the merchant’s Arabic label for a colour the list doesn’t know', () => {
    expect(suggestColors('شال لون فيروزي', ['Turquoise'], (c) => (c === 'Turquoise' ? 'فيروزي' : undefined))).toEqual(['Turquoise']);
  });
  it('only suggests colours an image doesn’t have yet', () => {
    expect(suggestAll([
      { id: 'm1', text: 'black front', colors: ['Black'] },
      { id: 'm2', text: 'navy back', colors: [] },
      { id: 'm3', text: 'detail', colors: [] },
    ], colors)).toEqual([{ mediaId: 'm2', colors: ['Navy'] }]);
  });
  it('normalises Arabic letter forms', () => {
    expect(norm('أسودُ')).toBe('اسود');
    expect(norm('بيضاءة')).toBe('بيضاءه');
  });
});
