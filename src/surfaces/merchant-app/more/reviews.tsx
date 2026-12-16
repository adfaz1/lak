// Reviews & questions (`#/m/reviews?v=pending|published|hidden|all`): latest first, publish / hide / reply with the
// same writes as `#/dashboard/marketing/reviews` (reviewsStore + logAction 'marketing'). Replies are public and publish
// the entry, as in the dashboard.
import { useState } from 'react';
import { Check, EyeOff, MessageSquareReply, ShieldAlert, Star } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { replace, type Route } from '../../../core/router';
import { logAction, productsStore, reviewsStore } from '../../merchant/stores';
import { can, canSee } from '../../merchant/perms';
import { looksSuspicious, type Review, type ReviewStatus } from '../../merchant/growth';
import { TODAY } from '../../dashboard/marketing/model';
import { useRole } from '../../dashboard/marketing/access';
import { Badge, EmptyState, ProductImage, Ref, cn, useTx, type Tone } from '../../../ds/ui';
import { Textarea, useToast } from '../../../ds/kit';
import { productPhoto } from '../../dashboard/model/media';
import { BigButton, Page, Sheet, TopBar } from '../kit';
import { mhref } from '../nav';
import { NoAccessScreen, backToMore } from './ui';

type View = ReviewStatus | 'all';
const VIEWS: View[] = ['pending', 'published', 'hidden', 'all'];
const S_TONE: Record<ReviewStatus, Tone> = { pending: 'amber', published: 'green', hidden: 'gray' };
/** The dashboard records review actions as 'you' (dashboard/marketing/reviews.tsx). */
const me = 'you';

export default function Reviews({ route }: { route: Route }) {
  const tx = useTx();
  const role = useRole();
  if (!canSee(role, 'marketing')) return <NoAccessScreen title={tx('التقييمات والأسئلة', 'Reviews & questions')} />;
  return <ReviewsScreen route={route} canManage={can(role, 'marketing.manage')} />;
}

function Stars({ n }: { n: number }) {
  const tx = useTx();
  return <span className="inline-flex items-center gap-0.5" role="img" aria-label={tx(`${n} من 5`, `${n} of 5`)}>{[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cn('size-3.5', i <= n ? 'fill-amber-400 text-amber-400' : 'text-border')} aria-hidden="true" />)}</span>;
}

