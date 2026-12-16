// My account (`#/m/account`): the store on the server, this person and their role, sync state, server notifications
// on this device, their signed-in devices, and the team (the owner invites by phone, changes roles, removes people;
// the server enforces every role). Signed out, it offers sign-in and explains what it adds.
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BellRing, Cloud, CloudOff, LogOut, Monitor, RefreshCw, Smartphone, Trash2, UserPlus, Users } from 'lucide-react';
import type { Route } from '../../../core/router';
import { navigate } from '../../../core/router';
import { ROLES, type Role } from '../../merchant/perms';
import { roleName } from '../../dashboard/marketing/access';
import { Badge, cn, useTx } from '../../../ds/ui';
import { Alert, Field, Input, Select, useToast } from '../../../ds/kit';
import { BigButton, List, Page, Row, Section, TopBar } from '../kit';
import { mhref } from '../nav';
import { api, errorText, sessionEnded, sessionStore } from '../sync/api';
import { syncStatus } from '../sync/engine';
import { disableServerPush, enableServerPush, pushSupport, testServerPush } from '../sync/push';
import { backToMore } from './ui';

interface Me { user: { id: string; name: string; phone: string }; store: { id: string; name: string }; role: Role; deviceId: string; devices: { id: string; platform: string; label: string; last_seen: string; push: boolean }[] }
interface Team { members: { userId: string; role: Role; name: string; phone: string | null; you: boolean }[]; invites: { phone: string; role: Role }[] }

const ic = (I: typeof Cloud, tone = 'bg-brand-500/10 text-brand-700 dark:text-brand-300') => <span className={cn('grid size-10 place-items-center rounded-xl', tone)}><I className="size-5" aria-hidden="true" /></span>;

export function SyncLine() {
  const tx = useTx();
  const s = syncStatus.use();
  const txt: Record<string, [string, string]> = {
    off: ['غير متصل بالخادم', 'Not connected'], connecting: ['جارٍ الاتصال بالخادم…', 'Connecting…'], live: ['متزامن مباشرة', 'Live sync'],
    polling: ['متزامن (تحديث كل 10 ثوانٍ)', 'Synced (every 10 seconds)'], offline: ['بلا اتصال — ستُرسل تعديلاتك عند عودته', 'Offline — your changes will be sent when back'], error: ['تعذّر التزامن — نعيد المحاولة', 'Sync failed — retrying'],
  };
  const [ar, en] = txt[s.state];
  const tone = s.state === 'live' || s.state === 'polling' ? 'green' : s.state === 'offline' || s.state === 'error' ? 'amber' : 'gray';
  return <span className="inline-flex items-center gap-1.5" data-m-sync={s.state}><Badge tone={tone}>{tx(ar, en)}</Badge>{s.pending > 0 && <span className="text-xs text-muted">{tx(`${s.pending} تعديل بانتظار الإرسال`, `${s.pending} change(s) waiting`)}</span>}</span>;
}

