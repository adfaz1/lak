import { describe, expect, it } from 'vitest';
import { financeFixtures } from '../../merchant/finance';
import { moneyFlow, moneyStates } from './model';

describe('money flow bar', () => {
  const f = financeFixtures();
  it('the four stages add up to gross sales exactly', () => {
    const flow = moneyFlow(f);
    expect(flow.map((x) => x.stage)).toEqual(['settled', 'pending', 'held', 'transferred']);
    expect(flow.reduce((s, x) => s + x.amount, 0)).toBe(moneyStates(f).gross);
    expect(flow.every((x) => x.amount >= 0)).toBe(true);
  });
  it('held is shown apart from pending and pending + held = the pending card', () => {
    const flow = moneyFlow(f);
    const by = Object.fromEntries(flow.map((x) => [x.stage, x.amount]));
    const st = moneyStates(f);
    expect(by.pending + by.held).toBe(st.pending);
    expect(by.held).toBe(Math.min(st.pending, st.held));
    const tx = f.txs.find((t) => t.type === 'sale' && t.status === 'pending')!;
    const withHold = moneyFlow({ ...f, holds: [{ id: 'H1', txId: tx.id, orderRef: 'x', amount: tx.amount, reason: { ar: '', en: '' }, since: '2026-11-20', releaseBy: '2026-12-20', state: 'held' }] });
    expect(withHold.find((x) => x.stage === 'held')!.amount).toBeGreaterThanOrEqual(tx.amount);
    expect(withHold.reduce((s, x) => s + x.amount, 0)).toBe(st.gross);
  });
  it('an empty ledger gives zero shares, not NaN', () => {
    expect(moneyFlow({ txs: [], payouts: [] }).every((x) => x.amount === 0 && x.share === 0)).toBe(true);
  });
});
