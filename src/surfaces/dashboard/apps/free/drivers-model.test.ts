import { beforeEach, describe, expect, it } from 'vitest';
import {
  assignBlock, cashOnHand, checkOtp, covers, driverDay, driverProblems, makeOtp, moveProblem, planBulk, readToken, riyals, riyadhDayStart, settleMath,
  settleProblems, settingsProblems, signToken, suggest, DRIVER_DEFAULTS, type Delivery, type Driver, type OrderFacts,
} from './drivers-model';
import { freeAppsStore } from './registry';
import { orderAppsStore } from './checkout-apps';
import { ordersStore } from '../../../merchant/stores';
import { allOrders, total, type Order } from '../../../merchant/domain';
import { mainState, payView } from '../../../merchant/ops';
import { assignOrders, backToReady, driverMove, driversStore, linkFor, saveDriver, settleDriver, unassign, OWN_TAG, FAILED_TAG } from './drivers-store';

const dr = (id: string, name: string, cities: string[], active = true): Driver => ({ id, name, phone: `5${id.replace(/\D/g, '').padStart(8, '0')}`, cities, active, key: 1, at: 0 });
const city = (ar: string, en: string) => ({ ar, en });
const del = (p: Partial<Delivery>): Delivery => ({ id: 'DL-1', ref: '1', driverId: 'DR-1', state: 'assigned', otp: '1234', cod: 0, at: 0, events: [], wrong: 0, ...p });
const facts = (p: Partial<OrderFacts> = {}): OrderFacts => ({ ref: '1', city: city('الرياض', 'Riyadh'), cancelled: false, held: false, main: 'ready', ships: true, ...p });

describe('drivers: validation and links', () => {
  it('needs a name, a Saudi mobile (normalised, unique) and at least one city', () => {
    const list = [dr('DR-1', 'سالم', ['الرياض'])];
    expect(driverProblems({ name: 'ف', phone: '123', cities: [] }, list)).toEqual(['name', 'phone', 'cities']);
    expect(driverProblems({ name: 'فهد', phone: '٠٥٠٠٠٠٠٠٠١', cities: ['جدة'] }, list)).toEqual(['phoneTaken']);
    expect(driverProblems({ id: 'DR-1', name: 'سالم', phone: '+966 50 000 0001', cities: ['الرياض'] }, list)).toEqual([]);
    expect(driverProblems({ name: 'فهد', phone: '00966551234567', cities: ['جدة'] }, list)).toEqual([]);
  });
  it('a signed link opens only for its driver and version; paused drivers are refused', () => {
    const d = dr('DR-1', 'سالم', ['الرياض']);
    const t = signToken(d, 'secret');
    expect(readToken(t, [d], 'secret')).toEqual({ driver: d });
    expect(readToken(t, [d], 'other')).toEqual({ error: 'invalid' });
    expect(readToken(t, [{ ...d, key: 2 }], 'secret')).toEqual({ error: 'invalid' });
    expect(readToken(t.replace('DR-1', 'DR-2'), [d, dr('DR-2', 'x', ['جدة'])], 'secret')).toEqual({ error: 'invalid' });
    expect(readToken(t, [{ ...d, active: false }], 'secret')).toEqual({ error: 'inactive' });
    expect(readToken('garbage', [d], 'secret')).toEqual({ error: 'invalid' });
  });
  it('settings: load limit 1–50', () => {
    expect(settingsProblems(DRIVER_DEFAULTS)).toEqual([]);
    expect(settingsProblems({ ...DRIVER_DEFAULTS, maxLoad: 0 })).toEqual(['maxLoad']);
    expect(settingsProblems({ ...DRIVER_DEFAULTS, maxLoad: 51 })).toEqual(['maxLoad']);
  });
});

