import { describe, expect, it } from 'vitest';
import { brewSteps, cardOptions, isWeightName, labelOf, roastLevel, roastOf } from './coffee';
import type { ProductCardProps } from '../contract';

type P = ProductCardProps['product'];
const L = (ar: string, en = ar) => ({ ar, en });
const base = (x: Partial<P>): P => ({ id: 'c1', cat: 'coffee', catName: L('قهوة', 'Coffee'), kind: 'coffee', name: L('إثيوبيا', 'Ethiopia'), blurb: L(''), details: [], rank: 1, added: 0, colors: [], sizes: [], variants: [], ...x }) as P;
const coffee = base({
  options: [
    { id: 'g', name: L('الطحنة', 'Grind'), display: 'text', values: [{ v: 'beans', label: L('حبوب', 'Beans') }, { v: 'fine', label: L('ناعم', 'Fine') }] },
    { id: 'w', name: L('الوزن', 'Weight'), display: 'text', values: [{ v: '250', label: L('250غ', '250 g') }, { v: '1000', label: L('1كغ', '1 kg') }] },
  ],
  variants: [
    { id: 'c1~a', price: 100, stock: 3, opts: ['beans', '250'] }, { id: 'c1~b', price: 300, stock: 0, opts: ['beans', '1000'] },
    { id: 'c1~c', price: 100, stock: 2, opts: ['fine', '250'] }, { id: 'c1~d', price: 300, stock: 0, opts: ['fine', '1000'] },
  ],
});

describe('mihmasa card options', () => {
  it('shows the weight option as chips (whatever its position) and the rest as words', () => {
    const o = cardOptions(coffee);
    expect(o.chips?.key).toBe('o1');
    expect(o.chips?.values.map((v) => [v.v, v.out])).toEqual([['250', false], ['1000', true]]);
    expect(o.rest.map((r) => r.name.en)).toEqual(['Grind']);
  });
  it('falls back to the first option, to sizes, then to nothing', () => {
    const noWeight = base({ options: [{ id: 'g', name: L('الطحنة', 'Grind'), display: 'text', values: [{ v: 'a', label: L('أ') }, { v: 'b', label: L('ب') }] }], variants: [{ id: 'x', price: 1, stock: 1, opts: ['a'] }] });
    expect(cardOptions(noWeight).chips?.key).toBe('o0');
    expect(cardOptions(noWeight).chips?.values[1].out).toBe(true);
    const sized = base({ sizes: ['S', 'M'], variants: [{ id: 'x', size: 'S', price: 1, stock: 0 }, { id: 'y', size: 'M', price: 1, stock: 2 }] });
    expect(cardOptions(sized).chips?.values.map((v) => v.out)).toEqual([true, false]);
    expect(cardOptions(base({ variants: [{ id: 'x', price: 1, stock: 1 }] }))).toEqual({ chips: null, rest: [] });
  });
  it('recognises weight names in both languages', () => {
    expect(isWeightName(L('الوزن', 'Weight'))).toBe(true);
    expect(isWeightName(L('الطحن', 'Grind'))).toBe(false);
  });
});

describe('mihmasa brew guide and origin label', () => {
  it('turns lines into steps, strips list markers and splits titles', () => {
    expect(brewSteps('1. الطحن: ناعم\n\n- اسكب ببطء\n٣) الماء: ساخن')).toEqual([{ title: 'الطحن', text: 'ناعم' }, { text: 'اسكب ببطء' }, { title: 'الماء', text: 'ساخن' }]);
    expect(brewSteps(undefined)).toEqual([]);
    expect(brewSteps('a\nb\nc\nd\ne\nf\ng\nh\ni')).toHaveLength(8);
  });
  it('splits facts from prose and reads the roast level', () => {
    const l = labelOf('المنشأ: إثيوبيا\nقصة طويلة عن المزرعة والناس الذين يزرعونها: وهي جميلة جدًا\nالتحميص: متوسط داكن');
    expect(l.facts).toEqual([{ k: 'المنشأ', v: 'إثيوبيا' }, { k: 'التحميص', v: 'متوسط داكن' }]);
    expect(l.prose).toHaveLength(1);
    expect(roastOf(l)?.level).toBe(4);
    expect(roastOf(labelOf('Origin: Kenya'))).toBeNull();
  });
  it('maps roast words to a 1–5 scale', () => {
    expect([roastLevel('فاتح'), roastLevel('Medium-light'), roastLevel('medium'), roastLevel('داكن'), roastLevel('خاص')]).toEqual([1, 2, 3, 5, null]);
  });
});
