// «بريد باسم متجرك» (businessmail): pure rules. The DNS records each mail provider publishes for a custom domain,
// one merged SPF record, and the comparison of what public DNS returns (DNS-over-HTTPS) with what is expected.
// Values follow the providers' own setup guides. Where a value is generated per account (DKIM keys, verification
// codes, Microsoft's DKIM targets) the merchant pastes it from the provider's console; we never guess it.

export type MailProvider = 'google' | 'microsoft' | 'zoho';
export const MAIL_PROVIDERS: MailProvider[] = ['google', 'microsoft', 'zoho'];

export interface MailSettings extends Record<string, unknown> {
  provider: MailProvider;
  /** Overrides the store's custom domain (e.g. the store runs on a LAK sub-domain but mail is on the brand domain). */
  domain: string;
  /** The verification TXT value the provider shows (e.g. `google-site-verification=…`, `MS=ms…`, `zoho-verification=…`). */
  verify: string;
  /** DKIM selector (Google default `google`; Zoho: the one you chose in the console). */
  selector: string;
  /** The DKIM TXT value the provider generated (`v=DKIM1; k=rsa; p=…`). Optional: without it we only check one exists. */
  dkim: string;
  /** Microsoft 365: the two DKIM CNAME targets shown in Microsoft Defender. */
  msDkim1: string;
  msDkim2: string;
  /** Other services that send mail for this domain (one SPF `include:` each, e.g. a newsletter tool). */
  extraIncludes: string[];
  /** DMARC aggregate-report address (optional). */
  dmarcRua: string;
}
export const MAIL_DEFAULTS: MailSettings = { provider: 'google', domain: '', verify: '', selector: 'google', dkim: '', msDkim1: '', msDkim2: '', extraIncludes: [], dmarcRua: '' };

export const PROVIDER_SPF: Record<MailProvider, string> = { google: '_spf.google.com', microsoft: 'spf.protection.outlook.com', zoho: 'zohomail.com' };
export const DEFAULT_SELECTOR: Record<MailProvider, string> = { google: 'google', microsoft: 'selector1', zoho: '' };

export const normDomain = (s: string) => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').replace(/\.$/, '');
export const validDomain = (s: string) => /^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*\.[a-z]{2,63}$/.test(s) && s.length <= 253;
export const validInclude = (s: string) => /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/i.test(s.trim());
/** Microsoft 365 MX host: the domain with dots turned into dashes, under mail.protection.outlook.com. */
export const msMxHost = (domain: string) => `${domain.replace(/\./g, '-')}.mail.protection.outlook.com`;

export type RecType = 'MX' | 'TXT' | 'CNAME';
export type RecKind = 'mx' | 'spf' | 'dkim' | 'dkim2' | 'dmarc' | 'verify' | 'autodiscover';
export interface MailRecord {
  kind: RecKind;
  type: RecType;
  /** Host as typed in most DNS panels: `@` for the domain itself. */
  host: string;
  /** Fully-qualified name queried in the live check. */
  fqdn: string;
  /** Values; MX as `priority host`. Empty when the merchant must paste it from the provider. */
  values: string[];
  /** The value must come from the provider's console and is not filled in yet. */
  needsInput?: boolean;
}

/** Split an SPF record into its terms. */
const terms = (r: string) => r.trim().split(/\s+/).filter(Boolean);
const isAll = (t: string) => /^[+?~-]?all$/i.test(t);

export interface SpfMerge { record: string; lookups: number; merged: number; warnings: ('multiple' | 'lookups' | 'redirect')[] }
/**
 * One SPF record for the domain: every mechanism already published (from all existing SPF records, since more than one
 * breaks SPF), plus the provider's include and any extra includes, each once, ending with the existing `all` qualifier
 * (or `~all`). Counts the DNS-lookup terms at the top level (SPF allows 10 in total, nested includes count too).
 */
