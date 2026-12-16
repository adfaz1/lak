// Sign in (`#/m/login`): phone → one-time code → in. Until an SMS provider is approved the server runs in preview mode
// and the code is shown on this screen, labelled as such. The first sign-in of a number makes a new demo store
// (owner); a number the owner invited joins that store with its role.
import { useState, type FormEvent } from 'react';
import { KeyRound, ShieldCheck, Smartphone } from 'lucide-react';
import type { Route } from '../../../core/router';
import { navigate } from '../../../core/router';
import { useTx } from '../../../ds/ui';
import { Alert, Field, Input, useToast } from '../../../ds/kit';
import { BigButton, Page, Section, TopBar } from '../kit';
import { mhref } from '../nav';
import { api, deviceInfo, errorText, sessionEnded, sessionStore, type Session } from '../sync/api';
import { backToMore } from './ui';

const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');

export default function Login(_: { route: Route }) {
  const tx = useTx();
  const toast = useToast();
  const signedIn = sessionStore.use();
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [storeName, setStoreName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (signedIn) return (
    <><TopBar title={tx('تسجيل الدخول', 'Sign in')} back={backToMore(tx)} />
      <Page><div className="px-4"><Alert tone="ok" title={tx('أنت مسجّل الدخول', 'You are signed in')} action={<a href={mhref('account')} className="font-semibold">{tx('حسابي', 'My account')}</a>}>{signedIn.storeName}</Alert></div></Page></>
  );

  const send = async (e?: FormEvent) => {
    e?.preventDefault(); setErr(null); setBusy(true);
    try {
      const r = await api<{ phone: string; previewCode?: string }>('POST', '/auth/otp', { phone }, { timeoutMs: 60_000 });
      setPreview(r.previewCode ?? null); setStep('code'); setCode('');
    } catch (x) { setErr(errorText(x, tx)); } finally { setBusy(false); }
  };
  const verify = async (e: FormEvent) => {
    e.preventDefault(); setErr(null); setBusy(true);
    try {
      const r = await api<Omit<Session, 'storeName'> & { created: boolean; joined: boolean }>('POST', '/auth/verify', { phone, code: digits(code), device: deviceInfo(), storeName: storeName.trim() || undefined });
      sessionEnded.set(null);
      sessionStore.set({ token: r.token, userId: r.userId, storeId: r.storeId, deviceId: r.deviceId, role: r.role });
      toast({ tone: 'ok', text: r.created ? tx('أُنشئ متجرك التجريبي على الخادم، وتُرفع طلبات هذا الجهاز إليه', 'Your demo store was created on the server; this device’s orders are being uploaded') : r.joined ? tx('انضممت إلى المتجر بالدور الذي دُعيت به', 'You joined the store with the role you were invited to') : tx('تم الدخول', 'Signed in') });
      navigate(mhref('account'));
    } catch (x) { setErr(errorText(x, tx)); } finally { setBusy(false); }
  };

  return (
    <>
      <TopBar title={tx('تسجيل الدخول', 'Sign in')} sub={tx('ليعمل فريقك على نفس الطلبات من أكثر من جهاز', 'So your team works on the same orders from several devices')} back={backToMore(tx)} />
      <Page>
        <div className="px-4">
          <Alert tone="info" title={tx('خادم معاينة', 'Preview server')}>
            {tx('بيانات تجريبية على خادم المعاينة فقط؛ لا يتصل بمتجرك الحقيقي في لك ولا بمنصة التجار الحية.', 'Demo data on the preview server only; not connected to your real LAK store or the live merchant platform.')}
          </Alert>
        </div>
        {step === 'phone' ? (
          <Section>
            <form onSubmit={send} className="space-y-4" data-m-login="phone">
              <Field label={tx('رقم الجوال', 'Mobile number')} error={err} hint={tx('رقم سعودي يبدأ بـ 05', 'A Saudi number starting with 05')}>
                {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="05X XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} required />}
              </Field>
              <BigButton type="submit" disabled={busy || digits(phone).length < 9} className="w-full"><Smartphone className="size-5" aria-hidden="true" />{busy ? tx('جارٍ الإرسال…', 'Sending…') : tx('أرسل رمز الدخول', 'Send sign-in code')}</BigButton>
            </form>
          </Section>
        ) : (
          <Section>
            <form onSubmit={verify} className="space-y-4" data-m-login="code">
              {preview && (
                <div className="rounded-2xl border-2 border-dashed border-amber-400 bg-amber-500/10 p-4 text-center" data-m-preview-code={preview}>
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">{tx('رمز تجريبي — لا ترسَل رسائل SMS في المعاينة', 'Preview code — no SMS is sent in the preview')}</p>
                  <p className="mt-1 font-mono text-3xl font-bold tracking-[0.3em] text-fg"><bdi dir="ltr">{preview}</bdi></p>
                </div>
              )}
              <Field label={tx('الرمز المكوّن من 6 أرقام', 'The 6-digit code')} error={err} hint={tx('صالح 5 دقائق', 'Valid for 5 minutes')}>
                {(p) => <Input {...p} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} value={code} onChange={(e) => setCode(digits(e.target.value).slice(0, 6))} required className="text-center font-mono text-xl tracking-[0.4em]" />}
              </Field>
              <Field label={tx('اسم المتجر', 'Store name')} optional hint={tx('يُستخدم فقط لو كان هذا أول دخول لرقمك ولم تُدعَ لمتجر', 'Used only if this is your number’s first sign-in and you were not invited')}>
                {(p) => <Input {...p} value={storeName} maxLength={60} onChange={(e) => setStoreName(e.target.value)} placeholder={tx('متجري', 'My store')} />}
              </Field>
              <BigButton type="submit" disabled={busy || code.length !== 6} className="w-full"><KeyRound className="size-5" aria-hidden="true" />{busy ? tx('جارٍ التحقق…', 'Checking…') : tx('دخول', 'Sign in')}</BigButton>
              <div className="flex justify-between text-sm">
                <button type="button" className="font-semibold text-brand-700 dark:text-brand-300" onClick={() => { setStep('phone'); setErr(null); }}>{tx('غيّر الرقم', 'Change number')}</button>
                <button type="button" className="font-semibold text-brand-700 dark:text-brand-300" disabled={busy} onClick={() => void send()}>{tx('أرسل رمزًا جديدًا', 'Send a new code')}</button>
              </div>
            </form>
          </Section>
        )}
        <p className="flex items-start gap-2 px-4 text-xs text-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{tx('الرمز يُحفظ مشفّرًا وينتهي بعد 5 دقائق أو 5 محاولات خاطئة. الجلسة لهذا الجهاز فقط وتستطيع إنهاءها من «حسابي».', 'The code is stored hashed and expires after 5 minutes or 5 wrong tries. The session is for this device only and you can end it from «My account».')}</p>
      </Page>
    </>
  );
}
