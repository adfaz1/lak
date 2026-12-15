import { describe, expect, it } from 'vitest';
import { MAIL_DEFAULTS, compare, dmarcRecord, mailErrors, mailRecords, mergeSpf, msMxHost, normDomain, runCheck, txtValue, type DohResponse, type MailSettings } from './businessmail-model';

const S = (p: Partial<MailSettings> = {}): MailSettings => ({ ...MAIL_DEFAULTS, ...p });
const ans = (type: number, ...data: string[]): DohResponse => ({ Status: 0, Answer: data.map((d) => ({ name: 'x', type, data: d })) });

describe('records per provider', () => {
  it('Google: smtp.google.com priority 1, _spf.google.com, google selector', () => {
    const r = mailRecords(S(), 'darnuwa.sa');
    expect(r.find((x) => x.kind === 'mx')!.values).toEqual(['1 smtp.google.com']);
    expect(r.find((x) => x.kind === 'spf')!.values[0]).toBe('v=spf1 include:_spf.google.com ~all');
    expect(r.find((x) => x.kind === 'dkim')!.fqdn).toBe('google._domainkey.darnuwa.sa');
    expect(r.find((x) => x.kind === 'dkim')!.needsInput).toBe(true);
    expect(r.find((x) => x.kind === 'dmarc')!.fqdn).toBe('_dmarc.darnuwa.sa');
  });
  it('Microsoft: dashed MX host, outlook SPF, two DKIM CNAMEs and autodiscover', () => {
    expect(msMxHost('dar-nuwa.com.sa')).toBe('dar-nuwa-com-sa.mail.protection.outlook.com');
    const r = mailRecords(S({ provider: 'microsoft' }), 'darnuwa.sa');
    expect(r.find((x) => x.kind === 'mx')!.values).toEqual(['0 darnuwa-sa.mail.protection.outlook.com']);
    expect(r.find((x) => x.kind === 'spf')!.values[0]).toContain('include:spf.protection.outlook.com');
    expect(r.filter((x) => x.type === 'CNAME').map((x) => x.host)).toEqual(['selector1._domainkey', 'selector2._domainkey', 'autodiscover']);
  });
  it('Zoho: three MX with 10/20/50 and zohomail.com', () => {
    const r = mailRecords(S({ provider: 'zoho', selector: 'zmail' }), 'darnuwa.sa');
    expect(r.find((x) => x.kind === 'mx')!.values).toEqual(['10 mx.zoho.com', '20 mx2.zoho.com', '50 mx3.zoho.com']);
    expect(r.find((x) => x.kind === 'spf')!.values[0]).toBe('v=spf1 include:zohomail.com ~all');
    expect(r.find((x) => x.kind === 'dkim')!.host).toBe('zmail._domainkey');
  });
  it('DMARC starter monitors only', () => {
    expect(dmarcRecord('')).toBe('v=DMARC1; p=none;');
    expect(dmarcRecord('dmarc@darnuwa.sa')).toBe('v=DMARC1; p=none; rua=mailto:dmarc@darnuwa.sa;');
  });
  it('normalises the domain', () => expect(normDomain(' https://www.DarNuwa.sa/shop ')).toBe('darnuwa.sa'));
  it('validates', () => {
    expect(mailErrors(S(), 'darnuwa')).toContain('domain');
    expect(mailErrors(S({ extraIncludes: ['bad include'] }), 'darnuwa.sa')).toContain('include');
    expect(mailErrors(S({ provider: 'zoho', selector: '' }), 'darnuwa.sa')).toContain('selector');
    expect(mailErrors(S({ dmarcRua: 'nope' }), 'darnuwa.sa')).toContain('rua');
    expect(mailErrors(S(), 'darnuwa.sa')).toEqual([]);
  });
});

describe('SPF merge', () => {
  it('keeps existing senders and the strict all, adds the provider once', () => {
    const m = mergeSpf(['v=spf1 include:sendgrid.net -all'], ['_spf.google.com']);
    expect(m.record).toBe('v=spf1 include:sendgrid.net include:_spf.google.com -all');
    expect(m.warnings).toEqual([]);
  });
  it('does not duplicate an include already there', () => {
    expect(mergeSpf(['v=spf1 include:_spf.google.com ~all'], ['_spf.google.com']).record).toBe('v=spf1 include:_spf.google.com ~all');
  });
  it('merges two SPF records into one and warns', () => {
    const m = mergeSpf(['v=spf1 include:a.com ~all', 'v=spf1 ip4:1.2.3.4 include:a.com -all', 'google-site-verification=x'], ['zohomail.com']);
    expect(m.record).toBe('v=spf1 include:a.com ip4:1.2.3.4 include:zohomail.com ~all');
    expect(m.merged).toBe(2);
    expect(m.warnings).toContain('multiple');
  });
  it('counts lookups and warns past 10', () => {
    const many = Array.from({ length: 10 }, (_, i) => `include:s${i}.com`).join(' ');
    const m = mergeSpf([`v=spf1 ${many} ~all`], ['zohomail.com']);
    expect(m.lookups).toBe(11);
    expect(m.warnings).toContain('lookups');
  });
  it('extra includes from settings go into the record', () => {
    const r = mailRecords(S({ extraIncludes: ['mail.lak.sa'] }), 'x.sa', ['v=spf1 include:sendgrid.net ~all']);
    expect(r.find((x) => x.kind === 'spf')!.values[0]).toBe('v=spf1 include:sendgrid.net include:_spf.google.com include:mail.lak.sa ~all');
  });
});

