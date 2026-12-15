// Auto-reply assistant inside the store's live-chat window (free app «aibot», only when installed and on, and the
// «livechat» app is on). The shopper's questions are answered by the engine; a hand-over turns the window back into
// the normal chat, whose first message opens a case in the inbox with the assistant's transcript attached.
import { useEffect } from 'react';
import { Bot } from 'lucide-react';
import { createStore } from '../../../../core/store';
import { cn, useTx } from '../../../../ds/ui';
import { useLang } from '../../../../core/lang';
import { BOT_START, botAnswersNow, respond, type BotReply, type BotState } from './aibot-model';
import { attachCase, recordTurn, useBotData, useBotSettings } from './aibot-run';
import { shopperAppsStore } from './store-runtime';

interface ShopperBot { convId?: string; state: BotState; turns: { q: string; a: string; at: number }[]; handedOver: boolean; /** The shopper's chat case when the hand-over happened (an older, closed one). */ before?: string }
const shopperBotStore = createStore.key('storefront.aibot')<ShopperBot>(() => ({ state: BOT_START, turns: [], handedOver: false }));

/** The assistant as the chat window uses it. `hasCase`: the shopper already has an open chat with a person. */
export function useStoreBot(officeOpen: boolean, hasCase: boolean, preview?: boolean) {
  const { lang } = useLang();
  const { on, s } = useBotSettings();
  const data = useBotData();
  const sb = shopperBotStore.use();
  const chatCase = shopperAppsStore.use().chatCase;
  const active = !preview && on && botAnswersNow(s, officeOpen) && !hasCase;
  // The shopper's message after a hand-over opened a case: attach the transcript and start fresh for next time.
  useEffect(() => {
    if (!sb.handedOver || !sb.convId || !chatCase || chatCase === sb.before) return;
    attachCase(sb.convId, chatCase, lang);
    shopperBotStore.set((x) => ({ ...x, convId: undefined, state: BOT_START, handedOver: false }));
  }, [chatCase, sb.handedOver, sb.convId, lang]);
  const ask = (text: string): BotReply => {
    const r = respond(text, sb.state, data, s, { now: Date.now(), officeOpen, lang });
    const convId = recordTurn(sb.convId, 'store', text, r);
    shopperBotStore.set((x) => ({ convId, state: r.state, turns: [...x.turns, { q: text.trim(), a: r.text, at: Date.now() }].slice(-40), handedOver: r.outcome === 'handover', before: chatCase }));
    return r;
  };
  const greeting = s.greeting[lang].replace(/\{store\}/g, data.store[lang]);
  return { active, on, handedOver: !preview && sb.handedOver, turns: preview || !on ? [] : sb.turns, ask, greeting };
}

/** The assistant's part of the thread: each question and its automatic answer, marked as automatic. */
export function BotTurns({ turns, time }: { turns: { q: string; a: string; at: number }[]; time: (ms: number) => string }) {
  const tx = useTx();
  return (
    <>
      {turns.map((t, i) => (
        <div key={i} className="space-y-2" data-free-app="aibot">
          <div className="flex flex-col items-end"><p dir="auto" className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-se-sm bg-brand-600 px-3 py-2 text-white">{t.q}</p></div>
          <div className="flex flex-col items-start">
            <p dir="auto" className="max-w-[85%] whitespace-pre-line rounded-2xl rounded-ss-sm bg-surface-2 px-3 py-2">{t.a}</p>
            <span className="mt-0.5 flex items-center gap-1 text-[11px] text-muted"><Bot className="size-3" aria-hidden="true" />{tx('مساعد آلي', 'Automatic assistant')} · {time(t.at)}</span>
          </div>
        </div>
      ))}
    </>
  );
}

/** A line under the greeting telling the shopper they are talking to an automatic assistant. */
export function BotNote({ handedOver }: { handedOver: boolean }) {
  const tx = useTx();
  return (
    <p className={cn('flex items-center gap-1.5 text-[11px] text-muted')}>
      <Bot className="size-3.5" aria-hidden="true" />
      {handedOver ? tx('اكتب اسمك وجوالك أو بريدك ورسالتك ليصلك رد الموظف.', 'Add your name, mobile or email and message so a person can reply.') : tx('يرد عليك مساعد آلي. اكتب «أبي موظف» للتحدث مع شخص.', 'An automatic assistant replies. Type “talk to a person” for a human.')}
    </p>
  );
}
