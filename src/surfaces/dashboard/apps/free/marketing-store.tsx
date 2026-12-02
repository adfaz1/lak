// Store side of the marketing & messages free apps. Each piece renders only when its app is installed and on:
// `/store/faq` and product-page FAQs (faq), `/store/links` (linkbio), `/store/review/<token>` (reviewask),
// `/store/refer` and `/store/r/<code>` (referral), `/store/nps/<token>` (nps). `/store/unsubscribe/<token>` always
// works (a newsletter recipient must be able to leave even after the app is removed).
import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, ChevronDown, Copy, Gift, Link2, MailX, Search, Share2, Star, ThumbsUp } from 'lucide-react';
import { Button, LinkButton, cn, useTx } from '../../../../ds/ui';
import { Textarea, useToast } from '../../../../ds/kit';
import type { Route } from '../../../../core/router';
import { couponsStore, customerEventsStore, customersStore, inboxStore, ordersStore, productsStore, reviewsStore, settingsStore, themeStore } from '../../../merchant/stores';
import { WALLET_TODAY, walletEvent, walletStore } from '../../../merchant/wallet-store';
import { adjustWallet, customerOf } from '../../../merchant/wallet';
import { H1, H2, H3, LINK, PANEL, WRAP, to, useS } from '../../../storefront/kit';

/** A narrow centred column (WRAP's width is for wide pages). */
const NARROW = 'mx-auto w-full px-4 sm:px-6';
import { CUSTOMER, accountStore, cartStore, signIn } from '../../../storefront/state';
import { riyadhDate, socialLinks } from '../../../storefront/bridge';
import { liveIdentity, mediaSrc } from '../../../storefront/theme';
import { useConfig } from '../../../storefront/data';
import { mediaStore } from '../../storefront/state';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { FAQ_DEFAULTS, productFaqs, searchFaq, storeFaqs, type FaqItem } from './faq-model';
import { BIO_DEFAULTS, bioHref, bioIdOf, bioPath } from './linkbio-model';
import { ASK_DEFAULTS, answerErrors, reviewable, reviewsFrom, rewardCoupon } from './reviewask-model';
import { NPS_DEFAULTS, fillQuestion, lowScoreCase, npsAnswerErrors } from './nps-model';
import { unsubCustomer } from './newsletter-model';
import { isSelf } from './referral-model';
import { countBioClick, countView, npsStore, recordFaqMiss, recordTouch, referrersStore, reviewAsksStore } from './marketing-state';
import { currentRows, ensureReferrer, refSettings, syncReferralRewards } from './referral-run';

const ERR = 'text-xs font-medium text-red-600 dark:text-red-400';

/** Remember a newsletter (`?nl=`) or link-in-bio (`?lb=`) visit so a later order is credited to it. */
export function useMarketingVisit(route: Route): void {
  const nl = route.query.get('nl') ?? undefined;
  const lb = bioIdOf(route.query);
  useEffect(() => {
    if (nl && /^NL-\d{1,5}$/.test(nl)) recordTouch('nl', nl);
    else if (lb) recordTouch('lb', lb);
  }, [nl, lb]);
}

/** Pages added by these apps; null when the address is not one of them (or its app is off). */
export function marketingPage(route: Route): ReactNode | null {
  const [a, b] = route.path;
  switch (a) {
    case 'faq': return <FaqGate />;
    case 'links': return <LinksGate />;
    case 'review': return b ? <ReviewGate key={b} token={b} /> : null;
    case 'refer': return <ReferGate />;
    case 'r': return b ? <ReferLandingGate key={b} code={b.toUpperCase()} /> : null;
    case 'nps': return b ? <NpsGate key={b} token={b} /> : null;
    case 'unsubscribe': return b ? <Unsubscribe key={b} token={b} /> : null;
    default: return null;
  }
}

