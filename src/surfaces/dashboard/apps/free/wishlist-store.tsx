// «My wishlist» in the online store (free app «wishlist», only when installed and on): the saved products of a guest
// (this browser) or of the signed-in shopper, a sign-in that merges the guest's saves into the account, and an opt-in,
// with explicit consent, to alerts when a saved product's price drops or it is back in stock. /store/wishlist.
import { useState } from 'react';
import { BellRing, Heart } from 'lucide-react';
import { Button, EmptyState, LinkButton, cn, useTx } from '../../../../ds/ui';
import { Checkbox, Field, Input } from '../../../../ds/kit';
import { useCatalog } from '../../../storefront/data';
import { H1, PANEL, SimNote, WRAP, to } from '../../../storefront/kit';
import { accountStore, signIn } from '../../../storefront/state';
import { ProductGrid } from '../../../storefront/pages/Listing';
import { fromPrice, inStock, type Product } from '../../../storefront/domain';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { WISH_DEFAULTS, maskContact, parseContact } from './wishlist-model';
import { optIn, optOut, wishSubStore } from './wishlist-state';
import { useWishIds } from './wishlist-hooks';

export function useWishApp() {
  const apps = freeAppsStore.use();
  return isOn(apps, 'wishlist') ? settingsOf(apps, 'wishlist', WISH_DEFAULTS) : null;
}

/** /store/wishlist */
export function WishlistPage() {
  const tx = useTx();
  const s = useWishApp();
  if (!s) return <div className={cn(WRAP, 'py-16')}><EmptyState as="h1" title={tx('المفضلة في حسابك', 'Your wishlist is in your account')} action={<LinkButton href={to('/account', { tab: 'wishlist' })}>{tx('افتح المفضلة', 'Open the wishlist')}</LinkButton>} /></div>;
  return (
    <div className={cn(WRAP, 'py-6 sm:py-10')} data-free-app="wishlist">
      <h1 className={cn(H1, 'mb-6')}>{tx('أمنياتي', 'My wishlist')}</h1>
      <StoreWishlistBody />
    </div>
  );
}

/** The list, the guest's sign-in prompt and the alert opt-in. `inAccount` hides the sign-in prompt (the account page has its own). */
export function StoreWishlistBody({ inAccount }: { inAccount?: boolean }) {
  const tx = useTx();
  const s = useWishApp() ?? WISH_DEFAULTS;
  const acc = accountStore.use();
  const ids = useWishIds();
  const catalog = useCatalog();
  const products = ids.map((id) => catalog.find((p) => p.id === id)).filter((p): p is Product => !!p);
  const guest = !acc.signedIn;
  return (
    <div className="space-y-6" data-free-app="wishlist">
      {guest && !inAccount && (
        <div className={cn(PANEL, 'flex flex-wrap items-center justify-between gap-3 p-4')}>
          <p className="min-w-0 flex-1 basis-60 text-sm text-muted">{tx('محفوظة في هذا المتصفح. سجّل الدخول لتنتقل إلى حسابك وتجدها في أي جهاز.', 'Saved in this browser. Sign in to move them to your account and find them anywhere.')}</p>
          <Button variant="secondary" onClick={signIn}>{tx('سجّل الدخول واحفظها', 'Sign in and keep them')}</Button>
        </div>
      )}
      {products.length ? <ProductGrid products={products} /> : <EmptyState as="h2" icon={<Heart className="size-6" aria-hidden="true" />} title={tx('لا منتجات في أمنياتك بعد', 'Nothing on your wishlist yet')} action={<LinkButton href={to('/c/all')}>{tx('تصفّح المنتجات', 'Browse products')}</LinkButton>}>{tx('اضغط القلب على أي منتج لحفظه هنا.', 'Tap the heart on any product to save it here.')}</EmptyState>}
      {s.alerts && (s.price || s.stock) && products.length > 0 && <AlertOptIn products={products} price={s.price} stock={s.stock} pct={s.minDropPct} />}
    </div>
  );
}

