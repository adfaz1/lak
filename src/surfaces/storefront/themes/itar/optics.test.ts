import { describe, expect, it } from 'vitest';
import {
  applyFinder, colorFamily, eyeTypeOf, faceIn, factLine, familiesOf, finderFacets, frameFacts, guideField, nextIn, parseGuide, pickedVariant,
  rxNote, shapeIn, swatchesOf, toggleIn, usefulFacets, westDigits, widthBand, type FinderItem,
} from './optics';
import meta from './meta';

const L = (ar: string, en = ar) => ({ ar, en });
const attr = (label: [string, string], value: string, kind = 'text') => ({ id: label[1], label: L(...label), value: L(value, value), kind }) as never;
type Shade = [v: string, en: string, hex: string, stock?: number];
const prod = (id: string, name: [string, string], blurb: [string, string], shades: Shade[] = [], extra: Record<string, unknown> = {}) => ({
  id, name: L(...name), catName: L('نظارات وعدسات', 'Eyewear & lenses'), blurb: L(...blurb),
  options: shades.length ? [{ id: 'shade', name: L('لون الإطار', 'Frame colour'), display: 'swatch' as const, values: shades.map(([v, en, hex]) => ({ v, label: L(v, en), hex })) }] : undefined,
  variants: shades.map(([v, , , stock = 5], i) => ({ id: `${id}~${i}`, price: 100, stock, size: v, opts: [v] })),
  x: undefined as never,
  ...extra,
}) as never;

// Same words and numbers as the demo store's try-on products (merchant/catalog.ts, p28–p32).
const rect = prod('p29', ['نظارة طبية بإطار مستطيل', 'Rectangle optical frame'], ['إطار أسيتات مستطيل بعرض 138 مم، يُركّب عليه عدسات طبية حسب وصفتك.', 'Rectangle acetate frame, 138 mm wide, ready for prescription lenses.'],
  [['أسود', 'Black', '#1c1a19'], ['صدفي بني', 'Brown tortoise', '#5b3a23'], ['كحلي', 'Navy', '#24304a']]);
const round = prod('p30', ['نظارة طبية بإطار دائري', 'Round optical frame'], ['إطار دائري خفيف بعرض 132 مم، يُركّب عليه عدسات طبية حسب وصفتك.', 'Light round frame, 132 mm wide, ready for prescription lenses.'],
  [['ذهبي', 'Gold', '#b8975b'], ['فضي', 'Silver', '#a7abaf'], ['أسود', 'Black', '#1f1d1c']]);
const cat = prod('p31', ['نظارة طبية عين القطة', 'Cat-eye optical frame'], ['إطار أسيتات بزوايا مرفوعة بعرض 136 مم', 'Acetate frame with lifted corners, 136 mm wide'],
  [['أسود', 'Black', '#1b1919'], ['عنابي', 'Burgundy', '#6a1f2e', 0]]);
const avi = prod('p32', ['نظارة شمسية طيار', 'Aviator sunglasses'], ['نظارة شمسية بإطار معدني بعرض 140 مم وعدسات داكنة.', 'Sunglasses with a metal frame, 140 mm wide, and dark lenses.'],
  [['ذهبي بعدسة خضراء', 'Gold, green lens', '#b9975a'], ['فضي بعدسة رمادية', 'Silver, grey lens', '#a9adb1']]);
const lens = prod('p28', ['عدسات ملونة شهرية (بدون درجة)', 'Monthly colour lenses (no prescription)'],
  ['زوج عدسات تجميلية بدون درجة تُستخدم لمدة شهر. استشر مختص العيون قبل الاستخدام واتّبع تعليمات العناية في العلبة.', 'One pair of cosmetic lenses with no prescription, for one month of wear. Ask an eye-care professional before use and follow the care steps in the box.'],
  [['عسلي', 'Hazel', '#a57a42'], ['رمادي', 'Grey', '#8b959b'], ['أزرق', 'Blue', '#4d7fae'], ['أخضر', 'Green', '#5c8a5b']]);
const abaya = prod('p1', ['عباية كريب', 'Crepe abaya'], ['عباية بعرض 140 سم', 'An abaya'], [], { catName: L('عبايات', 'Abayas') });

