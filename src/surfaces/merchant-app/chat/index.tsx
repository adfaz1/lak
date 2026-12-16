// Chats (`#/m/chat`, one case at `#/m/chat/<caseId>`): the dashboard's service inbox on the phone. Same cases (stored +
// derived from reviews, questions and returns), same SLA clock, same actions and the same store, so a reply sent here
// shows in `#/dashboard/inbox/<id>` and the other way round.
import { useEffect, useState } from 'react';
import type { Route } from '../../../core/router';
import { useCases } from '../../dashboard/inbox/state';
import { CaseList } from './list';
import { CaseScreen } from './case';
import { useAppTheme } from '../more/theme';

/** Re-render every 30 s so reply clocks stay honest. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

export default function Chat({ route }: { route: Route }) {
  useAppTheme();
  const now = useNow();
  const { all, src } = useCases();
  const id = route.path[1];
  return <div className="lak" style={{ minHeight: 0, background: 'transparent' }}>{id ? <CaseScreen id={decodeURIComponent(id)} all={all} src={src} now={now} route={route} /> : <CaseList all={all} now={now} route={route} />}</div>;
}
