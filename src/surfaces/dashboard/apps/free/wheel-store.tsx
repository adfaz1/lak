// Prize wheel in the online store (free app «wheel», only when installed and on, the store takes orders and a prize is
// left). Opens on its display rules, never together with a pop-up (shared guard). The visitor types an email or mobile
// and ticks consent; the result is drawn first (weighted, caps applied), saved, then the wheel spins to that slice.
// A win is a unique single-use coupon in the store's coupons; «apply to my bag» puts it on the bag for checkout.
import { useEffect, useRef, useState } from 'react';
import { Check, Copy, PartyPopper, X } from 'lucide-react';
import { createStore } from '../../../../core/store';
import type { Route } from '../../../../core/router';
import { Button, cn, useTx } from '../../../../ds/ui';
import { couponsStore, customersStore, settingsStore } from '../../../merchant/stores';
import { shopperView } from '../../storefront/model';
import { riyadhDate } from '../../../storefront/bridge';
import { cartStore } from '../../../storefront/state';
import { to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { eligible, pageKind } from './overlay-model';
import { bagValue, closeOverlay, isDesktop, isReturning, markDone, notePage, openOverlay, overlayVisitStore, useTrigger } from './overlay-runtime';
import { WHEEL_DEFAULTS, landingAngle, odds, prizeLeft, sliceLabel, spin, spinProblems, wonCounts, type Slice, type Spin, type WheelSettings } from './wheel-model';

export interface WheelLog { spins: Spin[]; views: number; closes: number }
/** Spins of this session's store visitors (the wheel's own record; coupons and customers live in the merchant stores). */
export const wheelLog = createStore.key('dashboard.freeApps.wheel')<WheelLog>(() => ({ spins: [], views: 0, closes: 0 }));

export function StoreWheel({ route }: { route: Route }) {
  const apps = freeAppsStore.use();
  const status = settingsStore.use().status;
  const visit = overlayVisitStore.use();
  const log = wheelLog.use();
  cartStore.use();
  const [open, setOpen] = useState(false);
  const path = route.path.join('/');
  useEffect(() => { notePage(path); }, [path]);
  const on = isOn(apps, 'wheel') && shopperView(status) === 'open';
  const s = settingsOf(apps, 'wheel', WHEEL_DEFAULTS);
  const left = prizeLeft(s.slices, wonCounts(log.spins));
  const armed = on && left && !open && eligible(s.rules, {
    page: pageKind(route.path[0]), desktop: isDesktop(), returning: isReturning(), pagesThisVisit: visit.pages, cartValue: bagValue(), now: Date.now(),
    lastShownAt: visit.shownAt.wheel, shownThisVisit: visit.shownVisit.includes('wheel'), done: !!visit.done.wheel,
  });
  useTrigger(armed, s.rules, () => { if (openOverlay('wheel')) { setOpen(true); wheelLog.set((l) => ({ ...l, views: l.views + 1 })); } }, [visit.pages]);
  // Paused, or the shopper moved to a page where the wheel never shows (checkout, order, account): take it away.
  const allowed = pageKind(route.path[0]) !== null;
  useEffect(() => { if (open && (!on || !allowed)) { closeOverlay('wheel'); setOpen(false); } }, [open, on, allowed]);
  useEffect(() => () => { if (open) closeOverlay('wheel'); }, [open]);
  const close = () => { closeOverlay('wheel'); setOpen(false); if (!overlayVisitStore.get().done.wheel) wheelLog.set((l) => ({ ...l, closes: l.closes + 1 })); };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    (document.querySelector('[data-free-app="wheel"] input') as HTMLInputElement | null)?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open || !on) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <WheelCard s={s} onClose={close} />
    </div>
  );
}

