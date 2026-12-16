// LAK merchant app service worker. It does NOT cache pages (the preview deploys often and must never serve a stale
// build); it exists so the app can be installed and can show notifications with action buttons.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const url = (e.action && data.actions && data.actions[e.action]) || data.url || '/#/m';
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find((c) => new URL(c.url).hash.startsWith('#/m'));
    if (open) { await open.focus(); open.postMessage({ type: 'lak-m-open', url, action: e.action || null, tag: e.notification.tag }); return; }
    await self.clients.openWindow(url);
  })());
});
// A push from the LAK server (phase 2): { title, body, href, actions: [{ id, title, href }], tag }.
self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data ? e.data.json() : {}; } catch { n = { title: 'لك التاجر', body: e.data ? e.data.text() : '' }; }
  const base = self.registration.scope.replace(/\/$/, '') + '/';
  const url = base + (n.href || '#/m');
  const actions = Object.fromEntries((n.actions || []).map((a) => [a.id, base + a.href]));
  e.waitUntil(self.registration.showNotification(n.title || 'لك التاجر', {
    body: n.body || '', tag: n.tag, lang: 'ar', dir: 'rtl', icon: '/m/icon-192.png', badge: '/m/icon-192.png',
    data: { url, actions }, actions: (n.actions || []).slice(0, 2).map((a) => ({ action: a.id, title: a.title })),
  }));
});
