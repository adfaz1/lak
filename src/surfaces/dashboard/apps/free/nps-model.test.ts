import { describe, expect, it } from 'vitest';
import { NPS_DEFAULTS, fillQuestion, groupOf, lowScoreCase, npsAnswerErrors, npsErrors, npsScore, type NpsSurvey } from './nps-model';

const sv = (token: string, score?: number): NpsSurvey => ({ token, orderRef: '10477', customerId: 'C-1001', channel: 'email', at: 0, status: 'sent', score, answeredAt: score === undefined ? undefined : 1 });
describe('satisfaction survey', () => {
  it('validates the question and the case threshold', () => {
    expect(npsErrors(NPS_DEFAULTS)).toEqual([]);
    expect(npsErrors({ ...NPS_DEFAULTS, question: { ar: '', en: 'x' }, caseAt: 9 })).toEqual(['qAr', 'caseAt']);
    expect(fillQuestion(NPS_DEFAULTS.question.ar, 'دار نوى')).toContain('دار نوى');
  });
  it('computes NPS from real answers only', () => {
    expect(npsScore([sv('a')]).nps).toBeNull();
    expect(groupOf(9)).toBe('promoter');
    expect(groupOf(7)).toBe('passive');
    expect(groupOf(6)).toBe('detractor');
    const r = npsScore([sv('a', 10), sv('b', 9), sv('c', 8), sv('d', 3), sv('e')]);
    expect(r).toMatchObject({ answers: 4, promoters: 2, passives: 1, detractors: 1, nps: 25, sent: 5 });
  });
  it('accepts one answer per survey', () => {
    expect(npsAnswerErrors({ score: null, reason: '' }, sv('a'))).toEqual(['score']);
    expect(npsAnswerErrors({ score: 5, reason: '' }, sv('a', 5))).toEqual(['done']);
    expect(npsAnswerErrors({ score: 10, reason: '' }, sv('a'))).toEqual([]);
  });
  it('a low score opens a linked complaint case', () => {
    const c = lowScoreCase([{ id: 'CS-2050' }] as never, sv('a'), 2, 'التوصيل تأخر', undefined, { ar: 'سارة', en: 'Sara' }, 'ar', 1000);
    expect(c).toMatchObject({ id: 'CS-2051', type: 'complaint', status: 'new', priority: 'high', orderRef: '10477', customerId: 'C-1001', sourceId: 'NPS:a' });
    expect(c.messages[0].text).toContain('التوصيل تأخر');
    expect(lowScoreCase([], sv('a'), 5, '', undefined, { ar: 'س', en: 'S' }, 'en', 1).priority).toBe('normal');
  });
});
