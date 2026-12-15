import { describe, expect, it } from 'vitest';
import { fieldValue, hasSkin, howToUse, ingredients, labelledLines, matchStep, routineSteps, shades, skinChips, skinTypes, splitList } from './beauty';

const L = (ar: string, en = ar) => ({ ar, en });
const prod = (name: string, blurb: string, attrs: [string, string][] = [], cat = 'Skincare') => ({
  name: L(name), catName: L(cat), blurb: L(blurb), x: { attrs: attrs.map(([label, value]) => ({ label: L(label), value: L(value) })) },
});

describe('nadara: reading the merchant’s text', () => {
  it('splits lists without duplicates', () => {
    expect(splitList('Aqua, Glycerin, aqua / Niacinamide.')).toEqual(['Aqua', 'Glycerin', 'Niacinamide']);
    expect(splitList('ماء، جلسرين، نياسيناميد')).toEqual(['ماء', 'جلسرين', 'نياسيناميد']);
  });
  it('reads labelled lines by new line, or by sentence when there is none', () => {
    expect(labelledLines('Gentle gel.\nIngredients: aqua, glycerin')).toEqual([{ label: 'Ingredients', value: 'aqua, glycerin' }]);
    expect(labelledLines('Gentle gel. Skin type: oily; How to use: massage')).toEqual([{ label: 'Skin type', value: 'oily' }, { label: 'How to use', value: 'massage' }]);
  });
  it('prefers a custom field over the description', () => {
    const p = prod('Gel', 'Ingredients: from text', [['المكونات', 'from field']]);
    expect(fieldValue(p, 'ar', /مكونات/)).toBe('from field');
    expect(ingredients(prod('Gel', 'Ingredients: aqua, glycerin'), 'en')).toEqual(['aqua', 'glycerin']);
  });
  it('splits how-to-use into steps', () => {
    expect(howToUse(prod('Gel', '', [['How to use', '1. Wet the face 2. Massage gently 3. Rinse']]), 'en')).toEqual(['Wet the face', 'Massage gently', 'Rinse']);
    expect(howToUse(prod('جل', '', [['طريقة الاستخدام', 'بلّلي الوجه ثم دلّكي بلطف ثم اشطفي']]), 'ar')).toEqual(['بلّلي الوجه', 'دلّكي بلطف', 'اشطفي']);
  });
  it('never invents anything', () => {
    const p = prod('Royal oud', 'Perfume built on oud oil; long-lasting.');
    expect(ingredients(p, 'en')).toEqual([]);
    expect(howToUse(p, 'en')).toEqual([]);
    expect(skinTypes(p, 'en')).toEqual([]);
  });
});

describe('nadara: skin-type chips', () => {
  const ps = [prod('A', '', [['نوع البشرة', 'دهنية، مختلطة']]), prod('B', 'Skin type: دهنية'), prod('C', '', [['نوع البشرة', 'جافة']]), prod('D', 'plain')];
  it('counts and orders chips', () => {
    expect(skinChips(ps, 'ar')).toEqual([{ label: 'دهنية', count: 2 }, { label: 'مختلطة', count: 1 }, { label: 'جافة', count: 1 }]);
    expect(skinChips([prod('D', 'plain')], 'ar')).toEqual([]);
  });
  it('filters by chip', () => {
    expect(ps.filter((p) => hasSkin(p, 'ar', 'دهنية')).map((p) => p.name.en)).toEqual(['A', 'B']);
  });
});

describe('nadara: shades and routine', () => {
  it('uses a swatch option when it has colours, else the product colours', () => {
    const opt = { options: [{ display: 'swatch', values: [{ v: 'r1', label: L('وردي', 'Rose'), hex: '#d88' }, { v: 'x', label: L('بلا', 'None') }] }] };
    expect(shades(opt, 'en', [])).toEqual([{ key: 'r1', name: 'Rose', hex: '#d88' }]);
    expect(shades({}, 'en', [{ id: 'Black', name: 'Black', hex: '#111' }])).toEqual([{ key: 'Black', name: 'Black', hex: '#111' }]);
    expect(shades({ options: [{ display: 'text', values: [] }] }, 'en', [])).toEqual([]);
  });
  it('reads steps from lines and strips list markers', () => {
    expect(routineSteps('1. تنظيف\n- ترطيب\n\n• حماية من الشمس')).toEqual(['تنظيف', 'ترطيب', 'حماية من الشمس']);
    expect(routineSteps(undefined)).toEqual([]);
  });
  it('matches a step to a product that names it, in-stock first, or nothing', () => {
    const ps = [prod('غسول منظف', ''), prod('كريم ترطيب', ''), prod('كريم ترطيب نفد', ''), prod('واقي', 'حماية من الشمس SPF 50')];
    const out = (p: (typeof ps)[number]) => p.name.ar.endsWith('نفد');
    expect(matchStep('الترطيب', [ps[2], ps[1]], out)?.name.ar).toBe('كريم ترطيب');
    expect(matchStep('حماية من الشمس', ps)?.name.ar).toBe('واقي');
    expect(matchStep('تقشير', ps)).toBeUndefined();
    expect(matchStep('', ps)).toBeUndefined();
  });
});