export default function Account(_: { route: Route }) {
  const tx = useTx();
  const toast = useToast();
  const session = sessionStore.use();
  const [me, setMe] = useState<Me | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [invPhone, setInvPhone] = useState('');
  const [invRole, setInvRole] = useState<Role>('fulfilment');
  const [invErr, setInvErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pushOn, setPushOn] = useState(false);
  const ended = sessionEnded.use();

  const load = useCallback(async () => {
    setErr(null);
    try {
      const [m, t] = await Promise.all([api<Me>('GET', '/me'), api<Team>('GET', '/team')]);
      setMe(m); setTeam(t); setPushOn(!!m.devices.find((d) => d.id === m.deviceId)?.push);
    } catch (e) { setErr(errorText(e, tx)); }
  }, [tx]);
  useEffect(() => { if (session) void load(); }, [session?.token, session?.role, load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!session) return (
    <>
      <TopBar title={tx('حسابي', 'My account')} back={backToMore(tx)} />
      <Page>
        {ended && <div className="px-4" data-m-session-ended={ended}><Alert tone="warn" title={ended === 'removed' ? tx('أُزلت من المتجر', 'You were removed from the store') : tx('انتهت جلستك', 'Your session ended')}>
          {ended === 'removed' ? tx('أزالك مالك المتجر من الفريق، فتوقفت المزامنة على هذا الجهاز. تعديلاتك المحلية باقية هنا.', 'The store owner removed you from the team, so sync stopped on this device. Your local edits stay here.')
            : tx('أُخرج هذا الجهاز (من جهاز آخر، أو انتهت المدة، أو أُعيد تشغيل خادم المعاينة). سجّل الدخول مرة ثانية لتكمل المزامنة.', 'This device was signed out (from another device, by expiry, or because the preview server restarted). Sign in again to keep syncing.')}
        </Alert></div>}
        <Section>
          <div className="rounded-2xl border border-border bg-surface p-4" data-m-account="signed-out">
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-fg"><CloudOff className="size-5 text-muted" aria-hidden="true" />{tx('تعمل الآن على بيانات هذا الجهاز فقط', 'You are working on this device’s data only')}</h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-sm text-muted">
              <li>{tx('سجّل الدخول برقم جوالك ليصل فريقك إلى نفس الطلبات من أجهزتهم', 'Sign in with your mobile so your team reaches the same orders from their devices')}</li>
              <li>{tx('يصلك إشعار عند كل طلب جديد حتى والتطبيق مغلق (على الويب الآن)', 'Get a notification for every new order even with the app closed (web for now)')}</li>
              <li>{tx('الخادم يفرض صلاحيات كل دور: التجهيز لا يرى المبالغ ولا يسترد', 'The server enforces each role: fulfilment sees no amounts and cannot refund')}</li>
            </ul>
            <BigButton className="mt-4 w-full" onClick={() => navigate(mhref('login'))} data-m-go-login="">{tx('سجّل الدخول', 'Sign in')}</BigButton>
          </div>
        </Section>
      </Page>
    </>
  );

  const owner = session.role === 'owner';
  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key);
    try { await fn(); if (ok) toast({ tone: 'ok', text: ok }); await load(); } catch (e) { toast({ tone: 'bad', text: errorText(e, tx) }); } finally { setBusy(null); }
  };
  const invite = async (e: FormEvent) => {
    e.preventDefault(); setInvErr(null); setBusy('invite');
    try {
      const r = await api<{ phone: string }>('POST', '/team/invites', { phone: invPhone, role: invRole });
      toast({ tone: 'ok', text: tx(`دُعي ${r.phone} بدور ${roleName(invRole, tx)}. يدخل برقمه من «تسجيل الدخول»`, `${r.phone} invited as ${roleName(invRole, tx)}. They sign in with their number`) });
      setInvPhone(''); await load();
    } catch (x) { setInvErr(errorText(x, tx)); } finally { setBusy(null); }
  };
  const signOut = async () => {
    setBusy('out');
    try { await disableServerPush().catch(() => {}); await api('POST', '/auth/logout'); } catch { /* the session is dropped here anyway */ }
    sessionStore.set(null); setBusy(null);
    toast({ tone: 'info', text: tx('خرجت. التطبيق يعمل الآن على بيانات هذا الجهاز', 'Signed out. The app now works on this device’s data') });
    navigate(mhref('more'));
  };
  const support = pushSupport();
  const togglePush = async () => {
    if (pushOn) return run('push', disableServerPush, tx('أوقفت إشعارات الخادم على هذا الجهاز', 'Server notifications are off on this device'));
    setBusy('push');
    try {
      const r = await enableServerPush();
      const msg: Record<string, [string, string]> = {
        denied: ['الإشعارات مرفوضة لهذا الموقع في المتصفح. اسمح بها من إعدادات الموقع ثم أعد المحاولة.', 'Notifications are blocked for this site. Allow them in the site settings and try again.'],
        'no-service': ['خدمة الإشعارات في هذا المتصفح لا تستجيب (أحيانًا في وضع التصفح الخاص أو المتصفحات المقيّدة). جرّب Chrome أو Safari عاديًا.', 'This browser’s push service is not answering (private mode or a restricted browser). Try regular Chrome or Safari.'],
        unsupported: ['هذا المتصفح لا يدعم إشعارات الخادم.', 'This browser does not support server notifications.'],
        'no-key': ['الخادم لم يُعدّ مفاتيح الإشعارات بعد.', 'The server has no notification keys yet.'],
      };
      if (r === 'on') toast({ tone: 'ok', text: tx('سيصلك إشعار بكل طلب جديد على هذا الجهاز', 'This device will be notified of every new order') });
      else toast({ tone: 'bad', text: tx(msg[r][0], msg[r][1]) });
      await load();
    } catch (e) { toast({ tone: 'bad', text: errorText(e, tx) }); } finally { setBusy(null); }
  };

  return (
    <>
      <TopBar title={tx('حسابي', 'My account')} sub={me?.store.name ?? session.storeName} back={backToMore(tx)}
        actions={<button type="button" onClick={() => void load()} aria-label={tx('تحديث', 'Refresh')} className="grid size-11 place-items-center rounded-full hover:bg-surface-2"><RefreshCw className="size-5" aria-hidden="true" /></button>} />
      <Page>
        {err && <div className="px-4"><Alert tone="bad" action={<button type="button" className="font-semibold" onClick={() => void load()}>{tx('أعد المحاولة', 'Retry')}</button>}>{err}</Alert></div>}

        <Section title={tx('المتجر', 'Store')}>
          <List>
            <Row lead={ic(Cloud)} title={me?.store.name ?? session.storeName ?? '…'} sub={<SyncLine />} data-m-account="store" />
            <Row lead={ic(Users)} title={me?.user.name || tx('أضف اسمك ليعرفك فريقك', 'Add your name so your team knows you')} sub={me?.user.phone ? <bdi dir="ltr">{me.user.phone}</bdi> : undefined} trail={<Badge tone="brand">{roleName(session.role, tx)}</Badge>} data-m-account-role={session.role} />
          </List>
          <NameForms owner={owner} me={me} onSaved={load} />
        </Section>

        <Section title={tx('إشعارات الطلبات على هذا الجهاز', 'Order notifications on this device')}>
          {support === 'webpush' ? (
            <List>
              <Row lead={ic(BellRing)} title={pushOn ? tx('مفعّلة: يصلك كل طلب جديد', 'On: every new order reaches you') : tx('غير مفعّلة', 'Off')}
                sub={tx('تصل حتى والتطبيق مغلق، من الخادم مباشرة', 'They arrive even with the app closed, straight from the server')}
                trail={<button type="button" disabled={busy === 'push'} onClick={() => void togglePush()} data-m-push-toggle={pushOn ? 'on' : 'off'} className="rounded-xl border border-border px-3 py-1.5 text-sm font-semibold">{pushOn ? tx('أوقف', 'Turn off') : tx('فعّل', 'Turn on')}</button>} />
              {pushOn && <Row onClick={() => void run('test', async () => { const r = await testServerPush(); if (!r.ok) throw new Error(r.result); }, tx('أُرسل إشعار تجربة من الخادم', 'A test notification was sent from the server'))} title={tx('أرسل إشعار تجربة', 'Send a test notification')} sub={tx('يصل من الخادم خلال ثوانٍ', 'Arrives from the server within seconds')} data-m-push-test="" />}
            </List>
          ) : (
            <Alert tone="info" title={support === 'native-pending' ? tx('إشعارات التطبيق المغلق بانتظار حسابات Firebase وApple', 'Closed-app notifications await Firebase and Apple accounts') : support === 'ios-needs-install' ? tx('على iPhone: أضف التطبيق إلى الشاشة الرئيسية أولًا', 'On iPhone: add the app to the Home Screen first') : tx('هذا المتصفح لا يدعم إشعارات الخادم', 'This browser does not support server notifications')}>
              {support === 'native-pending'
                ? tx('والتطبيق مفتوح أو في الخلفية القريبة تصلك الطلبات الجديدة فورًا كإشعار. ليصل الإشعار والتطبيق مغلق تمامًا نحتاج حساب Firebase (أندرويد) وApple Developer (iPhone) — الخادم جاهز لهما.', 'While the app is open or recently in the background, new orders arrive at once as a notification. For a fully closed app we need a Firebase account (Android) and Apple Developer (iPhone) — the server is ready for both.')
                : support === 'ios-needs-install' ? tx('Safari على iPhone يرسل إشعارات الويب للتطبيقات المضافة للشاشة الرئيسية فقط (iOS 16.4 فأحدث). الطريقة في «الإعدادات ← التثبيت».', 'Safari on iPhone sends web notifications only to apps added to the Home Screen (iOS 16.4+). See Settings → Install.')
                : tx('جرّب Chrome أو Edge أو Safari حديثًا.', 'Try a recent Chrome, Edge or Safari.')}
            </Alert>
          )}
        </Section>

        <Section title={tx('أجهزتي', 'My devices')}>
          <List>
            {(me?.devices ?? []).map((d) => {
              const self = d.id === me?.deviceId;
              return <Row key={d.id} lead={ic(d.platform === 'web' ? Monitor : Smartphone, 'bg-surface-2 text-muted')} title={<>{d.label || d.platform}{self && <Badge tone="green" className="ms-2">{tx('هذا الجهاز', 'This device')}</Badge>}</>}
                sub={tx(`آخر نشاط ${new Date(d.last_seen).toLocaleString('ar-SA-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}${d.push ? ' · إشعارات مفعّلة' : ''}`, `Last active ${new Date(d.last_seen).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}${d.push ? ' · notifications on' : ''}`)}
                trail={!self ? <button type="button" aria-label={tx(`أخرج ${d.label}`, `Sign out ${d.label}`)} disabled={busy === d.id} onClick={() => void run(d.id, () => api('DELETE', `/devices/${d.id}`), tx('خرج الجهاز', 'Device signed out'))} className="grid size-10 place-items-center rounded-full text-red-600 hover:bg-red-500/10"><LogOut className="size-5" aria-hidden="true" /></button> : undefined}
                data-m-device={self ? 'self' : 'other'} />;
            })}
          </List>
        </Section>

        <Section title={tx('الفريق', 'Team')}>
          <List>
            {(team?.members ?? []).map((m) => (
              <Row key={m.userId} lead={ic(Users, 'bg-surface-2 text-muted')} title={<>{m.name || tx('بدون اسم', 'No name')}{m.you && <span className="text-xs text-muted"> ({tx('أنت', 'you')})</span>}</>}
                sub={m.phone ? <bdi dir="ltr">{m.phone}</bdi> : roleName(m.role, tx)} data-m-member={m.role}
                trail={owner && !m.you ? (
                  <span className="flex items-center gap-1">
                    <Select aria-label={tx(`دور ${m.name || m.phone}`, `Role of ${m.name || m.phone}`)} value={m.role} disabled={busy === m.userId} className="h-9 w-28 text-sm"
                      onChange={(e) => void run(m.userId, () => api('PATCH', `/team/members/${m.userId}`, { role: e.target.value }), tx('تغيّر الدور ويُطبّق فورًا على أجهزته', 'Role changed; it applies at once on their devices'))}>
                      {ROLES.map((r) => <option key={r} value={r}>{roleName(r, tx)}</option>)}
                    </Select>
                    <button type="button" aria-label={tx(`أزل ${m.name || m.phone}`, `Remove ${m.name || m.phone}`)} disabled={busy === m.userId} className="grid size-10 place-items-center rounded-full text-red-600 hover:bg-red-500/10"
                      onClick={() => { if (confirm(tx('إزالته من المتجر؟ تنتهي جلساته فورًا.', 'Remove from the store? Their sessions end at once.'))) void run(m.userId, () => api('DELETE', `/team/members/${m.userId}`), tx('أُزيل من المتجر', 'Removed from the store')); }}><Trash2 className="size-5" aria-hidden="true" /></button>
                  </span>
                ) : <Badge>{roleName(m.role, tx)}</Badge>} />
            ))}
            {(team?.invites ?? []).map((i) => (
              <Row key={i.phone} lead={ic(UserPlus, 'bg-amber-500/10 text-amber-700 dark:text-amber-300')} title={<bdi dir="ltr">{i.phone}</bdi>} sub={tx(`مدعو بدور ${roleName(i.role, tx)} — لم يدخل بعد`, `Invited as ${roleName(i.role, tx)} — not signed in yet`)} data-m-invite={i.role}
                trail={<button type="button" aria-label={tx('ألغِ الدعوة', 'Cancel invite')} className="grid size-10 place-items-center rounded-full text-red-600 hover:bg-red-500/10" onClick={() => void run(i.phone, () => api('DELETE', `/team/invites/${encodeURIComponent(i.phone.replace(/\s/g, ''))}`), tx('أُلغيت الدعوة', 'Invite cancelled'))}><Trash2 className="size-5" aria-hidden="true" /></button>} />
            ))}
          </List>
          {owner ? (
            <form onSubmit={invite} className="mt-3 space-y-3 rounded-2xl border border-border bg-surface p-4" data-m-invite-form="">
              <h3 className="text-sm font-bold text-fg">{tx('ادعُ عضوًا برقم جواله', 'Invite a member by mobile')}</h3>
              <Field label={tx('رقم الجوال', 'Mobile number')} error={invErr}>{(p) => <Input {...p} type="tel" inputMode="tel" dir="ltr" placeholder="05X XXX XXXX" value={invPhone} onChange={(e) => setInvPhone(e.target.value)} required />}</Field>
              <Field label={tx('الدور', 'Role')}>{(p) => <Select {...p} value={invRole} onChange={(e) => setInvRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{roleName(r, tx)}</option>)}</Select>}</Field>
              <BigButton type="submit" disabled={busy === 'invite'} className="w-full"><UserPlus className="size-5" aria-hidden="true" />{tx('أرسل الدعوة', 'Send invite')}</BigButton>
              <p className="text-xs text-muted">{tx('لا تُرسل رسالة في المعاينة: أخبره أن يدخل برقمه من «تسجيل الدخول» وسينضم بهذا الدور.', 'No message is sent in the preview: tell them to sign in with their number and they join with this role.')}</p>
            </form>
          ) : <p className="mt-2 text-xs text-muted">{tx('المالك فقط يدعو ويغيّر الأدوار.', 'Only the owner invites and changes roles.')}</p>}
        </Section>

        <Section>
          <BigButton tone="secondary" className="w-full text-red-600" onClick={() => void signOut()} disabled={busy === 'out'} data-m-signout=""><LogOut className="size-5" aria-hidden="true" />{tx('تسجيل الخروج من هذا الجهاز', 'Sign out of this device')}</BigButton>
        </Section>
      </Page>
    </>
  );
}