describe('comparison with DNS', () => {
  const g = mailRecords(S(), 'x.sa');
  const rec = (k: string) => g.find((x) => x.kind === k)!;
  it('joins split TXT strings', () => expect(txtValue('"v=DKIM1; k=rsa; " "p=ABC"')).toBe('v=DKIM1; k=rsa; p=ABC'));
  it('MX ok / old provider / extra / missing', () => {
    expect(compare(rec('mx'), ans(15, '1 smtp.google.com.'), S()).state).toBe('ok');
    expect(compare(rec('mx'), ans(15, '10 mx.zoho.com.'), S())).toMatchObject({ state: 'wrong', note: 'oldMx' });
    expect(compare(rec('mx'), ans(15, '1 smtp.google.com.', '10 mx.zoho.com.'), S())).toMatchObject({ state: 'wrong', note: 'extraMx' });
    expect(compare(rec('mx'), { Status: 0 }, S()).state).toBe('missing');
    expect(compare(rec('mx'), { Status: 3 }, S())).toMatchObject({ state: 'missing', note: 'nxdomain' });
    expect(compare(rec('mx'), ans(15, '1 aspmx.l.google.com.', '5 alt1.aspmx.l.google.com.'), S())).toMatchObject({ state: 'ok', note: 'legacyGoogle' });
  });
  it('SPF: ok, two records, provider missing', () => {
    expect(compare(rec('spf'), ans(16, '"v=spf1 include:_spf.google.com ~all"'), S()).state).toBe('ok');
    expect(compare(rec('spf'), ans(16, '"v=spf1 include:a.com ~all"', '"v=spf1 include:_spf.google.com ~all"'), S()).note).toBe('multiSpf');
    expect(compare(rec('spf'), ans(16, '"v=spf1 include:a.com ~all"'), S()).note).toBe('noInclude');
    expect(compare(rec('spf'), ans(16, '"google-site-verification=abc"'), S()).state).toBe('missing');
  });
  it('DKIM: compares the key when the merchant pasted it', () => {
    const r = mailRecords(S({ dkim: 'v=DKIM1; k=rsa; p=AAA BBB' }), 'x.sa').find((x) => x.kind === 'dkim')!;
    expect(compare(r, ans(16, '"v=DKIM1; k=rsa; p=AAABBB"'), S()).state).toBe('ok');
    expect(compare(r, ans(16, '"v=DKIM1; k=rsa; p=ZZZ"'), S()).note).toBe('keyDiffers');
    expect(compare(rec('dkim'), ans(16, '"v=DKIM1; p=ZZZ"'), S()).state).toBe('ok');
  });
  it('verification needs the merchant’s value first', () => {
    expect(compare(rec('verify'), ans(16, '"x"'), S()).state).toBe('input');
    const r = mailRecords(S({ verify: 'google-site-verification=abc' }), 'x.sa').find((x) => x.kind === 'verify')!;
    expect(compare(r, ans(16, '"google-site-verification=abc"'), S()).state).toBe('ok');
  });
});

describe('live check', () => {
  const fake = (table: Record<string, DohResponse>): typeof fetch => (async (url: string) => {
    const u = new URL(url);
    const k = `${u.searchParams.get('name')}|${u.searchParams.get('type')}`;
    return { ok: true, json: async () => table[k] ?? { Status: 0 } } as Response;
  }) as unknown as typeof fetch;
  it('reports each record and merges the SPF it finds', async () => {
    const run = await runCheck(S(), 'x.sa', fake({
      'x.sa|MX': ans(15, '1 smtp.google.com.'),
      'x.sa|TXT': ans(16, '"v=spf1 include:sendgrid.net ~all"'),
      '_dmarc.x.sa|TXT': ans(16, '"v=DMARC1; p=none"'),
    }));
    expect(run.fail).toBeUndefined();
    expect(Object.fromEntries(run.results.map((r) => [r.kind, r.state]))).toEqual({ mx: 'ok', spf: 'wrong', dkim: 'missing', dmarc: 'ok', verify: 'input' });
    expect(run.existingSpf).toEqual(['v=spf1 include:sendgrid.net ~all']);
  });
  it('a network failure is a failed run, never «missing»', async () => {
    const run = await runCheck(S(), 'x.sa', (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch);
    expect(run.fail).toBe('offline');
    expect(run.results).toEqual([]);
  });
  it('times out', async () => {
    const slow = ((_u: string, o: { signal: AbortSignal }) => new Promise((_, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' }))))) as unknown as typeof fetch;
    const { resolve } = await import('./businessmail-model');
    await expect(resolve('x.sa', 'MX', slow, 10)).rejects.toMatchObject({ reason: 'timeout' });
  });
  it('HTTP error', async () => {
    const run = await runCheck(S(), 'x.sa', (async () => ({ ok: false })) as unknown as typeof fetch);
    expect(run.fail).toBe('http');
  });
});
