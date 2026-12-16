// Home section of the merchant app: `#/m` («يحتاجك الآن»), `#/m/alerts` (notification centre), `#/m/live` (campaign day).
import type { Route } from '../../../core/router';
import Home from './home';
import Alerts from './alerts';
import Live from './live';
// The shell has no theme hook yet; the «more» section's helper applies the shared light/dark preference.
import { useAppTheme } from '../more/theme';

export default function Section({ route }: { route: Route }) {
  useAppTheme();
  const k = route.path[0] ?? '';
  if (k === 'alerts') return <Alerts route={route} />;
  if (k === 'live') return <Live />;
  return <Home />;
}
