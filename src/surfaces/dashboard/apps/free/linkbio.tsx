// Link-in-bio page (`#/dashboard/apps/free/linkbio`): a short bio and the merchant's links (home, a category, a product,
// a page or an outside https address), in order, on `/store/links` in the store's identity. Results: page views and
// clicks this session, and the real orders placed after a visit from each store link.
import { ArrowDown, ArrowUp, Link2, Plus, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { categoriesStore, ordersStore, productsStore, settingsStore } from '../../../merchant/stores';
import { total } from '../../../merchant/domain';
import { useStoreContent } from '../../../storefront/data';
import { Badge, Button, Card, CardHeader, EmptyState, Money, cn, useTx } from '../../../../ds/ui';
import { Field, Input, Select, Switch, Textarea } from '../../../../ds/kit';
import type { FreeAppId } from './registry';
import { BIO_DEFAULTS, BIO_KINDS, BIO_MAX_LINKS, bioErrors, bioStats, linkErrors, nextBioId, type BioError, type BioKind, type BioLink, type LinkBioSettings } from './linkbio-model';
import { mkLogStore, mkOrdersStore } from './marketing-state';
import { AppLayout, AppSaveBar, PreviewFrame, Results, useAppDraft } from './store-kit';
import { StoreLink } from './marketing-ui';

export default function LinkBioScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const cats = categoriesStore.use();
  const products = productsStore.use();
  const pages = useStoreContent().pages;
  const store = settingsStore.use().store;
  const ok = {
    category: (x: string) => cats.some((c) => c.id === x),
    product: (x: string) => products.some((p) => p.id === x && p.status === 'active'),
    page: (x: string) => ['shipping', 'returns', 'privacy', 'terms'].includes(x) || pages.some((p) => p.slug === x),
  };
  const d = useAppDraft<LinkBioSettings>(id, BIO_DEFAULTS, (x) => bioErrors(x, ok));
  const s = d.draft;
  const log = mkLogStore.use();
  const credited = mkOrdersStore.use();
  const orders = ordersStore.use().map((o) => ({ ref: o.ref, total: total(o) }));
  const stats = bioStats(d.saved.links, log.bioClicks, credited, orders);
  const sum = (k: 'clicks' | 'orders' | 'revenue') => stats.reduce((a, x) => a + x[k], 0);
  const kindText: Record<BioKind, string> = { home: tx('الرئيسية', 'Home'), category: tx('قسم', 'Category'), product: tx('منتج', 'Product'), page: tx('صفحة', 'Page'), url: tx('رابط خارجي', 'Outside link') };
  const errText: Record<BioError, string> = { labelAr: tx('العنوان بالعربية', 'Arabic label'), labelEn: tx('العنوان بالإنجليزية', 'English label'), long: tx('٤٠ حرفًا كحد أقصى', '40 characters at most'), target: tx('اختر الوجهة', 'Choose the destination'), url: tx('رابط يبدأ بـ https://', 'A link starting with https://') };
  const setLink = (lid: string, p: Partial<BioLink>) => d.set({ links: s.links.map((x) => (x.id === lid ? { ...x, ...p } : x)) });
  const move = (i: number, dir: -1 | 1) => { const l = [...s.links]; const [x] = l.splice(i, 1); l.splice(i + dir, 0, x); d.set({ links: l }); };
  const add = () => d.set({ links: [...s.links, { id: nextBioId(s.links), label: { ar: '', en: '' }, kind: 'category', target: cats[0]?.id ?? '', on: true }] });
  const pageOpts = [{ id: 'shipping', n: tx('الشحن', 'Shipping') }, { id: 'returns', n: tx('الإرجاع', 'Returns') }, { id: 'privacy', n: tx('الخصوصية', 'Privacy') }, { id: 'terms', n: tx('الشروط', 'Terms') }, ...pages.filter((p) => p.live).map((p) => ({ id: p.slug, n: p.live!.title[lang] || p.slug }))];

  const results = (
    <Results items={[
      { label: tx('زيارات الصفحة', 'Page views'), value: log.views.links ?? 0, sim: true },
      { label: tx('نقرات', 'Clicks'), value: sum('clicks'), sim: true },
      { label: tx('طلبات من الروابط', 'Orders from links'), value: sum('orders'), hint: tx('طلبات حقيقية بعد زيارة من روابط المتجر خلال ٧ أيام', 'Real orders after a visit from a store link within 7 days') },
      { label: tx('مبيعاتها', 'Their sales'), value: <Money v={sum('revenue')} /> },
    ]} />
  );

  const settings = (
    <>
      <Card aria-labelledby="lb-bio">
        <CardHeader id="lb-bio" title={tx('التعريف', 'Bio')} action={<StoreLink path="/links">{tx('افتح الصفحة', 'Open the page')}</StoreLink>} />
        <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
          <Field label={tx('بالعربية', 'Arabic')} error={d.errs.includes('bio') ? tx('١٦٠ حرفًا كحد أقصى', '160 characters at most') : null}>{(p) => <Textarea {...p} dir="rtl" value={s.bio.ar} onChange={(e) => d.set({ bio: { ...s.bio, ar: e.target.value } })} />}</Field>
          <Field label={tx('بالإنجليزية', 'English')}>{(p) => <Textarea {...p} dir="ltr" value={s.bio.en} onChange={(e) => d.set({ bio: { ...s.bio, en: e.target.value } })} />}</Field>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 sm:col-span-2"><span className="text-sm font-medium text-fg">{tx('اعرض حسابات التواصل من بيانات المتجر', 'Show social accounts from store details')}</span><Switch checked={s.social} onChange={(v) => d.set({ social: v })} label={tx('حسابات التواصل', 'Social accounts')} /></label>
        </div>
      </Card>
      <Card aria-labelledby="lb-links">
        <CardHeader id="lb-links" title={tx('الروابط', 'Links')} action={<Button size="sm" onClick={add} disabled={s.links.length >= BIO_MAX_LINKS}><Plus className="size-4" aria-hidden="true" />{tx('رابط', 'Link')}</Button>} />
        {d.errs.includes('none') && <p className="px-5 pb-2 text-xs font-medium text-red-600 dark:text-red-400">{tx('أضف رابطًا ظاهرًا واحدًا على الأقل', 'Add at least one visible link')}</p>}
        {s.links.length === 0 ? <EmptyState icon={<Link2 className="size-6" aria-hidden="true" />} title={tx('لا روابط بعد', 'No links yet')} action={<Button size="sm" onClick={add}><Plus className="size-4" aria-hidden="true" />{tx('أضف أول رابط', 'Add your first link')}</Button>} /> : (
          <ol className="space-y-3 px-5 pb-5">
            {s.links.map((x, i) => {
              const errs = linkErrors(x, ok);
              const st = stats.find((y) => y.id === x.id);
              return (
                <li key={x.id} className={cn('space-y-3 rounded-xl border p-3', errs.length ? 'border-red-300 dark:border-red-800' : 'border-border')}>
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge tone="brand">{kindText[x.kind]}</Badge>
                    {st && <span className="text-xs text-muted">{tx(`${st.clicks} نقرة · ${st.orders} طلب`, `${st.clicks} clicks · ${st.orders} orders`)}</span>}
                    <span className="flex-1" />
                    <Switch checked={x.on} onChange={(v) => setLink(x.id, { on: v })} label={tx('يظهر', 'Visible')} />
                    <Button size="sm" variant="ghost" aria-label={tx('لأعلى', 'Move up')} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="size-4" aria-hidden="true" /></Button>
                    <Button size="sm" variant="ghost" aria-label={tx('لأسفل', 'Move down')} disabled={i === s.links.length - 1} onClick={() => move(i, 1)}><ArrowDown className="size-4" aria-hidden="true" /></Button>
                    <Button size="sm" variant="ghost" aria-label={tx('احذف الرابط', 'Remove link')} onClick={() => d.set({ links: s.links.filter((y) => y.id !== x.id) })}><Trash2 className="size-4" aria-hidden="true" /></Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={tx('العنوان بالعربية', 'Label (Arabic)')} error={errs.includes('labelAr') ? errText.labelAr : errs.includes('long') ? errText.long : null}>{(p) => <Input {...p} dir="rtl" value={x.label.ar} onChange={(e) => setLink(x.id, { label: { ...x.label, ar: e.target.value } })} />}</Field>
                    <Field label={tx('العنوان بالإنجليزية', 'Label (English)')} error={errs.includes('labelEn') ? errText.labelEn : null}>{(p) => <Input {...p} dir="ltr" value={x.label.en} onChange={(e) => setLink(x.id, { label: { ...x.label, en: e.target.value } })} />}</Field>
                    <Field label={tx('النوع', 'Type')}>{(p) => <Select {...p} value={x.kind} onChange={(e) => { const k = e.target.value as BioKind; setLink(x.id, { kind: k, target: k === 'category' ? cats[0]?.id ?? '' : k === 'product' ? products.find((y) => y.status === 'active')?.id ?? '' : k === 'page' ? 'returns' : k === 'url' ? 'https://' : '' }); }}>{BIO_KINDS.map((k) => <option key={k} value={k}>{kindText[k]}</option>)}</Select>}</Field>
                    {x.kind !== 'home' && (
                      <Field label={tx('الوجهة', 'Destination')} error={errs.includes('target') ? errText.target : errs.includes('url') ? errText.url : null}>{(p) =>
                        x.kind === 'url' ? <Input {...p} dir="ltr" inputMode="url" value={x.target} onChange={(e) => setLink(x.id, { target: e.target.value })} />
                          : <Select {...p} value={x.target} onChange={(e) => setLink(x.id, { target: e.target.value })}>
                            <option value="">{tx('اختر', 'Choose')}</option>
                            {x.kind === 'category' && cats.map((c) => <option key={c.id} value={c.id}>{c.name[lang]}</option>)}
                            {x.kind === 'product' && products.filter((y) => y.status === 'active').map((y) => <option key={y.id} value={y.id}>{y.name[lang]}</option>)}
                            {x.kind === 'page' && pageOpts.map((y) => <option key={y.id} value={y.id}>{y.n}</option>)}
                          </Select>}
                      </Field>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame page="/links" note={tx('ضع رابط الصفحة في تعريف حساباتك.', 'Put the page’s link in your social bios.')}>
      <div className="mx-auto max-w-xs space-y-2 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-brand-600 text-lg font-bold text-white" aria-hidden="true">{store.name.slice(0, 1)}</span>
        <p className="text-sm font-semibold text-fg">{store.name}</p>
        {s.bio[lang].trim() && <p className="text-xs text-muted">{s.bio[lang]}</p>}
        <ul className="space-y-2 pt-1">{s.links.filter((x) => x.on).map((x) => <li key={x.id} className="truncate rounded-xl border border-border bg-surface px-3 py-2 text-xs font-semibold text-fg">{x.label[lang] || '—'}</li>)}</ul>
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={d.errs.includes('none') ? tx('أضف رابطًا ظاهرًا واحدًا على الأقل', 'Add at least one visible link') : tx('صحّح الروابط المعلّمة', 'Fix the marked links')} />
    </>
  );
}