describe('drivers: who can take an order', () => {
  it('blocks cancelled, held, unpaid, nothing-to-ship, already taken, shipped and delivered orders', () => {
    expect(assignBlock(facts(), undefined)).toBeNull();
    expect(assignBlock(facts({ main: 'processing' }), undefined)).toBeNull();
    expect(assignBlock(facts({ cancelled: true }), undefined)).toBe('cancelled');
    expect(assignBlock(facts({ held: true }), undefined)).toBe('held');
    expect(assignBlock(facts({ main: 'awaitingPay' }), undefined)).toBe('unpaid');
    expect(assignBlock(facts({ ships: false }), undefined)).toBe('noShip');
    expect(assignBlock(facts(), del({ state: 'onway' }))).toBe('taken');
    expect(assignBlock(facts(), del({ state: 'returned' }))).toBeNull();
    expect(assignBlock(facts({ main: 'shipped' }), undefined)).toBe('shipped');
    expect(assignBlock(facts({ main: 'delivered' }), undefined)).toBe('delivered');
  });
  it('zone match by city prefix in either language', () => {
    expect(covers({ cities: ['الرياض'] }, city('الرياض، حي الملقا', 'Riyadh, Al Malqa'))).toBe(true);
    expect(covers({ cities: ['الرياض'] }, city('', 'Riyadh'))).toBe(true);
    expect(covers({ cities: ['جدة'] }, city('الرياض', 'Riyadh'))).toBe(false);
  });
  it('suggests the least-loaded driver in the zone, skips full and paused drivers, falls back outside the zone', () => {
    const ds = [dr('DR-1', 'أحمد', ['الرياض']), dr('DR-2', 'بدر', ['الرياض', 'جدة']), dr('DR-3', 'تركي', ['جدة'], false), dr('DR-4', 'ثامر', ['الدمام'])];
    const ryd = city('الرياض', 'Riyadh');
    expect(suggest(ryd, ds, {}, 5)).toEqual({ driverId: 'DR-1', why: 'zone' });
    expect(suggest(ryd, ds, { 'DR-1': 2 }, 5)).toEqual({ driverId: 'DR-2', why: 'zone' });
    expect(suggest(ryd, ds, { 'DR-1': 5, 'DR-2': 5 }, 5)).toEqual({ driverId: 'DR-4', why: 'other' });
    expect(suggest(city('جدة', 'Jeddah'), ds, {}, 5)).toEqual({ driverId: 'DR-2', why: 'zone' });
    expect(suggest(ryd, [ds[2]], {}, 5)).toBeNull();
  });
  it('bulk plan spreads orders by counting each pick', () => {
    const ds = [dr('DR-1', 'أحمد', ['الرياض']), dr('DR-2', 'بدر', ['الرياض'])];
    const os = ['1', '2', '3', '4'].map((ref) => ({ ref, city: city('الرياض', 'Riyadh') }));
    const p = planBulk(os, ds, [del({ driverId: 'DR-1', state: 'onway' })], 3);
    expect(Object.values(p).map((s) => s?.driverId)).toEqual(['DR-2', 'DR-1', 'DR-2', 'DR-1']);
    const full = planBulk(os, ds, [], 1);
    expect(Object.values(full).map((s) => s?.driverId ?? null)).toEqual(['DR-1', 'DR-2', null, null]);
  });
});

