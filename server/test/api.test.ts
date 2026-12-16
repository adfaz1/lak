import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { migrate, openEmbedded, openPostgres, openSqlite, type Db } from '../src/db';
import type { Notice, PushSender, WebPushSubscription } from '../src/push';
import { forbiddenOrderChanges, newOrderNotice, normalizePhone } from '../src/rules';

let db: Db;
let clock = new Date('2026-12-16T09:00:00Z');
const sent: { sub: WebPushSubscription; n: Notice }[] = [];
let gone = new Set<string>();
const push: PushSender = { publicKey: () => 'BTestKey', kinds: () => ['webpush'], send: async (sub, n) => { sent.push({ sub, n }); return gone.has(sub.endpoint) ? 'gone' : 'sent'; } };
let app: ReturnType<typeof createApp>['app'];

beforeAll(async () => {
  // LAK_TEST_DB=pg with LAK_TEST_PG_URL (an empty database) runs the same tests on a real Postgres server.
  db = process.env.LAK_TEST_DB === 'sqlite' ? await openSqlite() : process.env.LAK_TEST_DB === 'pg' ? await openPostgres(process.env.LAK_TEST_PG_URL!) : await openEmbedded();
  await migrate(db);
  app = createApp({ db, push, now: () => clock, otpMode: 'preview' }).app;
}, 60_000);
afterAll(async () => { await db.close(); });

let ipN = 0;
const call = async (method: string, path: string, opts: { token?: string; body?: unknown; ip?: string } = {}) => {
  const res = await app.request(path, {
    method, headers: { 'content-type': 'application/json', 'x-forwarded-for': opts.ip ?? `10.0.0.${++ipN % 250}`, ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}) },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: any = null; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
};
const signIn = async (phone: string, platform = 'web') => {
  const o = await call('POST', '/auth/otp', { body: { phone } });
  expect(o.status).toBe(200);
  const v = await call('POST', '/auth/verify', { body: { phone, code: o.json.previewCode, device: { platform, label: 'test' }, storeName: 'متجر تجربة' } });
  expect(v.status).toBe(200);
  return v.json as { token: string; storeId: string; role: string; deviceId: string; userId: string; created: boolean; empty: boolean; joined: boolean };
};
const order = (ref: string, extra: Record<string, unknown> = {}) => ({
  ref, customer: { ar: 'نورة', en: 'Noura' }, city: { ar: 'الرياض', en: 'Riyadh' }, hoursAgo: 0, pay: 'paid', ful: 'unfulfilled', ship: 'none', fee: 2500,
  items: [{ name: { ar: 'كوب', en: 'Mug' }, qty: 2, unit: 4500, sku: 'MUG-1' }], log: [], confirmed: true, channel: 'store', fulfilments: [], refunds: [], slips: [], settled: false, ...extra,
});

describe('rules', () => {
  it('normalises Saudi mobiles in the ways people type them', () => {
    for (const p of ['0551234567', '+966551234567', '00966551234567', '966 55 123 4567', '٠٥٥١٢٣٤٥٦٧']) expect(normalizePhone(p)).toBe('+966551234567');
    for (const p of ['0451234567', '12345', '', 'abc', '05512345678']) expect(normalizePhone(p)).toBeNull();
  });
  it('fulfilment cannot touch money; finance cannot touch fulfilment; neither changes items or the customer', () => {
    const a = order('1');
    expect(forbiddenOrderChanges('fulfilment', a, { ...a, ful: 'fulfilled', log: ['x'] })).toEqual([]);
    expect(forbiddenOrderChanges('fulfilment', a, { ...a, refunds: [{ amount: 100 }] })).toEqual(['refunds']);
    expect(forbiddenOrderChanges('finance', a, { ...a, refunds: [{ amount: 100 }], pay: 'partially_refunded' })).toEqual([]);
    expect(forbiddenOrderChanges('finance', a, { ...a, ship: 'shipped' })).toEqual(['ship']);
    expect(forbiddenOrderChanges('fulfilment', a, { ...a, items: [{ ...a.items[0], unit: 1 }] })).toEqual(['items']);
    expect(forbiddenOrderChanges('finance', a, { ...a, customer: { ar: 'x' } })).toEqual(['customer']);
    expect(forbiddenOrderChanges('owner', a, { ...a, customer: { ar: 'x' }, fee: 0 })).toEqual([]);
  });
  it('hides the amount from fulfilment and offers «أكّد» for cash on delivery', () => {
    const cod = order('77', { payment: { method: 'cod', state: 'pending' } });
    const f = newOrderNotice(cod, 'fulfilment');
    expect(f.title).toContain('دفع عند الاستلام');
    expect(f.body).not.toContain('ر.س');
    expect(f.actions.map((a) => a.id)).toEqual(['confirm', 'open']);
    expect(newOrderNotice(cod, 'owner').body).toContain('115.00 ر.س');
    expect(newOrderNotice(order('78'), 'owner').actions.map((a) => a.id)).toEqual(['open']);
  });
});