function AlertOptIn({ products, price, stock, pct }: { products: Product[]; price: boolean; stock: boolean; pct: number }) {
  const tx = useTx();
  const sub = wishSubStore.use();
  const [raw, setRaw] = useState('');
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState<{ contact?: string; agree?: string }>({});
  const [done, setDone] = useState<number | null>(null);
  const what = price && stock ? tx(`عند نزول السعر ${pct}٪ أو أكثر، أو عودة المنتج للمخزون`, `when the price drops ${pct}% or more, or it’s back in stock`)
    : price ? tx(`عند نزول السعر ${pct}٪ أو أكثر`, `when the price drops ${pct}% or more`) : tx('عند عودة المنتج للمخزون', 'when it’s back in stock');
  const submit = () => {
    const c = parseContact(raw);
    const e = { contact: c ? undefined : tx('اكتب بريدًا صحيحًا أو جوالًا سعوديًا يبدأ بـ 05', 'Enter a valid email or a Saudi mobile starting 05'), agree: agree ? undefined : tx('الموافقة مطلوبة لنراسلك', 'Your consent is needed to message you') };
    setErr(e);
    if (!c || !agree) return;
    const n = optIn(c.channel, c.value, products.map((p) => p.id), (id) => { const p = products.find((x) => x.id === id); return p && { price: fromPrice(p), inStock: inStock(p) }; });
    setDone(n); setRaw(''); setAgree(false);
  };
  return (
    <section aria-labelledby="wl-alert-h" className={cn(PANEL, 'space-y-3 p-5')}>
      <h2 id="wl-alert-h" className="flex items-center gap-2 text-[15px] font-semibold"><BellRing className="size-4 text-muted" aria-hidden="true" />{tx('نبّهني عند نزول السعر أو التوفر', 'Alert me on a price drop or restock')}</h2>
      {sub ? (
        <>
          <p role="status" className="text-sm">{tx(`سننبهك على ${maskContact({ channel: sub.channel, value: sub.contact })} ${what}، لكل منتج في أمنياتك.`, `We’ll alert ${maskContact({ channel: sub.channel, value: sub.contact })} ${what}, for every product on your list.`)}{done !== null ? tx(` (أُضيف ${done})`, ` (${done} added)`) : ''}</p>
          <Button size="sm" variant="ghost" onClick={() => { optOut(); setDone(null); }}>{tx('أوقف التنبيهات', 'Stop alerts')}</Button>
        </>
      ) : (
        <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <p className="text-sm text-muted">{tx(`رسالة واحدة لكل منتج ${what}. لا رسائل تسويقية أخرى.`, `One message per product ${what}. No other marketing.`)}</p>
          <Field label={tx('البريد أو الجوال', 'Email or mobile')} error={err.contact}>
            {(p) => <Input {...p} dir="ltr" autoComplete="email" inputMode="email" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="name@mail.com · 05xxxxxxxx" className="sm:max-w-sm" />}
          </Field>
          <div>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox checked={agree} onChange={setAgree} label={tx('أوافق على مراسلتي بخصوص هذه المنتجات', 'I agree to be messaged about these products')} />
              <span>{tx('أوافق أن يراسلني المتجر بخصوص هذه المنتجات فقط، ويمكنني الإيقاف في أي وقت.', 'I agree the store may message me about these products only; I can stop any time.')}</span>
            </label>
            {err.agree && <p role="alert" className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">{err.agree}</p>}
          </div>
          <Button type="submit">{tx('فعّل التنبيه', 'Turn on alerts')}</Button>
        </form>
      )}
      <SimNote>{tx('الإرسال في هذه المعاينة محاكاة: يصل التنبيه لقائمة التاجر ولا تُرسل رسالة فعلية.', 'Sending is simulated in this preview: the alert reaches the merchant’s list; no real message is sent.')}</SimNote>
    </section>
  );
}
