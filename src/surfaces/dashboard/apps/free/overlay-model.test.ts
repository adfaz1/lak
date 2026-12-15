import { describe, expect, it } from 'vitest';
import { COOL_OFF_MS, RULES_DEFAULTS, byPriority, canOpen, claim, effectiveTrigger, eligible, inSchedule, pageKind, release, rulesProblems, triggerFires, type VisitorCtx } from './overlay-model';

const D = 86_400_000;
const v = (p: Partial<VisitorCtx> = {}): VisitorCtx => ({ page: 'home', desktop: true, returning: false, pagesThisVisit: 1, cartValue: 0, now: 10 * D, ...p });

describe('display rules', () => {
  it('validates', () => {
    expect(rulesProblems(RULES_DEFAULTS)).toEqual([]);
    expect(rulesProblems({ ...RULES_DEFAULTS, trigger: 'pages', pageCount: 0, pages: [], capDays: -1 })).toEqual(['pageCount', 'pages', 'cap']);
  });
  it('pages, device, new vs returning, bag value', () => {
    expect(eligible(RULES_DEFAULTS, v())).toBe(true);
    expect(eligible(RULES_DEFAULTS, v({ page: 'cart' }))).toBe(false);
    expect(eligible(RULES_DEFAULTS, v({ page: pageKind('checkout') }))).toBe(false);
    expect(eligible({ ...RULES_DEFAULTS, device: 'mobile' }, v())).toBe(false);
    expect(eligible({ ...RULES_DEFAULTS, device: 'desktop' }, v({ desktop: false }))).toBe(false);
    expect(eligible({ ...RULES_DEFAULTS, audience: 'new' }, v({ returning: true }))).toBe(false);
    expect(eligible({ ...RULES_DEFAULTS, audience: 'returning' }, v())).toBe(false);
    expect(eligible({ ...RULES_DEFAULTS, minCart: 20000 }, v({ cartValue: 19999 }))).toBe(false);
    expect(eligible({ ...RULES_DEFAULTS, minCart: 20000 }, v({ cartValue: 20000 }))).toBe(true);
  });
  it('frequency cap, once per visit, never after converting', () => {
    expect(eligible(RULES_DEFAULTS, v({ lastShownAt: 7 * D }))).toBe(false);
    expect(eligible(RULES_DEFAULTS, v({ lastShownAt: 3 * D }))).toBe(true);
    expect(eligible({ ...RULES_DEFAULTS, capDays: 0 }, v({ lastShownAt: 0 }))).toBe(false);
    expect(eligible(RULES_DEFAULTS, v({ shownThisVisit: true }))).toBe(false);
    expect(eligible(RULES_DEFAULTS, v({ done: true }))).toBe(false);
  });
  it('triggers; exit intent becomes 50% scroll on phones', () => {
    const s = { elapsedSec: 0, scrolledPct: 0, pagesThisVisit: 1, exitIntent: false };
    expect(triggerFires(RULES_DEFAULTS, true, { ...s, elapsedSec: 8 })).toBe(true);
    expect(triggerFires(RULES_DEFAULTS, true, { ...s, elapsedSec: 7 })).toBe(false);
    expect(triggerFires({ ...RULES_DEFAULTS, trigger: 'pages', pageCount: 3 }, true, { ...s, pagesThisVisit: 3 })).toBe(true);
    expect(triggerFires({ ...RULES_DEFAULTS, trigger: 'exit' }, true, { ...s, exitIntent: true })).toBe(true);
    expect(triggerFires({ ...RULES_DEFAULTS, trigger: 'exit' }, false, { ...s, scrolledPct: 50 })).toBe(true);
    expect(effectiveTrigger({ trigger: 'exit', scrollPct: 80 }, false)).toEqual({ trigger: 'scroll', scrollPct: 50 });
  });
  it('schedule', () => {
    expect(inSchedule('', '', '2026-12-15')).toBe(true);
    expect(inSchedule('2026-12-16', '', '2026-12-15')).toBe(false);
    expect(inSchedule('', '2026-12-14', '2026-12-15')).toBe(false);
    expect(inSchedule('2026-12-15', '2026-12-15', '2026-12-15')).toBe(true);
  });
});

describe('one overlay at a time', () => {
  it('only one opens; the next waits for the cool-off', () => {
    const g0 = { open: null, closedAt: 0 };
    const g1 = claim(g0, 'wheel', COOL_OFF_MS)!;
    expect(g1.open).toBe('wheel');
    expect(claim(g1, 'popup:welcome', COOL_OFF_MS + 1)).toBeNull();
    const g2 = release(g1, 'wheel', 100_000);
    expect(canOpen(g2, 'popup:welcome', 100_000 + COOL_OFF_MS - 1)).toBe(false);
    expect(canOpen(g2, 'popup:welcome', 100_000 + COOL_OFF_MS)).toBe(true);
    expect(release(g1, 'other', 5)).toBe(g1);
  });
  it('priority orders candidates, ties keep their order', () => {
    expect(byPriority([{ id: 'a', priority: 2 }, { id: 'b', priority: 1 }, { id: 'c', priority: 2 }]).map((x) => x.id)).toEqual(['b', 'a', 'c']);
  });
});