describe('sign in', () => {
  it('rejects a bad phone and a wrong code, then signs in a new owner with a new store', async () => {
    expect((await call('POST', '/auth/otp', { body: { phone: '123' } })).status).toBe(400);
    const o = await call('POST', '/auth/otp', { body: { phone: '0500000001' } });
    expect(o.json.previewCode).toMatch(/^\d{6}$/);
    const wrong = String((Number(o.json.previewCode) + 1) % 1_000_000).padStart(6, '0');
    const w = await call('POST', '/auth/verify', { body: { phone: '0500000001', code: wrong } });
    expect(w.status).toBe(400); expect(w.json.error).toBe('wrong_code');
    const v = await call('POST', '/auth/verify', { body: { phone: '0500000001', code: o.json.previewCode } });
    expect(v.status).toBe(200);
    expect(v.json).toMatchObject({ role: 'owner', created: true, empty: true });
    // The code works once.
    expect((await call('POST', '/auth/verify', { body: { phone: '0500000001', code: o.json.previewCode } })).json.error).toBe('code_expired');
    const me = await call('GET', '/me', { token: v.json.token });
    expect(me.json.user.phone).toBe('050 000 0001');
    expect(me.json.role).toBe('owner');
  });
  it('locks the code after 5 wrong tries and limits codes per phone', async () => {
    const o = await call('POST', '/auth/otp', { body: { phone: '0500000002' } });
    const wrong = String((Number(o.json.previewCode) + 1) % 1_000_000).padStart(6, '0');
    for (let i = 0; i < 5; i++) await call('POST', '/auth/verify', { body: { phone: '0500000002', code: wrong } });
    expect((await call('POST', '/auth/verify', { body: { phone: '0500000002', code: o.json.previewCode } })).json.error).toBe('too_many_attempts');
    await call('POST', '/auth/otp', { body: { phone: '0500000002' } });
    await call('POST', '/auth/otp', { body: { phone: '0500000002' } });
    expect((await call('POST', '/auth/otp', { body: { phone: '0500000002' } })).status).toBe(429);
  });
  it('expires codes after 5 minutes', async () => {
    const o = await call('POST', '/auth/otp', { body: { phone: '0500000003' } });
    clock = new Date(clock.getTime() + 6 * 60_000);
    expect((await call('POST', '/auth/verify', { body: { phone: '0500000003', code: o.json.previewCode } })).json.error).toBe('code_expired');
  });
  it('refuses requests without a valid session and ends a session on logout', async () => {
    expect((await call('GET', '/me')).status).toBe(401);
    expect((await call('GET', '/me', { token: 'nope' })).status).toBe(401);
    const s = await signIn('0500000004');
    expect((await call('POST', '/auth/logout', { token: s.token })).status).toBe(200);
    expect((await call('GET', '/me', { token: s.token })).status).toBe(401);
  });
  it('sessions expire after 30 days without use', async () => {
    const s = await signIn('0500000005');
    clock = new Date(clock.getTime() + 31 * 24 * 3600_000);
    expect((await call('GET', '/me', { token: s.token })).status).toBe(401);
  });
});