function Missing() {
  const { t } = useS();
  return (
    <div className={cn(WRAP, 'flex flex-col items-center py-24 text-center')}>
      <h1 className={H1}>{t.notFoundPage}</h1>
      <LinkButton href={to()} size="lg" className="mt-6">{t.storeHome}</LinkButton>
    </div>
  );
}
function Inactive({ title, body }: { title: string; body: string }) {
  const { t } = useS();
  return (
    <div className={cn(NARROW, 'max-w-xl flex flex-col items-center py-24 text-center')}>
      <h1 className={H1}>{title}</h1>
      <p className="mt-2 text-muted">{body}</p>
      <LinkButton href={to()} size="lg" className="mt-6">{t.storeHome}</LinkButton>
    </div>
  );
}

/* ---------- Footer links ---------- */

export function StoreMarketingLinks({ cls }: { cls: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  const faq = isOn(apps, 'faq') ? settingsOf(apps, 'faq', FAQ_DEFAULTS) : null;
  const { l } = useS();
  return (
    <>
      {faq && faq.page && storeFaqs(faq).length > 0 && <li><a href={to('/faq')} className={cls}>{l(faq.title)}</a></li>}
      {isOn(apps, 'referral') && <li><a href={to('/refer')} className={cls}>{tx('ادعُ صديقًا', 'Refer a friend')}</a></li>}
    </>
  );
}

/* ---------- FAQ ---------- */

function FaqList({ items, idp }: { items: FaqItem[]; idp: string }) {
  const { l } = useS();
  return (
    <ul className="divide-y divide-border border-y border-border">
      {items.map((x) => (
        <li key={x.id}>
          <details className="group py-1" id={`${idp}-${x.id}`}>
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">{l(x.q)}</span><ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="whitespace-pre-line break-words pb-4 text-sm leading-relaxed text-muted">{l(x.a)}</p>
          </details>
        </li>
      ))}
    </ul>
  );
}

function FaqGate() {
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'faq')) return <Missing />;
  const s = settingsOf(apps, 'faq', FAQ_DEFAULTS);
  if (!s.page) return <Missing />;
  return <FaqPage title={s.title} items={storeFaqs(s)} />;
}
function FaqPage({ title, items }: { title: { ar: string; en: string }; items: FaqItem[] }) {
  const tx = useTx();
  const { l, lang } = useS();
  const [q, setQ] = useState('');
  useEffect(() => { countView('faq', `faq:${Date.now() >> 12}`); }, []);
  const found = searchFaq(items, q, lang);
  useEffect(() => {
    const v = q.trim();
    if (v.length < 3 || found.length) return;
    const t = window.setTimeout(() => recordFaqMiss(v), 1200);
    return () => window.clearTimeout(t);
  }, [q, found.length]);
  return (
    <div className={cn(NARROW, 'max-w-3xl py-10')} data-free-app="faq">
      <h1 className={H1}>{l(title)}</h1>
      {items.length === 0 ? <p className="mt-4 text-muted">{tx('لا أسئلة منشورة بعد.', 'No questions published yet.')}</p> : (
        <>
          <label className="relative mt-6 block">
            <span className="sr-only">{tx('ابحث في الأسئلة', 'Search the questions')}</span>
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('ابحث، مثل: الإرجاع أو التوصيل', 'Search, e.g. returns or delivery')}
              className="h-12 w-full rounded-xl border border-border bg-surface ps-10 pe-3 text-sm outline-none focus:border-brand-500" />
          </label>
          <div className="mt-6" aria-live="polite">
            {found.length ? <FaqList items={found} idp="sf-faq" /> : (
              <div className={cn(PANEL, 'p-5 text-sm')}>
                <p className="font-semibold">{tx('لم نجد سؤالًا مطابقًا', 'No matching question')}</p>
                <p className="mt-1 text-muted">{tx('راسلنا وسنجيبك.', 'Write to us and we’ll answer.')} <a className={LINK} href={to('/track')}>{tx('تواصل معنا', 'Contact us')}</a></p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Product page: this product's questions. */
export function StoreProductFaq({ productId }: { productId: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'faq')) return null;
  const s = settingsOf(apps, 'faq', FAQ_DEFAULTS);
  if (!s.product) return null;
  const items = productFaqs(s, productId);
  if (!items.length) return null;
  return (
    <section aria-labelledby="sf-pfaq-h" className="max-w-2xl pt-10" data-free-app="faq">
      <h2 id="sf-pfaq-h" className={cn(H2, 'mb-3')}>{tx('أسئلة عن هذا المنتج', 'Questions about this product')}</h2>
      <FaqList items={items} idp="sf-pfaq" />
      {s.page && storeFaqs(s).length > 0 && <a className={cn(LINK, 'mt-3 inline-block text-sm')} href={to('/faq')}>{tx('كل الأسئلة الشائعة', 'All FAQs')}</a>}
    </section>
  );
}

/* ---------- Link in bio ---------- */

function LinksGate() {
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'linkbio')) return <Missing />;
  return <LinksPage />;
}
const SOCIAL: Record<string, string> = { instagram: 'Instagram', x: 'X', tiktok: 'TikTok', snapchat: 'Snapchat', facebook: 'Facebook', linkedin: 'LinkedIn', youtube: 'YouTube' };
function LinksPage() {
  const { l } = useS();
  const apps = freeAppsStore.use();
  const s = settingsOf(apps, 'linkbio', BIO_DEFAULTS);
  const store = settingsStore.use().store;
  const name = l(useConfig().name);
  const identity = liveIdentity(themeStore.use());
  const logo = mediaSrc(identity.logo, mediaStore.use());
  const social = s.social ? socialLinks(store.social) : [];
  useEffect(() => { countView('links', `links:${Date.now() >> 12}`); }, []);
  const links = s.links.filter((x) => x.on);
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12" data-free-app="linkbio">
      <div className="flex flex-col items-center text-center">
        {logo ? <img src={logo} alt="" className="size-20 rounded-full border border-border object-cover" /> : <span className="grid size-20 place-items-center rounded-full bg-brand-600 text-2xl font-bold text-white" aria-hidden="true">{name.slice(0, 1)}</span>}
        <h1 className={cn(H2, 'mt-4')}>{name}</h1>
        {l(s.bio).trim() && <p className="mt-1 text-sm text-muted">{l(s.bio)}</p>}
      </div>
      <ul className="mt-8 space-y-3">
        {links.map((x) => {
          const ext = bioPath(x) === null;
          return (
            <li key={x.id}>
              <a href={bioHref(x)} onClick={() => countBioClick(x.id)} {...(ext ? { target: '_blank', rel: 'noopener' } : {})}
                className="flex min-h-14 w-full items-center justify-center rounded-2xl border border-border bg-surface px-4 py-3 text-center text-[15px] font-semibold shadow-sm transition-colors hover:border-brand-400 hover:bg-surface-2">
                <span className="min-w-0 break-words">{l(x.label)}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {social.length > 0 && (
        <ul className="mt-8 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm">
          {social.map((x) => <li key={x.id}><a href={x.url} target="_blank" rel="noopener" className="font-medium text-muted underline-offset-2 hover:text-fg hover:underline">{SOCIAL[x.id] ?? x.id}</a></li>)}
        </ul>
      )}
    </div>
  );
}

/* ---------- Review request page ---------- */

const productIdOf = (sku: string) => {
  const ps = productsStore.get();
  return (ps.find((p) => p.sku === sku || p.variants.some((v) => v.sku === sku)) ?? ps.find((p) => p.sku && sku.startsWith(p.sku)))?.id;
};

function ReviewGate({ token }: { token: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  const ask = reviewAsksStore.use().find((x) => x.token === token);
  if (!isOn(apps, 'reviewask')) return <Inactive title={tx('هذا الرابط غير متاح الآن', 'This link isn’t available now')} body={tx('توقف المتجر مؤقتًا عن استقبال التقييمات من الروابط.', 'The store has paused reviews from links for now.')} />;
  if (!ask || ask.status !== 'sent') return <Missing />;
  return <ReviewPage token={token} />;
}
function ReviewPage({ token }: { token: string }) {
  const tx = useTx();
  const { l, lang, m } = useS();
  const toast = useToast();
  const ask = reviewAsksStore.use().find((x) => x.token === token)!;
  const order = ordersStore.use().find((o) => o.ref === ask.orderRef);
  const s = settingsOf(freeAppsStore.use(), 'reviewask', ASK_DEFAULTS);
  const products = order ? reviewable(order, productIdOf) : [];
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [text, setText] = useState('');
  const [tried, setTried] = useState(false);
  const errs = answerErrors({ ratings, text }, ask);
  const customer = customersStore.get().find((c) => c.id === ask.customerId);
  if (ask.answeredAt) return (
    <div className={cn(NARROW, 'max-w-xl flex flex-col items-center py-20 text-center')} data-free-app="reviewask">
      <CheckCircle2 className="size-12 text-emerald-600" aria-hidden="true" />
      <h1 className={cn(H1, 'mt-4')}>{tx('شكرًا لك، وصل تقييمك', 'Thank you, we got your review')}</h1>
      <p className="mt-2 text-muted">{tx('يظهر في صفحة المنتج بعد مراجعة المتجر.', 'It shows on the product page once the store reviews it.')}</p>
      {ask.reward && <p className={cn(PANEL, 'mt-6 flex items-center gap-2 px-4 py-3 text-sm font-semibold')}><Gift className="size-4 text-brand-600" aria-hidden="true" />
        {ask.reward.kind === 'wallet' ? tx(`أضفنا ${m(ask.reward.amount)} لمحفظتك`, `We added ${m(ask.reward.amount)} to your wallet`) : <>{tx('كود خصمك لطلبك القادم:', 'Your code for next time:')} <bdi dir="ltr">{ask.reward.ref}</bdi></>}</p>}
      <LinkButton href={to()} size="lg" className="mt-6">{tx('تابع التسوق', 'Keep shopping')}</LinkButton>
    </div>
  );
  const submit = () => {
    setTried(true);
    if (errs.length) return;
    const today = riyadhDate(Date.now());
    const author = customer?.name ?? order?.customer ?? { ar: 'عميل', en: 'Customer' };
    const added = reviewsFrom(ask, { ratings, text }, author, reviewsStore.get(), today);
    reviewsStore.set((list) => [...added, ...list]);
    let reward: { kind: 'wallet' | 'coupon'; ref: string; amount: number } | undefined;
    if (s.reward.kind === 'wallet') {
      const r = adjustWallet(walletStore.get(), { customerId: ask.customerId, dir: 'credit', amount: s.reward.amount, reason: `شكرًا على التقييم · Thanks for reviewing #${ask.orderRef}`, expires: null }, { by: 'system', today: WALLET_TODAY, seed: Date.now() });
      walletStore.set(r.ledger);
      walletEvent(ask.customerId, `+${(s.reward.amount / 100).toFixed(2)} SAR · review #${ask.orderRef}`, 'system');
      reward = { kind: 'wallet', ref: r.txn.id, amount: s.reward.amount };
    } else if (s.reward.kind === 'coupon') {
      const c = rewardCoupon(ask, s, couponsStore.get().map((x) => x.code), today);
      couponsStore.set((l) => [...l, c]);
      reward = { kind: 'coupon', ref: c.code, amount: 0 };
    }
    const rs = Object.values(ratings);
    reviewAsksStore.set((l) => l.map((x) => (x.token === token ? { ...x, answeredAt: Date.now(), reviewIds: added.map((r) => r.id), rating: Math.round((rs.reduce((a, b) => a + b, 0) / rs.length) * 10) / 10, reward } : x)));
    toast({ tone: 'ok', text: tx('وصل تقييمك، شكرًا لك', 'Review sent, thank you') });
  };
  return (
    <div className={cn(NARROW, 'max-w-2xl py-10')} data-free-app="reviewask">
      <h1 className={H1}>{tx('كيف كان طلبك؟', 'How was your order?')}</h1>
      <p className="mt-2 text-muted">{tx('الطلب', 'Order')} <bdi dir="ltr">#{ask.orderRef}</bdi> · {tx('يستغرق دقيقة.', 'Takes a minute.')}</p>
      {s.reward.kind !== 'none' && <p className="mt-3 flex items-center gap-2 text-sm"><Gift className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
        {s.reward.kind === 'wallet' ? tx(`شكرًا مسبقًا: ${m(s.reward.amount)} في محفظتك بعد إرسال تقييمك، أيًّا كان التقييم.`, `Thanks in advance: ${m(s.reward.amount)} in your wallet once you send your review, whatever the rating.`)
          : tx(`شكرًا مسبقًا: كود خصم ${s.reward.pct}٪ لطلبك القادم بعد إرسال تقييمك، أيًّا كان التقييم.`, `Thanks in advance: a ${s.reward.pct}% code for your next order once you send your review, whatever the rating.`)}</p>}
      <ul className="mt-6 space-y-4">
        {products.map((p) => (
          <li key={p.productId} className={cn(PANEL, 'p-4')}>
            <p className={H3}>{l(p.name)}</p>
            <div className="mt-2 flex gap-1" role="radiogroup" aria-label={tx(`تقييم ${p.name.ar}`, `Rating for ${p.name.en}`)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={ratings[p.productId] === n} aria-label={lang === 'ar' ? `${n} من 5` : `${n} of 5`}
                  onClick={() => setRatings((r) => ({ ...r, [p.productId]: n }))} className="grid size-11 place-items-center rounded-lg hover:bg-surface-2">
                  <Star className={cn('size-7', (ratings[p.productId] ?? 0) >= n ? 'fill-amber-400 text-amber-400' : 'text-border')} aria-hidden="true" />
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {!products.length && <p className="mt-6 text-muted">{tx('لا منتجات في هذا الطلب يمكن تقييمها.', 'Nothing on this order can be reviewed.')}</p>}
      <label className="mt-5 block">
        <span className="text-sm font-semibold">{tx('رأيك (اختياري)', 'Your thoughts (optional)')}</span>
        <Textarea className="mt-1.5" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
      </label>
      {tried && errs.includes('rating') && <p className={cn(ERR, 'mt-2')}>{tx('اختر عدد النجوم لكل منتج', 'Pick the stars for each product')}</p>}
      {tried && errs.includes('text') && <p className={cn(ERR, 'mt-2')}>{tx('اكتب ثلاثة أحرف على الأقل أو اتركه فارغًا', 'Write at least three characters or leave it empty')}</p>}
      <Button size="lg" className="mt-5 w-full sm:w-auto" onClick={submit} disabled={!products.length}><ThumbsUp className="size-4" aria-hidden="true" />{tx('أرسل التقييم', 'Send review')}</Button>
    </div>
  );
}

/* ---------- Refer a friend ---------- */

function ReferGate() {
  const apps = freeAppsStore.use();
  if (!isOn(apps, 'referral')) return <Missing />;
  return <ReferPage />;
}
function ReferPage() {
  const tx = useTx();
  const { m, lang } = useS();
  const toast = useToast();
  const acc = accountStore.use();
  const refs = referrersStore.use();
  walletStore.use(); ordersStore.use();
  const s = refSettings();
  useEffect(() => { if (acc.signedIn) { ensureReferrer(CUSTOMER.id); syncReferralRewards(); } }, [acc.signedIn]);
  const mine = refs.find((r) => r.customerId === CUSTOMER.id);
  const url = mine ? `${location.origin}${location.pathname}${to(`/r/${mine.code}`)}` : '';
  const rows = mine ? currentRows().filter((r) => r.referrerId === CUSTOMER.id) : [];
  const stateText: Record<string, string> = {
    waiting: tx('بانتظار التوصيل', 'Waiting for delivery'), window: tx('بعد انتهاء مدة الإرجاع', 'After the return window'), due: tx('تُضاف الآن', 'Being added'),
    credited: tx('أُضيفت لمحفظتك', 'Added to your wallet'), void: tx('أُلغي الطلب', 'Order cancelled'), self: tx('لا تُحتسب دعوة نفسك', 'Inviting yourself doesn’t count'), capped: tx('بلغت الحد الأعلى', 'Limit reached'),
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast({ tone: 'ok', text: tx('نُسخ الرابط', 'Link copied') }); } catch { toast({ tone: 'info', text: url }); } };
  return (
    <div className={cn(NARROW, 'max-w-2xl py-10')} data-free-app="referral">
      <h1 className={H1}>{tx('ادعُ صديقًا', 'Refer a friend')}</h1>
      <p className="mt-2 text-muted">{tx(`صديقك يحصل على خصم ${s.friendPct}٪ على أول طلب${s.minSpend ? ` من ${m(s.minSpend)}` : ''}، وتحصل أنت على ${m(s.reward)} في محفظتك بعد أن يصله طلبه وتنتهي مدة الإرجاع.`, `Your friend gets ${s.friendPct}% off their first order${s.minSpend ? ` of ${m(s.minSpend)} or more` : ''}, and you get ${m(s.reward)} in your wallet once their order is delivered and the return window has passed.`)}</p>
      {!acc.signedIn ? (
        <div className={cn(PANEL, 'mt-6 space-y-3 p-5')}>
          <p className="text-sm">{tx('سجّل الدخول لتحصل على رابطك الخاص.', 'Sign in to get your own link.')}</p>
          <Button onClick={() => signIn()}>{tx('تسجيل الدخول', 'Sign in')}</Button>
        </div>
      ) : !mine ? (
        <p className="mt-6 text-sm text-muted">{tx('دعوة الأصدقاء غير متاحة الآن.', 'Referrals aren’t available right now.')}</p>
      ) : (
        <>
          <div className={cn(PANEL, 'mt-6 space-y-3 p-5')}>
            <p className="text-sm font-semibold">{tx('رابطك', 'Your link')}</p>
            <p className="break-all rounded-xl bg-surface-2 px-3 py-2 text-sm" dir="ltr">{url}</p>
            <p className="text-sm text-muted">{tx('أو يكتب صديقك الكود', 'Or your friend types the code')} <bdi dir="ltr" className="font-semibold text-fg">{mine.code}</bdi></p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={copy}><Copy className="size-4" aria-hidden="true" />{tx('انسخ الرابط', 'Copy link')}</Button>
              <LinkButton variant="secondary" href={`https://wa.me/?text=${encodeURIComponent(`${lang === 'ar' ? 'خصم لك على أول طلب:' : 'A discount on your first order:'} ${url}`)}`} target="_blank" rel="noopener"><Share2 className="size-4" aria-hidden="true" />{tx('شارك عبر واتساب', 'Share on WhatsApp')}</LinkButton>
            </div>
          </div>
          <h2 className={cn(H3, 'mt-8')}>{tx('دعواتك', 'Your referrals')}</h2>
          {rows.length ? (
            <ul className="mt-3 divide-y divide-border border-y border-border text-sm">
              {rows.map((r) => <li key={r.orderRef} className="flex flex-wrap items-center justify-between gap-2 py-3"><span>{tx('طلب', 'Order')} <bdi dir="ltr">#{r.orderRef}</bdi></span><span className="text-muted">{stateText[r.state]}{r.state === 'window' && r.dueOn ? ` · ${r.dueOn}` : ''}</span></li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">{tx('لم يطلب أحد برابطك بعد.', 'No one has ordered with your link yet.')}</p>}
        </>
      )}
    </div>
  );
}

function ReferLandingGate({ code }: { code: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  const r = referrersStore.use().find((x) => x.code === code);
  const coupon = couponsStore.use().find((c) => c.code === code && c.origin === 'referral');
  if (!isOn(apps, 'referral') || !r || !coupon || coupon.status !== 'active') return <Inactive title={tx('رابط الدعوة غير متاح', 'This invite link isn’t available')} body={tx('ربما انتهى العرض. ما زال بإمكانك التسوق.', 'The offer may have ended. You can still shop.')} />;
  return <ReferLanding code={code} referrerId={r.customerId} />;
}
function ReferLanding({ code, referrerId }: { code: string; referrerId: string }) {
  const tx = useTx();
  const { m } = useS();
  const acc = accountStore.use();
  const cart = cartStore.use();
  const s = refSettings();
  const ref = customersStore.use().find((c) => c.id === referrerId);
  const self = acc.signedIn && isSelf(ref, { customerId: CUSTOMER.id, phone: CUSTOMER.phone, email: CUSTOMER.email });
  useEffect(() => { if (!self) cartStore.set((c) => (c.coupon ? c : { ...c, coupon: code })); }, [self, code]);
  if (self) return <Inactive title={tx('هذا رابطك أنت', 'This is your own link')} body={tx('لا يمكن استخدام رابط الدعوة لنفسك. شاركه مع أصدقائك.', 'You can’t use your own invite link. Share it with friends.')} />;
  const applied = cart.coupon === code;
  return (
    <div className={cn(NARROW, 'max-w-xl flex flex-col items-center py-20 text-center')} data-free-app="referral">
      <Gift className="size-12 text-brand-600" aria-hidden="true" />
      <h1 className={cn(H1, 'mt-4')}>{tx(`خصم ${s.friendPct}٪ على أول طلب`, `${s.friendPct}% off your first order`)}</h1>
      <p className="mt-2 text-muted">{ref ? tx(`دعاك ${ref.name.ar.split(' ')[0]}.`, `${ref.name.en.split(' ')[0]} invited you.`) : ''} {s.minSpend ? tx(`للطلبات من ${m(s.minSpend)}.`, `On orders of ${m(s.minSpend)} or more.`) : ''}</p>
      <p className={cn(PANEL, 'mt-6 flex items-center gap-2 px-4 py-3 text-sm')}><Link2 className="size-4" aria-hidden="true" />
        {applied ? tx('أُضيف الكود لحقيبتك:', 'Added to your bag:') : tx('في حقيبتك كود آخر. استخدم هذا الكود عند الدفع:', 'Your bag has another code. Use this one at checkout:')} <bdi dir="ltr" className="font-semibold">{code}</bdi></p>
      <LinkButton href={to()} size="lg" className="mt-6">{tx('ابدأ التسوق', 'Start shopping')}</LinkButton>
    </div>
  );
}

/* ---------- Satisfaction survey ---------- */

function NpsGate({ token }: { token: string }) {
  const tx = useTx();
  const apps = freeAppsStore.use();
  const sv = npsStore.use().find((x) => x.token === token);
  if (!isOn(apps, 'nps')) return <Inactive title={tx('هذا الاستبيان غير متاح الآن', 'This survey isn’t available now')} body={tx('شكرًا لاهتمامك.', 'Thank you for your interest.')} />;
  if (!sv || sv.status !== 'sent') return <Missing />;
  return <NpsPage token={token} />;
}
function NpsPage({ token }: { token: string }) {
  const tx = useTx();
  const { l, lang } = useS();
  const sv = npsStore.use().find((x) => x.token === token)!;
  const s = settingsOf(freeAppsStore.use(), 'nps', NPS_DEFAULTS);
  const store = l(useConfig().name);
  const [score, setScore] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);
  const errs = npsAnswerErrors({ score, reason }, sv);
  if (sv.answeredAt) return (
    <div className={cn(NARROW, 'max-w-xl flex flex-col items-center py-20 text-center')} data-free-app="nps">
      <CheckCircle2 className="size-12 text-emerald-600" aria-hidden="true" />
      <h1 className={cn(H1, 'mt-4')}>{tx('شكرًا لك', 'Thank you')}</h1>
      <p className="mt-2 text-muted">{sv.caseId ? tx('نأسف لأن تجربتك لم تكن كما تستحق. سيتواصل معك فريقنا قريبًا.', 'We’re sorry it fell short. Our team will be in touch soon.') : tx('رأيك يساعدنا على التحسن.', 'Your answer helps us improve.')}</p>
      <LinkButton href={to()} size="lg" className="mt-6">{tx('العودة للمتجر', 'Back to the store')}</LinkButton>
    </div>
  );
  const submit = () => {
    setTried(true);
    if (errs.length || score === null) return;
    const now = Date.now();
    let caseId: string | undefined;
    if (score <= s.caseAt) {
      const o = ordersStore.get().find((x) => x.ref === sv.orderRef);
      const c = o ? customerOf(o, customersStore.get()) : customersStore.get().find((x) => x.id === sv.customerId);
      const k = lowScoreCase(inboxStore.get(), sv, score, s.askReason ? reason : '', o, c?.name ?? o?.customer ?? { ar: 'عميل', en: 'Customer' }, lang, now);
      inboxStore.set((list) => [k, ...list]);
      caseId = k.id;
    }
    npsStore.set((list) => list.map((x) => (x.token === token ? { ...x, score, comment: s.askReason ? reason.trim() : undefined, answeredAt: now, caseId } : x)));
  };
  return (
    <div className={cn(NARROW, 'max-w-2xl py-10')} data-free-app="nps">
      <h1 className={H2}>{fillQuestion(l(s.question), store)}</h1>
      <fieldset className="mt-6">
        <legend className="sr-only">{tx('اختر من 0 إلى 10', 'Choose 0 to 10')}</legend>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-11">
          {Array.from({ length: 11 }, (_, n) => (
            <button key={n} type="button" aria-pressed={score === n} onClick={() => setScore(n)}
              className={cn('h-12 rounded-xl border text-base font-semibold tabular-nums transition-colors', score === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-border bg-surface hover:border-brand-400')}>{n}</button>
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted"><span>{tx('0 = لا أنصح أبدًا', '0 = not at all likely')}</span><span>{tx('10 = أنصح بشدة', '10 = extremely likely')}</span></div>
      </fieldset>
      {s.askReason && (
        <label className="mt-6 block">
          <span className="text-sm font-semibold">{score !== null && score <= 6 ? tx('ما الذي كان يمكن أن نفعله أفضل؟ (اختياري)', 'What could we have done better? (optional)') : tx('ما السبب الأهم لتقييمك؟ (اختياري)', 'What’s the main reason for your score? (optional)')}</span>
          <Textarea className="mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={600} />
        </label>
      )}
      {tried && errs.includes('score') && <p className={cn(ERR, 'mt-2')}>{tx('اختر رقمًا من 0 إلى 10', 'Choose a number from 0 to 10')}</p>}
      <Button size="lg" className="mt-5 w-full sm:w-auto" onClick={submit}>{tx('أرسل', 'Send')}</Button>
    </div>
  );
}

/* ---------- Newsletter unsubscribe ---------- */

function Unsubscribe({ token }: { token: string }) {
  const tx = useTx();
  const id = unsubCustomer(token);
  const c = customersStore.use().find((x) => x.id === id);
  const [done, setDone] = useState(false);
  if (!c) return <Missing />;
  const leave = () => {
    customersStore.set((l) => l.map((x) => (x.id === c.id ? { ...x, consent: { ...x.consent, email: false } } : x)));
    customerEventsStore.set((all) => ({ ...all, [c.id]: [{ id: `E${Date.now()}`, kind: 'consentWithdrawn', text: 'email · newsletter unsubscribe', by: 'customer', at: Date.now() }, ...(all[c.id] ?? [])] }));
    setDone(true);
  };
  return (
    <div className={cn(NARROW, 'max-w-xl flex flex-col items-center py-20 text-center')}>
      <MailX className="size-12 text-muted" aria-hidden="true" />
      {done || !c.consent.email ? (
        <>
          <h1 className={cn(H1, 'mt-4')}>{tx('ألغينا اشتراكك', 'You’re unsubscribed')}</h1>
          <p className="mt-2 text-muted">{tx('لن تصلك رسائلنا التسويقية بالبريد. رسائل طلباتك تصلك كالمعتاد.', 'You won’t get our marketing emails. Messages about your orders still reach you.')}</p>
        </>
      ) : (
        <>
          <h1 className={cn(H1, 'mt-4')}>{tx('إلغاء الاشتراك في النشرة', 'Unsubscribe from the newsletter')}</h1>
          <p className="mt-2 text-muted"><bdi dir="ltr">{c.email}</bdi></p>
          <Button size="lg" className="mt-6" onClick={leave}>{tx('ألغِ اشتراكي', 'Unsubscribe me')}</Button>
        </>
      )}
    </div>
  );
}