function ReviewsScreen({ route, canManage }: { route: Route; canManage: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const all = reviewsStore.use();
  const products = productsStore.use();
  const [reply, setReply] = useState<Review | null>(null);
  const qv = route.query.get('v') as View | null;
  const view: View = qv && VIEWS.includes(qv) ? qv : 'pending';
  const rows = all.filter((r) => view === 'all' || r.status === view).sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const count = (v: View) => all.filter((r) => v === 'all' || r.status === v).length;
  const name = (v: View) => ({ pending: tx('بانتظارك', 'Pending'), published: tx('منشورة', 'Published'), hidden: tx('مخفية', 'Hidden'), all: tx('الكل', 'All') })[v];

  const setStatus = (r: Review, status: ReviewStatus) => {
    reviewsStore.set((l) => l.map((x) => (x.id === r.id ? { ...x, status, log: [...x.log, { what: status === 'published' ? 'published' as const : 'hidden' as const, by: me, at: TODAY }] } : x)));
    logAction('marketing', status === 'published' ? { ar: 'نشر 1 من التقييمات والأسئلة', en: 'Published 1 review(s)/question(s)' } : { ar: 'أخفى 1 من التقييمات والأسئلة', en: 'Hid 1 review(s)/question(s)' }, { target: r.id });
    toast({ tone: 'ok', text: status === 'published' ? tx('نُشر في صفحة المنتج', 'Published on the product page') : tx('أُخفي من المتجر', 'Hidden from the store'), action: { label: tx('تراجع', 'Undo'), run: () => reviewsStore.set((l) => l.map((x) => (x.id === r.id ? r : x))) } });
  };

  return (
    <>
      <TopBar title={tx('التقييمات والأسئلة', 'Reviews & questions')} back={backToMore(tx)} sub={tx(`${count('pending')} بانتظار المراجعة`, `${count('pending')} awaiting review`)} />
      <Page>
        <nav aria-label={tx('حالة المراجعة', 'Review status')} className="px-4">
          <ul className="grid grid-cols-4 gap-1 rounded-2xl bg-surface-2 p-1">
            {VIEWS.map((v) => (
              <li key={v}><a href={mhref('reviews', { v: v === 'pending' ? undefined : v })} onClick={(e) => { e.preventDefault(); replace(mhref('reviews', { v: v === 'pending' ? undefined : v })); }} aria-current={v === view ? 'page' : undefined}
                className={cn('flex min-h-11 flex-col items-center justify-center rounded-xl text-[12px] font-semibold leading-tight no-underline', v === view ? 'bg-surface text-fg shadow-sm' : 'text-muted')}>
                <span>{name(v)}</span><bdi dir="ltr" className="text-[11px] font-normal">{count(v)}</bdi></a></li>
            ))}
          </ul>
        </nav>
        {rows.length === 0 ? <div className="px-4"><EmptyState as="h2" icon={<Star className="size-6" aria-hidden="true" />} title={view === 'pending' ? tx('لا شيء بانتظار المراجعة', 'Nothing awaiting review') : tx('لا عناصر هنا', 'Nothing here')} /></div> : (
          <ul className="space-y-3 px-4" data-m-reviews>
            {rows.map((r) => {
              const p = products.find((x) => x.id === r.productId);
              return (
                <li key={r.id} className="rounded-2xl border border-border bg-surface p-4" data-m-review={r.id}>
                  <div className="flex items-center gap-2">
                    {p && <ProductImage src={productPhoto(p.id)} alt="" size={32} />}
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-muted">{p?.name[lang] ?? r.productId}</span>
                    <Badge tone={S_TONE[r.status]}>{name(r.status)}</Badge>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    {r.rating !== undefined ? <Stars n={r.rating} /> : <Badge tone="sky">{tx('سؤال', 'Question')}</Badge>}
                    <span className="font-semibold text-fg">{r.author[lang]}</span>
                    {r.verified && <span className="text-xs text-emerald-700 dark:text-emerald-400">{tx('مشترٍ موثّق', 'Verified buyer')}</span>}
                    <span className="text-xs text-muted"><Ref>{r.id}</Ref> · <bdi dir="ltr">{r.at}</bdi></span>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-fg" dir="auto">{r.text}</p>
                  {looksSuspicious(r.text) && <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"><ShieldAlert className="size-3.5" aria-hidden="true" />{tx('قد يحتوي رقمًا أو رابطًا أو إعلانًا', 'May contain a number, link or advert')}</p>}
                  {r.reply && <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2 text-[13px] text-fg" data-m-review-reply><span className="font-semibold">{tx('ردّك: ', 'Your reply: ')}</span>{r.reply.text}</p>}
                  {r.report && <p className="mt-2 text-xs text-red-700 dark:text-red-400">{tx('أُبلغ عنه لدى «لك»؛ يبقى مخفيًا حتى المراجعة.', 'Reported to LAK; stays hidden until reviewed.')}</p>}
                  {canManage && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {r.status !== 'published' && !r.report && (r.kind === 'review' || r.reply) && <button type="button" onClick={() => setStatus(r, 'published')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white" data-m-publish={r.id}><Check className="size-4" aria-hidden="true" />{tx('انشر', 'Publish')}</button>}
                      <button type="button" onClick={() => setReply(r)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-4 text-sm font-semibold text-fg" data-m-reply={r.id}><MessageSquareReply className="size-4 rtl:-scale-x-100" aria-hidden="true" />{r.reply ? tx('عدّل الرد', 'Edit reply') : r.kind === 'question' ? tx('أجب', 'Answer') : tx('رد', 'Reply')}</button>
                      {r.status !== 'hidden' && <button type="button" onClick={() => setStatus(r, 'hidden')} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-muted"><EyeOff className="size-4" aria-hidden="true" />{tx('أخفِ', 'Hide')}</button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!canManage && <p className="px-4 text-xs text-muted">{tx('دورك يعرض التقييمات فقط.', 'Your role can only view reviews.')}</p>}
        <div className="px-4"><a href="#/dashboard/marketing/reviews" className="flex min-h-12 items-center justify-center rounded-2xl border border-border bg-surface text-[15px] font-bold text-fg no-underline">{tx('الإعدادات والإبلاغ في لوحة التحكم', 'Settings and reporting in the dashboard')}</a></div>
      </Page>
      {reply && <ReplySheet r={reply} onClose={() => setReply(null)} />}
    </>
  );
}

function ReplySheet({ r, onClose }: { r: Review; onClose: () => void }) {
  const tx = useTx();
  const toast = useToast();
  const [text, setText] = useState(r.reply?.text ?? '');
  const [tried, setTried] = useState(false);
  const err = !text.trim() ? 'empty' : text.length > 500 ? 'long' : null;
  const publish = r.status !== 'published';
  /** Same write as the dashboard's reply dialog. */
  const save = () => {
    setTried(true);
    if (err) return;
    reviewsStore.set((l) => l.map((x) => (x.id === r.id ? { ...x, reply: { text: text.trim(), by: me, at: TODAY }, status: 'published', log: [...x.log, ...(publish ? [{ what: 'published' as const, by: me, at: TODAY }] : []), { what: 'replied' as const, by: me, at: TODAY }] } : x)));
    logAction('marketing', { ar: `رد على ${r.id}${publish ? ' ونشره' : ''}`, en: `Replied to ${r.id}${publish ? ' and published it' : ''}` }, { target: r.id });
    toast({ tone: 'ok', text: tx('نُشر الرد في صفحة المنتج', 'Reply published on the product page') });
    onClose();
  };
  return (
    <Sheet title={r.kind === 'question' ? tx('الإجابة على السؤال', 'Answer the question') : tx('الرد على التقييم', 'Reply to the review')} onClose={onClose}
      footer={<><BigButton tone="secondary" onClick={onClose}>{tx('إلغاء', 'Cancel')}</BigButton><BigButton onClick={save} data-m-reply-save="">{publish ? tx('انشر مع الرد', 'Publish with reply') : tx('احفظ الرد', 'Save reply')}</BigButton></>}>
      <p className="mb-2 rounded-xl bg-surface-2 px-3 py-2 text-sm text-fg" dir="auto">{r.text}</p>
      <label htmlFor="m-rv-reply" className="mb-1 block text-sm font-semibold text-fg">{tx('ردّك العلني', 'Your public reply')}</label>
      <Textarea id="m-rv-reply" rows={4} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder={tx('شكرًا لك…', 'Thank you…')} aria-invalid={tried && !!err || undefined} />
      <p className="mt-1 flex justify-between text-xs"><span className="font-medium text-red-600 dark:text-red-400" role="alert">{tried && err ? (err === 'empty' ? tx('اكتب الرد', 'Write the reply') : tx('الحد 500 حرف', '500 characters max')) : ''}</span><bdi dir="ltr" className="text-muted">{text.length} / 500</bdi></p>
      <p className="mt-2 text-xs text-muted">{publish ? tx('العنصر غير منشور؛ حفظ الرد ينشره معه في صفحة المنتج.', 'Not published yet; saving the reply publishes it on the product page.') : tx('الرد علني ويظهر تحت التقييم في صفحة المنتج.', 'Replies are public and appear under the review on the product page.')}</p>
    </Sheet>
  );
}