describe('team, sync and roles', () => {
  let owner: Awaited<ReturnType<typeof signIn>>;
  let packer: Awaited<ReturnType<typeof signIn>>;
  let finance: Awaited<ReturnType<typeof signIn>>;
  let marketer: Awaited<ReturnType<typeof signIn>>;

  it('the owner invites by phone; each invitee joins the same store with the invited role', async () => {
    owner = await signIn('0511111111');
    for (const [phone, role] of [['0522222222', 'fulfilment'], ['0533333333', 'finance'], ['0544444444', 'marketing']]) {
      expect((await call('POST', '/team/invites', { token: owner.token, body: { phone, role } })).status).toBe(200);
    }
    packer = await signIn('0522222222', 'android');
    finance = await signIn('0533333333', 'ios');
    marketer = await signIn('0544444444');
    for (const [m, r] of [[packer, 'fulfilment'], [finance, 'finance'], [marketer, 'marketing']] as const) {
      expect(m.storeId).toBe(owner.storeId); expect(m.role).toBe(r); expect(m.joined).toBe(true);
    }
    const team = await call('GET', '/team', { token: owner.token });
    expect(team.json.members).toHaveLength(4);
    // Non-owners cannot invite and do not see others' phone numbers.
    expect((await call('POST', '/team/invites', { token: packer.token, body: { phone: '0555555555', role: 'owner' } })).status).toBe(403);
    const t2 = await call('GET', '/team', { token: packer.token });
    expect(t2.json.members.filter((m: any) => !m.you).every((m: any) => m.phone === null)).toBe(true);
  });

  it('only the owner seeds an empty store, once', async () => {
    const items = { A1: order('A1'), A2: order('A2', { payment: { method: 'cod', state: 'pending' }, confirmed: false }), A3: order('A3', { hoursAgo: 'old' }) };
    expect((await call('POST', '/sync/orders/bootstrap', { token: packer.token, body: { items } })).status).toBe(403);
    expect((await call('POST', '/sync/orders/bootstrap', { token: owner.token, body: { items } })).json).toMatchObject({ ok: true, count: 2, skipped: 1 });
    expect((await call('POST', '/sync/orders/bootstrap', { token: owner.token, body: { items } })).status).toBe(409);
    // A copy a phone could not show is refused (it broke the order book on every device of the store).
    const broken = { ...order('A9'), hoursAgo: undefined, items: [{ qty: 1 }] };
    expect((await call('PUT', '/sync/orders/A9', { token: owner.token, body: { baseVersion: 0, data: broken } })).json).toEqual({ error: 'invalid_order', fields: ['hoursAgo', 'items'] });
    expect((await call('GET', '/sync/orders/A9', { token: owner.token })).status).toBe(404);
    expect((await call('GET', '/sync/orders/A3', { token: owner.token })).status).toBe(404);
    const got = await call('GET', '/sync/orders', { token: packer.token });
    expect(got.json.items.map((i: any) => i.key).sort()).toEqual(['A1', 'A2']);
    expect(got.json.items.every((i: any) => i.version === 1)).toBe(true);
    expect((await call('GET', '/sync/orders/A2', { token: finance.token })).json).toMatchObject({ key: 'A2', version: 1, data: { ref: 'A2' } });
    expect((await call('GET', '/sync/orders/NOPE', { token: owner.token })).status).toBe(404);
  });

  it('marketing cannot read or write orders', async () => {
    expect((await call('GET', '/sync/orders', { token: marketer.token })).status).toBe(403);
    expect((await call('PUT', '/sync/orders/A1', { token: marketer.token, body: { baseVersion: 1, data: order('A1') } })).status).toBe(403);
  });

  it('versioned writes: a stale write gets 409 with the current copy', async () => {
    const ok = await call('PUT', '/sync/orders/A1', { token: packer.token, body: { baseVersion: 1, data: order('A1', { ful: 'fulfilled' }) } });
    expect(ok.json).toEqual({ ok: true, version: 2 });
    const stale = await call('PUT', '/sync/orders/A1', { token: owner.token, body: { baseVersion: 1, data: order('A1', { notes: 'x' }) } });
    expect(stale.status).toBe(409);
    expect(stale.json.current).toMatchObject({ version: 2, data: { ful: 'fulfilled' } });
  });

  it('the server refuses fields outside the role, whatever the app sends', async () => {
    const r = await call('PUT', '/sync/orders/A1', { token: packer.token, body: { baseVersion: 2, data: order('A1', { ful: 'fulfilled', refunds: [{ amount: 9000 }] }) } });
    expect(r.status).toBe(403); expect(r.json.fields).toEqual(['refunds']);
    const f = await call('PUT', '/sync/orders/A1', { token: finance.token, body: { baseVersion: 2, data: order('A1', { ful: 'unfulfilled' }) } });
    expect(f.json.fields).toEqual(['ful']);
    const ok = await call('PUT', '/sync/orders/A1', { token: finance.token, body: { baseVersion: 2, data: order('A1', { ful: 'fulfilled', refunds: [{ amount: 1000 }], pay: 'partially_refunded' }) } });
    expect(ok.json.version).toBe(3);
    // The key must match the order's ref.
    expect((await call('PUT', '/sync/orders/ZZ', { token: owner.token, body: { baseVersion: 0, data: order('A1') } })).json.error).toBe('invalid_key');
  });

  it('a new order pushes to the team’s other devices — no amount for fulfilment, none to the device that made it', async () => {
    const sub = (n: string): WebPushSubscription => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: 'p', auth: 'a' } });
    for (const [m, n] of [[owner, 'owner'], [packer, 'packer'], [finance, 'finance'], [marketer, 'marketer']] as const) {
      expect((await call('POST', '/push/subscribe', { token: m.token, body: { kind: 'webpush', subscription: sub(n) } })).status).toBe(200);
    }
    expect((await call('POST', '/push/subscribe', { token: owner.token, body: { kind: 'webpush', subscription: { endpoint: 'http://insecure', keys: { p256dh: 'p', auth: 'a' } } } })).status).toBe(400);
    sent.length = 0;
    const r = await call('PUT', '/sync/orders/B9', { token: owner.token, body: { baseVersion: 0, data: order('B9', { payment: { method: 'cod', state: 'pending' } }) } });
    expect(r.json.version).toBe(1);
    await new Promise((res) => setTimeout(res, 50));
    const to = Object.fromEntries(sent.map((s) => [s.sub.endpoint.split('/').pop(), s.n]));
    expect(Object.keys(to).sort()).toEqual(['finance', 'packer']);
    expect(to.packer.body).not.toContain('ر.س');
    expect(to.finance.body).toContain('ر.س');
    expect(to.packer.title).toContain('#B9');
    expect(to.packer.actions[0]).toMatchObject({ id: 'confirm', href: '#/m/orders/B9?act=confirm' });
  });

  it('drops a subscription the push service says is gone', async () => {
    gone = new Set(['https://push.example/packer']);
    sent.length = 0;
    await call('PUT', '/sync/orders/B10', { token: owner.token, body: { baseVersion: 0, data: order('B10') } });
    await new Promise((res) => setTimeout(res, 50));
    const me = await call('GET', '/me', { token: packer.token });
    expect(me.json.devices.find((d: any) => d.id === packer.deviceId).push).toBe(false);
    gone = new Set();
  });

  it('change feed: events after a cursor, with the device that made them', async () => {
    const all = await call('GET', '/events?after=0', { token: packer.token });
    const docs = all.json.events.filter((e: any) => e.kind.startsWith('doc.'));
    expect(docs.map((e: any) => `${e.key}@${e.version}`)).toEqual(['A1@2', 'A1@3', 'B9@1', 'B10@1']);
    const last = all.json.events.at(-1).id;
    expect((await call('GET', `/events?after=${last}`, { token: packer.token })).json.events).toEqual([]);
  });

  it('live stream: a ticket opens it once; it replays and then streams new changes', async () => {
    const tk = (await call('POST', '/events/ticket', { token: packer.token })).json.ticket;
    const cursor = (await call('GET', '/events?after=0', { token: packer.token })).json.events.at(-1).id;
    const res = await app.request(`/events/stream?ticket=${tk}&after=${cursor}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body!.getReader(); const dec = new TextDecoder(); let buf = '';
    const until = async (s: string) => { while (!buf.includes(s)) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value); } };
    await until('event: ready');
    await call('PUT', '/sync/orders/C1', { token: owner.token, body: { baseVersion: 0, data: order('C1') } });
    await until('"key":"C1"');
    expect(buf).toContain('event: change');
    await reader.cancel();
    expect((await app.request(`/events/stream?ticket=${tk}`)).status).toBe(401);
  });

  it('removing a member ends their sessions at once; role changes apply on the next request', async () => {
    const u = (await call('GET', '/team', { token: owner.token })).json.members;
    const fin = u.find((m: any) => m.role === 'finance');
    expect((await call('PATCH', `/team/members/${fin.userId}`, { token: owner.token, body: { role: 'fulfilment' } })).status).toBe(200);
    expect((await call('GET', '/me', { token: finance.token })).json.role).toBe('fulfilment');
    expect((await call('PUT', '/sync/orders/A1', { token: finance.token, body: { baseVersion: 3, data: order('A1', { ful: 'fulfilled', refunds: [], pay: 'paid' }) } })).status).toBe(403);
    expect((await call('DELETE', `/team/members/${fin.userId}`, { token: owner.token })).status).toBe(200);
    expect((await call('GET', '/me', { token: finance.token })).status).toBe(401);
    expect((await call('DELETE', `/team/members/${owner.userId}`, { token: owner.token })).status).toBe(409);
  });

  it('stores are isolated: another owner sees none of this store', async () => {
    const other = await signIn('0566666666');
    expect(other.storeId).not.toBe(owner.storeId);
    expect((await call('GET', '/sync/orders', { token: other.token })).json.items).toEqual([]);
    expect((await call('GET', '/events?after=0', { token: other.token })).json.events.filter((e: any) => e.kind.startsWith('doc.'))).toEqual([]);
  });
});
