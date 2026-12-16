// «لك التاجر» API (phase 2): phone sign-in with a one-time code, sessions per device, a team with roles the
// server enforces, synced orders (versioned, with conflict answers), a live event stream and Web Push.
// Preview only: every store holds demo data; the live merchant platform is not connected.
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { streamSSE } from 'hono/streaming';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Db } from './db';
import { canRead, canWrite, displayPhone, forbiddenOrderChanges, isColl, orderShapeErrors, isRole, newOrderNotice, normalizePhone, type Coll, type Role } from './rules';
import type { PushSender, WebPushSubscription } from './push';

export interface Deps {
  db: Db;
  now?: () => Date;
  /** 'preview' returns the code in the response (no SMS provider yet); 'sms' needs a provider. */
  otpMode?: 'preview' | 'sms';
  sendSms?: (phone: string, text: string) => Promise<void>;
  push?: PushSender;
  origins?: string[];
  pepper?: string;
}

interface Ctx { userId: string; storeId: string; role: Role; deviceId: string; tokenHash: string; phone: string }
type Env = { Variables: { ctx: Ctx; ip: string } };

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const token = (n = 32) => randomBytes(n).toString('base64url');
const id = (p: string) => `${p}_${randomBytes(9).toString('base64url')}`;
const MAX_DOC = 512 * 1024;
const OTP_TTL = 5 * 60_000;
const SESSION_TTL = 30 * 24 * 3600_000;

type Listener = ((ev: { id: number; kind: string; coll?: string; key?: string; version?: number; device?: string | null }) => void) & { userId?: string; deviceId?: string; kick?: () => void };

