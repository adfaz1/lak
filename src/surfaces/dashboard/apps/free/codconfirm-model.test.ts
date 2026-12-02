import { describe, expect, it } from 'vitest';
import { COD_DEFAULTS, answer, codProblems, codStats, isDue, leftOf, needsConfirm, startCod } from './codconfirm-model';

const now = 1_800_000_000_000;
describe('COD confirmation', () => {
  it('validates hours and amount', () => {
    expect(codProblems(COD_DEFAULTS)).toEqual([]);
    expect(codProblems({ ...COD_DEFAULTS, hours: 0 })).toEqual(['hours']);
    expect(codProblems({ ...COD_DEFAULTS, above: Number.NaN })).toEqual(['above']);
  });
  it('asks only cash-on-delivery orders at or above the amount', () => {
    expect(needsConfirm(COD_DEFAULTS, 'cod', 100)).toBe(true);
    expect(needsConfirm(COD_DEFAULTS, 'card', 100)).toBe(false);
    expect(needsConfirm({ ...COD_DEFAULTS, above: 20000 }, 'cod', 19999)).toBe(false);
  });
  it('is due only when pending, past the deadline and auto-cancel was on', () => {
    const r = startCod(COD_DEFAULTS, now, 'tok');
    expect(r.deadline).toBe(now + 24 * 3_600_000);
    expect(isDue(r, now + 3_600_000)).toBe(false);
    expect(isDue(r, r.deadline)).toBe(true);
    expect(isDue({ ...r, autoCancel: false }, r.deadline + 1)).toBe(false);
    expect(isDue({ ...r, state: 'confirmed' }, r.deadline + 1)).toBe(false);
    expect(leftOf(r, now + 90 * 60_000)).toEqual({ h: 22, m: 30 });
  });
  it('accepts one answer with the right token', () => {
    const r = startCod(COD_DEFAULTS, now, 'tok');
    expect(answer(r, 'bad', true, now)).toBeNull();
    const a = answer(r, 'tok', true, now)!;
    expect(a.state).toBe('confirmed');
    expect(answer(a, 'tok', false, now)).toBeNull();
    expect(answer(r, 'tok', false, now)!.state).toBe('declined');
  });
  it('rates confirmations among decided orders', () => {
    const r = startCod(COD_DEFAULTS, now, 't');
    expect(codStats([r, { ...r, state: 'confirmed' }, { ...r, state: 'confirmed' }, { ...r, state: 'expired' }, { ...r, state: 'declined' }])).toEqual({ sent: 5, pending: 1, confirmed: 2, declined: 1, expired: 1, rate: 0.5 });
  });
});
