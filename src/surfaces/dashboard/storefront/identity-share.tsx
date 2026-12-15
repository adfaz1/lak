// Identity → how the store looks when its link is shared: the share image (Open Graph) with a live preview of the
// link card in WhatsApp and X, and the store's social accounts with format checks (one source: Settings → Store
// details; the same validator, which reuses the «follow» app's account rules). The share image is part of the theme
// draft and goes live on publishing; social accounts save straight to store details.
// Simulated: WhatsApp and X render the card from server-side meta tags, which need LAK's server; this preview draws
// the card from the same data.
import { useRef, useState } from 'react';
import { AlertTriangle, ImagePlus, Trash2 } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { logAction, settingsStore, themeStore } from '../../merchant/stores';
import { SOCIAL_IDS, type SocialId, type StoreIdentity } from '../../merchant/workspace';
import { mediaSrc, productRef } from '../../storefront/theme';
import { productPhoto } from '../model/media';
import { Badge, Button, Card, CardHeader, Segmented, cn, useTx } from '../../../ds/ui';
import { Field, Input, Simulated, useToast } from '../../../ds/kit';
import { useUnsaved } from '../unsaved';
import { useSessionDraft } from '../settings/drafts';
import { parseSocial } from '../settings/model';
import { OG_H, OG_W, ogIssues, shareImage, type ShareSource } from './identity';
import { ACCEPT, readImage } from './media';
import { mediaStore, contentStore } from './state';
import { storeBase } from './content';
import { useMediaError } from './identity-panel';

const SOCIAL_NAME: Record<SocialId, string> = { instagram: 'Instagram', x: 'X', tiktok: 'TikTok', snapchat: 'Snapchat', facebook: 'Facebook', linkedin: 'LinkedIn', youtube: 'YouTube' };

