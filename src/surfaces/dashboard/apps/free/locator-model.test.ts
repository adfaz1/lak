import { describe, expect, it } from 'vitest';
import { SA_WEEK, branchErrors, byDistance, directionsUrl, distanceKm, openState, parseCoords, riyadhNow, type Branch } from './locator-model';

// 2026-12-15 is a Tuesday. Riyadh = UTC+3.
const at = (iso: string) => Date.parse(`${iso}+03:00`);

describe('coordinates from what the merchant pastes', () => {
  it('plain pairs, Arabic digits and comma', () => {
    expect(parseCoords('24.7136, 46.6753')).toEqual({ lat: 24.7136, lng: 46.6753 });
    expect(parseCoords('٢٤٫٧١٣٦، ٤٦٫٦٧٥٣')).toEqual({ lat: 24.7136, lng: 46.6753 });
    expect(parseCoords('(21.5433 39.1728)')).toEqual({ lat: 21.5433, lng: 39.1728 });
  });
  it('prefers the place pin over the map centre', () => {
    const u = 'https://www.google.com/maps/place/Kingdom+Centre/@24.711,46.674,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d24.7113!4d46.6744';
    expect(parseCoords(u)).toEqual({ lat: 24.7113, lng: 46.6744 });
  });
  it('@lat,lng and query parameters', () => {
    expect(parseCoords('https://www.google.com/maps/@26.4207,50.0888,15z')).toEqual({ lat: 26.4207, lng: 50.0888 });
    expect(parseCoords('https://maps.google.com/?q=21.4225,39.8262')).toEqual({ lat: 21.4225, lng: 39.8262 });
    expect(parseCoords('https://www.google.com/maps/search/?api=1&query=24.5,46.6')).toEqual({ lat: 24.5, lng: 46.6 });
    expect(parseCoords('google.com/maps?ll=24.1,46.2')).toEqual({ lat: 24.1, lng: 46.2 });
  });
  it('short links and nonsense are explained, not guessed', () => {
    expect(parseCoords('https://maps.app.goo.gl/AbCd123')).toEqual({ error: 'short' });
    expect(parseCoords('https://goo.gl/maps/xyz')).toEqual({ error: 'short' });
    expect(parseCoords('الرياض')).toEqual({ error: 'notFound' });
    expect(parseCoords('')).toEqual({ error: 'empty' });
    expect(parseCoords('124.5, 46.6')).toEqual({ error: 'range' });
  });
});

describe('open now in Riyadh', () => {
  const week = SA_WEEK('09:00', '22:00');
  it('reads Riyadh time whatever the machine’s zone', () => expect(riyadhNow(at('2026-12-15T00:30'))).toEqual({ day: 2, min: 30 }));
  it('open in hours, closed after, next opening', () => {
    expect(openState(week, at('2026-12-15T10:00'))).toEqual({ open: true, closesAt: '22:00' });
    expect(openState(week, at('2026-12-15T23:00'))).toEqual({ open: false, opensAt: { day: 3, time: '09:00' } });
    expect(openState(week, at('2026-12-15T07:00'))).toEqual({ open: false, opensAt: { day: 2, time: '09:00' } });
  });
  it('Friday afternoon shift', () => {
    expect(openState(week, at('2026-12-18T11:00'))).toEqual({ open: false, opensAt: { day: 5, time: '16:00' } });
    expect(openState(week, at('2026-12-18T17:00')).open).toBe(true);
  });
  it('split shifts and past-midnight hours', () => {
    const w = [0, 1, 2, 3, 4, 5, 6].map(() => [{ open: '09:00', close: '12:00' }, { open: '16:00', close: '02:00' }]);
    expect(openState(w, at('2026-12-15T13:00'))).toEqual({ open: false, opensAt: { day: 2, time: '16:00' } });
    expect(openState(w, at('2026-12-15T23:30'))).toEqual({ open: true, closesAt: '02:00' });
    expect(openState(w, at('2026-12-16T01:30'))).toEqual({ open: true, closesAt: '02:00' }); // Monday's late shift, now Wednesday 01:30
    expect(openState(w, at('2026-12-16T03:00')).open).toBe(false);
  });
  it('a closed day is skipped; never open = null', () => {
    const w = SA_WEEK('09:00', '22:00', []);
    expect(openState(w, at('2026-12-18T10:00'))).toEqual({ open: false, opensAt: { day: 6, time: '09:00' } });
    expect(openState([[], [], [], [], [], [], []], at('2026-12-15T10:00'))).toEqual({ open: false, opensAt: null });
  });
});

describe('distance and directions', () => {
  const riyadh = { lat: 24.7136, lng: 46.6753 };
  const jeddah = { lat: 21.5433, lng: 39.1728 };
  it('haversine Riyadh–Jeddah ≈ 846 km', () => expect(Math.round(distanceKm(riyadh, jeddah))).toBeGreaterThan(840));
  it('zero for the same point', () => expect(distanceKm(riyadh, riyadh)).toBe(0));
  it('sorts nearest first and skips branches without coordinates', () => {
    const list = [{ id: 'j', ...jeddah }, { id: 'r', ...riyadh }, { id: 'x', lat: null, lng: null }];
    expect(byDistance(list, { lat: 24.8, lng: 46.7 }).map((b) => b.id)).toEqual(['r', 'j']);
  });
  it('directions URL', () => {
    expect(directionsUrl({ lat: 24.7, lng: 46.6, name: 'a', address: '', city: '' })).toBe('https://www.google.com/maps/dir/?api=1&destination=24.7%2C46.6');
    expect(directionsUrl({ lat: null, lng: null, name: 'فرع العليا', address: 'طريق الملك فهد', city: 'الرياض' })).toContain('destination=%D9%81');
  });
});

describe('branch validation', () => {
  const b = (p: Partial<Branch> = {}): Branch => ({ id: 'BR-1', name: 'العليا', city: 'الرياض', district: '', address: '', lat: 24.7, lng: 46.6, phone: '', hours: SA_WEEK(), pickup: false, active: true, ...p });
  it('ok', () => expect(branchErrors(b(), [], [])).toEqual([]));
  it('catches problems', () => {
    expect(branchErrors(b({ name: ' ' }), [], [])).toContain('name');
    expect(branchErrors(b({ id: 'BR-2' }), [b()], [])).toContain('taken');
    expect(branchErrors(b({ lat: 24, lng: null }), [], [])).toContain('coords');
    expect(branchErrors(b({ phone: 'abc' }), [], [])).toContain('phone');
    expect(branchErrors(b({ phone: '٠٥٥ ١٢٣ ٤٥٦٧' }), [], [])).toEqual([]);
    expect(branchErrors(b({ hours: SA_WEEK('25:00', '22:00') }), [], [])).toContain('hours');
    expect(branchErrors(b({ loc: 'gone' }), [], ['ryd'])).toContain('loc');
  });
});

describe('pickup connected to checkout', () => {
  it('needs an active pickup method AND a location that allows pickup', async () => {
    const { checkoutPickupLocs } = await import('./locator-model');
    const m = [{ on: true, cat: 'pickup', pickupLoc: 'ryd' }, { on: false, cat: 'pickup', pickupLoc: 'jed' }, { on: true, cat: 'standard' }];
    expect([...checkoutPickupLocs(m, [{ id: 'ryd', active: true, pickup: true }, { id: 'jed', active: true, pickup: true }])]).toEqual(['ryd']);
    expect([...checkoutPickupLocs(m, [{ id: 'ryd', active: true, pickup: false }])]).toEqual([]);
  });
});
