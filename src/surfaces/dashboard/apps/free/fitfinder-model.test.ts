import { describe, expect, it } from 'vitest';
import { FIT_DEFAULTS, askedRows, chartRowKeys, fitRow, measure, rangeOf, suggest } from './fitfinder-model';

const chart = { sizes: ['S', 'M', 'L', 'XL'], rows: [
  { label: { ar: 'الصدر', en: 'Chest' }, values: ['88-92', '96-100', '104-108', '112-116'] },
  { label: { ar: 'الطول', en: 'Length' }, values: ['138', '142', '146', '150'] },
] };
describe('size advisor', () => {
  it('reads ranges and Arabic digits', () => {
    expect(rangeOf('88-92')).toEqual([88, 92]);
    expect(rangeOf('138')).toEqual([138, 138]);
    expect(rangeOf('')).toBeNull();
    expect(measure('٩٧')).toBe(97);
    expect(measure('abc')).toBeNaN();
  });
  it('fits one row, including between sizes', () => {
    expect(fitRow(chart.rows[0].values, 97, 'larger')).toEqual({ size: 1 });
    expect(fitRow(chart.rows[0].values, 94, 'larger')).toEqual({ size: 1, between: [0, 1] });
    expect(fitRow(chart.rows[0].values, 94, 'smaller')).toEqual({ size: 0, between: [0, 1] });
    expect(fitRow(chart.rows[0].values, 80, 'larger')).toBe('below');
    expect(fitRow(chart.rows[0].values, 130, 'larger')).toBe('above');
  });
  it('asks the chosen rows (default the first) and takes the largest size needed', () => {
    expect(askedRows(chart, FIT_DEFAULTS)).toEqual([0]);
    const both = { ...FIT_DEFAULTS, rows: ['chest', 'length'] };
    expect(askedRows(chart, both)).toEqual([0, 1]);
    expect(suggest(chart, { 0: 97 }, FIT_DEFAULTS)).toEqual({ kind: 'size', size: 'M', between: false });
    expect(suggest(chart, { 0: 97, 1: 146 }, both)).toEqual({ kind: 'size', size: 'L', between: false });
    expect(suggest(chart, { 0: 97 }, both)).toEqual({ kind: 'incomplete' });
    expect(suggest(chart, { 0: 140 }, FIT_DEFAULTS)).toEqual({ kind: 'outside', side: 'above' });
  });
  it('lists row labels from active charts', () => {
    expect(chartRowKeys([{ ...chart, active: true }, { rows: [{ label: { ar: 'x', en: 'Waist' }, values: [] }], active: false }]).map((r) => r.key)).toEqual(['chest', 'length']);
  });
});
