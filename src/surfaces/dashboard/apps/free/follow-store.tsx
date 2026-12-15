// Contact & follow buttons in the online store (free app «follow», only when installed and on): a floating button that
// opens the merchant's channels, and a «Follow us» row in the footer. Each tap is counted (session, simulated traffic).
// When the WhatsApp app shows its own bubble, WhatsApp is left out of this list and the button sits clear of it.
import { useEffect, useState } from 'react';
import { AtSign, Camera, Ghost, Mail, MessageCircle, Music2, Phone, Play, Send, Share2, X } from 'lucide-react';
import type { Route } from '../../../../core/router';
import { createStore } from '../../../../core/store';
import { cn, useTx } from '../../../../ds/ui';
import { useLang } from '../../../../core/lang';
import { freeAppsStore, isOn, type FreeAppId, type Installed } from './registry';
import { settingsOf } from './store-runtime';
import { buttonTarget } from './whatsapp-model';
import { CHAT_DEFAULTS } from './livechat-model';
import { botLiveIn } from './aibot-run';
import { FOLLOW_DEFAULTS, KIND_NAME, channelLink, channelShown, floatingChannels, footerChannels, pageOf, showsOn, type Channel, type ChannelKind, type FollowSettings } from './follow-model';

export interface FollowClick { id: string; kind: ChannelKind; where: 'float' | 'footer'; at: number }
export const followLogStore = createStore.key('dashboard.freeApps.followLog')<{ clicks: FollowClick[]; opens: number }>(() => ({ clicks: [], opens: 0 }));
const recordClick = (c: Channel, where: FollowClick['where']) => followLogStore.set((l) => ({ ...l, clicks: [...l.clicks, { id: c.id, kind: c.kind, where, at: Date.now() }].slice(-1000) }));

const ICON: Record<ChannelKind, typeof Phone> = { whatsapp: MessageCircle, phone: Phone, email: Mail, instagram: Camera, tiktok: Music2, snapchat: Ghost, x: AtSign, telegram: Send, youtube: Play };
export function ChannelIcon({ kind, className }: { kind: ChannelKind; className?: string }) {
  const I = ICON[kind];
  return <I className={className ?? 'size-4'} aria-hidden="true" />;
}

type Apps = Partial<Record<FreeAppId, Installed>>;
/** Is the WhatsApp app's own bubble showing (so this app must not add a second one)? */
export const waBubbleShown = (apps: Apps) => !!buttonTarget(apps);

/** Bottom offset (rem) on our side, clear of the WhatsApp bubble and the live-chat button when they share it. */
export function stackBottom(apps: Apps, side: 'start' | 'end'): number {
  let top = 1;
  const wa = buttonTarget(apps);
  if (wa && wa.s.button.side === side) top = Math.max(top, 1 + 3.5 + 0.75);
  const chatOn = isOn(apps, 'livechat') || botLiveIn(apps, true);
  if (chatOn && settingsOf(apps, 'livechat', CHAT_DEFAULTS).position === side) top = Math.max(top, (isOn(apps, 'whatsapp') ? 5.5 : 1) + 3 + 0.75);
  return top;
}

