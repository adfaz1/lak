// Marketing home: the next real season from the marketing calendar (days left, when to start) with «جهّز خطة», a
// prefilled set of drafts (coupon + bundle + reminder) previewed before anything is created and never activated; then
// three goals, each listing its tools with live numbers from the merchant's own data.
import { useState, type ReactNode } from 'react';
import { ArrowLeft, BellRing, CalendarDays, Gift, Layers, Package, Repeat2, ShoppingBag, TicketPercent, UserPlus, Wallet } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { link } from '../../../core/router';
import { cartsStore, couponsStore, currentActor, loyaltyStore, logAction, ordersStore, pointsStore, productsStore } from '../../merchant/stores';
import { cashbackStore, walletStore } from '../../merchant/wallet-store';
import { walletLiability } from '../../merchant/wallet';
import { applyOffer, audience, pointsLiability, type OfferLine } from '../../merchant/growth';
import { Badge, Button, Card, CardHeader, Money, Ref, cn, useTx } from '../../../ds/ui';
import { Alert, Checkbox, Field, Input, Modal, Simulated, useToast } from '../../../ds/kit';
import { useUnsaved } from '../unsaved';
import { calendarStore } from '../calendar/index';
import { riyadhToday } from '../calendar/model';
import { freeAppsStore, isOn } from '../apps/free/registry';
import { SAMPLES, TODAY, campaignsStore, previewOffer, recoveryTotals } from './model';
import { sequenceStore } from './reminders-model';
import { collabsStore, partnersStore } from './affiliates-store';
import { discountsGiven, nextSeason, offerCounts, planCoupons, planIssues, seasonPlan, type SeasonPlan } from './home-model';
import { Locked } from './access';

export default function MarketingHome({ empty, canManage }: { empty: boolean; canManage: boolean }) {
  return (
    <div className="space-y-6">
      <SeasonCard canManage={canManage} />
      <Goals empty={empty} />
    </div>
  );
}

const fmt = (iso: string, lang: 'ar' | 'en') => new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

