// Product feeds (`#/dashboard/ads/feed?pf=<platform>`): one feed address per ad platform (Google, Meta, TikTok,
// Snapchat, X), each with its own language, currency and out-of-stock policy, and a pre-check that lists every
// product the platform will reject and why, with a link to the exact field to fix. The file is served inside this
// preview at `#/store/feed/<platform>.xml` (storefront route); a platform fetching it needs a public LAK server.
import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, ExternalLink, RefreshCw, Wrench } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { link, replace, useRoute } from '../../../core/router';
import { catalogXStore, currentActor, levelsStore, logAction, productsStore, settingsStore } from '../../merchant/stores';
import { newToken, PLATFORM_NAME, type AdPlatform } from '../../merchant/ads';
import { Badge, Button, Card, CardHeader, EmptyState, InfoHint, LinkButton, ProductImage, cn, useTx } from '../../../ds/ui';
import { Alert, Field, FilterChip, Modal, SaveBar, Select, Simulated, Switch, useToast } from '../../../ds/kit';
import { listPhoto, stockOf } from '../products/model';
import { useUnsaved } from '../unsaved';
import { useSessionDraft } from '../settings/drafts';
import { freeAppsStore } from '../apps/free/registry';
import { currencySettingsOf, GCC_INFO, type CurrencySettings } from '../apps/free/currency-model';
import { storeBase } from '../storefront/content';
import { adsStore, setAds } from './state';
import {
  FEED_PLATFORMS, FEED_RULES, PROBLEM_FOCUS, checkFeed, effectiveCurrency, feedCurrencies, prefsOf, previewFeedUrl,
  type FeedInput, type FeedPrefs, type FeedProblem, type FeedRow, type FeedSkip,
} from './feed-model';

/** Feed rows from the merchant's real catalogue: photo, stock and brand per product. */
export function useFeedInputs(): FeedInput[] {
  const products = productsStore.use();
  const levels = levelsStore.use();
  const brands = catalogXStore.use().brands;
  return useMemo(() => products.filter((p) => p.status !== 'archived').map((p) => {
    const b = p.brand ? brands.find((x) => x.id === p.brand) : undefined;
    return { p, photo: listPhoto(p), stock: stockOf(p, levels), brand: b ? b.name : null };
  }), [products, levels, brands]);
}
/** The Gulf currencies app's rates, when it is installed (feeds may only use a currency the merchant priced). */
export function useCurrencyRates(): CurrencySettings | null {
  const apps = freeAppsStore.use();
  return apps.currency ? currencySettingsOf(apps.currency.settings as Partial<CurrencySettings>) : null;
}

