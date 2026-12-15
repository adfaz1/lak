// Browser notifications (`#/dashboard/apps/free/push`): subscribers from this session's store visits, compose a
// campaign (title, text, a store link, optional image) for all / viewers of a product / shoppers who left items in the
// bag, preview, confirm and send — this browser gets a real notification, other subscriber records are «محاكاة».
// Prompt timing, the daily cap and the automatic back-in-stock / price-drop alerts are saved settings.
import { useEffect, useState } from 'react';
import { Bell, BellOff, Send, Trash2 } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { link } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { Badge, Button, Card, CardHeader, IconButton, InfoHint, Segmented, cn, useTx } from '../../../../ds/ui';
import { Alert, Field, Input, Modal, Select, Simulated, Switch, Textarea, useToast } from '../../../../ds/kit';
import { logAction, settingsStore } from '../../../merchant/stores';
import { useCatalog } from '../../../storefront/data';
import { useUnsaved } from '../../unsaved';
import { AppLayout, AppSaveBar, NumInput, PreviewFrame, Results, useAppDraft } from './store-kit';
import { PUSH_DEFAULTS, composeProblems, pushProblems, selectAudience, type Audience, type ComposeError, type PushSettings, type PushSettingsError } from './push-model';
import { browserId, notifSupported, permissionNow, pushStore, runAlerts, sendPush } from './push-store';
import type { FreeAppId } from './registry';

interface Compose { title: string; body: string; link: string; image: string; audience: Audience }
const BLANK: Compose = { title: '', body: '', link: '/', image: '', audience: { kind: 'all' } };
/** The campaign being written, kept for the session (leaving and coming back restores it). */
const composeStore = createStore.key('dashboard.freeApps.push.compose')<Compose>(() => BLANK);

