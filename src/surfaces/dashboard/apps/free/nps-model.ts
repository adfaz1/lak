// Satisfaction survey (NPS) free app: pure rules. One 0–10 question after delivery, reached from a link. A score at or
// under the merchant's threshold opens a case in the service inbox so someone follows up. NPS = % promoters (9–10)
// − % detractors (0–6), from real answers only.
import type { L, Order } from '../../../merchant/domain';
import type { Case } from '../../../merchant/inbox';
import { nextCaseId } from '../../../merchant/inbox';

export type NpsChannel = 'email' | 'sms';
export interface NpsSettings extends Record<string, unknown> {
  question: L;
  delayDays: number;
  channel: NpsChannel;
  /** Scores at or below open an inbox case (0–8). */
  caseAt: number;
  askReason: boolean;
}
export const NPS_DEFAULTS: NpsSettings = {
  question: { ar: 'ما مدى احتمال أن توصي بـ{store} لصديق؟', en: 'How likely are you to recommend {store} to a friend?' },
  delayDays: 7, channel: 'email', caseAt: 6, askReason: true,
};
export type NpsError = 'qAr' | 'qEn' | 'long' | 'caseAt';
export function npsErrors(s: NpsSettings): NpsError[] {
  const out: NpsError[] = [];
  if (!s.question.ar.trim()) out.push('qAr');
  if (!s.question.en.trim()) out.push('qEn');
  if ([...s.question.ar].length > 140 || [...s.question.en].length > 140) out.push('long');
  if (!Number.isInteger(s.caseAt) || s.caseAt < 0 || s.caseAt > 8) out.push('caseAt');
  return out;
}
export const fillQuestion = (t: string, store: string) => t.replace(/\{store\}/g, store);

export interface NpsSurvey {
  token: string; orderRef: string; customerId: string; channel: NpsChannel; at: number; status: 'sent' | 'failed' | 'skipped'; reason?: 'noContact';
  score?: number; comment?: string; answeredAt?: number; caseId?: string;
}

export type NpsGroup = 'promoter' | 'passive' | 'detractor';
export const groupOf = (score: number): NpsGroup => (score >= 9 ? 'promoter' : score >= 7 ? 'passive' : 'detractor');
/** NPS from answered surveys; null with no answers. */
export function npsScore(list: NpsSurvey[]) {
  const ans = list.filter((x) => typeof x.score === 'number');
  const n = ans.length;
  const p = ans.filter((x) => groupOf(x.score!) === 'promoter').length;
  const d = ans.filter((x) => groupOf(x.score!) === 'detractor').length;
  return { answers: n, promoters: p, passives: n - p - d, detractors: d, nps: n ? Math.round(((p - d) * 100) / n) : null, sent: list.filter((x) => x.status === 'sent').length };
}

export type AnswerProblem = 'score' | 'long' | 'done';
export function npsAnswerErrors(a: { score: number | null; reason: string }, s: NpsSurvey): AnswerProblem[] {
  const out: AnswerProblem[] = [];
  if (s.answeredAt) out.push('done');
  if (a.score === null || !Number.isInteger(a.score) || a.score < 0 || a.score > 10) out.push('score');
  if (a.reason.length > 600) out.push('long');
  return out;
}

/** A low score's follow-up case: linked to the order and customer, waiting on the merchant. */
export function lowScoreCase(list: Case[], s: NpsSurvey, score: number, reason: string, o: Order | undefined, customer: L, lang: 'ar' | 'en', now: number): Case {
  const id = nextCaseId(list);
  const text = lang === 'ar' ? `قيّم المتجر ${score} من 10${reason.trim() ? `: ${reason.trim()}` : '.'}` : `Rated the store ${score} out of 10${reason.trim() ? `: ${reason.trim()}` : '.'}`;
  return {
    id, type: 'complaint', status: 'new', priority: score <= 3 ? 'high' : 'normal', source: 'store', sourceId: `NPS:${s.token}`,
    subject: { ar: `تقييم رضا منخفض (${score}/10)`, en: `Low satisfaction score (${score}/10)` },
    orderRef: o?.ref ?? s.orderRef, customerId: s.customerId, customer, lang, openedAt: now, updatedAt: now, waitingSince: now,
    messages: [{ id: `${id}-M1`, from: 'customer', text, lang, at: now, channel: 'store' }],
    notes: [], actions: [], log: [{ what: 'opened', by: 'customer', at: now, detail: 'nps' }],
  };
}
