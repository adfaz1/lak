import { describe, expect, it } from 'vitest';
import { CUSTOM_DEFAULTS, customOption, emptyRequest, makeQuote, moneyOf, nextRequestId, quoteProblems, requestProblems, requestStats, toManualDraft, viewState, type CustomRequest } from './customorder-model';
import { manualQuote } from '../../orders/model';

const today = '2026-11-26';
const good = { ...emptyRequest(), name: 'سارة', phone: '0501234567', city: 'Riyadh', text: 'عباءة مطرزة بمقاس خاص', qty: '٢' };
const req = (p: Partial<CustomRequest> = {}): CustomRequest => ({ id: 'RQ-1001', at: 0, name: 'سارة', phone: '0501234567', city: { ar: 'الرياض', en: 'Riyadh' }, text: 'عباءة', qty: 2, caseId: 'CS-1', customerId: 'C-1005', status: 'quoted', log: [], ...p });

describe('custom requests', () => {
  it('validates the request form (Arabic digits accepted)', () => {
    expect(requestProblems(good, CUSTOM_DEFAULTS, today)).toEqual([]);
    expect(requestProblems(emptyRequest(), CUSTOM_DEFAULTS, today)).toEqual(expect.arrayContaining(['name', 'phone', 'city', 'text']));
    expect(requestProblems({ ...good, budget: 'abc', needBy: '2026-11-01' }, CUSTOM_DEFAULTS, today)).toEqual(['budget', 'date']);
    expect(requestProblems({ ...good, budget: 'abc' }, { ...CUSTOM_DEFAULTS, askBudget: false }, today)).toEqual([]);
    expect(moneyOf('٢٥٠٫٥')).toBe(25050);
  });
  it('validates and builds a quote with its validity', () => {
    const f = { unit: '350', qty: '2', details: 'تطريز يدوي', days: '7', pay: 'cod' as const, freeShipping: true };
    expect(quoteProblems(f)).toEqual([]);
    expect(quoteProblems({ ...f, unit: '0', details: ' ', days: '90' })).toEqual(['unit', 'details', 'days']);
    const q = makeQuote(f, today, 'me', 1);
    expect(q).toMatchObject({ unit: 35000, qty: 2, validUntil: '2026-12-03' });
    expect(viewState(req({ quote: q }), '2026-12-03')).toBe('quoted');
    expect(viewState(req({ quote: q }), '2026-12-04')).toBe('expired');
    expect(nextRequestId([{ id: 'RQ-1004' }])).toBe('RQ-1005');
  });
  it('an accepted quote becomes a valid manual-order draft', () => {
    const r = req({ quote: makeQuote({ unit: '350', qty: '2', details: 'تطريز', days: '7', pay: 'cod', freeShipping: true }, today, 'me', 1), address: 'حي الملقا، شارع أنس' });
    const d = toManualDraft(r);
    expect(d).toMatchObject({ customerId: 'C-1005', city: 'Riyadh', pay: 'cod', freeShipping: true, lines: [{ sku: 'CUSTOM-RQ-1001', qty: '2' }] });
    const q = manualQuote(d, [customOption(r)], [], [{ id: 'C-1005' } as never]);
    expect(q.errors).toEqual([]);
    expect(q.total).toBe(70000);
  });
  it('summarises requests', () => {
    expect(requestStats([req({ status: 'new', quote: undefined }), req({ quote: makeQuote({ unit: '1', qty: '1', details: 'x', days: '1', pay: 'link', freeShipping: false }, today, 'm', 1), orderRef: '9' })], () => 5000)).toMatchObject({ requests: 2, open: 1, quoted: 1, ordered: 1, value: 5000, rate: 1 });
  });
});