export function mergeSpf(existing: string[], includes: string[]): SpfMerge {
  const spf = existing.filter((r) => /^v=spf1(\s|$)/i.test(r.trim()));
  const warnings: SpfMerge['warnings'] = [];
  if (spf.length > 1) warnings.push('multiple');
  const seen = new Set<string>();
  const body: string[] = [];
  let all = '';
  let redirect = '';
  for (const r of spf) {
    for (const t of terms(r).slice(1)) {
      if (isAll(t)) { if (!all) all = t.toLowerCase(); continue; }
      if (/^redirect=/i.test(t)) { redirect = t; continue; }
      const k = t.toLowerCase();
      if (!seen.has(k)) { seen.add(k); body.push(t); }
    }
  }
  for (const inc of includes.map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    const k = `include:${inc}`;
    if (!seen.has(k) && !seen.has(`+${k}`)) { seen.add(k); body.push(k); }
  }
  // A redirect is ignored when an `all` is present; keeping both would be misleading, so the merged record uses `all`.
  if (redirect) warnings.push('redirect');
  const record = ['v=spf1', ...body, all || '~all'].join(' ');
  const lookups = body.filter((t) => /^[+?~-]?(include:|a\b|a:|a\/|mx\b|mx:|mx\/|ptr|exists:)/i.test(t)).length;
  if (lookups > 10) warnings.push('lookups');
  return { record, lookups, merged: spf.length, warnings };
}

/** DMARC starter: monitor only (`p=none`) so nothing is rejected while you watch the reports. */
export const dmarcRecord = (rua: string) => `v=DMARC1; p=none;${rua.trim() ? ` rua=mailto:${rua.trim()};` : ''}`;

/** The records to publish for the chosen provider. `existingSpf` = SPF records found on the domain (merged in). */
export function mailRecords(s: MailSettings, domain: string, existingSpf: string[] = []): MailRecord[] {
  const d = normDomain(domain);
  const at = (host: string) => (host === '@' ? d : `${host}.${d}`);
  const rec = (kind: RecKind, type: RecType, host: string, values: string[], needsInput = false): MailRecord => ({ kind, type, host, fqdn: at(host), values, needsInput });
  const spf = mergeSpf(existingSpf, [PROVIDER_SPF[s.provider], ...s.extraIncludes]).record;
  const out: MailRecord[] = [];
  if (s.provider === 'google') out.push(rec('mx', 'MX', '@', ['1 smtp.google.com']));
  if (s.provider === 'microsoft') out.push(rec('mx', 'MX', '@', [`0 ${msMxHost(d)}`]));
  if (s.provider === 'zoho') out.push(rec('mx', 'MX', '@', ['10 mx.zoho.com', '20 mx2.zoho.com', '50 mx3.zoho.com']));
  out.push(rec('spf', 'TXT', '@', [spf]));
  if (s.provider === 'microsoft') {
    out.push(rec('dkim', 'CNAME', 'selector1._domainkey', s.msDkim1.trim() ? [s.msDkim1.trim()] : [], !s.msDkim1.trim()));
    out.push(rec('dkim2', 'CNAME', 'selector2._domainkey', s.msDkim2.trim() ? [s.msDkim2.trim()] : [], !s.msDkim2.trim()));
    out.push(rec('autodiscover', 'CNAME', 'autodiscover', ['autodiscover.outlook.com']));
  } else {
    const sel = s.selector.trim() || DEFAULT_SELECTOR[s.provider];
    out.push(rec('dkim', 'TXT', sel ? `${sel}._domainkey` : '<selector>._domainkey', s.dkim.trim() ? [s.dkim.trim()] : [], !s.dkim.trim()));
  }
  out.push(rec('dmarc', 'TXT', '_dmarc', [dmarcRecord(s.dmarcRua)]));
  out.push(rec('verify', 'TXT', '@', s.verify.trim() ? [s.verify.trim()] : [], !s.verify.trim()));
  return out;
}

