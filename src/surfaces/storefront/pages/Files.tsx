// Plain-text files the store serves, shown without the shop around them: `#/store/llms.txt`, `#/store/robots.txt`
// and the product feeds `#/store/feed/<platform>.xml?key=…`. In this preview they are rendered as text in the page;
// a real deployment serves the same bytes at the domain root with the right content type (text/plain or
// application/xml) — that needs LAK's server, which this preview does not have.
import { useMemo } from 'react';
import { useLang } from '../../../core/lang';
import { settingsStore } from '../../merchant/stores';
import type { AdPlatform } from '../../merchant/ads';
import { contentStore } from '../../dashboard/storefront/state';
import { storeBase } from '../../dashboard/storefront/content';
import { servedLlms, servedRobots, useGeneratedLlms } from '../../dashboard/storefront/ai-files-data';
import { adsStore } from '../../dashboard/ads/state';
import { checkFeed, effectiveCurrency, feedAccess, feedXml, parseFeedQuery } from '../../dashboard/ads/feed-model';
import { useCurrencyRates, useFeedInputs } from '../../dashboard/ads/feed';

function TextFile({ path, type, body, status = 200 }: { path: string; type: string; body: string; status?: number }) {
  const { lang } = useLang();
  const base = storeBase(settingsStore.use().domain);
  const ar = lang === 'ar';
  return (
    <div className="min-h-screen bg-white text-black" data-file={path} data-status={status}>
      <p dir={ar ? 'rtl' : 'ltr'} className="border-b border-dashed border-neutral-300 bg-neutral-50 px-4 py-2 font-sans text-xs text-neutral-600">
        {ar ? 'معاينة الملف كما يُخدم. في النشر الحقيقي يكون على ' : 'Preview of the file as served. Once deployed it lives at '}
        <bdi dir="ltr" className="font-semibold">{base}{path}</bdi>{ar ? ` بنوع ${type}` : ` as ${type}`}{status !== 200 && <> · <bdi dir="ltr">HTTP {status}</bdi></>}
      </p>
      <pre className="whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-relaxed text-start" style={{ unicodeBidi: "plaintext" }} lang={/[؀-ۿ]/.test(body) ? 'ar' : 'en'}>{body}</pre>
    </div>
  );
}

export function LlmsFile() {
  const generated = useGeneratedLlms();
  const content = contentStore.use();
  return <TextFile path="/llms.txt" type="text/plain; charset=utf-8" body={servedLlms(content, generated)} />;
}

export function RobotsFile() {
  const content = contentStore.use();
  const base = storeBase(settingsStore.use().domain);
  return <TextFile path="/robots.txt" type="text/plain" body={servedRobots(content, base)} />;
}

export function FeedFile({ name, query }: { name: string; query: URLSearchParams }) {
  const platform = name.replace(/\.xml$/, '');
  const feed = adsStore.use().feed;
  const settings = settingsStore.use();
  const inputs = useFeedInputs();
  const cur = useCurrencyRates();
  const access = feedAccess(feed, platform, query.get('key'));
  const prefs = parseFeedQuery(query);
  const body = useMemo(() => {
    if (access !== 'ok') return '';
    const check = checkFeed(inputs, platform as AdPlatform, { ...prefs, currency: effectiveCurrency(prefs, cur) });
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    return feedXml({ store: settings.store.name, base: storeBase(settings.domain), platform: platform as AdPlatform, prefs, rows: check.rows, cur, imageBase: origin });
  }, [access, inputs, platform, prefs.lang, prefs.currency, prefs.oos, cur, settings.store.name, settings.domain]); // eslint-disable-line react-hooks/exhaustive-deps
  const path = `/feeds/${platform}.xml`;
  if (access === 'platform') return <TextFile path={path} type="text/plain" status={404} body="404 Not Found: unknown feed" />;
  if (access === 'off') return <TextFile path={path} type="text/plain" status={403} body="403 Forbidden: this store's product feeds are switched off" />;
  if (access === 'key') return <TextFile path={path} type="text/plain" status={403} body="403 Forbidden: the key is missing or was renewed. Copy the current link from the store dashboard." />;
  return <TextFile path={path} type="application/xml; charset=utf-8" body={body} />;
}
