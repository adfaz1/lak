// Pre-launch security checks on the API: one store can never reach another, tokens and stream tickets can't be
// forged or reused, limits hold, bad input gets a 4xx (never a 500), and only the app's origins pass CORS.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { migrate, openSqlite, type Db } from '../src/db';

let db: Db;
let clock = new Date('2026-12-17T09:00:00Z');
let app: ReturnType<typeof createApp>['app'];
const sms: string[] = [];

beforeAll(async () => {
  db = await openSqlite();
  await migrate(db);
  app = createApp({ db, now: () => clock, otpMode: 'preview', origins: ['https://lak-experience-preview.onrender.com'] }).app;
});
afterAll(async () => { await db.close(); });

let n = 0;
const call = async (method: string, path: string, o: { token?: string; body?: unknown; raw?: string; ip?: string; origin?: string } = {}) => {
  const res = await app.request(path, {
    method,
    headers: { 'content-type': 'application/json', 'x-forwarded-for': o.ip ?? `10.1.${Math.floor(++n / 200)}.${n % 200}`, ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.origin ? { origin: o.origin } : {}) },
    body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)),
  });
  let json: any = null; try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, json, headers: res.headers };
};
const signIn = async (phone: string) => {
  const o = await call('POST', '/auth/otp', { body: { phone } });
  const v = await call('POST', '/auth/verify', { body: { phone, code: o.json.previewCode } });
  return v.json as { token: string; storeId: string; userId: string; deviceId: string };
};
const order = (ref: string) => ({ ref, customer: { ar: 'س', en: 'S' }, city: { ar: 'ج', en: 'J' }, hoursAgo: 0, pay: 'paid', ful: 'unfulfilled', ship: 'none', channel: 'store', fee: 0,
  items: [{ name: { ar: 'س', en: 'X' }, qty: 1, unit: 100, sku: 'X' }], log: [], fulfilments: [], refunds: [] });