export type MailError = 'domain' | 'include' | 'rua' | 'selector' | 'verify' | 'dkim';
export function mailErrors(s: MailSettings, domain: string): MailError[] {
  const e: MailError[] = [];
  if (!validDomain(normDomain(domain))) e.push('domain');
  if (s.extraIncludes.some((x) => !validInclude(x))) e.push('include');
  if (s.dmarcRua.trim() && !/^[^\s@;]+@[^\s@;]+\.[^\s@;]{2,}$/.test(s.dmarcRua.trim())) e.push('rua');
  if (s.provider !== 'microsoft' && s.selector.trim() && !/^[a-z0-9_-]{1,63}$/i.test(s.selector.trim())) e.push('selector');
  if (s.provider === 'zoho' && !s.selector.trim()) e.push('selector');
  if (s.verify.trim() && /\s/.test(s.verify.trim())) e.push('verify');
  if (s.dkim.trim() && !/p=[A-Za-z0-9+/=\s"]+/.test(s.dkim)) e.push('dkim');
  return e;
}

/* ---------- Live check (DNS-over-HTTPS) ---------- */

export interface DohAnswer { name: string; type: number; data: string }
export interface DohResponse { Status: number; Answer?: DohAnswer[] }
const TYPE_NO: Record<RecType, number> = { MX: 15, TXT: 16, CNAME: 5 };
/** TXT data arrives quoted and may be split into several strings; join them back. */
export const txtValue = (data: string) => { const parts = data.match(/"((?:[^"\\]|\\.)*)"/g); return parts ? parts.map((p) => p.slice(1, -1).replace(/\\"/g, '"')).join('') : data; };
const host = (s: string) => s.trim().toLowerCase().replace(/\.$/, '');
export const answersOf = (r: DohResponse | null, type: RecType) => (r?.Answer ?? []).filter((a) => a.type === TYPE_NO[type]).map((a) => (type === 'TXT' ? txtValue(a.data) : a.data.trim()));

export type CheckState = 'ok' | 'missing' | 'wrong' | 'input';
export type CheckNote = 'oldMx' | 'extraMx' | 'multiSpf' | 'noInclude' | 'multiDmarc' | 'keyDiffers' | 'nxdomain' | 'legacyGoogle' | 'targetDiffers';
export interface CheckResult { kind: RecKind; state: CheckState; found: string[]; note?: CheckNote }
const normKey = (s: string) => (s.match(/p=([A-Za-z0-9+/=\s]+)/)?.[1] ?? '').replace(/\s/g, '');

/** Compare one expected record with what DNS returned for its name (`r` null = the lookup failed; handled by the caller). */
export function compare(rec: MailRecord, r: DohResponse, s: MailSettings): CheckResult {
  const found = answersOf(r, rec.type);
  const res = (state: CheckState, note?: CheckNote): CheckResult => ({ kind: rec.kind, state, found, ...(note ? { note } : {}) });
  if (r.Status === 3 && rec.kind === 'mx') return res('missing', 'nxdomain');
  switch (rec.kind) {
    case 'mx': {
      if (!found.length) return res('missing');
      const hosts = found.map((x) => host(x.split(/\s+/)[1] ?? x));
      const want = rec.values.map((v) => host(v.split(/\s+/)[1]));
      if (s.provider === 'google' && !hosts.includes('smtp.google.com') && hosts.includes('aspmx.l.google.com')) return res('ok', 'legacyGoogle');
      // Microsoft may hand newer tenants a `*.mx.microsoft` host instead; accept the domain's own Microsoft MX.
      const msOk = s.provider === 'microsoft' && hosts.some((h) => h.endsWith('.mail.protection.outlook.com') || h.endsWith('.mx.microsoft'));
      const allThere = s.provider === 'microsoft' ? msOk : want.every((w) => hosts.includes(w));
      if (!allThere) return res('wrong', 'oldMx');
      const own = s.provider === 'google' ? (h: string) => h.endsWith('google.com') : s.provider === 'microsoft' ? (h: string) => h.endsWith('.mail.protection.outlook.com') || h.endsWith('.mx.microsoft') : (h: string) => /^mx\d?\.zoho\./.test(h);
      if (hosts.some((h) => !own(h))) return res('wrong', 'extraMx');
      return res('ok');
    }
    case 'spf': {
      const spf = found.filter((x) => /^v=spf1(\s|$)/i.test(x));
      if (!spf.length) return { ...res('missing'), found: spf };
      if (spf.length > 1) return { ...res('wrong', 'multiSpf'), found: spf };
      if (!terms(spf[0]).some((t) => t.toLowerCase().replace(/^\+/, '') === `include:${PROVIDER_SPF[s.provider]}`)) return { ...res('wrong', 'noInclude'), found: spf };
      return { ...res('ok'), found: spf };
    }
    case 'dkim': case 'dkim2': {
      if (rec.type === 'CNAME') {
        if (!found.length) return res(rec.needsInput ? 'input' : 'missing');
        if (rec.values.length && host(found[0]) !== host(rec.values[0])) return res('wrong', 'targetDiffers');
        return res('ok');
      }
      const keys = found.filter((x) => /p=/.test(x));
      if (!keys.length) return { ...res('missing'), found: keys };
      if (rec.values.length && normKey(keys[0]) !== normKey(rec.values[0])) return { ...res('wrong', 'keyDiffers'), found: keys };
      return { ...res('ok'), found: keys };
    }
    case 'dmarc': {
      const d = found.filter((x) => /^v=DMARC1/i.test(x));
      if (!d.length) return { ...res('missing'), found: d };
      if (d.length > 1) return { ...res('wrong', 'multiDmarc'), found: d };
      return { ...res('ok'), found: d };
    }
    case 'verify': {
      if (!rec.values.length) return res('input');
      return found.some((x) => x.trim() === rec.values[0]) ? { ...res('ok'), found: [rec.values[0]] } : { ...res('missing'), found: [] };
    }
    case 'autodiscover':
      if (!found.length) return res('missing');
      return host(found[0]) === 'autodiscover.outlook.com' ? res('ok') : res('wrong', 'targetDiffers');
  }
}