describe('frame facts', () => {
  it('takes the type from the try-on kind first, else the name, then the category', () => {
    expect(eyeTypeOf(rect, 'glasses')).toBe('optical');
    expect(eyeTypeOf(rect, 'sunglasses')).toBe('sun');
    expect(eyeTypeOf(rect, null)).toBe('optical');
    expect(eyeTypeOf(avi, null)).toBe('sun');
    expect(eyeTypeOf(lens, null)).toBe('lenses');
    expect(eyeTypeOf(abaya, null)).toBeNull();
    // A make-up try-on product is never eyewear, whatever its category says.
    expect(eyeTypeOf(rect, 'lips')).toBeNull();
  });
  it('reads the shape from the name and the width from the description of the demo frames', () => {
    expect(frameFacts(rect, 'glasses')).toMatchObject({ type: 'optical', shape: 'rectangle', widthMm: 138, lensMm: null, bridgeMm: null, templeMm: null });
    expect(frameFacts(round, 'glasses')).toMatchObject({ shape: 'round', widthMm: 132 });
    expect(frameFacts(cat, 'glasses')).toMatchObject({ shape: 'cat-eye', widthMm: 136 });
    expect(frameFacts(avi, 'sunglasses')).toMatchObject({ type: 'sun', shape: 'aviator', widthMm: 140 });
  });
  it('never gives lenses or non-eyewear frame measurements', () => {
    expect(frameFacts(lens, 'lenses')).toEqual({ type: 'lenses', shape: null, widthMm: null, lensMm: null, bridgeMm: null, templeMm: null });
    expect(frameFacts(abaya, null).widthMm).toBeNull();
  });
  it('prefers the merchant’s fields, including the «52-18-140» size printed on frames, in Arabic digits too', () => {
    const p = { ...(rect as object), x: { attrs: [attr(['المقاس', 'Size'], '٥٢-١٨-١٤٥'), attr(['عرض الإطار', 'Frame width'], '141 mm'), attr(['شكل الإطار', 'Frame shape'], 'Square')] } } as never;
    expect(frameFacts(p, 'glasses')).toEqual({ type: 'optical', shape: 'square', widthMm: 141, lensMm: 52, bridgeMm: 18, templeMm: 145 });
    const q = { ...(rect as object), x: { attrs: [attr(['الجسر', 'Bridge'], '19'), attr(['طول الذراع', 'Temple length'], '140'), attr(['عرض العدسة', 'Lens width'], '50')] } } as never;
    expect(frameFacts(q, 'glasses')).toMatchObject({ widthMm: 138, lensMm: 50, bridgeMm: 19, templeMm: 140 });
  });
  it('ignores widths outside a frame’s range and file fields', () => {
    const p = prod('z', ['نظارة', 'Glasses'], ['علبة 250 مم', 'Case 250 mm']);
    expect(frameFacts(p, 'glasses').widthMm).toBeNull();
    const q = { ...(rect as object), x: { attrs: [attr(['عرض الإطار', 'Frame width'], 'size.pdf', 'file')] } } as never;
    expect(frameFacts(q, 'glasses').widthMm).toBe(138);
  });
  it('names shapes in both languages, cat-eye before the rest', () => {
    expect(shapeIn('Cat-eye optical frame')).toBe('cat-eye');
    expect(shapeIn('نظارة عين القطة')).toBe('cat-eye');
    expect(shapeIn('براولاين كلاسيك')).toBe('browline');
    expect(shapeIn('Oval')).toBe('oval');
    expect(shapeIn('Wayfarer')).toBeNull();
    expect(westDigits('١٣٨٫٥')).toBe('138.5');
  });
  it('bands the width with visible bounds', () => {
    expect([widthBand(130), widthBand(132), widthBand(133), widthBand(139), widthBand(140), widthBand(null), widthBand(40)]).toEqual(['narrow', 'narrow', 'medium', 'medium', 'wide', null, null]);
  });
  it('writes a short fact line only from what is known', () => {
    expect(factLine(frameFacts(rect, 'glasses'), 'ar')).toEqual(['مستطيل', '138 مم']);
    expect(factLine(frameFacts(lens, 'lenses'), 'en')).toEqual([]);
  });
});

describe('colours', () => {
  it('puts the demo frame and lens colours in sensible families', () => {
    const fam = (h: string) => colorFamily(h);
    expect(['#1c1a19', '#1f1d1c', '#1b1919'].map(fam)).toEqual(['black', 'black', 'black']);
    expect(['#5b3a23', '#61401f', '#a57a42'].map(fam)).toEqual(['brown', 'brown', 'brown']);
    expect(['#b8975b', '#b9975a'].map(fam)).toEqual(['gold', 'gold']);
    expect(['#a7abaf', '#8b959b'].map(fam)).toEqual(['silver', 'silver']);
    expect(['#24304a', '#4d7fae'].map(fam)).toEqual(['blue', 'blue']);
    expect([fam('#6a1f2e'), fam('#5c8a5b'), fam('#f4f6f8'), fam('nope')]).toEqual(['red', 'green', 'clear', null]);
  });
  it('lists swatches with their in-stock variant and sold-out shades', () => {
    const sw = swatchesOf(cat, 'en');
    expect(sw.map((s) => [s.name, s.variantId, s.soldOut])).toEqual([['Black', 'p31~0', false], ['Burgundy', 'p31~1', true]]);
    expect(familiesOf(sw)).toEqual(['black', 'red']);
    const plain = { options: undefined, variants: [{ id: 'a~1', color: 'navy', stock: 0, price: 1 }] } as never;
    expect(swatchesOf(plain, 'en', [{ id: 'navy', name: 'Navy', hex: '#24304a' }])).toEqual([{ key: 'navy', name: 'Navy', hex: '#24304a', variantId: 'a~1', soldOut: true }]);
  });
});