describe('drivers: status changes', () => {
  const live = { main: 'shipped' as const, cancelled: false, held: false };
  it('allows only the next steps', () => {
    expect(moveProblem(del({}), 'picked', { ...live, main: 'ready' })).toBeNull();
    expect(moveProblem(del({}), 'delivered', live, { proof: true })).toBe('notAllowed');
    expect(moveProblem(del({ state: 'delivered' }), 'failed', live, { reason: 'other' })).toBe('notAllowed');
    expect(moveProblem(del({ state: 'returned' }), 'onway', live)).toBe('notAllowed');
    expect(moveProblem(del({ state: 'failed' }), 'onway', live)).toBeNull();
    expect(moveProblem(del({ state: 'failed' }), 'returned', live)).toBeNull();
  });
  it('pickup needs a packed, un-held order; failing needs a reason; delivering needs proof; a cancelled order stops all', () => {
    expect(moveProblem(del({}), 'picked', { ...live, main: 'processing' })).toBe('notReady');
    expect(moveProblem(del({}), 'picked', { ...live, main: 'ready', held: true })).toBe('held');
    expect(moveProblem(del({ state: 'onway' }), 'failed', live)).toBe('reason');
    expect(moveProblem(del({ state: 'onway' }), 'delivered', live)).toBe('proof');
    expect(moveProblem(del({ state: 'onway' }), 'delivered', { ...live, cancelled: true }, { proof: true })).toBe('orderClosed');
    expect(moveProblem(del({ state: 'onway' }), 'delivered', { ...live, main: 'delivered' }, { proof: true })).toBe('orderClosed');
  });
  it('checks the code with Arabic digits, rejects bad format, locks after five wrong tries', () => {
    expect(checkOtp({ otp: '4821', wrong: 0 }, '٤٨٢١')).toBe('ok');
    expect(checkOtp({ otp: '4821', wrong: 0 }, '4822')).toBe('wrong');
    expect(checkOtp({ otp: '4821', wrong: 0 }, '48')).toBe('format');
    expect(checkOtp({ otp: '4821', wrong: 4 }, '0000')).toBe('locked');
    expect(checkOtp({ otp: '4821', wrong: 5 }, '4821')).toBe('locked');
    expect(makeOtp(() => 0.0042)).toBe('0042');
  });
});

describe('drivers: cash', () => {
  it('settlement math and its checks', () => {
    expect(settleMath(50000, 50000)).toEqual({ diff: 0, flag: 'ok' });
    expect(settleMath(50000, 45000)).toEqual({ diff: -5000, flag: 'short' });
    expect(settleMath(50000, 51000)).toEqual({ diff: 1000, flag: 'over' });
    expect(settleProblems(0, 0, '')).toEqual(['nothing']);
    expect(settleProblems(100, Number.NaN, '')).toEqual(['amount']);
    expect(settleProblems(100, 90, '')).toEqual(['note']);
    expect(settleProblems(100, 90, 'نقص فكة')).toEqual([]);
    expect(riyals('١٬٢٥٠٫٥٠'.replace('٬', ','))).toBe(125050);
    expect(riyals('1,250.5')).toBe(125050);
    expect(riyals('12.345')).toBeNaN();
  });
  it('cash on hand counts delivered, collected, unsettled deliveries of that driver; the day board counts today only', () => {
    const now = Date.parse('2026-12-15T12:00:00Z');
    const start = riyadhDayStart(now);
    expect(new Date(start).toISOString()).toBe('2026-12-14T21:00:00.000Z');
    const list = [
      del({ id: 'a', state: 'delivered', collected: 30000, cod: 30000, events: [{ state: 'delivered', at: now, by: 'x' }] }),
      del({ id: 'b', state: 'delivered', collected: 20000, settledIn: 'ST-1', events: [{ state: 'delivered', at: now, by: 'x' }] }),
      del({ id: 'c', state: 'delivered', collected: 0, events: [{ state: 'delivered', at: start - 1, by: 'x' }] }),
      del({ id: 'd', state: 'failed', cod: 15000, events: [{ state: 'failed', at: now, by: 'x' }] }),
      del({ id: 'e', state: 'delivered', collected: 9900, driverId: 'DR-2' }),
    ];
    expect(cashOnHand(list, 'DR-1')).toBe(30000);
    expect(driverDay(list, 'DR-1', start)).toEqual({ open: 1, delivered: 2, failed: 1, cash: 30000, codToCollect: 15000 });
  });
});

/* ---------- The whole flow on the real order book ---------- */