const COLORS = ['var(--color-brand-600)', 'var(--color-brand-400)', 'var(--color-brand-700)', 'var(--color-brand-300)'];
/** The wheel drawing. Slice i spans [i·seg, (i+1)·seg) clockwise from the top; the pointer sits at the top. */
export function WheelSvg({ slices, rotation, spinning, size = 280 }: { slices: Slice[]; rotation: number; spinning: boolean; size?: number }) {
  const { lang } = useS();
  const n = slices.length;
  const seg = 360 / n;
  const c = 150, r = 142;
  const pt = (deg: number, rr = r) => { const a = (deg * Math.PI) / 180; return [c + rr * Math.sin(a), c - rr * Math.cos(a)]; };
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return (
    <div className="relative mx-auto" style={{ width: size, maxWidth: '100%' }}>
      <svg viewBox="0 0 300 300" className="block h-auto w-full" role="img" aria-label={lang === 'ar' ? 'عجلة الجوائز' : 'Prize wheel'}
        style={{ transform: `rotate(${rotation}deg)`, transition: spinning && !reduce ? 'transform 4.6s cubic-bezier(0.12, 0.7, 0.12, 1)' : 'none' }}>
        <circle cx={c} cy={c} r={r + 6} fill="var(--color-surface-2)" stroke="var(--color-border)" />
        {slices.map((x, i) => {
          const [x0, y0] = pt(i * seg), [x1, y1] = pt((i + 1) * seg);
          const mid = (i + 0.5) * seg;
          const label = sliceLabel(x, lang);
          return (
            <g key={x.id}>
              <path d={`M${c},${c} L${x0},${y0} A${r},${r} 0 ${seg > 180 ? 1 : 0} 1 ${x1},${y1} Z`} fill={x.kind === 'none' ? 'var(--color-surface)' : COLORS[i % COLORS.length]} stroke="var(--color-border)" strokeWidth="1" />
              <g transform={`rotate(${mid} ${c} ${c})`}>
                <text x={c} y={c - r * 0.68} textAnchor="middle" dominantBaseline="middle" fontSize={n > 8 ? 10 : 12} fontWeight="700" fill={x.kind === 'none' ? 'var(--color-fg)' : '#fff'} style={{ fontFamily: 'inherit' }}>{label}</text>
              </g>
            </g>
          );
        })}
        <circle cx={c} cy={c} r="18" fill="var(--color-surface)" stroke="var(--color-border)" />
      </svg>
      <span aria-hidden="true" className="absolute start-1/2 top-[-6px] -translate-x-1/2 rtl:translate-x-1/2" style={{ width: 0, height: 0, borderInline: '11px solid transparent', borderTop: '20px solid var(--color-fg)' }} />
    </div>
  );
}

