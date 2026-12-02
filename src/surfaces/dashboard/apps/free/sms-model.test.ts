import { describe, expect, it } from 'vitest';
import { SMS_DEFAULTS, broadcastErrors, deliver, reviewSender, runDue, senderError, smsAudience, smsCost, smsGate, smsStats, withOptOut, type Broadcast, type SmsSettings } from './sms-model';
import { composeNotice, noticeFixture, smsParts, type NoticeCtx } from '../../../merchant/ops';
import { allOrders } from '../../../merchant/domain';
import { customerFixtures } from '../../../merchant/workspace';
import type { Installed } from './registry';

const app = (s: Partial<SmsSettings>, on = true): { sms: Installed } => ({ sms: { on, installedAt: '', settings: { ...SMS_DEFAULTS, ...s } } });
const NOON = Date.UTC(2026, 10, 26, 9); // 12:00 Riyadh
const NIGHT = Date.UTC(2026, 10, 26, 20); // 23:00 Riyadh

describe('sms sender name', () => {
  it('validates the sender ID format (3–11 Latin characters with a letter)', () => {
    expect(senderError('')).toBe('empty');
    expect(senderError('دار نوى')).toBe('chars');
    expect(senderError('AB')).toBe('length');
    expect(senderError('DarNuwaStore1')).toBe('length');
    expect(senderError('12345')).toBe('letter');
    expect(senderError('DAR NUWA')).toBeNull();
  });
  it('simulated review rejects generic words and other brands', () => {
    expect(reviewSender('INFO')).toEqual({ status: 'rejected', reason: 'generic' });
    expect(reviewSender('o.t.p')).toEqual({ status: 'rejected', reason: 'generic' });
    expect(reviewSender('STC Deals')).toEqual({ status: 'rejected', reason: 'brand' });
    expect(reviewSender('DarNuwa')).toEqual({ status: 'approved' });
  });
});

describe('sms channel gate in the notifications engine', () => {
  it('is off until installed, on and approved; quiet hours hold order updates only when chosen', () => {
    expect(smsGate({}, NOON)).toBe('off');
    expect(smsGate(app({ status: 'pending' }), NOON)).toBe('off');
    expect(smsGate(app({ status: 'approved' }, false), NOON)).toBe('off');
    expect(smsGate(app({ status: 'approved' }), NIGHT)).toBeNull();
    expect(smsGate(app({ status: 'approved', quietOrders: true }), NIGHT)).toBe('quiet');
    expect(smsGate(app({ status: 'approved', quietOrders: true }), NOON)).toBeNull();
  });
  it('an off gate composes no SMS; a quiet gate records it as skipped', () => {
    const o = allOrders().find((x) => x.ref === '10477')!;
    const ctx: NoticeCtx = { store: 'S', trackBase: 'https://t/', contact: { phone: '+966500000000', email: 'a@b.c' }, now: NOON };
    const cfg = noticeFixture();
    expect(composeNotice(o, 'shipped', cfg, { ...ctx, gate: { sms: 'off' } }, { name: 's', role: 's' }).map((m) => m.channel)).not.toContain('sms');
    const q = composeNotice(o, 'shipped', cfg, { ...ctx, gate: { sms: 'quiet' } }, { name: 's', role: 's' }).find((m) => m.channel === 'sms')!;
    expect([q.status, q.reason]).toEqual(['skipped', 'quiet']);
  });
  it('counts SMS per event from order messages', () => {
    const m = (status: 'sent' | 'failed' | 'skipped', channel: 'sms' | 'email' = 'sms') => ({ id: 'x', event: 'shipped' as const, channel, status, lang: 'ar' as const, body: '', at: 0, actor: 's', role: 's' });
    expect(smsStats([{ messages: [m('sent'), m('failed'), m('sent', 'email')] }])).toEqual([{ event: 'shipped', sent: 1, failed: 1, skipped: 0 }]);
  });
});

describe('sms to a segment', () => {
  it('reaches consenting customers with a mobile only and counts the rest', () => {
    const cs = customerFixtures();
    const a = smsAudience(cs, () => true);
    expect(a.reach.every((c) => c.consent.sms)).toBe(true);
    expect(a.reach.length + a.noConsent + a.noPhone).toBe(a.all);
  });
  it('adds the opt-out line, counts parts and cost', () => {
    const t = withOptOut('خصم ٢٠٪ على العبايات اليوم فقط', 'ar');
    expect(t).toContain('STOP');
    expect(smsParts(t)).toBe(1);
    expect(smsCost(10, 2)).toBe(180);
  });
  it('blocks sending when not live, empty, too long, nobody, in quiet hours or scheduled in the past', () => {
    const base = { text: 'x', parts: 1, reach: 3, live: true, quietNow: false, at: null, now: 100 };
    expect(broadcastErrors(base)).toEqual([]);
    expect(broadcastErrors({ ...base, live: false, text: ' ', reach: 0 })).toEqual(['notLive', 'empty', 'nobody']);
    expect(broadcastErrors({ ...base, parts: 5 })).toEqual(['long']);
    expect(broadcastErrors({ ...base, quietNow: true })).toEqual(['quiet']);
    expect(broadcastErrors({ ...base, quietNow: true, at: 200 })).toEqual([]);
    expect(broadcastErrors({ ...base, at: 50 })).toEqual(['when']);
  });
  it('delivers scheduled texts when due (simulated results add up)', () => {
    const b: Broadcast = { id: 'SMS-101', text: 'x', lang: 'ar', audience: 'all', recipients: customerFixtures().map((c) => c.id), parts: 1, cost: 0, status: 'scheduled', at: 1000, by: 'me' };
    expect(runDue([b], 999).done).toEqual([]);
    const r = runDue([b], 1000);
    expect(r.done[0].status).toBe('sent');
    expect(r.done[0].sent! + r.done[0].failed!).toBe(b.recipients.length);
    expect(deliver(b)).toEqual(r.done[0]);
  });
});
