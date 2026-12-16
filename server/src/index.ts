// Starts the API: Postgres when DATABASE_URL is set, else an embedded database (preview only: it resets when
// the host restarts or redeploys).
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { migrate, openEmbedded, openPostgres } from './db';
import { vapidKeys, webPushSender } from './push';

const env = process.env;
const db = env.DATABASE_URL ? await openPostgres(env.DATABASE_URL) : await openEmbedded(env.EMBEDDED_DIR || undefined);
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