describe('store isolation', () => {
  it('another store cannot read, write, list or remove anything of this store', async () => {
    const a = await signIn('0561000001');
    const b = await signIn('0561000002');
    expect(a.storeId).not.toBe(b.storeId);
    await call('PUT', '/sync/orders/900', { token: a.token, body: { baseVersion: 0, data: order('900') } });
    expect((await call('GET', '/sync/orders/900', { token: b.token })).status).toBe(404);
    // Writing the same key from store B makes B's own order; A's stays as it was.
    expect((await call('PUT', '/sync/orders/900', { token: b.token, body: { baseVersion: 0, data: { ...order('900'), fee: 99 } } })).status).toBe(200);
    expect((await call('GET', '/sync/orders/900', { token: a.token })).json.data.fee).toBe(0);
    expect((await call('GET', '/events?after=0', { token: b.token })).json.events.every((e: any) => e.key !== '900' || e.version === 1)).toBe(true);
    expect((await call('DELETE', `/team/members/${a.userId}`, { token: b.token })).status).toBe(404);
    expect((await call('PATCH', `/team/members/${a.userId}`, { token: b.token, body: { role: 'marketing' } })).status).toBe(404);
    expect((await call('DELETE', `/devices/${a.deviceId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', '/me', { token: a.token })).status).toBe(200);
  });
});

describe('removal', () => {
  it('a removed member is told why, and their open live stream closes at once', async () => {
    const o = await signIn('0569000001');
    await call('POST', '/team/invites', { token: o.token, body: { phone: '0569000002', role: 'fulfilment' } });
    const m = await signIn('0569000002');
    const tk = (await call('POST', '/events/ticket', { token: m.token })).json.ticket;
    const res = await app.request(`/events/stream?ticket=${tk}`);
    const reader = res.body!.getReader(); const dec = new TextDecoder(); let buf = '';
    while (!buf.includes('event: ready')) buf += dec.decode((await reader.read()).value);
    expect((await call('DELETE', `/team/members/${m.userId}`, { token: o.token })).status).toBe(200);
    const end = await Promise.race([(async () => { for (;;) { const r = await reader.read(); if (r.done) return 'closed'; } })(), new Promise((r) => setTimeout(() => r('still open'), 2000))]);
    expect(end).toBe('closed');
    const me = await call('GET', '/me', { token: m.token });
    expect(me.status).toBe(401); expect(me.json.error).toBe('removed_from_store');
    expect((await call('GET', '/me', { token: m.token })).json.error).toBe('unauthenticated'); // the session is gone now
  });
});

describe('tokens and tickets', () => {
  it('rejects forged, malformed and signed-out tokens', async () => {
    const a = await signIn('0561000003');
    for (const t of ['x', a.token + 'x', a.token.slice(0, -1), 'Bearer']) expect((await call('GET', '/me', { token: t })).status).toBe(401);
    expect((await app.request('/me', { headers: { authorization: a.token } })).status).toBe(401); // missing «Bearer»
    await call('POST', '/auth/logout', { token: a.token });
    expect((await call('GET', '/me', { token: a.token })).status).toBe(401);
  });
  it('a session used within 30 days keeps going; unused for 30 days it ends', async () => {
    const a = await signIn('0561000004');
    clock = new Date(clock.getTime() + 20 * 86400_000);
    expect((await call('GET', '/me', { token: a.token })).status).toBe(200);
    clock = new Date(clock.getTime() + 20 * 86400_000);
    expect((await call('GET', '/me', { token: a.token })).status).toBe(200); // 40 days after sign-in, used on day 20
    clock = new Date(clock.getTime() + 31 * 86400_000);
    expect((await call('GET', '/me', { token: a.token })).status).toBe(401);
  });
  it('stream tickets: single use, 60 seconds, and die with the session', async () => {
    const a = await signIn('0561000005');
    const t1 = (await call('POST', '/events/ticket', { token: a.token })).json.ticket;
    clock = new Date(clock.getTime() + 61_000);
    expect((await app.request(`/events/stream?ticket=${t1}`)).status).toBe(401);
    const t2 = (await call('POST', '/events/ticket', { token: a.token })).json.ticket;
    await call('POST', '/auth/logout', { token: a.token });
    expect((await app.request(`/events/stream?ticket=${t2}`)).status).toBe(401);
    expect((await app.request('/events/stream?ticket=')).status).toBe(401);
  });
  it('the code is never in the response in SMS mode, and SMS mode without a provider refuses', async () => {
    const off = createApp({ db, now: () => clock, otpMode: 'sms' }).app;
    const r = await off.request('/auth/otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '0561000006' }) });
    expect(r.status).toBe(503);
    const on = createApp({ db, now: () => clock, otpMode: 'sms', sendSms: async (_p, t) => { sms.push(t); } }).app;
    const r2 = await on.request('/auth/otp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '0561000007' }) });
    const j = (await r2.json()) as { previewCode?: string };
    expect(r2.status).toBe(200); expect(j.previewCode).toBeUndefined();
    expect(sms.at(-1)).toMatch(/\d{6}/);
  });
  it('asking for a code says the same for a known and an unknown number (no account probing)', async () => {
    await signIn('0561000008');
    const known = await call('POST', '/auth/otp', { body: { phone: '0561000008' } });
    const unknown = await call('POST', '/auth/otp', { body: { phone: '0561000009' } });
    expect(Object.keys(known.json).sort()).toEqual(Object.keys(unknown.json).sort());
  });
});

describe('limits', () => {
  it('codes: 20 per hour from one address', async () => {
    const codes = [];
    for (let i = 0; i < 21; i++) codes.push((await call('POST', '/auth/otp', { ip: '9.9.9.9', body: { phone: `05620000${String(i).padStart(2, '0')}` } })).status);
    expect(codes.slice(0, 20).every((s) => s === 200)).toBe(true);
    expect(codes[20]).toBe(429);
  });
  it('a forged X-Forwarded-For does not dodge the limit (the proxy’s last entry counts)', async () => {
    const st = [];
    for (let i = 0; i < 21; i++) st.push((await call('POST', '/auth/otp', { ip: `${i}.${i}.${i}.${i}, 7.7.7.7`, body: { phone: `05680000${String(i).padStart(2, '0')}` } })).status);
    expect(st[20]).toBe(429);
  });
  it('code checks: 60 per hour from one address', async () => {
    const st = [];
    for (let i = 0; i < 61; i++) st.push((await call('POST', '/auth/verify', { ip: '8.8.8.8', body: { phone: '0563000000', code: '000000' } })).status);
    expect(st[60]).toBe(429);
  });
  it('a 6-digit code can’t be guessed: 5 tries per code, 3 codes per 10 minutes per number', async () => {
    // At most 15 guesses per 10 minutes per number → a 1 in ~66,000 chance per 10 minutes.
    let guesses = 0;
    for (let c = 0; c < 4; c++) {
      const o = await call('POST', '/auth/otp', { body: { phone: '0564000000' } });
      if (o.status !== 200) break;
      for (let i = 0; i < 7; i++) { const v = await call('POST', '/auth/verify', { body: { phone: '0564000000', code: String(100000 + c * 10 + i) } }); if (v.json.error === 'wrong_code') guesses++; }
    }
    expect(guesses).toBeLessThanOrEqual(15);
  });
  it('size limits on documents and seeding', async () => {
    const a = await signIn('0565000001');
    const big = { ...order('901'), notes: 'x'.repeat(600 * 1024) };
    expect((await call('PUT', '/sync/orders/901', { token: a.token, body: { baseVersion: 0, data: big } })).status).toBe(413);
    const many = Object.fromEntries(Array.from({ length: 5001 }, (_, i) => [String(i), { ref: String(i) }]));
    expect((await call('POST', '/sync/orders/bootstrap', { token: a.token, body: { items: many } })).status).toBe(400);
    expect((await call('PUT', `/sync/orders/${'9'.repeat(81)}`, { token: a.token, body: { baseVersion: 0, data: order('9'.repeat(81)) } })).status).toBe(400);
  });
});

describe('bad input never breaks the server', () => {
  it('malformed bodies and unknown collections are 4xx', async () => {
    const a = await signIn('0566000001');
    const cases: [string, string, string?][] = [
      ['POST', '/auth/otp', '{'], ['POST', '/auth/verify', 'null'], ['POST', '/auth/verify', '[]'],
      ['PUT', '/sync/orders/1', '{'], ['PUT', '/sync/orders/1', '{"baseVersion":"0","data":{}}'], ['PUT', '/sync/orders/1', '{"baseVersion":0,"data":[1]}'],
      ['PUT', '/sync/orders/1', '{"baseVersion":0,"data":null}'], ['POST', '/sync/orders/bootstrap', '{"items":"x"}'], ['POST', '/team/invites', '{"phone":"0500","role":"owner"}'],
      ['POST', '/team/invites', '{"phone":"0567000000","role":"admin"}'], ['POST', '/push/subscribe', '{"kind":"webpush","subscription":{"endpoint":"javascript:alert(1)"}}'],
      ['GET', '/sync/users'], ['GET', '/sync/../etc/passwd'], ['PATCH', '/me', '{"name":""}'],
    ];
    for (const [m, p, raw] of cases) {
      const r = await call(m, p, { token: a.token, raw });
      expect(r.status, `${m} ${p} ${raw}`).toBeGreaterThanOrEqual(400);
      expect(r.status, `${m} ${p} ${raw}`).toBeLessThan(500);
    }
  });
  it('SQL in keys and values is stored as text', async () => {
    const a = await signIn('0566000002');
    const k = "1');drop table docs;--";
    expect((await call('PUT', `/sync/orders/${encodeURIComponent(k)}`, { token: a.token, body: { baseVersion: 0, data: { ...order(k), notes: "' or 1=1 --" } } })).status).toBe(200);
    expect((await call('GET', `/sync/orders/${encodeURIComponent(k)}`, { token: a.token })).json.data.notes).toBe("' or 1=1 --");
    expect((await call('GET', '/sync/orders', { token: a.token })).status).toBe(200);
  });
});

describe('CORS', () => {
  const pre = (origin: string) => app.request('/auth/otp', { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST' } });
  it('allows the preview site and the native apps only', async () => {
    for (const o of ['https://lak-experience-preview.onrender.com', 'capacitor://localhost', 'https://localhost', 'http://localhost:5173']) expect((await pre(o)).headers.get('access-control-allow-origin')).toBe(o);
    for (const o of ['https://evil.example', 'https://lak-experience-preview.onrender.com.evil.example', 'http://localhost.evil.example', 'null']) expect((await pre(o)).headers.get('access-control-allow-origin')).toBeNull();
  });
});