export default function PushScreen({ id }: { id: FreeAppId }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const d = useAppDraft<PushSettings>(id, PUSH_DEFAULTS, pushProblems);
  const s = d.draft;
  const errs = d.errs as PushSettingsError[];
  const st = pushStore.use();
  const c = composeStore.use();
  const catalog = useCatalog();
  const store = settingsStore.use().store.name;
  const [confirm, setConfirm] = useState(false);
  const [tried, setTried] = useState(false);
  const [perm, setPerm] = useState(permissionNow());
  const me = browserId();
  useEffect(() => { runAlerts(); }, []);
  const composing = JSON.stringify(c) !== JSON.stringify(BLANK);
  useUnsaved(composing, { ar: 'إشعار لم يُرسل', en: 'An unsent notification' });
  const setC = (p: Partial<Compose>) => composeStore.set((x) => ({ ...x, ...p }));

  const active = st.subs.filter((x) => !x.removed && x.permission === 'granted');
  const now = Date.now();
  const sel = selectAudience(st.subs, c.audience, st.log, d.saved.dailyCap, now);
  const realHere = sel.to.filter((x) => x.id === me).length;
  const cErrs = composeProblems(c);
  const sent = st.log.filter((x) => x.kind !== 'test');
  const shown = sent.reduce((a, x) => a + x.deliveries.filter((y) => y.status === 'shown').length, 0);
  const sim = sent.reduce((a, x) => a + x.deliveries.filter((y) => y.status === 'simulated').length, 0);
  const clicks = sent.reduce((a, x) => a + x.clicks, 0);
  const pname = (pid: string) => catalog.find((p) => p.id === pid)?.name[lang] ?? pid;

  const CE: Record<ComposeError, string> = {
    title: tx('العنوان من ١ إلى ٥٠ حرفًا', 'Title 1–50 characters'), body: tx('النص من ١ إلى ١٢٠ حرفًا', 'Text 1–120 characters'), link: tx('رابط داخل المتجر يبدأ بـ /', 'A store link starting with /'),
    image: tx('رابط صورة يبدأ بـ https://', 'An image link starting with https://'), idle: tx('الدقائق من ٠ إلى ١٠٠٨٠', 'Minutes 0–10080'),
  };
  const ce = (k: ComposeError) => (tried && cErrs.includes(k) ? CE[k] : null);
  const SE: Record<PushSettingsError, string> = {
    pages: tx('من ١ إلى ٢٠ صفحة', '1–20 pages'), sec: tx('من ٥ إلى ٦٠٠ ثانية', '5–600 seconds'), later: tx('من ١ إلى ٩٠ يومًا', '1–90 days'),
    text: tx('النص باللغتين (حتى ٩٠ حرفًا)', 'Text in both languages (up to 90 characters)'), cap: tx('من ١ إلى ١٠ في اليوم', '1–10 a day'), drop: tx('من ١ إلى ٩٠٪', '1–90%'),
  };
  const se = (k: PushSettingsError) => (errs.includes(k) ? SE[k] : null);

  const review = () => { setTried(true); if (!cErrs.length && sel.to.length) setConfirm(true); };
  const doSend = () => {
    const rec = sendPush({ kind: 'campaign', title: c.title.trim(), body: c.body.trim(), link: c.link, image: c.image || undefined, audience: c.audience, skippedCap: sel.skippedCap, by: 'merchant' }, sel.to);
    logAction('marketing', { ar: `أرسل إشعار متصفح «${rec.title}» إلى ${rec.deliveries.length} مشترك`, en: `Sent browser notification “${rec.title}” to ${rec.deliveries.length} subscribers` }, { target: rec.id });
    const failed = rec.deliveries.filter((x) => x.status === 'failed').length;
    setConfirm(false); setTried(false); composeStore.set(BLANK);
    toast({ tone: failed ? 'bad' : 'ok', text: failed ? tx('أُرسل، لكن تعذّر عرضه في هذا المتصفح. راجع السجل.', 'Sent, but it couldn’t show in this browser. See the log.') : tx('أُرسل الإشعار.', 'Notification sent.') });
  };
  const testHere = async () => {
    if (notifSupported() && permissionNow() === 'default') { try { await Notification.requestPermission(); } catch { /* ignore */ } setPerm(permissionNow()); }
    if (permissionNow() !== 'granted') { toast({ tone: 'bad', text: tx('هذا المتصفح لا يسمح بالإشعارات.', 'This browser doesn’t allow notifications.') }); return; }
    const t = c.title.trim() || tx('إشعار تجريبي', 'Test notification');
    const rec = sendPush({ kind: 'test', title: t, body: c.body.trim() || store, link: c.link || '/', image: c.image || undefined, audience: { kind: 'all' }, skippedCap: 0, by: 'merchant' }, [{ id: me } as never]);
    toast({ tone: rec.deliveries[0]?.status === 'shown' ? 'ok' : 'bad', text: rec.deliveries[0]?.status === 'shown' ? tx('ظهر إشعار تجريبي في هذا المتصفح.', 'A test notification showed in this browser.') : tx('تعذّر العرض في هذا المتصفح.', 'Couldn’t show in this browser.') });
  };
  const remove = (sid: string) => { pushStore.set((x) => ({ ...x, subs: x.subs.map((y) => (y.id === sid ? { ...y, removed: true } : y)) })); logAction('marketing', { ar: `أزال مشترك إشعارات ${sid}`, en: `Removed notification subscriber ${sid}` }, { target: sid }); };

  const results = (
    <Results items={[
      { label: tx('مشتركون', 'Subscribers'), value: active.length, sim: true, hint: tx('متصفحات وافقت في زيارات هذه الجلسة', 'Browsers that agreed during this session’s visits') },
      { label: tx('إشعارات أُرسلت', 'Notifications sent'), value: sent.length, hint: tx(`${sent.filter((x) => x.by === 'auto').length} تلقائي`, `${sent.filter((x) => x.by === 'auto').length} automatic`) },
      { label: tx('ظهرت فعلًا هنا', 'Really shown here'), value: shown, hint: tx(`و${sim} محاكاة لمشتركين آخرين`, `and ${sim} simulated to other subscribers`) },
      { label: tx('ضغطات', 'Clicks'), value: clicks },
    ]} />
  );

  const audienceOpts = [{ value: 'all', label: tx('الكل', 'All') }, { value: 'viewed', label: tx('شاهدوا منتجًا', 'Viewed a product') }, { value: 'cart', label: tx('تركوا الحقيبة', 'Left the bag') }] as const;
  const settings = (
    <>
      <Card aria-labelledby="pu-new">
        <CardHeader id="pu-new" title={tx('إشعار جديد', 'New notification')} hint={<InfoHint>{tx('هذا المتصفح يستلم إشعارًا حقيقيًا إن كان مشتركًا. بقية المشتركين محاكاة؛ لا يوجد خادم إشعارات في المعاينة.', 'This browser gets a real notification if subscribed. Other subscribers are simulated; there is no push server in this preview.')}</InfoHint>} />
        <div className="space-y-4 px-5 pb-5">
          <Field label={<>{tx('العنوان', 'Title')}<span className="ms-auto text-xs font-normal text-muted tabular-nums">{c.title.length}/50</span></>} error={ce('title')}>{(p) => <Input {...p} dir="auto" value={c.title} onChange={(e) => setC({ title: e.target.value })} />}</Field>
          <Field label={<>{tx('النص', 'Text')}<span className="ms-auto text-xs font-normal text-muted tabular-nums">{c.body.length}/120</span></>} error={ce('body')}>{(p) => <Textarea {...p} dir="auto" rows={2} className="min-h-16" value={c.body} onChange={(e) => setC({ body: e.target.value })} />}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('يفتح عند الضغط', 'Opens on click')} error={ce('link')}>{(p) => (
              <Select {...p} value={c.link} onChange={(e) => setC({ link: e.target.value })}>
                <option value="/">{tx('الصفحة الرئيسية', 'Home page')}</option>
                <option value="/search">{tx('كل المنتجات', 'All products')}</option>
                <option value="/cart">{tx('الحقيبة', 'Bag')}</option>
                {catalog.map((p) => <option key={p.id} value={`/p/${p.id}`}>{p.name[lang]}</option>)}
              </Select>
            )}</Field>
            <Field label={tx('صورة (رابط https)', 'Image (https link)')} optional error={ce('image')}>{(p) => <Input {...p} dir="ltr" value={c.image} placeholder="https://" onChange={(e) => setC({ image: e.target.value.trim() })} />}</Field>
          </div>
          <div className="space-y-2">
            <p className="text-[13px] font-semibold text-fg">{tx('الجمهور', 'Audience')}</p>
            <Segmented label={tx('الجمهور', 'Audience')} value={c.audience.kind} onChange={(v) => setC({ audience: v === 'all' ? { kind: 'all' } : v === 'viewed' ? { kind: 'viewed', pid: catalog[0]?.id ?? '' } : { kind: 'cart', idleMin: 30 } })} options={audienceOpts.map((o) => ({ ...o }))} />
            {c.audience.kind === 'viewed' && <Field label={tx('المنتج', 'Product')}>{(p) => <Select {...p} value={c.audience.kind === 'viewed' ? c.audience.pid : ''} onChange={(e) => setC({ audience: { kind: 'viewed', pid: e.target.value } })}>{catalog.map((x) => <option key={x.id} value={x.id}>{x.name[lang]}</option>)}</Select>}</Field>}
            {c.audience.kind === 'cart' && <Field label={<>{tx('لم تتغير الحقيبة منذ (دقائق)', 'Bag unchanged for (minutes)')}<InfoHint>{tx('من حقيبة المتصفح المشترك الفعلية، ولم يطلب بعدها.', 'From the subscribed browser’s real bag, with no order since.')}</InfoHint></>} error={ce('idle')}>{(p) => <NumInput {...p} value={c.audience.kind === 'cart' ? c.audience.idleMin : 0} onChange={(n) => setC({ audience: { kind: 'cart', idleMin: n } })} />}</Field>}
            <p className="text-sm text-fg" role="status">{tx(`يصل إلى ${sel.to.length} مشترك`, `Reaches ${sel.to.length} subscribers`)}{sel.skippedCap ? tx(` · ${sel.skippedCap} وصلهم الحد اليومي`, ` · ${sel.skippedCap} at today’s cap`) : ''}{realHere ? tx(' · منهم هذا المتصفح (حقيقي)', ' · including this browser (real)') : ''}</p>
          </div>
          {tried && !sel.to.length && <Alert tone="warn">{tx('لا مشتركين في هذا الجمهور الآن.', 'No subscribers in this audience right now.')}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={review}><Send className="size-4" aria-hidden="true" />{tx('راجع وأرسل', 'Review & send')}</Button>
            <Button variant="secondary" onClick={() => void testHere()}><Bell className="size-4" aria-hidden="true" />{tx('جرّب على هذا المتصفح', 'Test in this browser')}</Button>
            {composing && <Button variant="ghost" onClick={() => { composeStore.set(BLANK); setTried(false); }}>{tx('امسح', 'Clear')}</Button>}
          </div>
          {perm === 'denied' && <p className="text-xs text-muted">{tx('هذا المتصفح يمنع الإشعارات؛ فعّلها من إعدادات الموقع لتجربتها.', 'This browser blocks notifications; allow them in the site settings to try.')}</p>}
          {perm === 'unsupported' && <p className="text-xs text-muted">{tx('هذا المتصفح لا يدعم الإشعارات.', 'This browser doesn’t support notifications.')}</p>}
        </div>
      </Card>

      <Card aria-labelledby="pu-subs">
        <CardHeader id="pu-subs" title={tx('المشتركون', 'Subscribers')} hint={<InfoHint>{tx('يُسجَّل المتصفح فقط بعد موافقة الزائر وإذن المتصفح.', 'A browser is recorded only after the visitor agrees and the browser grants permission.')}</InfoHint>} />
        {st.subs.filter((x) => !x.removed).length ? (
          <ul className="divide-y divide-border border-t border-border">
            {st.subs.filter((x) => !x.removed).map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <span className="font-mono text-xs text-fg" dir="ltr">{x.id}</span>
                {x.id === me ? <Badge tone="brand">{tx('هذا المتصفح', 'This browser')}</Badge> : <Simulated />}
                <Badge tone={x.permission === 'granted' ? 'green' : 'gray'}>{x.permission === 'granted' ? tx('مسموح', 'Allowed') : tx('أُلغي الإذن', 'Permission revoked')}</Badge>
                <span className="min-w-0 flex-1 text-xs text-muted">{tx(`منذ ${new Date(x.at).toLocaleTimeString('ar-SA-u-nu-latn', { hour: '2-digit', minute: '2-digit' })} · ${x.pages} صفحة · شاهد ${new Set(x.viewed.map((v) => v.pid)).size} منتج · الحقيبة ${x.bag.lines} صنف`, `since ${new Date(x.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${x.pages} pages · viewed ${new Set(x.viewed.map((v) => v.pid)).size} products · bag ${x.bag.lines} items`)}</span>
                <IconButton label={tx('أزل المشترك', 'Remove subscriber')} onClick={() => remove(x.id)}><Trash2 className="size-4" aria-hidden="true" /></IconButton>
              </li>
            ))}
          </ul>
        ) : <p className="flex flex-wrap items-center gap-2 px-5 pb-5 text-sm text-muted"><BellOff className="size-4" aria-hidden="true" />{tx('لا مشتركين بعد. يظهر طلب الاشتراك في المتجر بعد تفاعل الزائر.', 'No subscribers yet. The subscribe prompt shows in the store after the visitor engages.')} <a className="font-semibold text-brand-700 hover:underline dark:text-brand-300" href={link('/store')}>{tx('افتح المتجر', 'Open the store')}</a></p>}
      </Card>

      <Card aria-labelledby="pu-set">
        <CardHeader id="pu-set" title={tx('طلب الاشتراك والتنبيهات التلقائية', 'Subscribe prompt & automatic alerts')} />
        <div className="space-y-4 px-5 pb-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={tx('بعد صفحات', 'After pages')} error={se('pages')}>{(p) => <NumInput {...p} value={s.promptPages} onChange={(n) => d.set({ promptPages: n })} />}</Field>
            <Field label={tx('أو بعد ثوانٍ', 'Or after seconds')} error={se('sec')}>{(p) => <NumInput {...p} value={s.promptSec} onChange={(n) => d.set({ promptSec: n })} />}</Field>
            <Field label={<>{tx('بعد «لاحقًا» (أيام)', 'After “Later” (days)')}<InfoHint>{tx('لا نعيد السؤال قبلها، ولا نسأل أبدًا من رفض.', 'We don’t ask again before then, and never ask someone who declined.')}</InfoHint></>} error={se('later')}>{(p) => <NumInput {...p} value={s.laterDays} onChange={(n) => d.set({ laterDays: n })} />}</Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tx('نص الطلب بالعربية', 'Prompt (Arabic)')} error={errs.includes('text') && !s.promptText.ar.trim() ? se('text') : null}>{(p) => <Input {...p} dir="rtl" value={s.promptText.ar} onChange={(e) => d.set({ promptText: { ...s.promptText, ar: e.target.value } })} />}</Field>
            <Field label={tx('نص الطلب بالإنجليزية', 'Prompt (English)')} error={errs.includes('text') && !s.promptText.en.trim() ? se('text') : null}>{(p) => <Input {...p} dir="ltr" value={s.promptText.en} onChange={(e) => d.set({ promptText: { ...s.promptText, en: e.target.value } })} />}</Field>
          </div>
          <Field label={<>{tx('حد أقصى لكل مشترك في اليوم', 'Most per subscriber per day')}<InfoHint>{tx('يشمل الحملات والتنبيهات التلقائية.', 'Campaigns and automatic alerts together.')}</InfoHint></>} error={se('cap')} className="sm:max-w-xs">{(p) => <NumInput {...p} value={s.dailyCap} onChange={(n) => d.set({ dailyCap: n })} />}</Field>
          <div className="space-y-3 rounded-xl bg-surface-2 p-4">
            <label className="flex items-center justify-between gap-3 text-sm"><span><span className="font-semibold text-fg">{tx('عاد للمخزون', 'Back in stock')}</span><span className="block text-xs text-muted">{tx('لمن شاهد المنتج وهو نافد، عند توفره.', 'To those who saw it sold out, once it’s back.')}</span></span><Switch checked={s.autoBackInStock} onChange={(v) => d.set({ autoBackInStock: v })} label={tx('عاد للمخزون', 'Back in stock')} /></label>
            <label className="flex items-center justify-between gap-3 text-sm"><span><span className="font-semibold text-fg">{tx('نزل السعر', 'Price drop')}</span><span className="block text-xs text-muted">{tx('لمن شاهد المنتج، إذا نزل سعره بالنسبة المحددة أو أكثر.', 'To those who viewed it, when the price drops by at least this much.')}</span></span><Switch checked={s.autoPriceDrop} onChange={(v) => d.set({ autoPriceDrop: v })} label={tx('نزل السعر', 'Price drop')} /></label>
            {s.autoPriceDrop && <Field label={tx('أقل نسبة نزول ٪', 'Minimum drop %')} error={se('drop')} className="sm:max-w-xs">{(p) => <NumInput {...p} value={s.minDropPct} onChange={(n) => d.set({ minDropPct: n })} />}</Field>}
          </div>
        </div>
      </Card>

      <Card aria-labelledby="pu-log">
        <CardHeader id="pu-log" title={tx('سجل الإرسال', 'Send log')} />
        {st.log.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {st.log.slice(0, 12).map((x) => {
              const shownN = x.deliveries.filter((y) => y.status === 'shown').length;
              const simN = x.deliveries.filter((y) => y.status === 'simulated').length;
              const failN = x.deliveries.filter((y) => y.status === 'failed').length;
              const kind = { campaign: tx('حملة', 'Campaign'), backInStock: tx('عاد للمخزون', 'Back in stock'), priceDrop: tx('نزل السعر', 'Price drop'), test: tx('تجربة', 'Test') }[x.kind];
              const aud = x.audience.kind === 'all' ? tx('الكل', 'All') : x.audience.kind === 'viewed' ? tx(`شاهدوا «${pname(x.audience.pid)}»`, `Viewed “${pname(x.audience.pid)}”`) : tx('تركوا الحقيبة', 'Left the bag');
              return (
                <li key={x.id} className="space-y-1 px-5 py-3 text-sm">
                  <p className="flex flex-wrap items-center gap-2"><Badge tone={x.by === 'auto' ? 'sky' : x.kind === 'test' ? 'gray' : 'brand'}>{kind}</Badge><span className="min-w-0 flex-1 truncate font-semibold text-fg" dir="auto">{x.title}</span><span className="text-xs text-muted tabular-nums">{new Date(x.at).toLocaleTimeString(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' })}</span></p>
                  <p className="text-xs text-muted" dir="auto">{x.body}</p>
                  <p className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', failN ? 'text-red-600 dark:text-red-400' : 'text-muted')}>
                    <span>{aud}</span><span>{tx(`ظهر حقيقيًا: ${shownN}`, `Really shown: ${shownN}`)}</span>{simN > 0 && <span className="inline-flex items-center gap-1">{tx(`${simN} مشترك`, `${simN} subscribers`)} <Simulated /></span>}
                    {failN > 0 && <span>{tx(`تعذّر: ${failN} (إذن المتصفح أو لا يدعم)`, `Failed: ${failN} (browser permission or unsupported)`)}</span>}
                    {x.skippedCap > 0 && <span>{tx(`أُوقف بالحد اليومي: ${x.skippedCap}`, `Held by daily cap: ${x.skippedCap}`)}</span>}
                    <span>{tx(`ضغطات: ${x.clicks}`, `Clicks: ${x.clicks}`)}</span>
                  </p>
                </li>
              );
            })}
          </ul>
        ) : <p className="px-5 pb-5 text-sm text-muted">{tx('لم يُرسل شيء بعد.', 'Nothing sent yet.')}</p>}
      </Card>
    </>
  );

  const preview = (
    <PreviewFrame note={tx('شكل تقريبي؛ يختلف حسب المتصفح والنظام.', 'Approximate look; it varies by browser and system.')}>
      <div className="space-y-3">
        <div className="mx-auto flex max-w-sm gap-3 rounded-xl border border-border bg-surface p-3 shadow-pop">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white">{store.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center justify-between gap-2 text-[11px] text-muted"><span className="truncate">{store}</span><span>{tx('الآن', 'now')}</span></p>
            <p className="truncate text-sm font-semibold text-fg" dir="auto">{c.title || tx('عنوان الإشعار', 'Notification title')}</p>
            <p className="line-clamp-2 text-xs text-muted" dir="auto">{c.body || tx('نص الإشعار يظهر هنا', 'The notification text shows here')}</p>
          </div>
        </div>
        <div className="mx-auto max-w-sm rounded-xl border border-border bg-surface p-3 text-sm shadow-pop">
          <p className="font-semibold text-fg" dir="auto">{s.promptText[lang]}</p>
          <p className="mt-1 text-xs text-muted">{tx('طلب الاشتراك في المتجر', 'The subscribe prompt in the store')}</p>
        </div>
      </div>
    </PreviewFrame>
  );

  return (
    <>
      <AppLayout results={results} settings={settings} preview={preview} />
      <AppSaveBar d={d} error={errs.length ? SE[errs[0]] : undefined} />
      {confirm && (
        <Modal title={tx('إرسال الإشعار؟', 'Send the notification?')} onClose={() => setConfirm(false)}
          footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('إلغاء', 'Cancel')}</Button><Button onClick={doSend}><Send className="size-4" aria-hidden="true" />{tx(`أرسل إلى ${sel.to.length}`, `Send to ${sel.to.length}`)}</Button></>}>
          <ul className="list-disc space-y-1 ps-5 text-sm text-muted">
            <li dir="auto"><b className="text-fg">{c.title}</b> — {c.body}</li>
            <li>{tx(`المستلمون: ${sel.to.length}${realHere ? ' (منهم هذا المتصفح: يظهر حقيقيًا)' : ''}`, `Recipients: ${sel.to.length}${realHere ? ' (including this browser: shown for real)' : ''}`)}</li>
            {sel.to.length - realHere > 0 && <li>{tx(`${sel.to.length - realHere} مشترك آخر: محاكاة`, `${sel.to.length - realHere} other subscribers: simulated`)}</li>}
            {sel.skippedCap > 0 && <li>{tx(`${sel.skippedCap} لن يستلموا اليوم (الحد اليومي)`, `${sel.skippedCap} won’t get it today (daily cap)`)}</li>}
            <li>{tx('لا يمكن سحب الإشعار بعد إرساله.', 'A notification can’t be recalled once sent.')}</li>
          </ul>
        </Modal>
      )}
    </>
  );
}