export function ShareCard({ id, set }: { id: StoreIdentity; set: (p: Partial<StoreIdentity>) => void }) {
  const tx = useTx();
  const { lang } = useLang();
  const msg = useMediaError();
  const lib = mediaStore.use();
  const theme = themeStore.use();
  const content = contentStore.use();
  const settings = settingsStore.use();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [app, setApp] = useState<'whatsapp' | 'x'>('whatsapp');
  const share = shareImage(id, theme.draft);
  const src = share.ref?.startsWith('m:') ? mediaSrc(share.ref, lib) : productRef(share.ref) ? productPhoto(productRef(share.ref)!) : undefined;
  const item = id.og?.startsWith('m:') ? lib[id.og.slice(2)] : undefined;
  const issues = item ? ogIssues(item.w, item.h) : [];
  const pl = settings.storeLangs[lang] ? lang : settings.storeLangs.ar ? 'ar' : 'en';
  const title = content.seo.title[pl].trim() || settings.store.name;
  const desc = content.seo.desc[pl].trim();
  const host = storeBase(settings.domain).replace(/^https:\/\//, '');
  const SOURCE: Record<ShareSource, string> = { og: tx('صورة المشاركة التي رفعتها', 'The share image you uploaded'), hero: tx('بدونها نستخدم صورة الواجهة الرئيسية', 'Without one we use the homepage hero picture'), logo: tx('بدونها نستخدم الشعار', 'Without one we use the logo'), none: tx('لا صورة: يظهر الرابط نصًا فقط', 'No picture: the link shows as text only') };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setError(null);
    const r = await readImage(f, 'image');
    setBusy(false);
    if (input.current) input.current.value = '';
    if (!r.ok) { setError(msg(r.error)); return; }
    set({ og: r.ref });
    logAction('store', { ar: 'رفع صورة مشاركة جديدة لمسودة المتجر', en: 'Uploaded a new share image to the store draft' }, { target: 'og' });
  };
  return (
    <Card aria-labelledby="h-share">
      <CardHeader id="h-share" title={tx('صورة المشاركة', 'Share image')} hint={tx(`تظهر مع رابط متجرك في واتساب وX وغيرهما. الأفضل ${OG_W}×${OG_H} بكسل.`, `Shown with your store link in WhatsApp, X and others. Best at ${OG_W}×${OG_H} px.`)} action={<Simulated />} />
      <div className="grid grid-cols-1 gap-5 border-t border-border px-5 py-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <p className="text-xs text-muted" data-share-source={share.source}>{SOURCE[share.source]}</p>
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void pick(e.target.files?.[0])} data-upload="og" />
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" disabled={busy} onClick={() => input.current?.click()}><ImagePlus className="size-4" aria-hidden="true" />{busy ? tx('جارٍ التجهيز…', 'Preparing…') : id.og ? tx('استبدل', 'Replace') : tx('ارفع صورة', 'Upload a picture')}</Button>
            {id.og && <Button variant="ghost" size="sm" onClick={() => set({ og: null })}><Trash2 className="size-4" aria-hidden="true" />{tx('إزالة', 'Remove')}</Button>}
          </div>
          {error && <p className="text-xs font-medium text-red-700 dark:text-red-300" role="alert">{error}</p>}
          {issues.map((i) => <p key={i} className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300" role="status" data-og-issue={i}><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{i === 'small' ? tx(`الصورة بعرض ${item!.w} بكسل؛ تظهر باهتة. ارفع 600 بكسل على الأقل.`, `The picture is ${item!.w} px wide and will look blurry. Upload at least 600 px.`) : tx(`النسبة ${item!.w}×${item!.h} ستُقص من الأطراف. الأفضل 1.91:1.`, `${item!.w}×${item!.h} will be cropped at the edges. 1.91:1 is best.`)}</p>)}
          {!desc && <p className="text-xs text-amber-800 dark:text-amber-300">{tx('بلا وصف للمتجر في «محركات البحث»، فتظهر البطاقة بلا سطر وصف.', 'No store description in SEO, so the card shows no description line.')}</p>}
          <p className="text-[11px] text-muted">{tx('العنوان والوصف من «محركات البحث». تنشر الصورة مع بقية الهوية.', 'Title and description come from SEO. The picture goes live with the rest of the identity.')}</p>
        </div>
        <div className="min-w-0 space-y-2">
          <Segmented label={tx('التطبيق', 'App')} value={app} onChange={setApp} options={[{ value: 'whatsapp', label: tx('واتساب', 'WhatsApp') }, { value: 'x', label: 'X' }]} />
          {app === 'whatsapp' ? (
            <figure className="rounded-2xl p-3" style={{ background: '#e5ddd5' }} aria-label={tx('معاينة في واتساب', 'WhatsApp preview')} data-preview="whatsapp">
              <div className="ms-auto max-w-[300px] overflow-hidden rounded-lg text-[#111b21] shadow-sm" style={{ background: '#d9fdd3' }} dir={pl === 'ar' ? 'rtl' : 'ltr'}>
                <div className="m-1 overflow-hidden rounded-md" style={{ background: '#f0f2f5' }}>
                  {src && <img src={src} alt="" className="aspect-[1.91/1] w-full object-cover" />}
                  <div className="px-2.5 py-2"><p className="line-clamp-2 text-[13px] font-semibold">{title}</p>{desc && <p className="mt-0.5 line-clamp-2 text-[12px] text-[#667781]">{desc}</p>}<p className="mt-0.5 text-[11px] text-[#667781]" dir="ltr">{host}</p></div>
                </div>
                <p className="px-2.5 pb-1.5 text-[13px] text-[#027eb5]" dir="ltr">https://{host}</p>
              </div>
            </figure>
          ) : (
            <figure className="rounded-2xl border border-border bg-white p-3 text-[#0f1419]" aria-label={tx('معاينة في X', 'X preview')} data-preview="x">
              <div className="relative overflow-hidden rounded-2xl border border-[#cfd9de]">
                {src ? <img src={src} alt="" className="aspect-[1.91/1] w-full object-cover" /> : <div className="grid aspect-[1.91/1] place-items-center bg-[#f7f9f9] text-xs text-[#536471]">{tx('بلا صورة', 'No image')}</div>}
                <span className="absolute bottom-2 start-2 rounded bg-black/60 px-1.5 py-0.5 text-[12px] text-white" dir="ltr">{host}</span>
              </div>
              <p className="mt-1 text-[13px] text-[#536471]" dir="ltr">{tx('من', 'From')} {host}</p>
            </figure>
          )}
        </div>
      </div>
    </Card>
  );
}

export function SocialCard() {
  const tx = useTx();
  const toast = useToast();
  const saved = settingsStore.use().store;
  const base = Object.fromEntries(SOCIAL_IDS.map((k) => [k, saved.social?.[k] ?? ''])) as Record<SocialId, string>;
  const [d, setD, clear] = useSessionDraft<Record<SocialId, string>>('identity:social', base);
  const [tried, setTried] = useState(false);
  const dirty = SOCIAL_IDS.some((k) => (d[k] ?? '').trim() !== base[k]);
  useUnsaved(dirty, { ar: 'حسابات التواصل', en: 'Social accounts' });
  const parsed = Object.fromEntries(SOCIAL_IDS.map((k) => [k, parseSocial(k, d[k] ?? '')])) as Record<SocialId, ReturnType<typeof parseSocial>>;
  const bad = SOCIAL_IDS.filter((k) => !parsed[k].ok);
  const save = () => {
    setTried(true);
    if (bad.length) return;
    const links = Object.fromEntries(SOCIAL_IDS.flatMap((k) => { const r = parsed[k]; return r.ok && r.url ? [[k, r.url]] : []; }));
    settingsStore.set((x) => ({ ...x, store: { ...x.store, social: links } }));
    logAction('settings', { ar: 'عدّل حسابات التواصل الاجتماعي', en: 'Edited social accounts' }, { after: Object.keys(links).join(', ') || '—' });
    clear(); setTried(false);
    toast({ tone: 'ok', text: tx('حُفظت الحسابات وتظهر في تذييل المتجر', 'Accounts saved; they show in the store footer') });
  };
  const n = SOCIAL_IDS.filter((k) => saved.social?.[k]).length;
  return (
    <Card aria-labelledby="h-social">
      <CardHeader id="h-social" title={tx('حسابات التواصل الاجتماعي', 'Social accounts')} hint={tx('تظهر في تذييل المتجر فور الحفظ. الصق رابط الحساب أو @الاسم.', 'Shown in the store footer as soon as you save. Paste the profile link or @name.')}
        action={<Badge tone={n ? 'green' : 'gray'}>{tx(`${n} مربوط`, `${n} linked`)}</Badge>} />
      <div className="grid gap-4 border-t border-border px-5 py-4 sm:grid-cols-2">
        {SOCIAL_IDS.map((k) => {
          const r = parsed[k];
          const show = !r.ok && (tried || r.error !== 'format');
          const err = show && !r.ok ? (r.error === 'host' ? tx(`ليس رابط ${SOCIAL_NAME[k]}`, `Not a ${SOCIAL_NAME[k]} link`) : r.error === 'profile' ? tx('ليس رابط حساب: الصق رابط الصفحة الشخصية أو @الاسم، لا رابط منشور', 'Not an account link: paste the profile link or @name, not a post') : tx('رابط غير صالح', 'Invalid link')) : null;
          return (
            <Field key={k} optional label={SOCIAL_NAME[k]} error={err} hint={r.ok && r.url && r.url !== (d[k] ?? '').trim() ? <bdi dir="ltr" className="break-all">{r.url}</bdi> : undefined}>
              {(p) => <Input {...p} dir="ltr" inputMode="url" value={d[k] ?? ''} placeholder={k === 'x' ? '@handle' : `${k}.com/…`} onChange={(e) => setD({ ...d, [k]: e.target.value })} data-social={k} />}
            </Field>
          );
        })}
      </div>
      <div className={cn('flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3', !dirty && 'hidden')}>
        {tried && bad.length > 0 && <p role="alert" className="me-auto text-xs font-medium text-red-600 dark:text-red-400">{tx('صحّح الحسابات المعلّمة ثم احفظ', 'Fix the marked accounts, then save')}</p>}
        <Button size="sm" variant="ghost" onClick={() => { clear(); setTried(false); }}>{tx('تجاهل', 'Discard')}</Button>
        <Button size="sm" onClick={save} data-save="social">{tx('احفظ الحسابات', 'Save accounts')}</Button>
      </div>
    </Card>
  );
}
