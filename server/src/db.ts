// One small interface over three engines: Postgres (pg, when DATABASE_URL is set), SQLite built into Node (the small
// free preview host) and an embedded Postgres (PGlite, tests). Both take `$1` parameters and return plain rows.
import type { Pool, PoolClient } from 'pg';

export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs `fn` in one transaction; rolls back if it throws. */
  tx<R>(fn: (q: Db) => Promise<R>): Promise<R>;
  close(): Promise<void>;
  readonly kind: 'postgres' | 'embedded' | 'sqlite';
}

/** Render's internal address (`dpg-…-a`, no dots) has no TLS; its external address and other hosts need it. */
export const wantsSsl = (url: string) => /sslmode=require/.test(url) || (/@[^/:]+\.[^/:]+/.test(url) && !/@(localhost|127\.0\.0\.1)[:/]/.test(url));
export async function openPostgres(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const pool: Pool = new pg.Pool({ connectionString: url, max: 8, ssl: wantsSsl(url) ? { rejectUnauthorized: false } : undefined });
  const wrap = (c: Pool | PoolClient): Db['query'] => async (sql, params) => (await c.query(sql, params as unknown[])).rows;
  return {
    kind: 'postgres',
    query: wrap(pool),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const inner: Db = { kind: 'postgres', query: wrap(client), tx: (f) => f(inner), close: async () => {} };
        const r = await fn(inner);
        await client.query('COMMIT');
        return r;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** Embedded Postgres. `dir` undefined = in memory (tests); a path = files on disk (lost if the host's disk is wiped). */
export async function openEmbedded(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = dir ? new PGlite(dir) : new PGlite();
  await pg.waitReady;
  // PGlite runs one statement at a time; serialise transactions so they never interleave.
  let chain: Promise<unknown> = Promise.resolve();
  const q: Db['query'] = async (sql, params) => (await pg.query(sql, params as unknown[])).rows as never;
  return {
    kind: 'embedded',
    query: q,
    tx(fn) {
      const run = chain.then(() => pg.transaction(async (t) => {
        const inner: Db = { kind: 'embedded', query: async (sql, params) => (await t.query(sql, params as unknown[])).rows as never, tx: (f) => f(inner), close: async () => {} };
        return fn(inner);
      }));
      chain = run.catch(() => undefined);
      return run as never;
    },
    close: () => pg.close(),
  };
}

/**
 * SQLite built into Node (node:sqlite): a few MB of memory, for a small free host where embedded Postgres does not
 * fit in 512 MB. Same queries: Postgres-only syntax is translated (`$1` → `?1`, casts and `for update` dropped,
 * jsonb kept as text and parsed back for the JSON columns).
 */
const JSON_COLS = new Set(['data', 'push', 'info', 'current']);
export const toSqlite = (sql: string) => sql
  .replace(/\$(\d+)/g, '?$1')
  .replace(/::(jsonb|text|int|bigint)\b/g, '')
  .replace(/\bfor update\b/gi, '')
  .replace(/\bbigserial primary key\b/gi, 'integer primary key autoincrement')
  .replace(/\bjsonb\b/gi, 'text')
  .replace(/\btimestamptz\b/gi, 'text');
export async function openSqlite(file = ':memory:'): Promise<Db> {
  // getBuiltinModule (Node 22.3+): bundlers and the test runner leave it alone (they rewrite `node:sqlite` imports).
  const { DatabaseSync } = (process as unknown as { getBuiltinModule: (id: string) => typeof import('node:sqlite') }).getBuiltinModule('node:sqlite');
  const d = new DatabaseSync(file);
  d.exec('pragma foreign_keys = on; pragma journal_mode = wal;');
  const cache = new Map<string, ReturnType<typeof d.prepare>>();
  const inner: Db['query'] = async (sql, params = []) => {
    const s = toSqlite(sql);
    let st = cache.get(s);
    if (!st) { st = d.prepare(s); cache.set(s, st); }
    const rows = st.all(...(params as (string | number | null)[])) as Record<string, unknown>[];
    for (const r of rows) for (const k of Object.keys(r)) {
      const v = r[k];
      if (JSON_COLS.has(k) && typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) r[k] = JSON.parse(v);
    }
    return rows as never;
  };
  // One connection: a transaction's queries await, so other requests' queries wait until it ends (else they would
  // run inside it). Transactions run one at a time.
  let chain: Promise<unknown> = Promise.resolve();
  const q: Db['query'] = (sql, params) => chain.then(() => inner(sql, params));
  return {
    kind: 'sqlite',
    query: q,
    tx(fn) {
      const run = chain.then(async () => {
        d.exec('begin immediate');
        const t: Db = { kind: 'sqlite', query: inner, tx: (f) => f(t), close: async () => {} };
        try { const r = await fn(t); d.exec('commit'); return r; }
        catch (e) { d.exec('rollback'); throw e; }
      });
      chain = run.catch(() => undefined);
      return run as never;
    },
    close: async () => d.close(),
  };
}

export const SCHEMA = `
create table if not exists meta (key text primary key, value text not null);
create table if not exists stores (id text primary key, name text not null, created_at timestamptz not null);
create table if not exists users (id text primary key, phone text not null unique, name text not null default '', created_at timestamptz not null);
create table if not exists members (
  store_id text not null references stores(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  role text not null check (role in ('owner','fulfilment','finance','marketing')),
  created_at timestamptz not null,
  primary key (store_id, user_id)
);
create table if not exists invites (
  store_id text not null references stores(id) on delete cascade,
  phone text not null, role text not null check (role in ('fulfilment','finance','marketing','owner')),
  invited_by text not null, created_at timestamptz not null,
  primary key (store_id, phone)
);
create table if not exists otps (
  phone text primary key, code_hash text not null, expires_at timestamptz not null, attempts int not null default 0, created_at timestamptz not null
);
create table if not exists devices (
  id text primary key, user_id text not null references users(id) on delete cascade,
  platform text not null, label text not null default '', push jsonb, created_at timestamptz not null, last_seen timestamptz not null
);
create table if not exists sessions (
  token_hash text primary key, user_id text not null references users(id) on delete cascade,
  store_id text not null references stores(id) on delete cascade,
  device_id text not null references devices(id) on delete cascade,
  created_at timestamptz not null, last_seen timestamptz not null, expires_at timestamptz not null
);
create table if not exists docs (
  store_id text not null references stores(id) on delete cascade,
  coll text not null, key text not null, data jsonb not null, version int not null,
  updated_at timestamptz not null, updated_by text not null, device_id text,
  primary key (store_id, coll, key)
);
create table if not exists events (
  id bigserial primary key, store_id text not null references stores(id) on delete cascade,
  kind text not null, coll text, key text, version int, actor text, device_id text, at timestamptz not null, info jsonb
);
create index if not exists events_store on events (store_id, id);
create table if not exists tickets (id text primary key, session_hash text not null, expires_at timestamptz not null);
create table if not exists rate (key text primary key, count int not null, reset_at timestamptz not null);
`;

export async function migrate(db: Db): Promise<void> {
  for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await db.query(stmt);
}