export function FeedPage({ canManage }: { canManage: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const route = useRoute();
  const s = adsStore.use();
  const settings = settingsStore.use();
  const inputs = useFeedInputs();
  const cur = useCurrencyRates();
  const [rotate, setRotate] = useState(false);
  const f = s.feed;
  const q = route.query.get('pf');
  const platform: AdPlatform = FEED_PLATFORMS.includes(q as AdPlatform) ? (q as AdPlatform) : 'google';
  const why = route.query.get('why') ?? '';
  const saved = prefsOf(s.feedPrefs, platform);
  const [draft, setDraft, clearDraft] = useSessionDraft<FeedPrefs>(`ads:feed:${platform}`, saved);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsaved(dirty, { ar: `خلاصة ${PLATFORM_NAME[platform].ar}`, en: `${PLATFORM_NAME[platform].en} feed` });
  const check = useMemo(() => checkFeed(inputs, platform, draft), [inputs, platform, draft]);
  const perPlatform = useMemo(() => Object.fromEntries(FEED_PLATFORMS.map((p) => [p, checkFeed(inputs, p, prefsOf(s.feedPrefs, p)).rejected.length])) as Record<AdPlatform, number>, [inputs, s.feedPrefs]);
  const currencies = feedCurrencies(cur);
  const shopLangs = (['ar', 'en'] as const).filter((l) => settings.storeLangs[l]);
  const origin = typeof window === 'undefined' ? '' : `${window.location.origin}${window.location.pathname}`;
  const url = previewFeedUrl(origin, platform, f, { ...saved, currency: effectiveCurrency(saved, cur) });
  const pname = (p: AdPlatform) => PLATFORM_NAME[p][lang].split(' (')[0];
  const PROBLEM: Record<FeedProblem, string> = {
    noImage: tx('بلا صورة', 'No image'), price0: tx('السعر صفر', 'Price is 0'), noIds: tx('بلا GTIN ولا علامة تجارية', 'No GTIN and no brand'),
    noBrand: tx('بلا علامة تجارية', 'No brand'), badGtin: tx('GTIN غير صالح', 'Invalid GTIN'),
    titleLong: tx(`العنوان أطول من ${FEED_RULES[platform].titleMax} حرفًا`, `Title over ${FEED_RULES[platform].titleMax} characters`), noDesc: tx('وصف قصير', 'Description too short'),
  };
  const SKIP: Record<FeedSkip, string> = { inactive: tx('غير نشط', 'Not active'), offline: tx('لا يُباع في المتجر الإلكتروني', 'Not sold online'), digital: tx('رقمي أو خدمة: لا يدخل الكتالوج', 'Digital or service: not catalogue-eligible'), outOfStock: tx('نفد المخزون (سياستك: يُستبعد)', 'Out of stock (your policy: leave out)') };
  const shown = why ? check.rejected.filter((r) => r.problems.includes(why as FeedProblem)) : check.rejected;
  const copy = (u: string) => { try { void navigator.clipboard?.writeText(u); } catch { /* ignore */ } toast({ tone: 'ok', text: tx('نُسخ الرابط', 'Link copied') }); };
  const go = (p: Partial<Record<'pf' | 'why', string | undefined>>) => replace(link('/dashboard/ads/feed', { pf: platform === 'google' ? undefined : platform, why: why || undefined, ...p }));
  const save = () => {
    setAds((x) => ({ feedPrefs: { ...(x.feedPrefs ?? {}), [platform]: draft } }));
    logAction('marketing', { ar: `عدّل خلاصة ${PLATFORM_NAME[platform].ar}: ${draft.lang === 'ar' ? 'العربية' : 'الإنجليزية'} · ${draft.currency}`, en: `Edited the ${PLATFORM_NAME[platform].en} feed: ${draft.lang} · ${draft.currency}` }, { before: `${saved.lang}/${saved.currency}/${saved.oos}`, after: `${draft.lang}/${draft.currency}/${draft.oos}` });
    clearDraft();
    toast({ tone: 'ok', text: tx('حُفظت الخلاصة؛ الرابط يعرض الإعدادات الجديدة', 'Feed saved; the link now serves the new settings') });
  };
  const fixHref = (r: FeedRow, k: FeedProblem) => link(`/dashboard/products/${r.p.id}`, { focus: k === 'titleLong' && draft.lang === 'en' ? 'nameEn' : k === 'noDesc' && draft.lang === 'en' ? 'descEn' : PROBLEM_FOCUS[k] });

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title={tx('خلاصات المنتجات', 'Product feeds')} hint={tx('لكل منصة رابط بلغتها وعملتها. الصقه في مدير الكتالوج لديها فتتحدّث المنتجات والأسعار والمخزون تلقائيًا.', 'One link per platform, in its own language and currency. Paste it into the platform’s catalogue manager so products, prices and stock update by themselves.')}
          action={canManage && <Switch checked={f.on} label={tx('تفعيل الروابط', 'Feeds on')} onChange={(on) => { setAds((x) => ({ feed: { ...x.feed, on } })); logAction('marketing', { ar: on ? 'فعّل روابط الكتالوج' : 'أوقف روابط الكتالوج', en: on ? 'Turned the catalogue feeds on' : 'Turned the catalogue feeds off' }); }} />} />
        <div className="space-y-3 px-5 pb-5">
          <Alert tone="warn" title={tx('لا تشارك الروابط', 'Do not share the links')}>{tx('من يملك الرابط يرى منتجاتك وأسعارك ومخزونك. إن تسرّب، أنشئ رمزًا جديدًا فتتوقف كل الروابط القديمة فورًا.', 'Anyone with a link sees your products, prices and stock. If one leaks, make a new key and every old link stops at once.')}</Alert>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <Simulated /><span>{tx('آخر تجديد للرمز', 'Key last renewed')} {new Date(f.rotatedAt).toLocaleDateString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB')}{f.by && ` · ${f.by}`}</span>
            {canManage && <Button size="sm" variant="ghost" className="ms-auto" onClick={() => setRotate(true)}><RefreshCw className="size-4" aria-hidden="true" />{tx('أنشئ رمزًا جديدًا', 'Make a new key')}</Button>}
          </div>
        </div>
      </Card>

      <nav aria-label={tx('المنصات', 'Platforms')} className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {FEED_PLATFORMS.map((p) => (
          <a key={p} href={link('/dashboard/ads/feed', { pf: p === 'google' ? undefined : p })} aria-current={p === platform ? 'page' : undefined} data-pf={p}
            className={cn('inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium', p === platform ? 'border-brand-500 bg-brand-500/10 text-fg' : 'border-border text-muted hover:text-fg')}>
            {pname(p)}{perPlatform[p] > 0 && <span className="rounded-full bg-amber-500/15 px-1.5 text-[11px] font-semibold text-amber-800 tabular-nums dark:text-amber-300">{perPlatform[p]}</span>}
          </a>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2" aria-labelledby="fd-h">
          <CardHeader id="fd-h" title={tx(`خلاصة ${pname(platform)}`, `${pname(platform)} feed`)} hint={tx('تتغيّر نتيجة الفحص فور تعديل الإعدادات، والرابط بعد الحفظ.', 'The check updates as you change settings; the link after you save.')} />
          <div className="space-y-4 border-t border-border px-5 py-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={tx('لغة العناوين والوصف', 'Title and description language')}>
                {(p) => <Select {...p} value={draft.lang} disabled={!canManage} onChange={(e) => setDraft({ ...draft, lang: e.target.value as FeedPrefs['lang'] })}>
                  {(['ar', 'en'] as const).map((l) => <option key={l} value={l} disabled={!shopLangs.includes(l)}>{l === 'ar' ? tx('العربية', 'Arabic') : tx('الإنجليزية', 'English')}{!shopLangs.includes(l) ? tx(' (غير مفعّلة)', ' (off)') : ''}</option>)}
                </Select>}
              </Field>
              <Field label={tx('العملة', 'Currency')} hint={currencies.length === 1 ? <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/dashboard/apps/free/currency')}>{tx('أضف عملة خليجية بسعر صرف', 'Add a Gulf currency with a rate')}</a> : tx('بأسعار الصرف التي أدخلتها', 'At the rates you entered')}>
                {(p) => <Select {...p} dir="ltr" value={effectiveCurrency(draft, cur)} disabled={!canManage} onChange={(e) => setDraft({ ...draft, currency: e.target.value as FeedPrefs['currency'] })}>
                  {currencies.map((c) => <option key={c} value={c}>{c === 'SAR' ? tx('ريال سعودي (SAR)', 'Saudi riyal (SAR)') : `${GCC_INFO[c][lang]} (${c})`}</option>)}
                </Select>}
              </Field>
              <Field label={tx('المنتج النافد', 'Out-of-stock products')}>
                {(p) => <Select {...p} value={draft.oos} disabled={!canManage} onChange={(e) => setDraft({ ...draft, oos: e.target.value as FeedPrefs['oos'] })}>
                  <option value="skip">{tx('يُستبعد من الملف', 'Leave out of the file')}</option>
                  <option value="mark">{tx('يبقى بحالة «غير متوفر»', 'Keep as “out of stock”')}</option>
                </Select>}
              </Field>
            </div>
            <div className="min-w-0 space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-fg">{tx('رابط الخلاصة', 'Feed link')}<InfoHint>{tx('هذا الرابط يعمل داخل هذه المعاينة. لتجلبه المنصة فعليًا يحتاج خادم «لك» العام بنفس المسار.', 'This link works inside this preview. For a platform to fetch it, it needs LAK’s public server at the same path.')}</InfoHint></p>
              {f.on ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border px-3 py-2">
                  <code className="min-w-0 flex-1 truncate text-xs text-muted" dir="ltr" data-feed-url={url}>{url.replace(f.token, `${f.token.slice(0, 4)}••••`)}</code>
                  <Button size="sm" variant="secondary" onClick={() => copy(url)}><Copy className="size-4" aria-hidden="true" />{tx('انسخ', 'Copy')}</Button>
                  <LinkButton size="sm" variant="ghost" href={url} target="_blank" rel="noopener"><ExternalLink className="size-4" aria-hidden="true" />{tx('افتح الملف', 'Open file')}</LinkButton>
                </div>
              ) : <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">{tx('الروابط متوقفة؛ أي منصة تطلبها تتلقى رفضًا. فعّلها من الأعلى.', 'Feeds are off; any platform that requests one is refused. Turn them on above.')}</p>}
              {dirty && <p className="text-xs text-amber-700 dark:text-amber-300">{tx('الرابط يعرض الإعدادات المحفوظة حتى تحفظ.', 'The link serves the saved settings until you save.')}</p>}
            </div>
          </div>
        </Card>
        <Card aria-labelledby="fd-sum" className="self-start">
          <CardHeader id="fd-sum" title={tx('نتيجة الفحص المسبق', 'Pre-check result')} hint={tx('قواعد مبسّطة من إرشادات المنصة؛ القرار النهائي لها.', 'Simplified from the platform’s rules; it has the final say.')} />
          <dl className="grid grid-cols-3 divide-x divide-border border-t border-border text-center rtl:divide-x-reverse">
            <div className="p-3"><dt className="text-xs text-muted">{tx('يُرسل', 'Sent')}</dt><dd className="text-xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400" data-count="ok">{check.ok.length}</dd></div>
            <div className="p-3"><dt className="text-xs text-muted">{tx('سيُرفض', 'Rejected')}</dt><dd className="text-xl font-semibold text-amber-700 tabular-nums dark:text-amber-300" data-count="rejected">{check.rejected.length}</dd></div>
            <div className="p-3"><dt className="text-xs text-muted">{tx('مستبعد', 'Left out')}</dt><dd className="text-xl font-semibold text-muted tabular-nums" data-count="skipped">{check.skipped.length}</dd></div>
          </dl>
        </Card>
      </div>

      <Card aria-labelledby="fd-rej" className="overflow-hidden">
        <CardHeader id="fd-rej" title={tx(`سيرفضها ${pname(platform)} (${check.rejected.length})`, `${pname(platform)} will reject (${check.rejected.length})`)} hint={tx('كل سبب يفتح الحقل الذي يصلحه في المنتج.', 'Each reason opens the product field that fixes it.')} />
        {check.rejected.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
            <FilterChip label={tx('السبب', 'Reason')} value={why} onChange={(v) => go({ why: v || undefined })}
              options={[{ value: '', label: tx('كل الأسباب', 'All reasons') }, ...(Object.keys(PROBLEM) as FeedProblem[]).filter((k) => check.counts[k]).map((k) => ({ value: k, label: `${PROBLEM[k]} (${check.counts[k]})` }))]} />
          </div>
        )}
        {check.rejected.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-6" aria-hidden="true" />} title={tx('لا منتجات سترفضها المنصة', 'No products will be rejected')}>{tx('كل المنتجات النشطة في المتجر الإلكتروني تجتاز الفحص.', 'Every active online product passes the check.')}</EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState title={tx('لا منتجات بهذا السبب', 'No products with this reason')} action={<Button variant="secondary" onClick={() => go({ why: undefined })}>{tx('كل الأسباب', 'All reasons')}</Button>} />
        ) : (
          <ul className="divide-y divide-border border-t border-border" data-list="rejected">
            {shown.map((r) => (
              <li key={r.p.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm" data-pid={r.p.id}>
                <ProductImage src={r.photo} alt="" size={36} />
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-fg">{r.p.name[lang]}</span><span className="block truncate text-xs text-muted" dir="ltr">{r.p.sku}</span></span>
                <span className="flex flex-wrap gap-1.5">
                  {r.problems.map((k) => (
                    <a key={k} href={fixHref(r, k)} data-fix={k} className="inline-flex h-7 items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-900 hover:border-amber-600 dark:text-amber-200">
                      <Wrench className="size-3" aria-hidden="true" />{PROBLEM[k]}
                    </a>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card aria-labelledby="fd-skip">
          <CardHeader id="fd-skip" title={tx(`مستبعد عمدًا (${check.skipped.length})`, `Left out on purpose (${check.skipped.length})`)} hint={tx('ليست أخطاء: لا تدخل الملف بحالتها الحالية.', 'Not errors: they don’t go in the file as they are.')} />
          <ul className="divide-y divide-border border-t border-border">{check.skipped.map((r) => (
            <li key={r.p.id} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm"><span className="min-w-0 flex-1 truncate text-fg">{r.p.name[lang]}</span>
              {r.skip === 'outOfStock' ? <a href={link('/dashboard/inventory', { q: r.p.sku })} className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-300">{SKIP[r.skip]}</a> : <Badge>{SKIP[r.skip!]}</Badge>}</li>
          ))}</ul>
        </Card>
        <Card aria-labelledby="fd-ok">
          <CardHeader id="fd-ok" title={tx(`في الملف (${check.ok.length})`, `In the file (${check.ok.length})`)} />
          <ul className="divide-y divide-border border-t border-border">{check.ok.map((r) => (
            <li key={r.p.id} className="flex items-center gap-3 px-5 py-2.5 text-sm"><ProductImage src={r.photo} alt="" size={32} /><span className="min-w-0 flex-1 truncate text-fg" dir="auto">{r.title}</span>
              {r.stock !== null && r.stock <= 0 && <Badge tone="amber">{tx('غير متوفر', 'Out of stock')}</Badge>}</li>
          ))}</ul>
        </Card>
      </div>
      {currencies.length > 1 && draft.currency !== 'SAR' && <p className="flex items-center gap-1.5 text-xs text-muted"><AlertTriangle className="size-3.5" aria-hidden="true" />{tx('الطلب يُدفع بالريال دائمًا؛ السعر بالعملة الأخرى تقريبي بسعر الصرف الذي أدخلته.', 'Orders are always charged in SAR; the other currency is approximate at your rate.')}</p>}
      <p className="text-xs text-muted">{tx('العنوان العام عند النشر:', 'Public address once deployed:')} <bdi dir="ltr">{storeBase(settings.domain)}/feeds/{platform}.xml</bdi></p>

      {canManage && <SaveBar dirty={dirty} saving={false} onSave={save} onDiscard={clearDraft} />}
      {rotate && <Modal title={tx('رمز جديد للخلاصات', 'New feed key')} description={tx('تتوقف كل الروابط الحالية فورًا. الصق الروابط الجديدة في كل منصة تستخدمها، وإلا توقفت مزامنة منتجاتك لديها.', 'Every current link stops at once. Paste the new links into every platform that uses them, or their product sync stops.')} onClose={() => setRotate(false)}
        footer={<><Button variant="secondary" onClick={() => setRotate(false)}>{tx('رجوع', 'Back')}</Button><Button onClick={() => { setAds((x) => ({ feed: { ...x.feed, token: newToken(), rotatedAt: Date.now(), by: currentActor().name } })); logAction('security', { ar: 'جدّد رمز روابط الكتالوج', en: 'Renewed the catalogue feed key' }); toast({ tone: 'ok', text: tx('أُنشئ رمز جديد وأُلغي القديم', 'New key made; the old one is revoked') }); setRotate(false); }}>{tx('أنشئ وألغِ القديم', 'Make new, revoke old')}</Button></>} />}
    </div>
  );
}