export function createApp(deps: Deps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const pepper = deps.pepper ?? 'lak-preview';
  const otpMode = deps.otpMode ?? 'preview';
  const hub = new Map<string, Set<Listener>>();
  const app = new Hono<Env>();

  const origins = deps.origins ?? [];
  app.use('*', cors({
    origin: (o) => (!o ? o : origins.includes(o) || /^http:\/\/localhost(:\d+)?$/.test(o) || o === 'capacitor://localhost' || o === 'https://localhost' ? o : null),
    allowHeaders: ['Authorization', 'Content-Type'], allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], maxAge: 600,
  }));
  // The client's address for limits: the LAST X-Forwarded-For entry is the one the host's proxy added; earlier entries
  // come from the client and can be forged to dodge the limits.
  app.use('*', async (c, next) => { c.set('ip', (c.req.header('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean).at(-1) || 'local'); await next(); });
  app.onError((e, c) => { console.error(e); return c.json({ error: 'server' }, 500); });

  /* ───────────── helpers ───────────── */

  /** Fixed-window counter; true while under `limit`. */
  async function allow(key: string, limit: number, windowMs: number): Promise<boolean> {
    const t = now(); const reset = new Date(t.getTime() + windowMs).toISOString();
    const [r] = await db.query<{ count: number }>(
      `insert into rate (key, count, reset_at) values ($1, 1, $2)
       on conflict (key) do update set
         count = case when rate.reset_at < $3 then 1 else rate.count + 1 end,
         reset_at = case when rate.reset_at < $3 then $2 else rate.reset_at end
       returning count`, [key, reset, t.toISOString()]);
    return Number(r.count) <= limit;
  }
  const body = async <T>(c: Context): Promise<T | null> => { try { return (await c.req.json()) as T; } catch { return null; } };
  const bad = (c: Context, error: string, status: 400 | 401 | 403 | 404 | 409 | 413 | 429 | 503 = 400, extra: object = {}) => c.json({ error, ...extra }, status);

  async function logEvent(q: Db, storeId: string, kind: string, e: { coll?: string; key?: string; version?: number; actor?: string; device?: string | null; info?: unknown }) {
    const [r] = await q.query<{ id: string }>(
      'insert into events (store_id, kind, coll, key, version, actor, device_id, at, info) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) returning id',
      [storeId, kind, e.coll ?? null, e.key ?? null, e.version ?? null, e.actor ?? null, e.device ?? null, iso(), e.info === undefined ? null : JSON.stringify(e.info)]);
    return Number(r.id);
  }
  const publish = (storeId: string, ev: Parameters<Listener>[0]) => hub.get(storeId)?.forEach((l) => { try { l(ev); } catch { /* listener gone */ } });

  /** Authenticated routes: bearer token → session → membership (the role is read fresh on every request). */
  const auth = async (c: Context<Env>, next: () => Promise<void>) => {
    const h = c.req.header('authorization') ?? '';
    const t = h.startsWith('Bearer ') ? h.slice(7) : '';
    if (!t) return bad(c, 'unauthenticated', 401);
    const th = sha(t);
    const [s] = await db.query<{ user_id: string; store_id: string; device_id: string; expires_at: string | Date; last_seen: string | Date; role: string | null; phone: string }>(
      `select s.user_id, s.store_id, s.device_id, s.expires_at, s.last_seen, m.role, u.phone
       from sessions s join users u on u.id = s.user_id left join members m on m.store_id = s.store_id and m.user_id = s.user_id
       where s.token_hash = $1`, [th]);
    if (!s || new Date(s.expires_at) < now()) return bad(c, 'unauthenticated', 401);
    if (!s.role || !isRole(s.role)) { await db.query('delete from sessions where token_hash = $1', [th]); return bad(c, 'removed_from_store', 401); }
    if (now().getTime() - new Date(s.last_seen).getTime() > 3600_000) {
      await db.query('update sessions set last_seen = $2, expires_at = $3 where token_hash = $1', [th, iso(), new Date(now().getTime() + SESSION_TTL).toISOString()]);
      await db.query('update devices set last_seen = $2 where id = $1', [s.device_id, iso()]);
    }
    c.set('ctx', { userId: s.user_id, storeId: s.store_id, role: s.role, deviceId: s.device_id, tokenHash: th, phone: s.phone });
    await next();
  };
  const ownerOnly = async (c: Context<Env>, next: () => Promise<void>) => (c.get('ctx').role === 'owner' ? next() : bad(c, 'forbidden', 403));

  /* ───────────── health ───────────── */

  app.get('/health', async (c) => { await db.query('select 1'); return c.json({ ok: true, db: db.kind, otp: otpMode, push: deps.push?.kinds() ?? [] }); });

  /* ───────────── sign in ───────────── */

  app.post('/auth/otp', async (c) => {
    const b = await body<{ phone?: string }>(c);
    const phone = normalizePhone(b?.phone);
    if (!phone) return bad(c, 'invalid_phone');
    if (!(await allow(`otp:ip:${c.get('ip')}`, 20, 3600_000))) return bad(c, 'too_many', 429);
    if (!(await allow(`otp:phone:${phone}`, 3, 10 * 60_000))) return bad(c, 'too_many', 429, { retryAfterSec: 600 });
    if (otpMode === 'sms' && !deps.sendSms) return bad(c, 'sms_unavailable', 503);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await db.query(
      `insert into otps (phone, code_hash, expires_at, attempts, created_at) values ($1,$2,$3,0,$4)
       on conflict (phone) do update set code_hash = $2, expires_at = $3, attempts = 0, created_at = $4`,
      [phone, sha(`${pepper}:${phone}:${code}`), new Date(now().getTime() + OTP_TTL).toISOString(), iso()]);
    if (otpMode === 'sms') await deps.sendSms!(phone, `رمز الدخول إلى «لك التاجر»: ${code}`);
    return c.json({ ok: true, phone: displayPhone(phone), expiresInSec: OTP_TTL / 1000, ...(otpMode === 'preview' ? { previewCode: code } : {}) });
  });

  app.post('/auth/verify', async (c) => {
    const b = await body<{ phone?: string; code?: string; device?: { platform?: string; label?: string }; storeName?: string }>(c);
    const phone = normalizePhone(b?.phone);
    const code = typeof b?.code === 'string' ? b.code.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim() : '';
    if (!phone || !/^\d{6}$/.test(code)) return bad(c, 'invalid_code');
    if (!(await allow(`verify:ip:${c.get('ip')}`, 60, 3600_000))) return bad(c, 'too_many', 429);
    const [o] = await db.query<{ code_hash: string; expires_at: string | Date; attempts: number }>('select code_hash, expires_at, attempts from otps where phone = $1', [phone]);
    if (!o || new Date(o.expires_at) < now()) return bad(c, 'code_expired');
    if (o.attempts >= 5) return bad(c, 'too_many_attempts', 429);
    const a = Buffer.from(o.code_hash); const e = Buffer.from(sha(`${pepper}:${phone}:${code}`));
    if (a.length !== e.length || !timingSafeEqual(a, e)) {
      await db.query('update otps set attempts = attempts + 1 where phone = $1', [phone]);
      return bad(c, 'wrong_code', 400, { attemptsLeft: Math.max(0, 4 - o.attempts) });
    }
    const platform = ['ios', 'android', 'web'].includes(String(b?.device?.platform)) ? String(b!.device!.platform) : 'web';
    const label = String(b?.device?.label ?? '').slice(0, 60);
    const storeName = String(b?.storeName ?? '').trim().slice(0, 60) || 'متجري';
    const t = token();
    const out = await db.tx(async (q) => {
      await q.query('delete from otps where phone = $1', [phone]);
      let [u] = await q.query<{ id: string; name: string }>('select id, name from users where phone = $1', [phone]);
      if (!u) { u = { id: id('u'), name: '' }; await q.query('insert into users (id, phone, name, created_at) values ($1,$2,$3,$4)', [u.id, phone, '', iso()]); }
      // An invitation wins over creating a store; otherwise the first store the person belongs to; else a new store.
      const inv = await q.query<{ store_id: string; role: Role }>('select store_id, role from invites where phone = $1 order by created_at limit 1', [phone]);
      for (const i of inv) {
        await q.query('insert into members (store_id, user_id, role, created_at) values ($1,$2,$3,$4) on conflict (store_id, user_id) do update set role = $3', [i.store_id, u.id, i.role, iso()]);
        await q.query('delete from invites where store_id = $1 and phone = $2', [i.store_id, phone]);
        await logEvent(q, i.store_id, 'team.joined', { actor: u.id, info: { phone: displayPhone(phone), role: i.role } });
      }
      let [m] = await q.query<{ store_id: string; role: Role }>(
        inv.length ? 'select store_id, role from members where user_id = $1 and store_id = $2' : 'select store_id, role from members where user_id = $1 order by created_at limit 1',
        inv.length ? [u.id, inv[0].store_id] : [u.id]);
      let created = false;
      if (!m) {
        const sid = id('s');
        await q.query('insert into stores (id, name, created_at) values ($1,$2,$3)', [sid, storeName, iso()]);
        await q.query('insert into members (store_id, user_id, role, created_at) values ($1,$2,$3,$4)', [sid, u.id, 'owner', iso()]);
        m = { store_id: sid, role: 'owner' }; created = true;
      }
      const did = id('d');
      await q.query('insert into devices (id, user_id, platform, label, created_at, last_seen) values ($1,$2,$3,$4,$5,$5)', [did, u.id, platform, label, iso()]);
      await q.query('insert into sessions (token_hash, user_id, store_id, device_id, created_at, last_seen, expires_at) values ($1,$2,$3,$4,$5,$5,$6)',
        [sha(t), u.id, m.store_id, did, iso(), new Date(now().getTime() + SESSION_TTL).toISOString()]);
      const [{ n }] = await q.query<{ n: string }>(`select count(*)::text as n from docs where store_id = $1 and coll = 'orders'`, [m.store_id]);
      return { userId: u.id, storeId: m.store_id, role: m.role, deviceId: did, created, empty: Number(n) === 0, joined: inv.length > 0 };
    });
    return c.json({ token: t, ...out });
  });

  app.post('/auth/logout', auth, async (c) => {
    const { tokenHash, deviceId } = c.get('ctx');
    await db.query('delete from sessions where token_hash = $1', [tokenHash]);
    await db.query('delete from devices where id = $1 and not exists (select 1 from sessions where device_id = $1)', [deviceId]);
    return c.json({ ok: true });
  });

  /* ───────────── me, store, team ───────────── */

  app.get('/me', auth, async (c) => {
    const x = c.get('ctx');
    const [u] = await db.query<{ name: string; phone: string }>('select name, phone from users where id = $1', [x.userId]);
    const [s] = await db.query<{ id: string; name: string }>('select id, name from stores where id = $1', [x.storeId]);
    const devices = await db.query<{ id: string; platform: string; label: string; last_seen: string; push: unknown }>(
      'select id, platform, label, last_seen, (push is not null) as push from devices where user_id = $1 order by last_seen desc', [x.userId]);
    return c.json({ user: { id: x.userId, name: u.name, phone: displayPhone(u.phone) }, store: s, role: x.role, deviceId: x.deviceId, devices: devices.map((d) => ({ ...d, push: !!d.push })) });
  });
  app.patch('/me', auth, async (c) => {
    const b = await body<{ name?: string }>(c);
    const name = String(b?.name ?? '').trim().slice(0, 60);
    if (!name) return bad(c, 'invalid_name');
    await db.query('update users set name = $2 where id = $1', [c.get('ctx').userId, name]);
    return c.json({ ok: true });
  });
  app.patch('/store', auth, ownerOnly, async (c) => {
    const b = await body<{ name?: string }>(c);
    const name = String(b?.name ?? '').trim().slice(0, 60);
    if (!name) return bad(c, 'invalid_name');
    await db.query('update stores set name = $2 where id = $1', [c.get('ctx').storeId, name]);
    return c.json({ ok: true });
  });
  app.delete('/devices/:id', auth, async (c) => {
    const x = c.get('ctx');
    const r = await db.query('delete from devices where id = $1 and user_id = $2 returning id', [c.req.param('id'), x.userId]);
    // Its sessions went with it: close that device's live streams so its app finds out now, not at its next request.
    if (r.length) for (const set of hub.values()) set.forEach((l) => { if (l.deviceId === c.req.param('id')) l.kick?.(); });
    return r.length ? c.json({ ok: true, signedOutThisDevice: c.req.param('id') === x.deviceId }) : bad(c, 'not_found', 404);
  });

  app.get('/team', auth, async (c) => {
    const x = c.get('ctx');
    const members = await db.query<{ user_id: string; role: Role; name: string; phone: string }>(
      'select m.user_id, m.role, u.name, u.phone from members m join users u on u.id = m.user_id where m.store_id = $1 order by m.created_at', [x.storeId]);
    const invites = x.role === 'owner' ? await db.query<{ phone: string; role: Role; created_at: string }>('select phone, role, created_at from invites where store_id = $1 order by created_at', [x.storeId]) : [];
    return c.json({
      members: members.map((m) => ({ userId: m.user_id, role: m.role, name: m.name, phone: x.role === 'owner' || m.user_id === x.userId ? displayPhone(m.phone) : null, you: m.user_id === x.userId })),
      invites: invites.map((i) => ({ phone: displayPhone(i.phone), role: i.role, at: i.created_at })),
    });
  });
  app.post('/team/invites', auth, ownerOnly, async (c) => {
    const x = c.get('ctx');
    const b = await body<{ phone?: string; role?: string }>(c);
    const phone = normalizePhone(b?.phone);
    if (!phone) return bad(c, 'invalid_phone');
    if (!isRole(b?.role)) return bad(c, 'invalid_role');
    if (!(await allow(`invite:${x.storeId}`, 30, 24 * 3600_000))) return bad(c, 'too_many', 429);
    const [member] = await db.query<{ user_id: string }>('select m.user_id from members m join users u on u.id = m.user_id where m.store_id = $1 and u.phone = $2', [x.storeId, phone]);
    if (member) return bad(c, 'already_member', 409);
    await db.query(`insert into invites (store_id, phone, role, invited_by, created_at) values ($1,$2,$3,$4,$5)
      on conflict (store_id, phone) do update set role = $3, invited_by = $4, created_at = $5`, [x.storeId, phone, b!.role, x.userId, iso()]);
    await logEvent(db, x.storeId, 'team.invited', { actor: x.userId, info: { phone: displayPhone(phone), role: b!.role } });
    return c.json({ ok: true, phone: displayPhone(phone) });
  });
  app.delete('/team/invites/:phone', auth, ownerOnly, async (c) => {
    const phone = normalizePhone(c.req.param('phone'));
    if (!phone) return bad(c, 'invalid_phone');
    await db.query('delete from invites where store_id = $1 and phone = $2', [c.get('ctx').storeId, phone]);
    return c.json({ ok: true });
  });
  app.patch('/team/members/:userId', auth, ownerOnly, async (c) => {
    const x = c.get('ctx'); const uid = c.req.param('userId');
    const b = await body<{ role?: string }>(c);
    if (!isRole(b?.role)) return bad(c, 'invalid_role');
    if (uid === x.userId) return bad(c, 'cannot_change_self', 409);
    const r = await db.query('update members set role = $3 where store_id = $1 and user_id = $2 returning user_id', [x.storeId, uid, b!.role]);
    if (!r.length) return bad(c, 'not_found', 404);
    await logEvent(db, x.storeId, 'team.role', { actor: x.userId, info: { userId: uid, role: b!.role } });
    return c.json({ ok: true });
  });
  app.delete('/team/members/:userId', auth, ownerOnly, async (c) => {
    const x = c.get('ctx'); const uid = c.req.param('userId');
    if (uid === x.userId) return bad(c, 'cannot_remove_self', 409);
    const r = await db.query('delete from members where store_id = $1 and user_id = $2 returning user_id', [x.storeId, uid]);
    if (!r.length) return bad(c, 'not_found', 404);
    // Their sessions in this store end at once (the auth check also refuses them from the next request).
    // Their sessions stay until their next request, which is refused as «removed_from_store» (so their app can say why)
    // and deletes the session. Their open live streams close now.
    hub.get(x.storeId)?.forEach((l) => { if (l.userId === uid) l.kick?.(); });
    await logEvent(db, x.storeId, 'team.removed', { actor: x.userId, info: { userId: uid } });
    return c.json({ ok: true });
  });

  /* ───────────── sync ───────────── */

  app.get('/sync/:coll', auth, async (c) => {
    const x = c.get('ctx'); const coll = c.req.param('coll');
    if (!isColl(coll)) return bad(c, 'not_found', 404);
    if (!canRead(x.role, coll)) return bad(c, 'forbidden', 403);
    const [{ last }] = await db.query<{ last: string | null }>('select max(id)::text as last from events where store_id = $1', [x.storeId]);
    const rows = await db.query<{ key: string; version: number; data: unknown }>('select key, version, data from docs where store_id = $1 and coll = $2', [x.storeId, coll]);
    return c.json({ items: rows.map((r) => ({ key: r.key, version: Number(r.version), data: r.data })), cursor: Number(last ?? 0) });
  });

  app.get('/sync/:coll/:key', auth, async (c) => {
    const x = c.get('ctx'); const coll = c.req.param('coll');
    if (!isColl(coll)) return bad(c, 'not_found', 404);
    if (!canRead(x.role, coll)) return bad(c, 'forbidden', 403);
    const [r] = await db.query<{ version: number; data: unknown }>('select version, data from docs where store_id = $1 and coll = $2 and key = $3', [x.storeId, coll, c.req.param('key')]);
    return r ? c.json({ key: c.req.param('key'), version: Number(r.version), data: r.data }) : bad(c, 'not_found', 404);
  });

  app.post('/sync/:coll/bootstrap', auth, ownerOnly, async (c) => {
    const x = c.get('ctx'); const coll = c.req.param('coll');
    if (!isColl(coll)) return bad(c, 'not_found', 404);
    const raw = await c.req.text();
    if (raw.length > 8 * 1024 * 1024) return bad(c, 'too_large', 413);
    let b: { items?: Record<string, unknown> } | null = null; try { b = JSON.parse(raw); } catch { /* bad */ }
    const items = b?.items && typeof b.items === 'object' ? Object.entries(b.items) : null;
    if (!items || items.length > 5000) return bad(c, 'invalid');
    const done = await db.tx(async (q) => {
      const [{ n }] = await q.query<{ n: string }>('select count(*)::text as n from docs where store_id = $1 and coll = $2', [x.storeId, coll]);
      if (Number(n) > 0) return false;
      // 200 rows per statement (a single insert per order took seconds for a full book).
      const rows = items.filter(([k, v]) => typeof k === 'string' && k && k.length <= 80 && v !== null && typeof v === 'object' && !Array.isArray(v) && (coll !== 'orders' || !orderShapeErrors(v as Record<string, unknown>, k).length));
      for (let i = 0; i < rows.length; i += 200) {
        const part = rows.slice(i, i + 200);
        const params: unknown[] = [x.storeId, coll, iso(), x.userId, x.deviceId];
        const values = part.map(([k, v]) => { params.push(k, JSON.stringify(v)); const n = params.length; return `($1,$2,$${n - 1},$${n}::jsonb,1,$3,$4,$5)`; });
        await q.query(`insert into docs (store_id, coll, key, data, version, updated_at, updated_by, device_id) values ${values.join(',')}`, params);
      }
      await logEvent(q, x.storeId, 'sync.bootstrap', { coll, actor: x.userId, device: x.deviceId, info: { count: items.length } });
      return rows.length;
    });
    // Orders a phone could not show are left out (and counted) rather than failing the whole book.
    return done !== false ? c.json({ ok: true, count: done, skipped: items.length - done }) : bad(c, 'not_empty', 409);
  });

  app.put('/sync/:coll/:key', auth, async (c) => {
    const x = c.get('ctx'); const coll = c.req.param('coll'); const key = c.req.param('key');
    if (!isColl(coll)) return bad(c, 'not_found', 404);
    if (!canWrite(x.role, coll)) return bad(c, 'forbidden', 403);
    if (!key || key.length > 80) return bad(c, 'invalid_key');
    const raw = await c.req.text();
    if (raw.length > MAX_DOC) return bad(c, 'too_large', 413);
    let b: { baseVersion?: number; data?: Record<string, unknown> } | null = null; try { b = JSON.parse(raw); } catch { /* bad */ }
    if (!b || typeof b.baseVersion !== 'number' || !b.data || typeof b.data !== 'object' || Array.isArray(b.data)) return bad(c, 'invalid');
    if (coll === 'orders' && b.data.ref !== key) return bad(c, 'invalid_key');
    if (coll === 'orders') { const f = orderShapeErrors(b.data, key); if (f.length) return c.json({ error: 'invalid_order', fields: f }, 400); }
    const data = b.data;
    const res = await db.tx(async (q) => {
      const [cur] = await q.query<{ version: number; data: Record<string, unknown> }>('select version, data from docs where store_id = $1 and coll = $2 and key = $3 for update', [x.storeId, coll, key]);
      const curV = cur ? Number(cur.version) : 0;
      if (curV !== b!.baseVersion) return { conflict: { version: curV, data: cur?.data ?? null } };
      if (coll === 'orders') {
        const f = forbiddenOrderChanges(x.role, cur?.data ?? null, data);
        if (f.length) return { forbidden: f };
      }
      const v = curV + 1;
      if (cur) await q.query('update docs set data = $4::jsonb, version = $5, updated_at = $6, updated_by = $7, device_id = $8 where store_id = $1 and coll = $2 and key = $3', [x.storeId, coll, key, JSON.stringify(data), v, iso(), x.userId, x.deviceId]);
      else await q.query('insert into docs (store_id, coll, key, data, version, updated_at, updated_by, device_id) values ($1,$2,$3,$4::jsonb,$5,$6,$7,$8)', [x.storeId, coll, key, JSON.stringify(data), v, iso(), x.userId, x.deviceId]);
      const kind = cur ? 'doc.updated' : 'doc.created';
      const evId = await logEvent(q, x.storeId, kind, { coll, key, version: v, actor: x.userId, device: x.deviceId });
      return { version: v, evId, kind };
    });
    if ('conflict' in res) return bad(c, 'conflict', 409, { current: res.conflict });
    if ('forbidden' in res) return bad(c, 'forbidden_fields', 403, { fields: res.forbidden });
    publish(x.storeId, { id: res.evId, kind: res.kind, coll, key, version: res.version, device: x.deviceId });
    if (res.kind === 'doc.created' && coll === 'orders') void notifyNewOrder(x.storeId, data, x.deviceId);
    return c.json({ ok: true, version: res.version });
  });

  /* ───────────── live events ───────────── */

  async function eventsAfter(storeId: string, after: number) {
    const rows = await db.query<{ id: string; kind: string; coll: string | null; key: string | null; version: number | null; device_id: string | null }>(
      `select id::text as id, kind, coll, key, version, device_id from events where store_id = $1 and events.id > $2 order by events.id limit 500`, [storeId, after]);
    return rows.map((r) => ({ id: Number(r.id), kind: r.kind, coll: r.coll ?? undefined, key: r.key ?? undefined, version: r.version ?? undefined, device: r.device_id }));
  }
  /** Catch-up and fallback (polling) for clients that can't hold a stream open. */
  app.get('/events', auth, async (c) => c.json({ events: await eventsAfter(c.get('ctx').storeId, Number(c.req.query('after') ?? 0) || 0) }));
  /** EventSource can't send headers: a single-use ticket (60 s) opens the stream. */
  app.post('/events/ticket', auth, async (c) => {
    const t = token(18);
    await db.query('insert into tickets (id, session_hash, expires_at) values ($1,$2,$3)', [t, c.get('ctx').tokenHash, new Date(now().getTime() + 60_000).toISOString()]);
    await db.query('delete from tickets where expires_at < $1', [iso()]);
    return c.json({ ticket: t });
  });
  app.get('/events/stream', async (c) => {
    const t = c.req.query('ticket') ?? '';
    const [tk] = await db.query<{ session_hash: string; expires_at: string | Date }>('delete from tickets where id = $1 returning session_hash, expires_at', [t]);
    if (!tk || new Date(tk.expires_at) < now()) return bad(c, 'unauthenticated', 401);
    const [s] = await db.query<{ store_id: string; user_id: string; device_id: string; role: string | null }>('select s.store_id, s.user_id, s.device_id, m.role from sessions s left join members m on m.store_id = s.store_id and m.user_id = s.user_id where s.token_hash = $1', [tk.session_hash]);
    if (!s?.role) return bad(c, 'unauthenticated', 401);
    const storeId = s.store_id;
    const after = Number(c.req.query('after') ?? c.req.header('last-event-id') ?? 0) || 0;
    return streamSSE(c, async (stream) => {
      const queue: Parameters<Listener>[0][] = [];
      let wake: (() => void) | null = null;
      let kicked = false;
      const l: Listener = Object.assign((ev: Parameters<Listener>[0]) => { queue.push(ev); wake?.(); }, { userId: s.user_id, deviceId: s.device_id, kick: () => { kicked = true; wake?.(); } });
      if (!hub.has(storeId)) hub.set(storeId, new Set());
      hub.get(storeId)!.add(l);
      stream.onAbort(() => { hub.get(storeId)?.delete(l); wake?.(); });
      for (const ev of await eventsAfter(storeId, after)) await stream.writeSSE({ id: String(ev.id), event: 'change', data: JSON.stringify(ev) });
      await stream.writeSSE({ event: 'ready', data: '{}' });
      while (!stream.aborted && !kicked) {
        if (!queue.length) await Promise.race([new Promise<void>((r) => { wake = r; }), stream.sleep(25_000)]);
        wake = null;
        if (stream.aborted || kicked) break;
        if (!queue.length) { await stream.writeSSE({ event: 'ping', data: '{}' }); continue; }
        while (queue.length) { const ev = queue.shift()!; await stream.writeSSE({ id: String(ev.id), event: 'change', data: JSON.stringify(ev) }); }
      }
      hub.get(storeId)?.delete(l);
    });
  });

  /* ───────────── push ───────────── */

  app.get('/push/key', (c) => c.json({ webpush: deps.push?.publicKey() ?? null, kinds: deps.push?.kinds() ?? [] }));
  app.post('/push/subscribe', auth, async (c) => {
    const b = await body<{ kind?: string; subscription?: WebPushSubscription }>(c);
    const s = b?.subscription;
    if (b?.kind !== 'webpush' || !s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) return bad(c, 'invalid');
    await db.query('update devices set push = $2::jsonb where id = $1', [c.get('ctx').deviceId, JSON.stringify({ kind: 'webpush', subscription: s })]);
    return c.json({ ok: true });
  });
  app.delete('/push/subscribe', auth, async (c) => { await db.query('update devices set push = null where id = $1', [c.get('ctx').deviceId]); return c.json({ ok: true }); });
  app.post('/push/test', auth, async (c) => {
    const x = c.get('ctx');
    if (!(await allow(`pushtest:${x.deviceId}`, 5, 10 * 60_000))) return bad(c, 'too_many', 429);
    const [d] = await db.query<{ push: { kind: string; subscription: WebPushSubscription } | null }>('select push from devices where id = $1', [x.deviceId]);
    if (!d?.push || !deps.push) return bad(c, 'not_subscribed', 409);
    const r = await deps.push.send(d.push.subscription, { title: 'تجربة إشعار «لك التاجر»', body: 'وصل الإشعار من الخادم إلى هذا الجهاز ✓', href: '#/m/alerts', actions: [], tag: 'test' });
    if (r === 'gone') await db.query('update devices set push = null where id = $1', [x.deviceId]);
    return c.json({ ok: r === 'sent', result: r });
  });

  /** A new order reaches every other device of the team that can see orders (money hidden for fulfilment). */
  async function notifyNewOrder(storeId: string, order: Record<string, unknown>, fromDevice: string) {
    if (!deps.push) return;
    const rows = await db.query<{ id: string; push: { subscription: WebPushSubscription }; role: Role }>(
      `select d.id, d.push, m.role from devices d join members m on m.user_id = d.user_id and m.store_id = $1
       where d.push is not null and d.id <> $2 and exists (select 1 from sessions s where s.device_id = d.id and s.store_id = $1)`, [storeId, fromDevice]);
    await Promise.all(rows.filter((r) => canRead(r.role, 'orders')).map(async (r) => {
      const res = await deps.push!.send(r.push.subscription, newOrderNotice(order, r.role)).catch(() => 'failed' as const);
      if (res === 'gone') await db.query('update devices set push = null where id = $1', [r.id]);
    }));
  }

  return { app, hub, notifyNewOrder };
}

export type { Coll };