/** The wheel card; `preview` = the dashboard preview (nothing is saved). */
export function WheelCard({ s, onClose, preview }: { s: WheelSettings; onClose?: () => void; preview?: boolean }) {
  const tx = useTx();
  const { lang, m, d } = useS();
  const store = settingsStore.use().store.name;
  const log = wheelLog.use();
  const [contact, setContact] = useState('');
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [rot, setRot] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [res, setRes] = useState<{ spin: Spin; repeat: boolean } | null>(null);
  const [shown, setShown] = useState(false);
  const [applied, setApplied] = useState(false);
  const [noPrize, setNoPrize] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const probs = spinProblems(s.channel, contact, consent);
  const od = odds(s.slices, wonCounts(log.spins));
  const go = () => {
    setTried(true);
    if (preview || probs.length || spinning) return;
    const now = Date.now();
    const r = spin({ customers: customersStore.get(), coupons: couponsStore.get(), spins: wheelLog.get().spins }, s, contact, now, riyadhDate(now), Math.random());
    if (!r.ok) { setNoPrize(true); return; }
    // Saved before the wheel turns: a reload mid-spin cannot draw again.
    if (!r.repeat) { customersStore.set(r.customers); couponsStore.set(r.coupons); wheelLog.set((l) => ({ ...l, spins: [...l.spins, r.spin] })); }
    markDone('wheel', 'spun');
    setRes({ spin: r.spin, repeat: r.repeat });
    if (r.repeat) { setShown(true); return; }
    const idx = Math.max(0, s.slices.findIndex((x) => x.id === r.spin.slice));
    setSpinning(true);
    setRot(landingAngle(idx, s.slices.length, 6, Math.random()));
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    timer.current = window.setTimeout(() => { setSpinning(false); setShown(true); }, reduce ? 50 : 4700);
  };
  const coupon = res?.spin.code ? couponsStore.get().find((c) => c.code === res.spin.code) : undefined;
  const apply = () => { if (!res?.spin.code) return; cartStore.set((c) => ({ ...c, coupon: res.spin.code })); setApplied(true); };
  const consentText = s.channel === 'email'
    ? tx(`أوافق على استلام العروض من ${store} على بريدي، ويمكنني إلغاء الاشتراك متى شئت.`, `I agree to receive offers from ${store} by email and can unsubscribe at any time.`)
    : tx(`أوافق على استلام العروض من ${store} برسائل الجوال، ويمكنني إيقافها متى شئت.`, `I agree to receive offers from ${store} by text message and can stop them at any time.`);
  return (
    <div role="dialog" aria-modal={!preview} aria-label={s.headline[lang]} data-free-app={preview ? undefined : 'wheel'}
      className={cn('w-full overflow-hidden border border-border bg-surface shadow-pop', preview ? 'rounded-2xl' : 'max-h-[94vh] overflow-y-auto rounded-t-3xl sm:max-w-md sm:rounded-2xl')}>
      <div className="flex items-start gap-3 px-5 pt-5">
        <h2 className="min-w-0 flex-1 text-lg font-bold leading-snug text-fg" dir="auto">{s.headline[lang]}</h2>
        {onClose && <button type="button" onClick={onClose} aria-label={tx('إغلاق', 'Close')} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"><X className="size-5" aria-hidden="true" /></button>}
      </div>
      <div className="px-5 pt-3"><WheelSvg slices={s.slices} rotation={rot} spinning={spinning} size={preview ? 240 : 260} /></div>
      <div className="space-y-3 p-5 text-sm" aria-live="polite">
        {noPrize ? <p className="text-muted">{tx('نفدت الجوائز. شكرًا لاهتمامك!', 'All prizes are gone. Thanks for your interest!')}</p>
        : res && shown ? (
          res.spin.code ? (
            <>
              <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"><PartyPopper className="size-4" aria-hidden="true" />{res.repeat ? tx('لفّيت العجلة من قبل، وهذه جائزتك:', 'You spun before. Your prize:') : tx(`ربحت: ${sliceLabel(res.spin, 'ar')}`, `You won: ${sliceLabel(res.spin, 'en')}`)}</p>
              <p className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand-400 bg-surface-2 px-4 py-3"><bdi dir="ltr" className="text-lg font-bold tracking-widest" data-wheel-code="">{res.spin.code}</bdi>
                <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300" onClick={() => { try { void navigator.clipboard?.writeText(res.spin.code ?? ''); } catch { /* optional */ } }}><Copy className="size-3.5" aria-hidden="true" />{tx('انسخ', 'Copy')}</button></p>
              <p className="text-xs text-muted">{tx('لمرة واحدة', 'Single use')}{coupon?.ends ? ` · ${tx('صالح حتى', 'valid until')} ${d(Date.parse(`${coupon.ends}T12:00:00Z`))}` : ''}{coupon?.minSpend ? ` · ${tx('لطلب من', 'on orders from')} ${m(coupon.minSpend)}` : ''}{coupon && coupon.used > 0 ? ` · ${tx('استُخدم', 'used')}` : ''}</p>
              <div className="flex flex-wrap gap-2">
                {applied ? <a href={to('/cart')} className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">{tx('أُضيف للحقيبة، اذهب إليها', 'Added to your bag, go to it')}</a> : coupon && coupon.used === 0 && <Button onClick={apply}>{tx('طبّقه على حقيبتي', 'Apply to my bag')}</Button>}
                {onClose && <Button variant="secondary" onClick={onClose}>{tx('تابع التسوق', 'Keep shopping')}</Button>}
              </div>
            </>
          ) : (
            <>
              <p className="font-semibold text-fg">{res.repeat ? tx('لفّيت العجلة من قبل بهذا الحساب، والنتيجة كانت: حظ أوفر.', 'You spun before with this contact; the result was: better luck next time.') : tx('حظ أوفر المرة القادمة! شكرًا لاشتراكك.', 'Better luck next time! Thanks for subscribing.')}</p>
              {onClose && <Button variant="secondary" onClick={onClose}>{tx('تابع التسوق', 'Keep shopping')}</Button>}
            </>
          )
        ) : res ? <p className="text-center font-semibold text-muted">{tx('العجلة تدور…', 'Spinning…')}</p> : (
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); go(); }} noValidate>
            <label className="block space-y-1.5 text-[13px] font-semibold">
              <span>{s.channel === 'email' ? tx('بريدك الإلكتروني', 'Your email') : tx('رقم جوالك', 'Your mobile number')}</span>
              <input type={s.channel === 'email' ? 'email' : 'tel'} dir="ltr" inputMode={s.channel === 'email' ? 'email' : 'tel'} value={contact} onChange={(e) => setContact(e.target.value)} disabled={preview}
                placeholder={s.channel === 'email' ? 'name@example.com' : '05X XXX XXXX'} aria-invalid={tried && probs.includes('contact') ? true : undefined}
                className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm font-normal" />
              {tried && probs.includes('contact') && <span className="block text-xs font-medium text-red-600 dark:text-red-400">{s.channel === 'email' ? tx('اكتب بريدًا صحيحًا', 'Enter a valid email') : tx('اكتب جوالًا سعوديًا يبدأ بـ 05', 'Enter a Saudi mobile starting 05')}</span>}
            </label>
            <label className="flex items-start gap-2 text-[13px] text-muted">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={preview} className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand-600)]" />
              <span>{consentText} <a href={to('/page/privacy')} className="font-semibold text-fg underline underline-offset-2">{tx('الخصوصية', 'Privacy')}</a></span>
            </label>
            {tried && probs.includes('consent') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('الموافقة مطلوبة للّف', 'Consent is needed to spin')}</p>}
            <Button type="submit" className="h-11 w-full" disabled={preview}>{tx('لف العجلة', 'Spin the wheel')}</Button>
            <p className="text-center text-xs text-muted">{tx('لفة واحدة لكل بريد أو جوال.', 'One spin per email or mobile.')}{s.minSpend ? ` ${tx('الجوائز لطلب من', 'Prizes on orders from')} ${m(s.minSpend)}.` : ''}</p>
          </form>
        )}
        <details className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
          <summary className="cursor-pointer font-semibold text-fg">{tx('النسب المعلنة', 'Stated odds')}</summary>
          <ul className="mt-2 space-y-1">
            {s.slices.map((x, i) => (
              <li key={x.id} className="flex justify-between gap-2"><span>{sliceLabel(x, lang)}</span><span className="tabular-nums">{od[i].out ? tx('نفدت', 'Gone') : `${od[i].pct}${lang === 'ar' ? '٪' : '%'}`}</span></li>
            ))}
          </ul>
        </details>
        {res && shown && !res.repeat && res.spin.code && <p className="flex items-center gap-1 text-xs text-muted"><Check className="size-3.5" aria-hidden="true" />{tx('حُفظ الكود باسمك؛ يعمل في الدفع.', 'The code is saved to you and works at checkout.')}</p>}
      </div>
    </div>
  );
}
