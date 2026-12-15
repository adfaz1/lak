// Guest wishlist settings (`#/dashboard/apps/free/wishlist`): visitors save products without an account (merged into
// their account when they sign in) and can opt in to alerts. The merchant sees the most-wished products from this
// session's real lists, who wishes for each, and every alert. An alert turns «ready to send» only when the live
// catalogue shows a real price drop (by at least the merchant's minimum) or a restock; sending is simulated and logged.
import { useState } from 'react';
import { BellRing, Heart, Send } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { Badge, Button, Card, CardHeader, InfoHint, LinkButton, Money, cn, useTx } from '../../../../ds/ui';
import { Modal, Simulated, useToast } from '../../../../ds/kit';
import { logAction, settingsStore } from '../../../merchant/stores';
import { useCatalog } from '../../../storefront/data';
import { accountStore } from '../../../storefront/state';
import { fromPrice, inStock } from '../../../storefront/domain';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { ToggleRow } from './product-kit';
import { WISH_DEFAULTS, alertState, markSent, maskContact, mostWished, wishProblems, type AlertState, type WishAlert, type WishError, type WishSettings } from './wishlist-model';
import { guestWishStore, wishAlertsStore, wishSendLog } from './wishlist-state';
import type { FreeAppId } from './registry';

const sar = (v: number) => (v / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const url = (pid: string) => `${location.origin}${location.pathname}${link(`/store/p/${pid}`)}`;

export default function WishlistScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const d = useAppDraft<WishSettings>(id, WISH_DEFAULTS, wishProblems);
  const s = d.draft;
  const saved = d.saved;
  const errs = d.errs as WishError[];
  const catalog = useCatalog();
  const acc = accountStore.use();
  const guest = guestWishStore.use();
  const alerts = wishAlertsStore.use();
  const log = wishSendLog.use();
  const store = settingsStore.use().store.name;
  const [confirm, setConfirm] = useState(false);

  const live = new Map(catalog.map((p) => [p.id, { id: p.id, price: fromPrice(p), inStock: inStock(p) }]));
  const nameOf = (pid: string) => catalog.find((p) => p.id === pid)?.name[lang] ?? pid;
  // Alerts are judged by the saved settings (what the store runs), never by an unsaved draft.
  const states = alerts.map((a) => ({ a, st: alertState(a, live.get(a.productId), saved) }));
  const ready = states.filter((x): x is { a: WishAlert; st: Extract<AlertState, { kind: 'ready' }> } => x.st.kind === 'ready');
  const waiting = states.filter((x) => x.st.kind === 'waiting').length;
  // The account list is the signed-in customer's real list, counted even while they're signed out.
  const accountList = acc.wishlist;
  const rowsAll = mostWished(accountList, guest, alerts);

  const msg = (a: WishAlert, st: Extract<AlertState, { kind: 'ready' }>) => st.reason === 'price'
    ? tx(`${store}: نزل سعر «${nameOf(a.productId)}» من ${sar(st.from)} إلى ${sar(st.to)} ر.س. ${url(a.productId)}`, `${store}: “${nameOf(a.productId)}” dropped from SAR ${sar(st.from)} to ${sar(st.to)}. ${url(a.productId)}`)
    : tx(`${store}: «${nameOf(a.productId)}» عاد للمخزون. ${url(a.productId)}`, `${store}: “${nameOf(a.productId)}” is back in stock. ${url(a.productId)}`);

  const send = () => {
    const now = Date.now();
    wishAlertsStore.set((l) => markSent(l, ready.map((r) => ({ id: r.a.id, reason: r.st.reason })), now));
    wishSendLog.set((l) => [...ready.map((r, i) => ({ id: `ws-${now.toString(36)}-${i}`, at: now, alertId: r.a.id, productId: r.a.productId, channel: r.a.channel, contact: maskContact({ channel: r.a.channel, value: r.a.contact }), reason: r.st.reason, text: msg(r.a, r.st) })), ...l].slice(0, 200));
    logAction('apps', { ar: `أرسل ${ready.length} تنبيهات قائمة الأمنيات (محاكاة)`, en: `Sent ${ready.length} wishlist alerts (simulated)` }, { target: id });
    toast({ tone: 'ok', text: tx(`أُرسل ${ready.length} تنبيه (محاكاة).`, `${ready.length} alerts sent (simulated).`) });
    setConfirm(false);
  };

  const stateBadge = (st: AlertState) => st.kind === 'ready' ? <Badge tone="green">{tx('جاهز للإرسال', 'Ready to send')}</Badge>
    : st.kind === 'waiting' ? <Badge tone="gray">{tx('بانتظار تغيّر', 'Waiting')}</Badge>
    : st.kind === 'sent' ? <Badge tone="sky">{tx('أُرسل', 'Sent')}</Badge>
    : st.kind === 'cancelled' ? <Badge tone="gray">{tx('أُلغي', 'Cancelled')}</Badge> : <Badge tone="amber">{tx('المنتج لم يعد معروضًا', 'No longer listed')}</Badge>;

  const results = (
    <Results items={[
      { label: tx('محفوظات الزوار', 'Guest saves'), value: guest.length, hint: tx('في قائمة زائر غير مسجّل في هذه الجلسة', 'On a signed-out visitor’s list this session') },
      { label: tx('في قائمة الحساب', 'On the account list'), value: accountList.length },
      { label: tx('تنبيهات بالانتظار', 'Alerts waiting'), value: waiting },
      { label: tx('أُرسلت', 'Sent'), value: log.length, sim: true },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="wl-ready">
        <CardHeader id="wl-ready" title={tx('تنبيهات جاهزة للإرسال', 'Alerts ready to send')} hint={<InfoHint>{tx('تصبح جاهزة فقط عندما تخفّض السعر فعلًا في المنتجات أو يعود المخزون. إن تراجعت قبل الإرسال تعود للانتظار.', 'Ready only when you really lower the price in Products or stock comes back. Undo it before sending and they wait again.')}</InfoHint>}
          action={<Button size="sm" disabled={!ready.length} onClick={() => setConfirm(true)}><Send className="size-4" aria-hidden="true" />{tx(`أرسل (${ready.length})`, `Send (${ready.length})`)}</Button>} />
        <div className="px-5 pb-5">
          {ready.length ? (
            <ul className="divide-y divide-border">
              {ready.map(({ a, st }) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <span className="min-w-0"><span className="font-medium">{nameOf(a.productId)}</span> <span className="text-muted">· {st.reason === 'price' ? <>{tx('نزل السعر', 'Price drop')} <Money v={st.from} /> ← <Money v={st.to} /></> : tx('عاد للمخزون', 'Back in stock')}</span></span>
                  <bdi dir="ltr" className="text-xs text-muted">{maskContact({ channel: a.channel, value: a.contact })}</bdi>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{alerts.length ? tx('لا شيء جاهز: لم ينزل سعر منتج مطلوب ولم يعد منتج نافد للمخزون.', 'Nothing ready: no wished product dropped in price or came back in stock.') : tx('لا تنبيهات بعد. تظهر هنا عندما يفعّل عميل «نبّهني» من صفحة أمنياته.', 'No alerts yet. They show here once a shopper turns on “Alert me” on their wishlist.')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="wl-top">
        <CardHeader id="wl-top" title={tx('الأكثر رغبة', 'Most wished')} hint={<InfoHint>{tx('من قوائم هذه الجلسة الفعلية: قائمة الحساب، قائمة الزائر، ومن ينتظر تنبيهًا.', 'From this session’s real lists: the account list, the guest list and those waiting on an alert.')}</InfoHint>} />
        <div className="px-5 pb-5">
          {rowsAll.length ? (
            <ul className="divide-y divide-border">
              {rowsAll.slice(0, 10).map((r) => {
                const p = live.get(r.productId);
                return (
                  <li key={r.productId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                    <Heart className="size-4 shrink-0 text-brand-600" aria-hidden="true" />
                    <a href={link(`/dashboard/products/${r.productId}`)} className="min-w-0 flex-1 basis-40 truncate font-medium hover:underline">{nameOf(r.productId)}</a>
                    <span className="flex flex-wrap gap-1.5">
                      {r.account && <Badge tone="brand">{tx('حساب مسجّل', 'Account')}</Badge>}
                      {r.guest && <Badge tone="sky">{tx('زائر', 'Guest')}</Badge>}
                      {r.alerts > 0 && <Badge tone="amber" icon={<BellRing className="size-3" aria-hidden="true" />}>{r.alerts}</Badge>}
                    </span>
                    <span className="text-xs text-muted">{p ? <>{<Money v={p.price} />} · {p.inStock ? tx('متوفر', 'In stock') : tx('نفد', 'Sold out')}</> : tx('غير معروض', 'Not listed')}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-muted">{tx('لم يحفظ أحد منتجًا بعد في هذه الجلسة.', 'Nobody has saved a product this session yet.')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="wl-set">
        <CardHeader id="wl-set" title={tx('تنبيهات السعر والتوفر', 'Price and stock alerts')} />
        <div className="space-y-3 px-5 pb-5">
          <ToggleRow label={tx('اعرض «نبّهني» في صفحة الأمنيات', 'Offer “Alert me” on the wishlist page')} hint={tx('بموافقة صريحة من العميل، برسالة لكل منتج', 'With the shopper’s explicit consent, one message per product')} checked={s.alerts} onChange={(v) => d.set({ alerts: v })} />
          {s.alerts && (
            <>
              <ToggleRow label={tx('عند نزول السعر', 'On a price drop')} checked={s.price} onChange={(v) => d.set({ price: v })} />
              {s.price && (
                <label className="flex items-center gap-2 text-sm">{tx('بنسبة لا تقل عن', 'By at least')}
                  <span className="inline-flex w-24 items-center gap-1"><NumInput value={s.minDropPct} onChange={(n) => d.set({ minDropPct: n })} className="h-9" aria-invalid={errs.includes('pct') || undefined} />٪</span>
                </label>
              )}
              {errs.includes('pct') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('من 1 إلى 90', 'From 1 to 90')}</p>}
              <ToggleRow label={tx('عند عودة منتج نافد للمخزون', 'When a sold-out product is back')} checked={s.stock} onChange={(v) => d.set({ stock: v })} />
              {errs.includes('kinds') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('اختر نوعًا واحدًا على الأقل', 'Choose at least one')}</p>}
            </>
          )}
        </div>
      </Card>

      <Card aria-labelledby="wl-all">
        <CardHeader id="wl-all" title={tx('كل التنبيهات', 'All alerts')} />
        <div className="px-5 pb-5">
          {states.length ? (
            <ul className="divide-y divide-border">
              {[...states].reverse().slice(0, 30).map(({ a, st }) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 truncate">{nameOf(a.productId)} <span className="text-xs text-muted">· {tx('عند الاشتراك', 'At opt-in')} <Money v={a.basePrice} />{a.baseInStock ? '' : tx(' · نافد', ' · sold out')}</span></span>
                  <span className="flex items-center gap-2"><bdi dir="ltr" className="text-xs text-muted">{maskContact({ channel: a.channel, value: a.contact })}</bdi>{stateBadge(st)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{tx('لا تنبيهات بعد.', 'No alerts yet.')}</p>}
        </div>
      </Card>

      {log.length > 0 && (
        <Card aria-labelledby="wl-log">
          <CardHeader id="wl-log" title={tx('سجل الإرسال', 'Send log')} action={<Simulated />} />
          <ul className="space-y-2 px-5 pb-5">
            {log.slice(0, 10).map((x) => (
              <li key={x.id} className="rounded-xl bg-surface-2 p-3 text-xs">
                <p className="mb-1 flex flex-wrap justify-between gap-2 text-muted"><span>{x.channel === 'email' ? tx('بريد', 'Email') : tx('رسالة نصية', 'SMS')} · <bdi dir="ltr">{x.contact}</bdi></span><span>{new Date(x.at).toLocaleString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })}</span></p>
                <p className="break-words text-fg">{x.text}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );

  const preview = (
    <PreviewFrame page="/wishlist" note={tx('ما يراه الزائر في صفحة «أمنياتي».', 'What a visitor sees on “My wishlist”.')}>
      <div className="space-y-3">
        <p className="text-base font-semibold">{tx('أمنياتي', 'My wishlist')}</p>
        <p className="rounded-lg border border-border p-2 text-xs text-muted">{tx('محفوظة في هذا المتصفح. سجّل الدخول لتنتقل إلى حسابك.', 'Saved in this browser. Sign in to move them to your account.')}</p>
        {s.alerts && (s.price || s.stock) ? (
          <div className={cn('space-y-1.5 rounded-lg border border-border p-3 text-xs')}>
            <p className="flex items-center gap-1.5 font-semibold"><BellRing className="size-3.5" aria-hidden="true" />{tx('نبّهني عند نزول السعر أو التوفر', 'Alert me on a price drop or restock')}</p>
            <p className="text-muted">{s.price && s.stock ? tx(`عند نزول السعر ${s.minDropPct}٪ أو أكثر، أو عودة المنتج للمخزون`, `When the price drops ${s.minDropPct}% or more, or it’s back in stock`) : s.price ? tx(`عند نزول السعر ${s.minDropPct}٪ أو أكثر`, `When the price drops ${s.minDropPct}% or more`) : tx('عند عودة المنتج للمخزون', 'When it’s back in stock')}</p>
            <div className="h-8 rounded-md border border-border bg-surface" />
            <p className="text-muted">☐ {tx('أوافق أن يراسلني المتجر بخصوص هذه المنتجات فقط', 'I agree the store may message me about these products only')}</p>
          </div>
        ) : <p className="text-xs text-muted">{tx('التنبيهات مطفأة: تظهر القائمة فقط.', 'Alerts off: only the list shows.')}</p>}
        <LinkButton size="sm" variant="secondary" href={link('/store/wishlist')}>{tx('افتح صفحة أمنياتي', 'Open My wishlist')}</LinkButton>
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.includes('pct') ? tx('نسبة نزول السعر من 1 إلى 90', 'Price-drop share must be 1 to 90') : errs.includes('kinds') ? tx('اختر نوع تنبيه واحدًا على الأقل', 'Choose at least one alert type') : undefined} />
      {confirm && (
        <Modal title={tx(`إرسال ${ready.length} تنبيهات`, `Send ${ready.length} alerts`)} description={tx('محاكاة: تُسجَّل الرسائل هنا ولا تصل لأحد. الربط الفعلي يحتاج مزوّد بريد أو رسائل.', 'Simulated: messages are logged here and reach no one. Real sending needs an email or SMS provider.')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={send}><Send className="size-4" aria-hidden="true" />{tx('أرسل (محاكاة)', 'Send (simulated)')}</Button></>}>
          <ul className="space-y-2">
            {ready.map(({ a, st }) => (
              <li key={a.id} className="rounded-xl bg-surface-2 p-3 text-xs">
                <p className="mb-1 text-muted">{a.channel === 'email' ? tx('بريد', 'Email') : tx('رسالة نصية', 'SMS')} · <bdi dir="ltr">{maskContact({ channel: a.channel, value: a.contact })}</bdi></p>
                <p className="break-words">{msg(a, st)}</p>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}
