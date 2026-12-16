// Starts the API: Postgres when DATABASE_URL is set, else an in-process database (preview only: it resets when
// the host restarts, sleeps or redeploys).
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { migrate, openEmbedded, openPostgres, openSqlite } from './db';
import { vapidKeys, webPushSender } from './push';

const env = process.env;
// No DATABASE_URL: SQLite in memory (default; fits a 512 MB host) or embedded Postgres with DB_ENGINE=pglite.
const db = env.DATABASE_URL ? await openPostgres(env.DATABASE_URL)
  : env.DB_ENGINE === 'pglite' ? await openEmbedded(env.EMBEDDED_DIR || undefined)
  : await openSqlite(env.SQLITE_FILE || ':memory:');
await migrate(db);
const push = await webPushSender(await vapidKeys(db, env));
const otpMode = env.OTP_MODE === 'sms' ? 'sms' : 'preview';
if (!env.OTP_PEPPER) console.warn('OTP_PEPPER is not set: using the preview default');
const { app } = createApp({
  db, push, otpMode, pepper: env.OTP_PEPPER,
  origins: (env.ALLOWED_ORIGINS ?? 'https://lak-experience-preview.onrender.com').split(',').map((s) => s.trim()).filter(Boolean),
});
const port = Number(env.PORT ?? 8787);
serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, () => console.log(`lak api on :${port} (db: ${db.kind}, otp: ${otpMode})`));
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { void db.close().finally(() => process.exit(0)); });
