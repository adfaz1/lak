// Tracking (`#/dashboard/ads/tracking`): pixel / Conversions API IDs per platform with format checks and a simulated
// connection and test event. The product feeds moved to feed.tsx (one feed per platform with a pre-check).
import { useState } from 'react';
import { Plug, Unplug, Zap } from 'lucide-react';
import { useLang } from '../../../core/lang';
import { useReviewMode } from '../../../core/review';
import { currentActor, logAction } from '../../merchant/stores';
import { AD_PLATFORMS, checkPixel, checkToken, cleanId, EVENTS, ID_FORMAT, maskToken, PLATFORM_NAME, type AdPlatform } from '../../merchant/ads';
import { Badge, Button, Card, CardHeader, InfoHint, useTx, type Tone } from '../../../ds/ui';
import { Alert, Field, Input, Modal, Simulated, useToast } from '../../../ds/kit';
import { useUnsaved } from '../unsaved';
import { adsStore, setAds } from './state';

const STATE_TONE: Record<string, Tone> = { off: 'gray', checking: 'sky', connected: 'green', failed: 'red' };

function PlatformCard({ p, canManage }: { p: AdPlatform; canManage: boolean }) {
  const tx = useTx();
  const { lang } = useLang();
  const toast = useToast();
  const review = useReviewMode();
  const t = adsStore.use().tracking[p];
  const [pixel, setPixel] = useState(t.pixel);
  const [token, setToken] = useState('');
  const [tried, setTried] = useState(false);
  const [fail, setFail] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const dirty = pixel !== t.pixel || !!token;
  useUnsaved(dirty, { ar: `ربط ${PLATFORM_NAME[p].ar}`, en: `${PLATFORM_NAME[p].en} connection` });
  const pe = tried ? checkPixel(p, pixel) : null;
  const te = tried ? checkToken(token) : null;
  const put = (patch: Partial<typeof t>) => setAds((s) => ({ tracking: { ...s.tracking, [p]: { ...s.tracking[p], ...patch } } }));
  const connect = () => {
    setTried(true);
    if (checkPixel(p, pixel) || checkToken(token)) return;
    const id = cleanId(p, pixel);
    put({ pixel: id, token: token.trim() || t.token, state: 'checking', error: undefined, by: currentActor().name, at: Date.now() });
    setPixel(id); setToken(''); setTried(false);
    setTimeout(() => {
      const ok = !(review && fail);
      put({ state: ok ? 'connected' : 'failed', error: ok ? undefined : 'not_found' });
      logAction('apps', { ar: `${ok ? 'ربط' : 'فشل ربط'} تتبع ${PLATFORM_NAME[p].ar}`, en: `${ok ? 'Connected' : 'Failed to connect'} ${PLATFORM_NAME[p].en} tracking` }, { target: id });
      toast({ tone: ok ? 'ok' : 'bad', text: ok ? tx(`تم ربط ${PLATFORM_NAME[p].ar} (محاكاة)`, `${PLATFORM_NAME[p].en} connected (simulated)`) : tx('لم تجد المنصة هذا المعرّف', 'The platform did not find this ID') });
    }, 900);
  };
  const test = () => { put({ lastEvent: { name: 'PageView', at: Date.now() } }); toast({ tone: 'ok', text: tx('وصل حدث تجريبي (محاكاة)', 'Test event received (simulated)') }); };
  const disconnect = () => {
    put({ state: 'off', token: '', lastEvent: undefined });
    logAction('apps', { ar: `ألغى ربط تتبع ${PLATFORM_NAME[p].ar}`, en: `Disconnected ${PLATFORM_NAME[p].en} tracking` });
    setConfirm(false);
  };
  const label = { off: tx('غير مربوط', 'Not connected'), checking: tx('جارٍ التحقق…', 'Checking…'), connected: tx('مربوط', 'Connected'), failed: tx('فشل الربط', 'Failed') }[t.state];
  return (
    <Card className="flex flex-col">
      <CardHeader title={PLATFORM_NAME[p][lang]} action={<Badge tone={STATE_TONE[t.state]}>{label}</Badge>} />
      <div className="flex-1 space-y-3 px-5 pb-4">
        <Field label={ID_FORMAT[p].label[lang]} error={pe === 'required' ? tx('مطلوب', 'Required') : pe ? tx(`الصيغة: ${ID_FORMAT[p].example}`, `Format: ${ID_FORMAT[p].example}`) : null}>
          {(fp) => <Input {...fp} disabled={!canManage} dir="ltr" value={pixel} placeholder={ID_FORMAT[p].example} onChange={(e) => setPixel(e.target.value)} />}
        </Field>
        <Field label={<span className="inline-flex items-center gap-1">{tx('رمز التتبع من الخادم (CAPI)', 'Server-side token (CAPI)')}<InfoHint>{tx('يرسل الشراء من الخادم أيضًا ليبقى القياس حين تمنع المتصفحات البكسل. يُحفظ مخفيًا.', 'Also sends purchases from the server so measurement holds when browsers block the pixel. Stored hidden.')}</InfoHint></span>} optional
          error={te ? tx('20 خانة على الأقل بلا مسافات', 'At least 20 characters, no spaces') : null} hint={t.token ? tx(`محفوظ ${maskToken(t.token)}`, `Saved ${maskToken(t.token)}`) : undefined}>
          {(fp) => <Input {...fp} disabled={!canManage} type="password" dir="ltr" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />}
        </Field>
        {t.state === 'failed' && <Alert tone="bad">{tx('لم تتعرف المنصة على المعرّف. انسخه من مدير الأحداث في حسابك وأعد المحاولة.', 'The platform did not recognise the ID. Copy it from your events manager and try again.')}</Alert>}
        {t.state === 'connected' && <p className="text-xs text-muted">{t.lastEvent ? tx(`آخر حدث: ${t.lastEvent.name} · ${new Date(t.lastEvent.at).toLocaleTimeString('ar-SA-u-nu-latn')}`, `Last event: ${t.lastEvent.name} · ${new Date(t.lastEvent.at).toLocaleTimeString('en-GB')}`) : tx('لم يصل حدث بعد', 'No event received yet')}</p>}
        {review && canManage && <label className="flex items-center gap-2 text-xs text-muted"><input type="checkbox" checked={fail} onChange={(e) => setFail(e.target.checked)} />{tx('مراجعة: اجعل الربط يفشل', 'Review: make the connection fail')}</label>}
      </div>
      {canManage && <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
        <Button size="sm" onClick={connect} disabled={t.state === 'checking' || (!dirty && t.state === 'connected')}><Plug className="size-4" aria-hidden="true" />{t.state === 'connected' ? tx('حدّث', 'Update') : tx('اربط', 'Connect')}</Button>
        {t.state === 'connected' && <Button size="sm" variant="secondary" onClick={test}><Zap className="size-4" aria-hidden="true" />{tx('حدث تجريبي', 'Test event')}</Button>}
        {t.state !== 'off' && <Button size="sm" variant="ghost" className="ms-auto" onClick={() => setConfirm(true)}><Unplug className="size-4" aria-hidden="true" />{tx('ألغِ الربط', 'Disconnect')}</Button>}
      </div>}
      {confirm && <Modal title={tx(`إلغاء ربط ${PLATFORM_NAME[p].ar}`, `Disconnect ${PLATFORM_NAME[p].en}`)} description={tx('تتوقف أحداث المتجر عن الوصول للمنصة، ولا تُطلق حملات جديدة عليها. نتائج الطلبات بالروابط تبقى.', 'Store events stop reaching the platform and no new campaigns launch on it. Order results by link remain.')} onClose={() => setConfirm(false)}
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>{tx('رجوع', 'Back')}</Button><Button variant="danger" onClick={disconnect}>{tx('ألغِ الربط', 'Disconnect')}</Button></>} />}
    </Card>
  );
}

export function Tracking({ canManage }: { canManage: boolean }) {
  const tx = useTx();
  return (
    <div className="space-y-4">
      <Alert tone="info" title={tx('ما يُرسل', 'What is sent')}>{tx(`الأحداث: ${EVENTS.join('، ')} — فقط بعد موافقة الزائر على ملفات التتبع. لا أسماء ولا أرقام جوال صريحة.`, `Events: ${EVENTS.join(', ')} — only after the visitor accepts tracking cookies. No plain names or phone numbers.`)} <Simulated /></Alert>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{AD_PLATFORMS.map((p) => <PlatformCard key={p} p={p} canManage={canManage} />)}</div>
    </div>
  );
}
