// Auto-reply assistant in the service inbox: on a WhatsApp case whose last message is the customer's, the engine
// suggests a reply from the store's data. The merchant puts it in the reply box and reviews it; nothing is sent here.
// A WhatsApp sender's mobile counts as proof for orders on that mobile (the order still has to carry it).
import { Bot, CornerDownLeft } from 'lucide-react';
import { useLang } from '../../../../core/lang';
import { Button, useTx } from '../../../../ds/ui';
import type { Case } from '../../../merchant/inbox';
import { BOT_START, INTENT_NAME, respond } from './aibot-model';
import { botSuggestStore, useBotData, useBotSettings } from './aibot-run';

export function AibotSuggest({ c, phone, onUse }: { c: Case; phone?: string; onUse: (text: string, lang: 'ar' | 'en') => void }) {
  const tx = useTx();
  const { lang: ui } = useLang();
  const { on, s } = useBotSettings();
  const data = useBotData();
  const last = c.messages.at(-1);
  if (!on || !s.inboxSuggest || c.source !== 'whatsapp' || c.status === 'resolved' || last?.from !== 'customer') return null;
  const r = respond(last.text, BOT_START, data, s, { now: Date.now(), officeOpen: true, lang: c.lang, knownPhone: phone });
  const none = r.outcome === 'handover' || r.intent === 'unknown';
  return (
    <div className="mt-3 rounded-xl border border-dashed border-border bg-surface-2 p-3 text-sm" data-free-app="aibot">
      <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted"><Bot className="size-3.5" aria-hidden="true" />{tx('رد مقترح من المساعد الآلي', 'Suggested by the auto-reply assistant')} · {INTENT_NAME[r.intent][ui]}</p>
      {none ? <p className="mt-1 text-muted">{tx('لا إجابة من بيانات المتجر لهذه الرسالة؛ تحتاج ردك.', 'No answer from store data for this message; it needs you.')}</p> : (
        <>
          <p dir="auto" className="mt-1 whitespace-pre-line text-fg">{r.text}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => { onUse(r.text, r.lang); botSuggestStore.set((x) => ({ ...x, used: x.used + 1 })); }}>
            <CornerDownLeft className="size-4" aria-hidden="true" />{tx('ضعه في خانة الرد', 'Put it in the reply box')}
          </Button>
        </>
      )}
    </div>
  );
}
