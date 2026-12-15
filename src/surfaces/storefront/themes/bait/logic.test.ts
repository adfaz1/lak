import { describe, expect, it } from 'vitest';
import { MAX_SPOTS, parseHotspots, sizeLine, specsOf, weightText } from './logic';

const T = (en: string, ar = en) => ({ ar, en });

describe('bait hotspots', () => {
  it('reads @id x,y lines and keeps the rest as text', () => {
    const r = parseHotspots('Living room in oak\n@p6 40,62\n@p9 70% 30%\n@p3: 10 ، 90');
    expect(r.spots).toEqual([{ id: 'p6', x: 40, y: 62 }, { id: 'p9', x: 70, y: 30 }, { id: 'p3', x: 10, y: 90 }]);
    expect(r.text).toBe('Living room in oak');
  });
  it('accepts Arabic-Indic digits and clamps to the picture', () => {
    expect(parseHotspots('@p1 ٤٠,١٢٠').spots).toEqual([{ id: 'p1', x: 40, y: 97 }]);
    expect(parseHotspots('@p1 0,0').spots[0]).toMatchObject({ x: 3, y: 3 });
  });
  it('ignores duplicates, malformed lines and caps the count', () => {
    expect(parseHotspots('@p1 10,10\n@p1 50,50').spots).toHaveLength(1);
    expect(parseHotspots('@p1 10').spots).toEqual([]);
    expect(parseHotspots('@p1 10').text).toBe('@p1 10');
    const many = Array.from({ length: 20 }, (_, i) => `@p${i} 10,10`).join('\n');
    expect(parseHotspots(many).spots).toHaveLength(MAX_SPOTS);
    expect(parseHotspots(undefined)).toEqual({ spots: [], text: '' });
  });
});

describe('bait specs', () => {
  it('takes size and material from custom fields, skipping files', () => {
    const s = specsOf({ details: [], x: { attrs: [
      { label: T('Dimensions', 'الأبعاد'), value: T('120 × 60 × 75 cm'), kind: 'text' },
      { label: T('Material', 'الخامة'), value: T('Oak', 'بلوط'), kind: 'choice' },
      { label: T('Care guide'), value: T('care.pdf'), kind: 'file' },
      { label: T('Made in'), value: T('Riyadh'), kind: 'text' },
    ] } });
    expect(s.size.map((r) => r.value.en)).toEqual(['120 × 60 × 75 cm']);
    expect(s.make.map((r) => r.value.ar)).toEqual(['بلوط']);
  });
  it('reads labelled and plain detail lines, and the weight', () => {
    const s = specsOf({ weight: 1800, details: [T('Width: 90 cm', 'العرض: 90 سم'), T('Soft washed linen', 'كتان مغسول'), T('Ships in two boxes', 'يُشحن في صندوقين'), T('40 × 40 cm cushion')] });
    expect(s.size.map((r) => r.label.en)).toEqual(['Width', 'Size', 'Weight']);
    expect(s.size[2].value).toEqual({ ar: '1.8 كغ', en: '1.8 kg' });
    expect(s.make.map((r) => r.value.en)).toEqual(['Soft washed linen']);
  });
  it('gives the card a size line only from a real dimension', () => {
    expect(sizeLine({ weight: 900, details: [] })).toBeNull();
    expect(sizeLine({ details: [T('180 x 90 cm')] })?.en).toBe('180 x 90 cm');
    expect(weightText(650)).toEqual({ ar: '650 غ', en: '650 g' });
  });
});
