import { describe, expect, it } from 'vitest';
import { excerpt, stockNote, stockText } from './logic';

const P = (...s: number[]) => ({ variants: s.map((stock) => ({ stock })) });

describe('khazaf stock note', () => {
  it('is honest about what is left', () => {
    expect(stockNote(P(0, 0))).toEqual({ kind: 'out' });
    expect(stockNote(P(1))).toEqual({ kind: 'one' });
    expect(stockNote(P(1, 0, 2))).toEqual({ kind: 'few', n: 3 });
    expect(stockNote(P(4, 0))).toEqual({ kind: 'some-options' });
    expect(stockNote(P(12))).toBeNull();
    expect(stockNote(P(5, 5))).toBeNull();
    expect(stockNote(P())).toBeNull();
  });
  it('never counts negative stock', () => expect(stockNote(P(-4, 2))).toEqual({ kind: 'few', n: 2 }));
  it('words the note in both languages', () => {
    expect(stockText({ kind: 'few', n: 2 })).toEqual({ ar: 'بقيت 2 قطع', en: '2 pieces left' });
    expect(stockText(null)).toBeNull();
  });
});

describe('khazaf excerpt', () => {
  it('cuts on a word with an ellipsis', () => {
    expect(excerpt('short')).toBe('short');
    expect(excerpt('one two three four five six', 14)).toBe('one two three…');
    expect(excerpt(undefined)).toBe('');
  });
});