export type LookupFail = 'timeout' | 'offline' | 'http' | 'servfail';
export class LookupError extends Error { constructor(public reason: LookupFail) { super(reason); } }

/** One DoH query with a timeout. Throws LookupError. */
export async function resolve(name: string, type: RecType, fetcher: typeof fetch = fetch, timeoutMs = 6000): Promise<DohResponse> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetcher(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`, { signal: ctl.signal, headers: { accept: 'application/dns-json' } });
    if (!res.ok) throw new LookupError('http');
    const j = (await res.json()) as DohResponse;
    if (j.Status === 2) throw new LookupError('servfail');
    return j;
  } catch (e) {
    if (e instanceof LookupError) throw e;
    if ((e as Error)?.name === 'AbortError') throw new LookupError('timeout');
    throw new LookupError('offline');
  } finally { clearTimeout(t); }
}

export interface CheckRun { at: string; domain: string; provider: MailProvider; results: CheckResult[]; existingSpf: string[]; fail?: LookupFail }
/**
 * Look up every record for the domain and compare. The domain's TXT answer is fetched once (SPF + verification share it).
 * Any failed lookup stops the run with its reason so a network problem is never reported as «missing».
 */
export async function runCheck(s: MailSettings, domain: string, fetcher: typeof fetch = fetch, now = new Date()): Promise<CheckRun> {
  const d = normDomain(domain);
  const base = { at: now.toISOString(), domain: d, provider: s.provider };
  try {
    const cache = new Map<string, Promise<DohResponse>>();
    const q = (name: string, type: RecType) => { const k = `${name}|${type}`; if (!cache.has(k)) cache.set(k, resolve(name, type, fetcher)); return cache.get(k)!; };
    const rootTxt = await q(d, 'TXT');
    const existingSpf = answersOf(rootTxt, 'TXT').filter((x) => /^v=spf1(\s|$)/i.test(x));
    const recs = mailRecords(s, d, existingSpf);
    const results: CheckResult[] = [];
    for (const rec of recs) {
      if (rec.host.startsWith('<')) { results.push({ kind: rec.kind, state: 'input', found: [] }); continue; }
      results.push(compare(rec, await q(rec.fqdn, rec.type), s));
    }
    return { ...base, results, existingSpf };
  } catch (e) {
    return { ...base, results: [], existingSpf: [], fail: e instanceof LookupError ? e.reason : 'offline' };
  }
}
