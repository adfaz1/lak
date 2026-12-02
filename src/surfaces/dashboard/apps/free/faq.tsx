// FAQ settings (`#/dashboard/apps/free/faq`): store questions for `/store/faq` and per-product questions shown on
// product pages, both languages, order and on/off; answered shopper questions can be copied in. Results: questions
// published, page views and searches that found nothing (this session).
import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, CircleHelp, Copy, Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { productsStore, reviewsStore } from '../../../merchant/stores';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, Segmented, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Select, Switch, Textarea } from '../../../../ds/kit';
import type { FreeAppId } from './registry';
import { FAQ_DEFAULTS, FAQ_MAX, faqErrors, faqItemErrors, fromQuestion, importable, nextFaqId, storeFaqs, type FaqError, type FaqItem, type FaqSettings } from './faq-model';
import { mkLogStore } from './marketing-state';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { StoreLink } from './marketing-ui';

export default function FaqScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const d = useAppDraft<FaqSettings>(id, FAQ_DEFAULTS, faqErrors);
  const s = d.draft;
  const products = productsStore.use();
  const reviews = reviewsStore.use();
  const log = mkLogStore.use();
  const [tab, setTab] = useState<'store' | 'product'>('store');
  const [pid, setPid] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const shown = s.items.filter((x) => (tab === 'store' ? !x.productId : !!x.productId && (!pid || x.productId === pid)));
  const can = importable(reviews, s.items);
  const setItem = (iid: string, p: Partial<FaqItem>) => d.set({ items: s.items.map((x) => (x.id === iid ? { ...x, ...p } : x)) });
  const move = (iid: string, dir: -1 | 1) => {
    const ids = shown.map((x) => x.id);
    const j = ids.indexOf(iid) + dir;
    if (j < 0 || j >= ids.length) return;
    const a = s.items.findIndex((x) => x.id === iid), b = s.items.findIndex((x) => x.id === ids[j]);
    const items = [...s.items];
    [items[a], items[b]] = [items[b], items[a]];
    d.set({ items });
  };
  const add = () => {
    const nid = nextFaqId(s.items);
    const productId = tab === 'product' ? pid || products[0]?.id : undefined;
    d.set({ items: [...s.items, { id: nid, on: true, q: { ar: '', en: '' }, a: { ar: '', en: '' }, ...(productId ? { productId } : {}) }] });
    setOpen(nid);
  };
  const copyIn = (rid: string) => {
    const r = reviews.find((x) => x.id === rid)!;
    const nid = nextFaqId(s.items);
    d.set({ items: [...s.items, fromQuestion(r, nid)] });
    setTab('product'); setPid(r.productId); setOpen(nid);
  };
  const errText: Record<FaqError, string> = { qAr: tx('السؤال بالعربية', 'Arabic question'), qEn: tx('السؤال بالإنجليزية', 'English question'), aAr: tx('الإجابة بالعربية', 'Arabic answer'), aEn: tx('الإجابة بالإنجليزية', 'English answer'), long: tx('النص طويل جدًا', 'Text too long'), dup: tx('سؤال مكرر', 'Duplicate question') };
  const pname = (p?: string) => products.find((x) => x.id === p)?.name[lang] ?? p;

  const results = (
    <Results items={[
      { label: tx('أسئلة المتجر', 'Store questions'), value: storeFaqs(d.saved).length },
      { label: tx('أسئلة المنتجات', 'Product questions'), value: d.saved.items.filter((x) => x.on && x.productId).length },
      { label: tx('زيارات الصفحة', 'Page views'), value: log.views.faq ?? 0, sim: true },
      { label: tx('بحث بلا نتيجة', 'Searches with no answer'), value: log.faqMisses.length, sim: true, hint: tx('ما كتبه الزوار ولم يجدوا له سؤالًا: أضفه للأسئلة', 'What shoppers typed and found nothing for: add it') },
    ]} />
  );

  const settings = (
    <>
      {log.faqMisses.length > 0 && (
        <Card aria-labelledby="fq-miss">
          <CardHeader id="fq-miss" title={tx('بحث الزوار بلا نتيجة', 'Shopper searches with no answer')} />
          <ul className="flex flex-wrap gap-1.5 px-5 pb-5">{log.faqMisses.map((q) => <li key={q}><Badge tone="amber">{q}</Badge></li>)}</ul>
        </Card>
      )}
      <Card aria-labelledby="fq-where">
        <CardHeader id="fq-where" title={tx('أين تظهر', 'Where it shows')} action={<StoreLink path="/faq">{tx('افتح الصفحة', 'Open the page')}</StoreLink>} />
        <div className="space-y-3 px-5 pb-5">
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('صفحة الأسئلة الشائعة ورابطها في التذييل', 'The FAQ page and its footer link')}</span><Switch checked={s.page} onChange={(v) => d.set({ page: v })} label={tx('صفحة الأسئلة الشائعة', 'FAQ page')} /></label>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3"><span className="text-sm font-medium text-fg">{tx('قسم الأسئلة في صفحات المنتجات', 'Questions on product pages')}</span><Switch checked={s.product} onChange={(v) => d.set({ product: v })} label={tx('أسئلة المنتجات', 'Product questions')} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('عنوان الصفحة بالعربية', 'Page title (Arabic)')} error={!s.title.ar.trim() ? tx('مطلوب', 'Required') : null}>{(p) => <Input {...p} dir="rtl" value={s.title.ar} onChange={(e) => d.set({ title: { ...s.title, ar: e.target.value } })} maxLength={60} />}</Field>
            <Field label={tx('عنوان الصفحة بالإنجليزية', 'Page title (English)')} error={!s.title.en.trim() ? tx('مطلوب', 'Required') : null}>{(p) => <Input {...p} dir="ltr" value={s.title.en} onChange={(e) => d.set({ title: { ...s.title, en: e.target.value } })} maxLength={60} />}</Field>
          </div>
        </div>
      </Card>
      <Card aria-labelledby="fq-items">
        <CardHeader id="fq-items" title={tx('الأسئلة', 'Questions')} hint={<InfoHint>{tx('كل سؤال بالعربية والإنجليزية. المطفأ لا يظهر في المتجر.', 'Each question in Arabic and English. Switched-off ones don’t show in the store.')}</InfoHint>}
          action={<Button size="sm" onClick={add} disabled={s.items.length >= FAQ_MAX || (tab === 'product' && !products.length)}><Plus className="size-4" aria-hidden="true" />{tx('سؤال', 'Question')}</Button>} />
        <div className="flex flex-wrap items-end gap-3 px-5 pb-3">
          <Segmented label={tx('نوع الأسئلة', 'Question type')} value={tab} onChange={(v) => { setTab(v); setOpen(null); }} options={[{ value: 'store', label: tx('المتجر', 'Store') }, { value: 'product', label: tx('المنتجات', 'Products') }]} />
          {tab === 'product' && <Field label={tx('المنتج', 'Product')} className="min-w-48 flex-1">{(p) => <Select {...p} value={pid} onChange={(e) => setPid(e.target.value)}><option value="">{tx('كل المنتجات', 'All products')}</option>{products.map((x) => <option key={x.id} value={x.id}>{x.name[lang]}</option>)}</Select>}</Field>}
        </div>
        {shown.length === 0 ? <EmptyState icon={<CircleHelp className="size-6" aria-hidden="true" />} title={tx('لا أسئلة هنا بعد', 'No questions here yet')} action={<Button size="sm" onClick={add}><Plus className="size-4" aria-hidden="true" />{tx('أضف سؤالًا', 'Add a question')}</Button>} /> : (
          <ul className="space-y-2 px-5 pb-5">
            {shown.map((x, i) => {
              const errs = faqItemErrors(x, s.items);
              const isOpen = open === x.id;
              return (
                <li key={x.id} className={cn('rounded-xl border', errs.length ? 'border-red-300 dark:border-red-800' : 'border-border')}>
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-start" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : x.id)}>
                      <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', isOpen && 'rotate-180')} aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{x.q[lang] || x.q.ar || x.q.en || tx('سؤال جديد', 'New question')}</span>
                    </button>
                    {x.productId && <span className="hidden max-w-32 truncate text-xs text-muted sm:inline">{pname(x.productId)}</span>}
                    {errs.length > 0 && <Badge tone="red">{tx('ناقص', 'Incomplete')}</Badge>}
                    <Switch checked={x.on} onChange={(v) => setItem(x.id, { on: v })} label={tx('يظهر في المتجر', 'Shows in the store')} />
                  </div>
                  {isOpen && (
                    <div className="space-y-3 border-t border-border p-3">
                      {x.productId !== undefined && <Field label={tx('المنتج', 'Product')}>{(p) => <Select {...p} value={x.productId} onChange={(e) => setItem(x.id, { productId: e.target.value })}>{products.map((y) => <option key={y.id} value={y.id}>{y.name[lang]}</option>)}</Select>}</Field>}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label={tx('السؤال بالعربية', 'Question (Arabic)')} error={errs.includes('qAr') ? tx('مطلوب', 'Required') : errs.includes('dup') ? errText.dup : null}>{(p) => <Input {...p} dir="rtl" value={x.q.ar} onChange={(e) => setItem(x.id, { q: { ...x.q, ar: e.target.value } })} />}</Field>
                        <Field label={tx('السؤال بالإنجليزية', 'Question (English)')} error={errs.includes('qEn') ? tx('مطلوب', 'Required') : null}>{(p) => <Input {...p} dir="ltr" value={x.q.en} onChange={(e) => setItem(x.id, { q: { ...x.q, en: e.target.value } })} />}</Field>
                        <Field label={tx('الإجابة بالعربية', 'Answer (Arabic)')} error={errs.includes('aAr') ? tx('مطلوب', 'Required') : null}>{(p) => <Textarea {...p} dir="rtl" value={x.a.ar} onChange={(e) => setItem(x.id, { a: { ...x.a, ar: e.target.value } })} />}</Field>
                        <Field label={tx('الإجابة بالإنجليزية', 'Answer (English)')} error={errs.includes('aEn') ? tx('مطلوب', 'Required') : null}>{(p) => <Textarea {...p} dir="ltr" value={x.a.en} onChange={(e) => setItem(x.id, { a: { ...x.a, en: e.target.value } })} />}</Field>
                      </div>
                      {errs.includes('long') && <p className="text-xs font-medium text-red-600 dark:text-red-400">{errText.long}</p>}
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => move(x.id, -1)}><ArrowUp className="size-4" aria-hidden="true" />{tx('لأعلى', 'Up')}</Button>
                        <Button size="sm" variant="ghost" disabled={i === shown.length - 1} onClick={() => move(x.id, 1)}><ArrowDown className="size-4" aria-hidden="true" />{tx('لأسفل', 'Down')}</Button>
                        <Button size="sm" variant="ghost" onClick={() => { d.set({ items: s.items.filter((y) => y.id !== x.id) }); setOpen(null); }}><Trash2 className="size-4" aria-hidden="true" />{tx('احذف', 'Delete')}</Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      {can.length > 0 && (
        <Card aria-labelledby="fq-imp">
          <CardHeader id="fq-imp" title={tx('أسئلة عملائك المجابة', 'Your customers’ answered questions')} hint={<InfoHint>{tx('من «التقييمات والأسئلة». تُنسخ مطفأة حتى تكمل اللغة الأخرى.', 'From “Reviews & questions”. Copied switched off until you add the other language.')}</InfoHint>} />
          <ul className="divide-y divide-border px-5 pb-3">
            {can.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="min-w-0 flex-1"><span className="block text-sm text-fg">{r.text}</span><span className="block truncate text-xs text-muted">{pname(r.productId)} · {r.reply?.text}</span></span>
                <Button size="sm" variant="secondary" onClick={() => copyIn(r.id)}><Copy className="size-4" aria-hidden="true" />{tx('أضف للأسئلة', 'Add to FAQ')}</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );

  const pv = storeFaqs(s).slice(0, 5);
  const preview = (
    <PreviewFrame page="/faq">
      <p className="mb-2 text-base font-semibold text-fg">{s.title[lang]}</p>
      {!s.page ? <p className="text-xs text-muted">{tx('الصفحة مطفأة', 'The page is off')}</p> : pv.length === 0 ? <p className="text-xs text-muted">{tx('أضف سؤالًا للمتجر ليظهر هنا', 'Add a store question to see it here')}</p> : (
        <ul className="divide-y divide-border border-y border-border text-sm">
          {pv.map((x, i) => <li key={x.id}><details open={i === 0}><summary className="cursor-pointer py-2 font-medium">{x.q[lang]}</summary><p className="pb-2 text-xs text-muted">{x.a[lang]}</p></details></li>)}
        </ul>
      )}
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={d.errs.includes('title') ? tx('اكتب عنوان الصفحة باللغتين', 'Write the page title in both languages') : d.errs.includes('tooMany') ? tx(`${FAQ_MAX} سؤالًا كحد أقصى`, `${FAQ_MAX} questions at most`) : tx('أكمل الأسئلة المعلّمة «ناقص» باللغتين', 'Complete the questions marked “Incomplete” in both languages')} />
    </>
  );
}