const NOW = Date.parse('2026-12-15T09:00:00Z');
const codReady = (o: Order): Order => ({ ...o, pay: 'paid', ful: 'done', ship: 'label', payment: { method: 'cod', state: 'cod_due' }, fulfilments: [{ ref: `SIM-${o.ref}-1`, loc: 'ryd', qty: o.items.map((i) => i.qty) }] });

describe('drivers: end to end on real orders', () => {
  beforeEach(() => {
    freeAppsStore.set({ drivers: { on: true, installedAt: '', settings: { proof: 'otp', maxLoad: 5 } } });
    driversStore.set({ secret: 's', drivers: [], deliveries: [], settlements: [] });
    orderAppsStore.set({});
    const base = allOrders();
    // 10482 (Riyadh) and 10481 (Jeddah) packed and cash on delivery; 10480 still being packed.
    ordersStore.set(base.map((o) => (o.ref === '10482' || o.ref === '10481' ? codReady(o) : o)));
  });
  const order = (ref: string) => ordersStore.get().find((o) => o.ref === ref)!;

  it('assigns by zone, delivers with the right code, collects cash, fails with a reason, settles with a flag', () => {
    const a = saveDriver({ name: 'سالم', phone: '0551112222', cities: ['الرياض'], active: true }, NOW);
    const b = saveDriver({ name: 'ماجد', phone: '0553334444', cities: ['جدة'], active: true }, NOW);
    expect(a.errors).toEqual([]);
    expect(saveDriver({ name: 'مكرر', phone: '+966551112222', cities: ['جدة'], active: true }).errors).toEqual(['phoneTaken']);
    const r = assignOrders(['10482', '10481', '10479'], 'suggest', NOW, () => 0.4821);
    expect(r.done).toEqual(['10482', '10481']);
    expect(r.skipped).toEqual([{ ref: '10479', why: 'unpaid' }]);
    const data = driversStore.get();
    const d1 = data.deliveries.find((d) => d.ref === '10482')!;
    const d2 = data.deliveries.find((d) => d.ref === '10481')!;
    expect([d1.driverId, d2.driverId]).toEqual([a.id, b.id]);
    expect(d1.cod).toBe(total(order('10482')));
    expect(order('10482').tags).toContain(OWN_TAG);
    expect(order('10482').notes!.at(-1)!.text).toContain('4821');
    // Assigning again is refused.
    expect(assignOrders(['10482'], b.id!, NOW).skipped).toEqual([{ ref: '10482', why: 'taken' }]);

    const t1 = linkFor(data.drivers[0]).split('/').pop()!;
    const t2 = linkFor(data.drivers[1]).split('/').pop()!;
    // The other driver cannot touch this delivery; delivering before pickup is not allowed.
    expect(driverMove(t2, d1.id, { to: 'picked' }, NOW)).toEqual({ ok: false, error: 'notYours' });
    expect(driverMove(t1, d1.id, { to: 'delivered', otp: '4821' }, NOW)).toEqual({ ok: false, error: 'notAllowed' });
    expect(driverMove(t1, d1.id, { to: 'picked' }, NOW + 1)).toEqual({ ok: true });
    expect(mainState(order('10482'))).toBe('shipped');
    expect(driverMove(t1, d1.id, { to: 'onway' }, NOW + 2)).toEqual({ ok: true });
    expect(driverMove(t1, d1.id, { to: 'delivered', otp: '1111' }, NOW + 3)).toEqual({ ok: false, error: 'otpWrong', left: 4 });
    expect(mainState(order('10482'))).toBe('shipped');
    expect(driverMove(t1, d1.id, { to: 'delivered', photo: { name: 'door.jpg' } }, NOW + 4)).toEqual({ ok: false, error: 'proof' });
    expect(driverMove(t1, d1.id, { to: 'delivered', otp: '٤٨٢١' }, NOW + 5)).toEqual({ ok: true });
    expect(mainState(order('10482'))).toBe('delivered');
    expect(payView(order('10482'))).toBe('cod_collected');
    expect(order('10482').activity!.some((x) => x.kind === 'codCollected' && x.actor === 'سالم')).toBe(true);

    expect(driverMove(t2, d2.id, { to: 'picked' }, NOW + 6)).toEqual({ ok: true });
    expect(driverMove(t2, d2.id, { to: 'failed' }, NOW + 7)).toEqual({ ok: false, error: 'reason' });
    expect(driverMove(t2, d2.id, { to: 'failed', reason: 'noAnswer', note: 'اتصلت 3 مرات' }, NOW + 8)).toEqual({ ok: true });
    expect(order('10481').tags).toContain(FAILED_TAG);
    expect(order('10481').notes!.at(-1)!.text).toContain('العميل لا يرد');
    expect(driverMove(t2, d2.id, { to: 'returned' }, NOW + 9)).toEqual({ ok: true });
    expect(mainState(order('10481'))).toBe('ready');
    expect(order('10481').tags ?? []).not.toContain(FAILED_TAG);
    // Back at the store, it can be handed out again.
    expect(assignOrders(['10481'], b.id!, NOW + 10).done).toEqual(['10481']);

    const cash = total(order('10482'));
    expect(settleDriver(a.id!, cash - 1000, '', NOW + 11).errors).toEqual(['note']);
    expect(settleDriver(a.id!, cash - 1000, 'نقص 10 ريال', NOW + 11).errors).toEqual([]);
    const st = driversStore.get().settlements[0];
    expect([st.expected, st.received, st.diff, st.refs]).toEqual([cash, cash - 1000, -1000, ['10482']]);
    expect(settleDriver(a.id!, 0, '', NOW + 12).errors).toEqual(['nothing']);
  });

  it('respects holds, pickup before packing, reset links, unassigning and the paused app', () => {
    const a = saveDriver({ name: 'سالم', phone: '0551112222', cities: ['الرياض', 'جدة', 'الدمام'], active: true }, NOW);
    orderAppsStore.set({ '10482': { ref: '10482', at: NOW, fraud: { reasons: ['cod'], state: 'held', at: NOW } } });
    freeAppsStore.set((s) => ({ ...s, fraud: { on: true, installedAt: '', settings: {} } }));
    expect(assignOrders(['10482', '10480'], a.id!, NOW).skipped).toEqual([{ ref: '10482', why: 'held' }]);
    const d = driversStore.get().deliveries[0];
    const tok = linkFor(driversStore.get().drivers[0]).split('/').pop()!;
    expect(driverMove(tok, d.id, { to: 'picked' }, NOW)).toEqual({ ok: false, error: 'notReady' });
    expect(unassign('10480', NOW)).toBe(true);
    expect(order('10480').tags ?? []).not.toContain(OWN_TAG);
    expect(unassign('10480', NOW)).toBe(false);
    // A new link stops the old one.
    resetLink();
    expect(driverMove(tok, d.id, { to: 'picked' }, NOW)).toEqual({ ok: false, error: 'link' });
    freeAppsStore.set((s) => ({ ...s, drivers: { ...s.drivers!, on: false } }));
    expect(assignOrders(['10481'], a.id!, NOW).done).toEqual([]);
    expect(driverMove(tok, d.id, { to: 'picked' }, NOW)).toEqual({ ok: false, error: 'paused' });
  });

  it('a returned parcel goes back to ready', () => {
    const o = { ...codReady(order('10482')), ship: 'transit' as const, fulfilments: [{ ref: 'X', loc: 'ryd', qty: [1], ship: 'transit' as const }] };
    expect(mainState(backToReady(o))).toBe('ready');
  });
});

function resetLink() {
  driversStore.set((x) => ({ ...x, drivers: x.drivers.map((d) => ({ ...d, key: d.key + 1 })) }));
}