function SeasonCard({ canManage }: { canManage: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const cal = calendarStore.use();
  const coupons = couponsStore.use();
  const [open, setOpen] = useState(false);
  const today = riyadhToday(Date.now());
  const s = nextSeason(today);
  if (!s) return null;
  const plan = cal.plans.find((p) => p.occasion === s.o.id);
  const drafts = plan ? plan.pieces.filter((x) => x.kind === 'coupon' && x.ref).map((x) => coupons.find((c) => c.code === x.ref)).filter((c): c is NonNullable<typeof c> => !!c) : [];
  return (
    <Card aria-labelledby="h-season" className="overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-brand-500/10 text-center text-brand-700 dark:text-brand-200">
            <span><span className="block text-2xl font-bold tabular-nums leading-none">{s.inDays}</span><span className="text-[11px]">{tx('يومًا', 'days')}</span></span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-muted">{tx('الموسم القادم', 'Next season')}</p>
            <h2 id="h-season" className="text-lg font-bold text-fg">{s.running ? tx(`${s.o.name.ar} بدأ`, `${s.o.name.en} has started`) : tx(`${s.o.name.ar} بعد ${s.inDays} يومًا`, `${s.o.name.en} in ${s.inDays} days`)}</h2>
            <p className="mt-0.5 text-sm text-muted">
              {s.prepNow ? tx('وقت التجهيز الآن', 'Time to prepare is now') : tx(`ابدأ التجهيز ${fmt(s.prepFrom, 'ar')}`, `Start preparing ${fmt(s.prepFrom, 'en')}`)}
              {' · '}{s.o.idea[lang]}
              {s.o.approx && <span className="text-subtle">{tx(' · التاريخ تقديري برؤية الهلال', ' · date estimated, moon sighting')}</span>}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a href={link('/dashboard/calendar')} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-fg"><CalendarDays className="size-4" aria-hidden="true" />{tx('التقويم', 'Calendar')}</a>
          {canManage ? <Button onClick={() => setOpen(true)}>{plan ? tx('جهّز خطة أخرى', 'Prepare another plan') : tx('جهّز خطة', 'Prepare a plan')}</Button> : <Locked>{tx('التجهيز للمالك والتسويق', 'Preparing is for Owner and Marketing')}</Locked>}
        </div>
      </div>
      {plan && (
        <div className="border-t border-border bg-surface-2/50 px-5 py-3">
          <p className="text-[13px] font-semibold text-fg">{tx(`خطتك لـ${s.o.name.ar}: ${drafts.length} عروض و${plan.pieces.filter((x) => x.kind === 'reminder').length ? 'تذكير' : 'بلا تذكير'}`, `Your ${s.o.name.en} plan: ${drafts.length} offers${plan.pieces.some((x) => x.kind === 'reminder') ? ' and a reminder' : ''}`)}</p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {drafts.map((c) => (
              <li key={c.code}><a href={link(`/dashboard/marketing/coupons/${c.code}`)} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-[13px] hover:border-brand-300">
                <Ref>{c.code}</Ref><Badge tone={c.status === 'draft' ? 'gray' : 'green'}>{c.status === 'draft' ? tx('مسودة', 'Draft') : tx('مفعّل', 'Active')}</Badge>
              </a></li>
            ))}
          </ul>
        </div>
      )}
      {open && <PlanModal onClose={() => setOpen(false)} />}
    </Card>
  );
}

/** «جهّز خطة»: the prefilled coupon, bundle and reminder, each previewed; creating makes drafts only. */
function PlanModal({ onClose }: { onClose: () => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const products = productsStore.use();
  const coupons = couponsStore.use();
  const today = riyadhToday(Date.now());
  const s = nextSeason(today)!;
  const [base] = useState(() => seasonPlan(s.o, today, products, coupons));
  const [code, setCode] = useState(base.coupon.code);
  const [pct, setPct] = useState(String(base.coupon.pct));
  const [price, setPrice] = useState(base.bundle ? String(base.bundle.price / 100) : '');
  const [pick, setPick] = useState({ coupon: true, bundle: !!base.bundle, reminder: true });
  const [tried, setTried] = useState(false);
  useUnsaved(true, { ar: 'خطة موسم لم تُنشأ', en: 'Season plan not created' });
  const latin = (x: string) => x.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).trim();
  const plan: SeasonPlan = {
    ...base,
    coupon: { ...base.coupon, code, pct: Number(latin(pct)) },
    bundle: base.bundle && { ...base.bundle, price: Math.round(Number(latin(price)) * 100) },
  };
  const issues = planIssues(plan, coupons.map((c) => c.code)).filter((i) => (i === 'price' ? pick.bundle : pick.coupon));
  const made = planCoupons(plan);
  const cPrev = pick.coupon && !issues.includes('pct') ? previewOffer(made[0], SAMPLES[0], products) : null;
  // The bundle on a basket of the three cheapest items of its category: the smallest saving a shopper can get.
  const bLines: OfferLine[] = plan.bundle ? products.filter((p) => p.status === 'active' && p.category.en === plan.bundle!.category).sort((a, b) => a.price - b.price).slice(0, 3).map((p) => ({ productId: p.id, category: p.category.en, qty: 1, unit: p.price })) : [];
  const bPrev = plan.bundle && made[1] && !issues.includes('price') ? applyOffer({ ...made[1], status: 'active', starts: TODAY }, bLines, { shipping: 0, customerUses: 0 }, TODAY) : null;
  const n = Number(pick.coupon) + Number(pick.bundle && !!plan.bundle) + Number(pick.reminder);

  const create = () => {
    setTried(true);
    if (issues.length || n === 0) return;
    const prev = { coupons: couponsStore.get(), cal: calendarStore.get() };
    const add = made.filter((_, i) => (i === 0 ? pick.coupon : pick.bundle));
    couponsStore.set((l) => [...add, ...l]);
    const who = currentActor().name;
    const at = new Date().toISOString();
    const id = `pl${Date.now().toString(36)}`;
    calendarStore.set((c) => ({
      plans: [...c.plans, { id, name: s.o.name[lang], start: plan.coupon.starts, end: plan.coupon.ends, occasion: s.o.id, pieces: [...add.map((x) => ({ kind: 'coupon' as const, ref: x.code })), ...(pick.reminder ? [{ kind: 'reminder' as const }] : [])], by: who, at }],
      reminders: pick.reminder ? [...c.reminders, { id: `rm${Date.now().toString(36)}`, day: plan.reminder.day, text: plan.reminder.text[lang], done: false, by: who, at }] : c.reminders,
    }));
    logAction('marketing', { ar: `جهّز خطة ${s.o.name.ar}: ${add.map((x) => x.code).join('، ')}${pick.reminder ? ' وتذكير' : ''} (مسودات)`, en: `Prepared a ${s.o.name.en} plan: ${add.map((x) => x.code).join(', ')}${pick.reminder ? ' and a reminder' : ''} (drafts)` }, { target: s.o.id });
    toast({ tone: 'ok', text: tx('أُنشئت المسودات. لا شيء مفعّل حتى تفعّله.', 'Drafts created. Nothing is live until you activate it.'), action: { label: tx('تراجع', 'Undo'), run: () => { couponsStore.set(prev.coupons); calendarStore.set(prev.cal); } } });
    onClose();
  };

  return (
    <Modal size="lg" title={tx(`خطة ${s.o.name.ar}`, `${s.o.name.en} plan`)} onClose={onClose}
      description={tx('معبّأة من متجرك. كل شيء يُنشأ مسودة؛ لا يتغير شيء عند العميل حتى تفعّله.', 'Filled from your store. Everything is created as a draft; shoppers see nothing until you activate it.')}
      footer={<><Button variant="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={create} disabled={n === 0}>{tx(`أنشئ ${n} مسودات`, `Create ${n} drafts`)}</Button></>}>
      <Piece on={pick.coupon} onToggle={(v) => setPick((p) => ({ ...p, coupon: v }))} icon={<TicketPercent className="size-4" aria-hidden="true" />}
        title={tx('كوبون الموسم', 'Season coupon')} sub={tx(`من ${fmt(plan.coupon.starts, 'ar')} إلى ${fmt(plan.coupon.ends, 'ar')} · مرة لكل عميل`, `${fmt(plan.coupon.starts, 'en')} to ${fmt(plan.coupon.ends, 'en')} · once per customer`)}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={tx('الكود', 'Code')} error={tried && issues.includes('code') ? tx('4–16 حرفًا لاتينيًا كبيرًا أو رقمًا، غير مستخدم', '4–16 capital letters or digits, not in use') : null}>{(f) => <Input {...f} dir="ltr" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ''))} />}</Field>
          <Field label={tx('الخصم %', '% off')} error={tried && issues.includes('pct') ? tx('من 1 إلى 90', '1 to 90') : null}>{(f) => <Input {...f} dir="ltr" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} />}</Field>
        </div>
        {cPrev && <p className="text-[13px] text-muted">{SAMPLES[0].label[lang]}: <Money v={cPrev.before} /> <ArrowLeft className="inline size-3 ltr:rotate-180" aria-hidden="true" /> <span className="font-semibold text-fg"><Money v={cPrev.total} /></span></p>}
      </Piece>
      {plan.bundle ? (
        <Piece on={pick.bundle} onToggle={(v) => setPick((p) => ({ ...p, bundle: v }))} icon={<Package className="size-4" aria-hidden="true" />}
          title={tx(`حزمة ${plan.bundle.categoryName.ar}: أي ${plan.bundle.qty} قطع بسعر ثابت`, `${plan.bundle.categoryName.en} bundle: any ${plan.bundle.qty} for a fixed price`)} sub={tx('عرض تلقائي بلا كود، بنفس فترة الكوبون', 'Automatic, no code, same dates as the coupon')}>
          <Field label={tx('سعر الحزمة (ر.س)', 'Bundle price (SAR)')} className="max-w-48" error={tried && issues.includes('price') ? tx('أقل من السعر المعتاد وأكبر من صفر', 'Above zero and below the usual price') : null}>{(f) => <Input {...f} dir="ltr" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
          {bPrev && <p className="text-[13px] text-muted">{tx('أرخص 3 قطع: ', 'Cheapest 3: ')}<s><Money v={plan.bundle.usual} /></s> <ArrowLeft className="inline size-3 ltr:rotate-180" aria-hidden="true" /> <span className="font-semibold text-fg"><Money v={bPrev.subtotal - bPrev.discount} /></span>{tx(' · الأغلى يوفّر أكثر', ' · dearer items save more')}</p>}
        </Piece>
      ) : <Alert tone="info">{tx('لا تصنيف فيه 3 منتجات نشطة، فلا حزمة مقترحة.', 'No category has 3 active products, so no bundle is suggested.')}</Alert>}
      <Piece on={pick.reminder} onToggle={(v) => setPick((p) => ({ ...p, reminder: v }))} icon={<BellRing className="size-4" aria-hidden="true" />}
        title={tx(`تذكير لك في التقويم ${fmt(plan.reminder.day, 'ar')}`, `A reminder for you in the calendar on ${fmt(plan.reminder.day, 'en')}`)} sub={plan.reminder.text[lang]} />
      {tried && n === 0 && <p className="text-xs font-medium text-red-600 dark:text-red-400">{tx('اختر شيئًا واحدًا على الأقل', 'Pick at least one')}</p>}
      <Simulated />
    </Modal>
  );
}

