// Placeholder — universal scan (built by the catalog agent).
import type { Route } from '../../../core/router';
import { TopBar, Page } from '../kit';
import { Scanner } from '../scanner';
export default function Scan(_: { route: Route }) { return <><TopBar title="امسح" /><Page><div className="px-4"><Scanner onCode={(c) => alert(c)} /></div></Page></>; }
