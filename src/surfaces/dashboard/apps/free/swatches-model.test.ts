import { describe, expect, it } from 'vitest';
import { SWATCHES_DEFAULTS, coverage, groupOf, guessColour, moveMember, parseHex, staleMembers, swatchProblems, swatchesFor, type SwatchGroup, type SwatchMember } from './swatches-model';

const m = (pid: string, hex = '#111111', ar = 'أسود'): SwatchMember => ({ pid, kind: 'color', hex, name: { ar, en: '' } });
const g = (id: string, members: SwatchMember[], name = 'عباية'): SwatchGroup => ({ id, name, members });
const s = (groups: SwatchGroup[]) => ({ ...SWATCHES_DEFAULTS, groups });
const live = new Map([['a', { inStock: true }], ['b', { inStock: false }], ['c', { inStock: true }]]);

describe('parseHex', () => {
  it('accepts 3 and 6 digits with or without #, Arabic digits', () => {
    expect(parseHex('#ABC')).toBe('#aabbcc');
    expect(parseHex('1f2a44')).toBe('#1f2a44');
    expect(parseHex('#١٢٣٤٥٦')).toBe('#123456');
    expect(parseHex('red')).toBe(undefined);
    expect(parseHex('#12345')).toBe(undefined);
  });
});

describe('guessColour', () => {
  it('reads Arabic masculine/feminine and English colour words', () => {
    expect(guessColour(['عباية سوداء مطرّزة'])?.name.ar).toBe('أسود');
    expect(guessColour(['حقيبة جلد بنية'])?.name.ar).toBe('بني');
    expect(guessColour(['شال', 'Navy shawl'])?.name.en).toBe('Navy');
    expect(guessColour(['دلة قهوة'])).toBe(undefined);
  });
});

describe('swatchProblems', () => {
  it('needs a name and two products per group', () => {
    expect(swatchProblems(s([g('1', [m('a')], ' ')])).map((e) => e.code)).toEqual(['name', 'few']);
    expect(swatchProblems(s([g('1', [m('a'), m('a')])])).map((e) => e.code)).toEqual(['few', 'twice']);
    expect(swatchProblems(s([g('1', [m('a'), m('b')])]))).toEqual([]);
  });
  it('allows a product in one group only', () => {
    const e = swatchProblems(s([g('1', [m('a'), m('b')]), g('2', [m('a'), m('c')])]));
    expect(e).toEqual([{ gid: '2', pid: 'a', code: 'twice' }]);
    expect(groupOf(s([g('1', [m('a'), m('b')])]), 'a')?.id).toBe('1');
    expect(groupOf(s([g('1', [m('a'), m('b')])]), 'a', '1')).toBe(undefined);
  });
  it('checks colour value and name, not for image swatches', () => {
    expect(swatchProblems(s([g('1', [m('a', 'zz'), m('b', '#fff', ' ')])])).map((e) => e.code)).toEqual(['hex', 'cname']);
    expect(swatchProblems(s([g('1', [{ ...m('a', ''), kind: 'image', name: { ar: '', en: '' } }, m('b')])]))).toEqual([]);
  });
});

describe('swatchesFor', () => {
  const groups = [g('1', [m('a'), m('b', '#fff', 'أبيض'), m('gone')])];
  it('shows the live members with the current one marked and sold-out flagged', () => {
    const r = swatchesFor(s(groups), 'a', live)!;
    expect(r.items.map((x) => [x.pid, x.current, x.soldOut])).toEqual([['a', true, false], ['b', false, true]]);
  });
  it('shows nothing for a product in no group, an offline product, or when fewer than two remain', () => {
    expect(swatchesFor(s(groups), 'c', live)).toBe(undefined);
    expect(swatchesFor(s(groups), 'gone', live)).toBe(undefined);
    expect(swatchesFor(s([g('1', [m('a'), m('gone')])]), 'a', live)).toBe(undefined);
  });
  it('lists stale members as deleted or offline', () => {
    expect(staleMembers(groups[0], new Set(['a', 'b']), new Set(['a', 'b']))).toEqual([{ pid: 'gone', why: 'deleted' }]);
    expect(staleMembers(groups[0], new Set(['a']), new Set(['a', 'b', 'gone']))).toEqual([{ pid: 'b', why: 'offline' }, { pid: 'gone', why: 'offline' }]);
  });
  it('counts coverage from live products', () => {
    expect(coverage(s([...groups, g('2', [m('c'), m('x')])]), live)).toEqual({ groups: 2, showing: 1, linked: 2, soldOut: 1 });
  });
  it('reorders members', () => {
    expect(moveMember(groups[0], 'b', -1).members.map((x) => x.pid)).toEqual(['b', 'a', 'gone']);
    expect(moveMember(groups[0], 'a', -1)).toBe(groups[0]);
  });
});
