// Pop-up campaigns in the online store (free app «popup», only when installed and on and the store takes orders).
// Each live campaign arms on its own rules (pages, device, new/returning, bag value, frequency, schedule) and opens on
// its trigger; when several are due, the best priority goes first, and only one overlay is ever on screen (shared guard
// with the prize wheel). Views, closes and conversions are counted from what this session really showed and did.
import { useEffect, useState } from 'react';
import { Check, Copy, Gift, Megaphone, Ticket, X } from 'lucide-react';
import { createStore } from '../../../../core/store';
import type { Route } from '../../../../core/router';
import { Button, cn, useTx } from '../../../../ds/ui';
import { couponsStore, customersStore, settingsStore } from '../../../merchant/stores';
import type { Coupon } from '../../../merchant/growth';
import { shopperView } from '../../storefront/model';
import { riyadhDate } from '../../../storefront/bridge';
import { cartStore } from '../../../storefront/state';
import { to, useS } from '../../../storefront/kit';
import { freeAppsStore, isOn } from './registry';
import { bumpLog, dueCampaigns, migratePopup, pageKind, rulesOf, signUp, signupProblems, type CampaignLog, type PopupCampaign } from './popup-model';
import { recordSignup, storeAppsLog } from './store-runtime';
import { arm, bagValue, closeOverlay, isDesktop, isReturning, markDone, notePage, openOverlay, overlayVisitStore } from './overlay-runtime';

/** Views, closes and conversions per campaign (this session's real store visits). */
export const popupCampaignLog = createStore.key('dashboard.freeApps.popupCampaigns')<CampaignLog>(() => ({}));
const bump = (id: string, k: 'views' | 'closes' | 'conversions') => popupCampaignLog.set((l) => bumpLog(l, id, k));
const gid = (id: string) => `popup:${id}`;

export function StoreWelcomePopup({ route }: { route: Route }) {
  const apps = freeAppsStore.use();
  const status = settingsStore.use().status;
  const visit = overlayVisitStore.use();
  cartStore.use();
  const [open, setOpen] = useState<string | null>(null);
  const path = route.path.join('/');
  useEffect(() => { notePage(path); }, [path]);
  const on = isOn(apps, 'popup') && shopperView(status) === 'open';
  const app = migratePopup(apps.popup?.settings);
  const now = Date.now();
  const due = on && !open ? dueCampaigns(app, {
    page: pageKind(route.path[0]), desktop: isDesktop(), returning: isReturning(), pagesThisVisit: visit.pages, cartValue: bagValue(), now, today: riyadhDate(now),
    shownAt: visit.shownAt, shownVisit: visit.shownVisit, done: visit.done,
  }) : [];
  const key = due.map((c) => `${c.id}:${JSON.stringify(rulesOf(c))}`).join('|');

  useEffect(() => {
    if (!due.length) return;
    let fired = false;
    const offs = due.map((c) => arm(rulesOf(c), () => {
      if (fired || !openOverlay(gid(c.id))) return;
      fired = true; setOpen(c.id); bump(c.id, 'views');
    }));
    return () => offs.forEach((f) => f());
  }, [key, visit.pages]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paused, removed, the campaign deleted, or the shopper moved to checkout/order/account while it is on screen: take it away and free the guard.
  const current = open ? app.campaigns.find((c) => c.id === open) : undefined;
  const allowed = pageKind(route.path[0]) !== null;
  useEffect(() => { if (open && (!on || !current?.active || !allowed)) { closeOverlay(gid(open)); setOpen(null); } }, [open, on, current?.active, allowed]);
  useEffect(() => () => { if (open) closeOverlay(gid(open)); }, [open]);

  const close = () => { if (!open) return; bump(open, 'closes'); closeOverlay(gid(open)); setOpen(null); };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    (document.querySelector('[data-free-app="popup"] input, [data-free-app="popup"] button') as HTMLElement | null)?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !current || !on) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <CampaignCard c={current} onClose={close} onConvert={(what) => { bump(current.id, 'conversions'); markDone(current.id, what); }} />
    </div>
  );
}