function useDesktop() {
  const q = '(min-width: 768px)';
  const [d, setD] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => { const m = window.matchMedia(q); const f = () => setD(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return d;
}
function useSeconds(limit: number) {
  const [start] = useState(() => Date.now());
  const [, tick] = useState(0);
  const elapsed = (Date.now() - start) / 1000;
  useEffect(() => { if (elapsed >= limit) return; const t = window.setTimeout(() => tick((x) => x + 1), (limit - elapsed) * 1000 + 50); return () => window.clearTimeout(t); }, [limit, elapsed]);
  return elapsed;
}

export function useFollow(): FollowSettings | null {
  const apps = freeAppsStore.use();
  return isOn(apps, 'follow') ? settingsOf(apps, 'follow', FOLLOW_DEFAULTS) : null;
}

/** The channel list; shared by the store and the dashboard preview. */
export function ChannelList({ list, s, where, preview }: { list: Channel[]; s: FollowSettings; where: FollowClick['where']; preview?: boolean }) {
  const { lang } = useLang();
  return (
    <ul className="space-y-1">
      {list.map((c) => {
        const href = channelLink(c, s.waText[lang]) ?? '#';
        const web = href.startsWith('http');
        return (
          <li key={c.id}>
            <a href={preview ? undefined : href} {...(web && !preview ? { target: '_blank', rel: 'noopener' } : {})} onClick={() => { if (!preview) recordClick(c, where); }} data-channel={c.kind}
              className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm hover:bg-surface-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-600/10 text-brand-700 dark:text-brand-300"><ChannelIcon kind={c.kind} /></span>
              <span className="min-w-0 flex-1"><span className="block font-medium text-fg">{KIND_NAME[c.kind][lang]}</span><span className="block truncate text-start text-xs text-muted"><bdi dir="ltr">{channelShown(c)}</bdi></span></span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** Floating contact button and its channel list. */
export function StoreFollow({ route }: { route: Route }) {
  const tx = useTx();
  const { lang } = useLang();
  const apps = freeAppsStore.use();
  const s = useFollow();
  const desktop = useDesktop();
  const elapsed = useSeconds(s?.delay ?? 0);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, [open]);
  if (!s) return null;
  const list = floatingChannels(s, waBubbleShown(apps));
  if (!list.length || !showsOn(s, pageOf(route.path), desktop, elapsed)) return null;
  const bottom = stackBottom(apps, s.side);
  return (
    <div className={cn('fixed z-40 flex flex-col gap-3', s.side === 'start' ? 'start-4 items-start' : 'end-4 items-end')} style={{ bottom: `${bottom}rem` }} data-free-app="follow">
      {open && (
        <section id="sf-follow" aria-label={s.label[lang]} className="w-[min(300px,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-2 shadow-pop">
          <div className="flex items-center justify-between px-2 pb-1 pt-1">
            <p className="text-sm font-semibold text-fg">{s.label[lang]}</p>
            <button type="button" onClick={() => setOpen(false)} aria-label={tx('أغلق', 'Close')} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"><X className="size-4" aria-hidden="true" /></button>
          </div>
          <ChannelList list={list} s={s} where="float" />
        </section>
      )}
      <button type="button" aria-expanded={open} aria-controls="sf-follow" onClick={() => { if (!open) followLogStore.set((l) => ({ ...l, opens: l.opens + 1 })); setOpen(!open); }}
        className="flex h-12 items-center gap-2 rounded-full bg-fg px-4 text-sm font-semibold text-bg shadow-pop hover:opacity-90">
        {open ? <X className="size-5" aria-hidden="true" /> : <Share2 className="size-5" aria-hidden="true" />}{s.label[lang]}
      </button>
    </div>
  );
}

/** True when the footer shows this app's «Follow us» row (the store's own social links then step aside). */
export function useFollowFooterOn(): boolean {
  const s = useFollow();
  return !!s && s.footer && footerChannels(s).length > 0;
}

/** «Follow us» in the footer: icon links to the merchant's social accounts. No follower counts. */
export function StoreFollowRow() {
  const tx = useTx();
  const { lang } = useLang();
  const s = useFollow();
  if (!s || !s.footer) return null;
  const list = footerChannels(s);
  if (!list.length) return null;
  return (
    <div className="space-y-2" data-free-app="follow">
      <p className="text-[13px] font-semibold">{tx('تابعنا', 'Follow us')}</p>
      <ul className="flex flex-wrap gap-2" aria-label={tx('تابعنا', 'Follow us')}>
        {list.map((c) => (
          <li key={c.id}>
            <a href={channelLink(c) ?? '#'} target="_blank" rel="noopener" onClick={() => recordClick(c, 'footer')} aria-label={`${KIND_NAME[c.kind][lang]} ${channelShown(c)}`} title={`${KIND_NAME[c.kind][lang]} · ${channelShown(c)}`} data-channel={c.kind}
              className="grid size-10 place-items-center rounded-full border border-border text-muted hover:border-brand-300 hover:text-fg"><ChannelIcon kind={c.kind} /></a>
          </li>
        ))}
      </ul>
    </div>
  );
}