function NameForms({ owner, me, onSaved }: { owner: boolean; me: Me | null; onSaved: () => Promise<void> }) {
  const tx = useTx();
  const toast = useToast();
  const [name, setName] = useState('');
  const [store, setStore] = useState('');
  useEffect(() => { setName(me?.user.name ?? ''); setStore(me?.store.name ?? ''); }, [me?.user.name, me?.store.name]);
  if (!me) return null;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (name.trim() && name.trim() !== me.user.name) await api('PATCH', '/me', { name });
      if (owner && store.trim() && store.trim() !== me.store.name) await api('PATCH', '/store', { name: store });
      sessionStore.set((s) => (s ? { ...s, name: name.trim(), storeName: owner ? store.trim() || s.storeName : s.storeName } : s));
      toast({ tone: 'ok', text: tx('حُفظ', 'Saved') }); await onSaved();
    } catch (x) { toast({ tone: 'bad', text: errorText(x, tx) }); }
  };
  const dirty = name.trim() !== me.user.name || (owner && store.trim() !== me.store.name);
  return (
    <form onSubmit={save} className="mt-3 grid gap-3 rounded-2xl border border-border bg-surface p-4" data-m-names="">
      <Field label={tx('اسمك كما يراه فريقك', 'Your name as your team sees it')}>{(p) => <Input {...p} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />}</Field>
      {owner && <Field label={tx('اسم المتجر', 'Store name')}>{(p) => <Input {...p} value={store} maxLength={60} onChange={(e) => setStore(e.target.value)} />}</Field>}
      {dirty && <BigButton type="submit" className="w-full">{tx('احفظ', 'Save')}</BigButton>}
    </form>
  );
}