/** The pop-up card of one campaign; also the dashboard preview (nothing is saved or counted from the preview). */
export function CampaignCard({ c, onClose, onConvert, preview }: { c: PopupCampaign; onClose?: () => void; onConvert?: (what: string) => void; preview?: boolean }) {
  const tx = useTx();
  const { lang, m, d } = useS();
  const coupons = couponsStore.use();
  const cp = coupons.find((k) => k.code === c.coupon);
  const Icon = c.type === 'announce' ? Megaphone : c.type === 'signup' ? Gift : Ticket;
  const kicker = c.type === 'signup' ? tx(`خصم ${c.pct}٪`, `${c.pct}% off`) : c.type === 'announce' ? tx('إعلان', 'News') : cp ? offerText(cp, lang, m) : '';
  return (
    <div role="dialog" aria-modal={!preview} aria-label={c.headline[lang]} data-free-app={preview ? undefined : 'popup'} data-campaign={c.id}
      className={cn('w-full overflow-hidden border border-border bg-surface shadow-pop', preview ? 'rounded-2xl' : 'max-h-[92vh] overflow-y-auto rounded-t-3xl sm:max-w-md sm:rounded-2xl')}>
      <div className="flex items-start gap-3 bg-brand-600/10 px-5 pb-4 pt-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white"><Icon className="size-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          {kicker && <p className="text-[13px] font-semibold text-brand-700 dark:text-brand-300">{kicker}</p>}
          <h2 className="text-lg font-bold leading-snug text-fg" dir="auto">{c.headline[lang]}</h2>
          {c.body[lang] && <p className="mt-1 text-sm text-muted" dir="auto">{c.body[lang]}</p>}
        </div>
        {onClose && <button type="button" onClick={onClose} aria-label={tx('إغلاق', 'Close')} className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2"><X className="size-5" aria-hidden="true" /></button>}
      </div>
      {c.type === 'signup' && <SignupBody c={c} onClose={onClose} onConvert={onConvert} preview={preview} />}
      {c.type === 'announce' && (
        <div className="flex flex-wrap gap-2 p-5">
          {c.link && <a href={preview ? undefined : to(c.link)} aria-disabled={preview || undefined} onClick={() => { if (!preview) { onConvert?.('click'); onClose?.(); } }}
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">{c.cta[lang]}</a>}
          {onClose && <Button variant="secondary" className="h-11" onClick={onClose}>{tx('إغلاق', 'Close')}</Button>}
        </div>
      )}
      {(c.type === 'coupon' || c.type === 'exit') && <CodeBody c={c} cp={cp} onClose={onClose} onConvert={onConvert} preview={preview} d={d} m={m} />}
    </div>
  );
}

export function offerText(cp: Coupon, lang: 'ar' | 'en', m: (v: number) => string): string {
  if (cp.type === 'percent') return lang === 'ar' ? `خصم ${cp.value}٪` : `${cp.value}% off`;
  if (cp.type === 'fixed') return lang === 'ar' ? `خصم ${m(cp.value)}` : `${m(cp.value)} off`;
  if (cp.type === 'freeShip') return lang === 'ar' ? 'شحن مجاني' : 'Free shipping';
  return '';
}

function CodeBox({ code }: { code: string }) {
  const tx = useTx();
  return (
    <p className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-brand-400 bg-surface-2 px-4 py-3"><bdi dir="ltr" className="text-lg font-bold tracking-widest">{code}</bdi>
      <button type="button" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-300" onClick={() => { try { void navigator.clipboard?.writeText(code); } catch { /* copy is optional */ } }}><Copy className="size-3.5" aria-hidden="true" />{tx('انسخ', 'Copy')}</button></p>
  );
}

/** Coupon reveal (click to reveal = conversion) and exit offer (code shown; applying it = conversion). */
function CodeBody({ c, cp, onClose, onConvert, preview, d, m }: { c: PopupCampaign; cp?: Coupon; onClose?: () => void; onConvert?: (w: string) => void; preview?: boolean; d: (ms: number) => string; m: (v: number) => string }) {
  const tx = useTx();
  const [shown, setShown] = useState(c.type === 'exit');
  const [applied, setApplied] = useState(false);
  if (!cp) return <p className="p-5 text-sm text-muted">{tx('اختر كوبونًا فعّالًا لهذه النافذة.', 'Choose an active coupon for this pop-up.')}</p>;
  const apply = () => { if (preview) return; cartStore.set((x) => ({ ...x, coupon: cp.code })); setApplied(true); if (c.type === 'exit') onConvert?.('applied'); };
  return (
    <div className="space-y-3 p-5 text-sm">
      {shown ? <CodeBox code={cp.code} /> : <Button className="h-11 w-full" disabled={preview} onClick={() => { setShown(true); onConvert?.('revealed'); }}>{tx('اكشف الكود', 'Reveal the code')}</Button>}
      <p className="text-xs text-muted">{cp.ends ? `${tx('صالح حتى', 'Valid until')} ${d(Date.parse(`${cp.ends}T12:00:00Z`))}` : tx('دون تاريخ انتهاء', 'No end date')}{cp.minSpend ? ` · ${tx('لطلب من', 'on orders from')} ${m(cp.minSpend)}` : ''}</p>
      {shown && (
        <div className="flex flex-wrap gap-2">
          {applied ? <a href={to('/cart')} className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">{tx('أُضيف للحقيبة، اذهب إليها', 'Added to your bag, go to it')}</a> : <Button onClick={apply} disabled={preview}>{tx('طبّقه على حقيبتي', 'Apply to my bag')}</Button>}
          {onClose && <Button variant="secondary" onClick={onClose}>{tx('تابع التسوق', 'Keep shopping')}</Button>}
        </div>
      )}
    </div>
  );
}

/** Sign-up: email or Saudi mobile + an explicit consent tick → a single-use welcome code and a customer with that consent. */
function SignupBody({ c, onClose, onConvert, preview }: { c: PopupCampaign; onClose?: () => void; onConvert?: (w: string) => void; preview?: boolean }) {
  const tx = useTx();
  const { m, d } = useS();
  const store = settingsStore.use().store.name;
  const [contact, setContact] = useState('');
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [code, setCode] = useState<{ code: string; ends: string; repeat: boolean } | null>(null);
  const [applied, setApplied] = useState(false);
  const probs = signupProblems(c.channel, contact, consent);
  const submit = () => {
    setTried(true);
    if (preview || probs.length) return;
    const now = Date.now();
    const r = signUp({ customers: customersStore.get(), coupons: couponsStore.get(), signups: storeAppsLog.get().signups }, c, contact, now, riyadhDate(now), c.id);
    if (!r.repeat) { customersStore.set(r.customers); couponsStore.set(r.coupons); recordSignup(r.signup); onConvert?.('signup'); }
    else markDone(c.id, 'signup');
    const k = r.coupons.find((x) => x.code === r.signup.code);
    setCode({ code: r.signup.code, ends: k?.ends ?? '', repeat: r.repeat });
  };
  const apply = () => { if (!code) return; cartStore.set((x) => ({ ...x, coupon: code.code })); setApplied(true); };
  const consentText = c.channel === 'email'
    ? tx(`أوافق على استلام العروض من ${store} على بريدي، ويمكنني إلغاء الاشتراك متى شئت.`, `I agree to receive offers from ${store} by email and can unsubscribe at any time.`)
    : tx(`أوافق على استلام العروض من ${store} برسائل الجوال، ويمكنني إيقافها متى شئت.`, `I agree to receive offers from ${store} by text message and can stop them at any time.`);
  if (code) return (
    <div className="space-y-3 p-5 text-sm">
      <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"><Check className="size-4" aria-hidden="true" />{code.repeat ? tx('اشتركت من قبل، هذا كودك:', 'You already signed up. Your code:') : tx('شكرًا! كودك الترحيبي:', 'Thanks! Your welcome code:')}</p>
      <CodeBox code={code.code} />
      <p className="text-xs text-muted">{tx('لمرة واحدة', 'Single use')}{code.ends ? ` · ${tx('صالح حتى', 'valid until')} ${d(Date.parse(`${code.ends}T12:00:00Z`))}` : ''}{c.minSpend ? ` · ${tx('لطلب من', 'on orders from')} ${m(c.minSpend)}` : ''}</p>
      <div className="flex flex-wrap gap-2">
        {applied ? <a href={to('/cart')} className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white">{tx('أُضيف للحقيبة، اذهب إليها', 'Added to your bag, go to it')}</a> : <Button onClick={apply}>{tx('طبّقه على حقيبتي', 'Apply to my bag')}</Button>}
        {onClose && <Button variant="secondary" onClick={onClose}>{tx('تابع التسوق', 'Keep shopping')}</Button>}
      </div>
    </div>
  );
  return (
    <form className="space-y-3 p-5" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <label className="block space-y-1.5 text-[13px] font-semibold">
        <span>{c.channel === 'email' ? tx('بريدك الإلكتروني', 'Your email') : tx('رقم جوالك', 'Your mobile number')}</span>
        <input type={c.channel === 'email' ? 'email' : 'tel'} dir="ltr" inputMode={c.channel === 'email' ? 'email' : 'tel'} value={contact} onChange={(e) => setContact(e.target.value)} disabled={preview}
          placeholder={c.channel === 'email' ? 'name@example.com' : '05X XXX XXXX'} aria-invalid={tried && probs.includes('contact') ? true : undefined}
          className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm font-normal" />
        {tried && probs.includes('contact') && <span className="block text-xs font-medium text-red-600 dark:text-red-400">{c.channel === 'email' ? tx('اكتب بريدًا صحيحًا', 'Enter a valid email') : tx('اكتب جوالًا سعوديًا يبدأ بـ 05', 'Enter a Saudi mobile starting 05')}</span>}
      </label>
      <label className="flex items-start gap-2 text-[13px] text-muted">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={preview} className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand-600)]" />
        <span>{consentText} <a href={to('/page/privacy')} className="font-semibold text-fg underline underline-offset-2">{tx('الخصوصية', 'Privacy')}</a></span>
      </label>
      {tried && probs.includes('consent') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('الموافقة مطلوبة للحصول على الخصم', 'Consent is needed for the discount')}</p>}
      <Button type="submit" className="h-11 w-full" disabled={preview}>{tx('احصل على الخصم', 'Get my discount')}</Button>
      {onClose && <button type="button" onClick={onClose} className="w-full text-center text-xs font-medium text-muted hover:text-fg">{tx('لا، شكرًا', 'No, thanks')}</button>}
    </form>
  );
}