function Piece({ on, onToggle, icon, title, sub, children }: { on: boolean; onToggle: (v: boolean) => void; icon: ReactNode; title: string; sub: string; children?: ReactNode }) {
  return (
    <div className={cn('space-y-3 rounded-xl border p-3', on ? 'border-brand-300 bg-brand-500/5' : 'border-border')}>
      <label className="flex items-start gap-3">
        <Checkbox checked={on} label={title} onChange={onToggle} />
        <span className="min-w-0 flex-1"><span className="flex items-center gap-1.5 text-sm font-semibold text-fg">{icon}{title}</span><span className="block text-xs text-muted">{sub}</span></span>
      </label>
      {on && children && <div className="space-y-2 ps-8">{children}</div>}
    </div>
  );
}

/* ---------- Goals ---------- */

interface Tool { icon: ReactNode; name: string; href: string; live: ReactNode; on?: boolean }

function Goals({ empty }: { empty: boolean }) {
  const tx = useTx();
  const coupons = couponsStore.use();
  const orders = ordersStore.use();
  const carts = cartsStore.use();
  const seq = sequenceStore.use();
  const loyalty = loyaltyStore.use();
  const points = pointsStore.use();
  const ledger = walletStore.use();
  const cashback = cashbackStore.use();
  const apps = freeAppsStore.use();
  const partners = partnersStore.use();
  const collabs = collabsStore.use();
  const campaigns = campaignsStore.use();
  const z = (n: number) => (empty ? 0 : n);
  const state = (live: number, drafts: number) => (live || drafts ? tx(`يعمل ${live} · مسودة ${drafts}`, `${live} live · ${drafts} draft`) : tx('لا شيء بعد', 'None yet'));
  const appTool = (id: 'volume' | 'freegift' | 'referral') => (isOn(apps, id) ? tx('مفعّل', 'On') : tx('غير مفعّل', 'Off'));

  const items = offerCounts(coupons, ['percent', 'fixed', 'bogo'], TODAY, true);
  const bt = offerCounts(coupons, ['bundle', 'tiered'], TODAY);
  const given = discountsGiven(orders);
  const fees = offerCounts(coupons, ['freeShip', 'codWaive'], TODAY);
  const elig = audience(carts, 'email', 4).eligible.length;
  const rec = recoveryTotals(carts);
  const wl = walletLiability(ledger, TODAY);
  const codes = offerCounts(coupons, ['percent', 'fixed', 'freeShip', 'codWaive', 'tiered', 'bundle'], TODAY, false);
  const used = coupons.filter((c) => !c.origin && !c.auto).reduce((s, c) => s + c.used, 0);
  const affs = partners.filter((p) => p.kind === 'affiliate' && p.status === 'active').length;
  const infl = collabs.filter((c) => c.status === 'active').length;
  const last = campaigns[0];

  const goals: { id: string; title: string; hint: string; icon: ReactNode; tools: Tool[] }[] = [
    { id: 'basket', icon: <ShoppingBag className="size-5" aria-hidden="true" />, title: tx('زد قيمة السلة', 'Grow the basket'), hint: tx('العميل يشتري أكثر في الطلب نفسه', 'Customers buy more in the same order'), tools: [
      { icon: <Layers className="size-4" aria-hidden="true" />, name: tx('حزمة بسعر ثابت وخصم متدرج', 'Fixed-price bundle & tiered discount'), href: link('/dashboard/marketing/offers', { type: 'bundle' }), live: state(z(bt.live), z(bt.drafts)) },
      { icon: <TicketPercent className="size-4" aria-hidden="true" />, name: tx('عروض تلقائية على المنتجات', 'Automatic item offers'), href: link('/dashboard/marketing/offers', { how: 'auto' }), live: state(z(items.live), z(items.drafts)) },
      { icon: <Package className="size-4" aria-hidden="true" />, name: tx('الشحن المجاني وإعفاء رسوم الاستلام', 'Free shipping & COD-fee waiver'), href: link('/dashboard/marketing/offers', { type: 'freeShip' }), live: state(z(fees.live), z(fees.drafts)) },
      { icon: <Repeat2 className="size-4" aria-hidden="true" />, name: tx('اشترِ أكثر وفّر أكثر (تطبيق)', 'Buy more, save more (app)'), href: link('/dashboard/apps/free/volume'), live: appTool('volume'), on: isOn(apps, 'volume') },
      { icon: <Gift className="size-4" aria-hidden="true" />, name: tx('هدية مع الطلب (تطبيق)', 'Free gift with order (app)'), href: link('/dashboard/apps/free/freegift'), live: appTool('freegift'), on: isOn(apps, 'freegift') },
    ] },
    { id: 'return', icon: <Repeat2 className="size-5" aria-hidden="true" />, title: tx('رجّع العميل', 'Bring customers back'), hint: tx('من ترك سلته أو اشترى سابقًا', 'People who left a bag or bought before'), tools: [
      { icon: <ShoppingBag className="size-4" aria-hidden="true" />, name: tx('السلال المتروكة', 'Abandoned carts'), href: link('/dashboard/marketing', { tab: 'carts' }), live: rec.revenue > 0 ? <>{tx(`${z(elig)} يمكن تذكيرها · استُرجع `, `${z(elig)} can be reminded · recovered `)}<Money v={rec.revenue} /></> : tx(`${z(elig)} يمكن تذكيرها · لم يُسترجع شيء بعد`, `${z(elig)} can be reminded · nothing recovered yet`) },
      { icon: <BellRing className="size-4" aria-hidden="true" />, name: tx('تذكيرات السلة وإعادة الشراء', 'Cart & reorder reminders'), href: link('/dashboard/marketing/reminders'), live: seq.status === 'active' ? tx('التسلسل يعمل', 'Sequence running') : seq.status === 'paused' ? tx('التسلسل موقوف', 'Sequence paused') : tx('مسودة', 'Draft'), on: seq.status === 'active' },
      { icon: <Gift className="size-4" aria-hidden="true" />, name: tx('برنامج الولاء', 'Loyalty programme'), href: link('/dashboard/marketing/loyalty'), live: loyalty.enabled ? <>{tx('نقاط قائمة ', 'Points owed ')}<Money v={z(pointsLiability(points, loyalty))} /></> : tx('غير مفعّل', 'Off'), on: loyalty.enabled },
      { icon: <Wallet className="size-4" aria-hidden="true" />, name: tx('المحفظة والكاش باك', 'Wallet & cashback'), href: link('/dashboard/marketing/wallet'), live: <>{tx(`رصيد قائم `, 'Credit owed ')}<Money v={z(wl.outstanding)} />{tx(` · كاش باك يعمل ${z(cashback.filter((c) => c.status === 'active').length)}`, ` · ${z(cashback.filter((c) => c.status === 'active').length)} cashback live`)}</> },
    ] },
    { id: 'new', icon: <UserPlus className="size-5" aria-hidden="true" />, title: tx('اكسب عملاء جدد', 'Win new customers'), hint: tx('من يسمع عنك لأول مرة', 'People hearing of you for the first time'), tools: [
      { icon: <TicketPercent className="size-4" aria-hidden="true" />, name: tx('أكواد الخصم والأكواد الفريدة', 'Codes & unique-code batches'), href: link('/dashboard/marketing/offers', { how: 'code' }), live: <>{state(z(codes.live), z(codes.drafts))}{tx(` · ${z(used)} استخدامًا`, ` · ${z(used)} uses`)}</> },
      { icon: <UserPlus className="size-4" aria-hidden="true" />, name: tx('التسويق بالعمولة', 'Affiliates'), href: link('/dashboard/marketing/affiliates'), live: tx(`${z(affs)} مسوق نشط`, `${z(affs)} active affiliates`) },
      { icon: <Layers className="size-4" aria-hidden="true" />, name: tx('المؤثرون', 'Influencers'), href: link('/dashboard/marketing/influencers'), live: tx(`${z(infl)} تعاون جارٍ`, `${z(infl)} running collaborations`) },
      { icon: <Gift className="size-4" aria-hidden="true" />, name: tx('ادعُ صديقًا (تطبيق)', 'Refer a friend (app)'), href: link('/dashboard/apps/free/referral'), live: appTool('referral'), on: isOn(apps, 'referral') },
      { icon: <BellRing className="size-4" aria-hidden="true" />, name: tx('الحملات', 'Campaigns'), href: link('/dashboard/marketing', { tab: 'campaigns' }), live: last && !empty ? <>{tx(`آخر حملة ${last.id}: `, `Last ${last.id}: `)}{last.result ? <Money v={last.result.revenue} /> : tx('بلا نتيجة بعد', 'no result yet')}</> : tx('لا حملات بعد', 'No campaigns yet') },
    ] },
  ];

  return (
    <section aria-labelledby="h-goals" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="h-goals" className="text-base font-bold text-fg">{tx('ابدأ من هدفك', 'Start from your goal')}</h2>
        <p className="text-xs text-muted">{given.orders && !empty ? <>{tx(`خصومات آخر 30 يومًا: `, 'Discounts, last 30 days: ')}<Money v={given.amount} />{tx(` على ${given.orders} طلب`, ` on ${given.orders} orders`)}</> : tx('لا خصومات على طلبات آخر 30 يومًا', 'No discounts on orders in the last 30 days')}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {goals.map((g) => (
          <Card key={g.id} aria-labelledby={`h-goal-${g.id}`}>
            <CardHeader id={`h-goal-${g.id}`} title={<span className="flex items-center gap-2"><span className="grid size-8 place-items-center rounded-lg bg-brand-500/10 text-brand-700 dark:text-brand-200">{g.icon}</span>{g.title}</span>} hint={g.hint} />
            <ul className="divide-y divide-border !border-t !border-border">
              {g.tools.map((t) => (
                <li key={t.name}>
                  <a href={t.href} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2/60">
                    <span className="text-muted">{t.icon}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-fg">{t.name}</span><span className={cn('block text-xs tabular-nums', t.on ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted')}>{t.live}</span></span>
                    <ArrowLeft className="size-4 shrink-0 text-subtle ltr:rotate-180" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
