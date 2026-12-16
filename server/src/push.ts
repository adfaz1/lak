// Push delivery. Web Push (VAPID) works now in browsers and installed PWAs. Native push (FCM for Android,
// APNs for iOS) needs Firebase and Apple developer accounts: the adapters report `not_configured` until then.
import type { Db } from './db';

export interface WebPushSubscription { endpoint: string; keys: { p256dh: string; auth: string } }
export interface Notice { title: string; body: string; href: string; actions: { id: string; title: string; href: string }[]; tag: string }
export type SendResult = 'sent' | 'gone' | 'failed' | 'not_configured';
export interface PushSender {
  publicKey(): string | null;
  kinds(): string[];
  send(sub: WebPushSubscription, n: Notice): Promise<SendResult>;
}

/** VAPID keys come from the environment, else are generated once and kept in the database. */
export async function vapidKeys(db: Db, env: NodeJS.ProcessEnv): Promise<{ publicKey: string; privateKey: string }> {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY };
  const [row] = await db.query<{ value: string }>(`select value from meta where key = 'vapid'`);
  if (row) return JSON.parse(row.value);
  const { default: webpush } = await import('web-push');
  const k = webpush.generateVAPIDKeys();
  await db.query(`insert into meta (key, value) values ('vapid', $1) on conflict (key) do nothing`, [JSON.stringify(k)]);
  const [again] = await db.query<{ value: string }>(`select value from meta where key = 'vapid'`);
  return JSON.parse(again.value);
}

export async function webPushSender(keys: { publicKey: string; privateKey: string }, subject = 'mailto:preview@lak.sa'): Promise<PushSender> {
  const { default: webpush } = await import('web-push');
  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  return {
    publicKey: () => keys.publicKey,
    kinds: () => ['webpush'],
    async send(sub, n) {
      try {
        await webpush.sendNotification(sub, JSON.stringify(n), { TTL: 3600, urgency: 'high', topic: n.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || undefined });
        return 'sent';
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        return code === 404 || code === 410 ? 'gone' : 'failed';
      }
    },
  };
}

/** Placeholders for native push; they need FCM/APNs credentials the owner has not provided yet. */
export const nativeAdapters = {
  fcm: { configured: false, send: async (): Promise<SendResult> => 'not_configured' },
  apns: { configured: false, send: async (): Promise<SendResult> => 'not_configured' },
};
