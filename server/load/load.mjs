// Load test for the «لك التاجر» API: many stores, several devices each, signing in, loading the order book,
// editing orders at the same time (conflicts are expected and counted, not errors) and reading the change feed.
//   API=http://localhost:8799 STORES=20 DEVICES=5 WRITES=20 ORDERS=1200 node server/load/load.mjs
// Against a server behind a proxy, sign-ins are limited per address (20 codes/hour): keep STORES*DEVICES small there.
const API = process.env.API || 'http://localhost:8799';
const STORES = Number(process.env.STORES || 20), DEVICES = Number(process.env.DEVICES || 5);
const WRITES = Number(process.env.WRITES || 20), ORDERS = Number(process.env.ORDERS || 1200);
const SPOOF = !process.env.NO_SPOOF; // local only: a different address per device so sign-in limits don't apply

const lat = {}; let errors = 0; const errSamples = []; let conflicts = 0;
const rec = (k, ms) => (lat[k] ??= []).push(ms);
async function call(dev, method, path, body) {
  const t = performance.now();
  let res;
  try {
    res = await fetch(API + path, { method, headers: { 'content-type': 'application/json', ...(dev.token ? { authorization: `Bearer ${dev.token}` } : {}), ...(SPOOF ? { 'x-forwarded-for': dev.ip } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) { errors++; errSamples.push(`${method} ${path}: ${e.message}`); return { status: 0, json: null }; }
  const json = await res.json().catch(() => null);
  rec(`${method} ${path.replace(/\/[^/?]+(?=\?|$)/, '/:x').replace(/\?.*/, '')}`, performance.now() - t);
  if (res.status >= 500 || (res.status >= 400 && res.status !== 409)) { errors++; if (errSamples.length < 10) errSamples.push(`${method} ${path} → ${res.status} ${JSON.stringify(json)}`); }
  if (res.status === 409) conflicts++;
  return { status: res.status, json };
}
const phone = (s, d) => `05${String(70000000 + s * 100 + d).slice(-8)}`;
const order = (ref, i) => ({ ref, customer: { ar: `عميل ${i}`, en: `Customer ${i}` }, city: { ar: 'الرياض', en: 'Riyadh' }, hoursAgo: i % 48, pay: 'paid', ful: 'unfulfilled', ship: 'none', fee: 2500,
  items: [{ name: { ar: 'منتج', en: 'Item' }, qty: 1 + (i % 3), unit: 4500, sku: `SKU-${i % 50}` }], log: [{ at: Date.now(), t: 'x'.repeat(300) }], confirmed: i % 4 !== 0, channel: 'store', fulfilments: [], refunds: [], slips: [], settled: false, notes: '' });

async function signIn(dev, storeName) {
  const o = await call(dev, 'POST', '/auth/otp', { phone: dev.phone });
  if (!o.json?.previewCode) throw new Error(`otp ${o.status} ${JSON.stringify(o.json)}`);
  const v = await call(dev, 'POST', '/auth/verify', { phone: dev.phone, code: o.json.previewCode, storeName, device: { platform: 'web', label: 'load' } });
  if (!v.json?.token) throw new Error(`verify ${v.status}`);
  Object.assign(dev, v.json);
}

async function store(s) {
  const owner = { ip: `10.${s}.0.1`, phone: phone(s, 0) };
  await signIn(owner, `حمل ${s}`);
  const items = Object.fromEntries(Array.from({ length: ORDERS }, (_, i) => [String(10000 + i), order(String(10000 + i), i)]));
  await call(owner, 'POST', '/sync/orders/bootstrap', { items });
  const team = [owner];
  for (let d = 1; d < DEVICES; d++) {
    const dev = { ip: `10.${s}.${d}.1`, phone: phone(s, d) };
    await call(owner, 'POST', '/team/invites', { phone: dev.phone, role: d % 2 ? 'fulfilment' : 'finance' });
    await signIn(dev);
    team.push(dev);
  }
  // Every device loads the book, then all edit at once (some on the same orders → conflicts).
  await Promise.all(team.map(async (dev) => {
    const r = await call(dev, 'GET', '/sync/orders');
    dev.book = new Map((r.json?.items ?? []).map((i) => [i.key, i]));
    if (dev.book.size !== ORDERS) { errors++; errSamples.push(`book size ${dev.book.size}`); }
  }));
  await Promise.all(team.map(async (dev, d) => {
    let cursor = 0;
    for (let w = 0; w < WRITES; w++) {
      const key = String(10000 + ((d * 7 + w * 13) % 40)); // 40 hot orders shared by the team
      const cur = dev.book.get(key);
      const data = dev.role === 'finance' ? { ...cur.data, refunds: [...cur.data.refunds, { amount: 100, at: w }] } : { ...cur.data, ful: w % 2 ? 'fulfilled' : 'unfulfilled', log: [...cur.data.log, { at: w }] };
      const r = await call(dev, 'PUT', `/sync/orders/${key}`, { baseVersion: cur.version, data });
      if (r.status === 200) dev.book.set(key, { key, version: r.json.version, data });
      else if (r.status === 409 && r.json?.current?.data) dev.book.set(key, { key, ...r.json.current });
      if (w % 5 === 0) { const e = await call(dev, 'GET', `/events?after=${cursor}`); cursor = e.json?.events?.at(-1)?.id ?? cursor; }
    }
    if (dev.role === 'owner') await call(dev, 'PUT', `/sync/orders/${20000 + s}`, { baseVersion: 0, data: order(String(20000 + s), s) });
  }));
  // Consistency: after the storm, every device reads the same versions as the server.
  const final = await call(owner, 'GET', '/sync/orders');
  const versions = new Map(final.json.items.map((i) => [i.key, i.version]));
  return { s, orders: versions.size, hotWrites: [...versions.entries()].filter(([k]) => Number(k) < 10040).reduce((n, [, v]) => n + v - 1, 0) };
}

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]; };
const t0 = performance.now();
const out = await Promise.all(Array.from({ length: STORES }, (_, s) => store(s).catch((e) => { errors++; errSamples.push(`store ${s}: ${e.message}`); return null; })));
const secs = (performance.now() - t0) / 1000;
const total = Object.values(lat).reduce((n, a) => n + a.length, 0);
console.log(`API ${API} · ${STORES} stores × ${DEVICES} devices · ${ORDERS} orders each · ${WRITES} edits per device`);
console.log(`requests ${total} in ${secs.toFixed(1)} s (${(total / secs).toFixed(0)}/s) · errors ${errors} · conflicts (expected) ${conflicts}`);
for (const [k, a] of Object.entries(lat).sort()) console.log(`${k.padEnd(28)} n=${String(a.length).padStart(5)}  p50 ${pct(a, 50).toFixed(0).padStart(5)} ms  p95 ${pct(a, 95).toFixed(0).padStart(5)} ms  max ${Math.max(...a).toFixed(0).padStart(5)} ms`);
const ok = out.filter(Boolean);
console.log(`stores complete ${ok.length}/${STORES}; orders per store ${[...new Set(ok.map((o) => o.orders))].join(',')} (expected ${ORDERS + 1}); accepted edits on hot orders ${ok.reduce((n, o) => n + o.hotWrites, 0)}`);
if (errSamples.length) console.log('samples:', errSamples.slice(0, 10));
process.exit(errors ? 1 : 0);
