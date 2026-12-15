// Auto-reply assistant (free app «aibot»): the live data its answers come from, the conversation log and the
// hand-over to the customer-service inbox. Session data: conversations are counted from what shoppers actually typed
// in this tab, never invented.
import { useMemo } from 'react';
import { createStore } from '../../../../core/store';
import { inboxStore, settingsStore } from '../../../merchant/stores';
import { addCaseNote } from '../../../merchant/inbox';
import { normPolicy } from '../../../merchant/workspace';
import { useCatalog, useConfig, useOrders } from '../../../storefront/data';
import { freeAppsStore, isOn } from './registry';
import { settingsOf } from './store-runtime';
import { HOURS_DEFAULTS, type HoursSettings } from './hours-model';
import { FAQ_DEFAULTS, type FaqSettings } from './faq-model';
import { CHAT_DEFAULTS, type ChatSettings } from './livechat-model';
import { BOT_DEFAULTS, botAnswersNow, nextConvId, transcript, type BotConv, type BotData, type BotReply, type BotSettings, type ConvSource, type ShipMethodInfo } from './aibot-model';

export const botLogStore = createStore.key('dashboard.freeApps.aibotLog')<BotConv[]>(() => []);
/** Suggested replies the merchant used on WhatsApp cases in the inbox (session count). */
export const botSuggestStore = createStore.key('dashboard.freeApps.aibotSuggest')<{ used: number; shown: string[] }>(() => ({ used: 0, shown: [] }));

/** Does the assistant answer in the store chat now (installed, on, and its mode allows it at these hours)? */
export const botLiveIn = (apps: ReturnType<typeof freeAppsStore.get>, officeOpen: boolean) => isOn(apps, 'aibot') && botAnswersNow(settingsOf(apps, 'aibot', BOT_DEFAULTS), officeOpen);

export function useBotSettings(): { on: boolean; s: BotSettings } {
  const apps = freeAppsStore.use();
  return { on: isOn(apps, 'aibot'), s: settingsOf(apps, 'aibot', BOT_DEFAULTS) };
}

/** Everything the assistant answers from, read live from the merchant's stores and the other free apps. */
export function useBotData(): BotData {
  const apps = freeAppsStore.use();
  const st = settingsStore.use();
  const cfg = useConfig();
  const orders = useOrders();
  const products = useCatalog();
  return useMemo(() => {
    const ship = st.shipping;
    const shipMethods: ShipMethodInfo[] = (ship?.methods ?? []).filter((m) => m.on).map((m) => {
      const c = m.carrier ? ship!.carriers.find((x) => x.id === m.carrier) : undefined;
      return { name: m.name, price: m.carrier === null ? 0 : m.price, eta: c ? c.eta : null, freeOver: m.freeOver };
    });
    const pol = (id: string) => { const p = st.policies.find((x) => x.id === id); return p ? normPolicy(p).live : null; };
    const faq = isOn(apps, 'faq') ? settingsOf<FaqSettings>(apps, 'faq', FAQ_DEFAULTS).items.filter((x) => x.on) : [];
    return {
      store: cfg.name, orders, products, methods: cfg.methods, bnplNames: cfg.bnplNames, codMax: cfg.codMax, zones: cfg.zones,
      shipMethods, shipPolicy: pol('shipping'), returnsPolicy: pol('returns'), returnDays: cfg.returnDays,
      hours: isOn(apps, 'hours') ? settingsOf<HoursSettings>(apps, 'hours', HOURS_DEFAULTS) : null,
      chat: isOn(apps, 'livechat') ? (({ days, from, to }: ChatSettings) => ({ days, from, to }))(settingsOf(apps, 'livechat', CHAT_DEFAULTS)) : null,
      faq,
    };
  }, [apps, st, cfg, orders, products]);
}

/** Add one exchange to a conversation (a new one when `id` is absent); returns the conversation id. */
export function recordTurn(id: string | undefined, source: ConvSource, q: string, r: BotReply, now = Date.now()): string {
  let out = id;
  botLogStore.set((all) => {
    const turn = { q: q.trim().slice(0, 500), a: r.text, intent: r.intent, outcome: r.outcome, at: now };
    const found = id ? all.find((c) => c.id === id) : undefined;
    if (found) return all.map((c) => (c.id === id ? { ...c, updatedAt: now, turns: [...c.turns, turn] } : c));
    out = nextConvId(all);
    return [{ id: out, source, at: now, updatedAt: now, turns: [turn] }, ...all].slice(0, 300);
  });
  return out!;
}

/**
 * The conversation reached a person: the case the shopper's chat opened in the inbox gets the assistant's transcript
 * as an internal note, and the log links to the case.
 */
export function attachCase(convId: string, caseId: string, lang: 'ar' | 'en') {
  const conv = botLogStore.get().find((c) => c.id === convId);
  if (!conv) return;
  const now = Date.now();
  const head = lang === 'ar' ? `حوّل المساعد الآلي المحادثة (${convId}). ما دار قبل التحويل:` : `The auto-reply assistant handed this chat over (${convId}). Before the hand-over:`;
  inboxStore.set((list) => list.map((c) => (c.id === caseId ? addCaseNote(c, `${head}\n${transcript(conv, lang)}`, lang === 'ar' ? 'المساعد الآلي' : 'Auto-reply assistant', now) : c)));
  botLogStore.set((all) => all.map((c) => (c.id === convId ? { ...c, caseId } : c)));
}