describe('frame finder', () => {
  const kinds: Record<string, 'glasses' | 'sunglasses' | 'lenses'> = { p29: 'glasses', p30: 'glasses', p31: 'glasses', p32: 'sunglasses', p28: 'lenses' };
  const items: FinderItem<{ id: string }>[] = [rect, round, cat, avi, lens].map((p: { id: string }) => ({ p, facts: frameFacts(p as never, kinds[p.id]), families: familiesOf(swatchesOf(p as never, 'en')) }));
  const ids = (sel: object) => applyFinder(items, sel).map((x) => x.p.id);
  it('filters by type, shape, width band and colour together', () => {
    expect(ids({})).toHaveLength(5);
    expect(ids({ type: 'optical' })).toEqual(['p29', 'p30', 'p31']);
    expect(ids({ type: 'optical', band: 'medium' })).toEqual(['p29', 'p31']);
    expect(ids({ band: 'narrow' })).toEqual(['p30']);
    expect(ids({ band: 'wide' })).toEqual(['p32']);
    expect(ids({ color: 'gold' })).toEqual(['p30', 'p32']);
    expect(ids({ color: 'blue' })).toEqual(['p29', 'p28']);
    expect(ids({ shape: 'aviator', color: 'black' })).toEqual([]);
  });
  it('offers only choices present in the data, counted against the other filters', () => {
    const f = finderFacets(items, { type: 'optical' });
    const by = (k: string) => f.find((x) => x.key === k)!.options;
    expect(by('type')).toEqual([{ value: 'optical', count: 3 }, { value: 'sun', count: 1 }, { value: 'lenses', count: 1 }]);
    expect(by('shape').map((o) => [o.value, o.count])).toEqual([['round', 1], ['rectangle', 1], ['cat-eye', 1], ['aviator', 0]]);
    expect(by('band').map((o) => [o.value, o.count])).toEqual([['narrow', 1], ['medium', 2], ['wide', 0]]);
    expect(usefulFacets(finderFacets(items.slice(0, 1), {}))).toEqual([]);
  });
});

describe('guide, notes and the compare list', () => {
  it('parses the theme’s default guide into faces and frame shapes, keeping the closing note', () => {
    const g = parseGuide(meta.sections!.faces.defaults.body!.ar);
    expect(g.rows).toHaveLength(5);
    expect(g.rows[0]).toEqual({ face: 'وجه دائري', frames: [{ text: 'مستطيل', shape: 'rectangle' }, { text: 'مربع', shape: 'square' }] });
    expect(g.notes).toHaveLength(1);
    const en = parseGuide(meta.sections!.faces.defaults.body!.en);
    expect(en.rows.map((r) => faceIn(r.face))).toEqual(['round', 'square', 'oval', 'heart', 'long']);
    expect(en.rows.flatMap((r) => r.frames).every((f) => f.shape)).toBe(true);
    expect(parseGuide('Long face - square, aviator').rows[0].frames.map((f) => f.shape)).toEqual(['square', 'aviator']);
    expect(parseGuide('  \n')).toEqual({ rows: [], notes: [] });
  });
  it('quotes the merchant’s own prescription words, never its own', () => {
    expect(rxNote(lens, 'ar')).toBe('زوج عدسات تجميلية بدون درجة تُستخدم لمدة شهر. استشر مختص العيون قبل الاستخدام واتّبع تعليمات العناية في العلبة.');
    expect(rxNote(lens, 'en')).toMatch(/^One pair of cosmetic lenses with no prescription.*eye-care professional/);
    expect(rxNote(rect, 'en')).toMatch(/prescription lenses/);
    expect(rxNote(rect, 'en', false)).toBeNull();
    expect(rxNote(avi, 'ar')).toBeNull();
    const withField = { ...(avi as object), x: { attrs: [attr(['الوصفة', 'Prescription'], 'نركّب عدسات بدرجتك')] } } as never;
    expect(rxNote(withField, 'ar')).toBe('نركّب عدسات بدرجتك');
    const guide = { ...(rect as object), x: { attrs: [attr(['دليل شكل الوجه', 'Face shape guide'], 'Round face: rectangle')] } } as never;
    expect(guideField(guide, 'en')).toBe('Round face: rectangle');
    expect(guideField(rect, 'en')).toBeNull();
  });
  it('reads the picked colour from the product page query', () => {
    expect(pickedVariant(cat, new URLSearchParams('o0=عنابي'))).toBe('p31~1');
    expect(pickedVariant(cat, new URLSearchParams(''))).toBeUndefined();
    const plain = { options: undefined, variants: [{ id: 'a~1', color: 'navy', stock: 0 }, { id: 'a~2', color: 'navy', stock: 3 }] } as never;
    expect(pickedVariant(plain, new URLSearchParams('color=navy'))).toBe('a~2');
  });
  it('keeps at most four frames in pick order and steps through them round', () => {
    let l: string[] = [];
    for (const id of ['a', 'b', 'c', 'd', 'e']) l = toggleIn(l, id);
    expect(l).toEqual(['b', 'c', 'd', 'e']);
    expect(toggleIn(l, 'c')).toEqual(['b', 'd', 'e']);
    expect([nextIn(l, 'b'), nextIn(l, 'e'), nextIn(l, null), nextIn([], 'x')]).toEqual(['c', 'b', 'b', null]);
  });
});
