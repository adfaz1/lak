import { describe, expect, it } from 'vitest';
import { FOLLOW_DEFAULTS, channelLink, channelShown, clickCounts, floatingChannels, followProblems, footerChannels, move, normaliseDial, pageOf, parseHandle, showsOn, type Channel } from './follow-model';

const ch = (kind: Channel['kind'], value: string, id: string = kind, on = true): Channel => ({ id, kind, value, on });

describe('links per channel', () => {
  it('WhatsApp: Saudi numbers in E.164 for wa.me, Arabic digits accepted, message encoded', () => {
    expect(channelLink(ch('whatsapp', '٠٥٠ ١٢٣ ٤٥٦٧'))).toBe('https://wa.me/966501234567');
    expect(channelLink(ch('whatsapp', '+966 50 123 4567'), 'مرحبا')).toBe(`https://wa.me/966501234567?text=${encodeURIComponent('مرحبا')}`);
    expect(channelLink(ch('whatsapp', '0612345'))).toBeNull();
  });
  it('Call: mobile, landline, unified 9200 and toll-free 800 numbers', () => {
    expect(normaliseDial('0501234567')).toBe('+966501234567');
    expect(normaliseDial('011 234 5678')).toBe('+966112345678');
    expect(normaliseDial('920012345')).toBe('920012345');
    expect(normaliseDial('8001234567')).toBe('8001234567');
    expect(normaliseDial('+44 20 7946 0958')).toBe('+442079460958');
    expect(normaliseDial('12345')).toBeNull();
    expect(channelLink(ch('phone', '0501234567'))).toBe('tel:+966501234567');
  });
  it('Email: mailto for a valid address only', () => {
    expect(channelLink(ch('email', ' care@darnuwa.sa '))).toBe('mailto:care@darnuwa.sa');
    expect(channelLink(ch('email', 'care@darnuwa'))).toBeNull();
  });
  it('Social: profile URLs from handles or pasted links on the right network', () => {
    expect(channelLink(ch('instagram', '@dar.nuwa'))).toBe('https://www.instagram.com/dar.nuwa/');
    expect(channelLink(ch('instagram', 'https://instagram.com/dar.nuwa?igsh=x'))).toBe('https://www.instagram.com/dar.nuwa/');
    expect(channelLink(ch('tiktok', 'https://www.tiktok.com/@darnuwa'))).toBe('https://www.tiktok.com/@darnuwa');
    expect(channelLink(ch('snapchat', 'snapchat.com/add/darnuwa'))).toBe('https://www.snapchat.com/add/darnuwa');
    expect(channelLink(ch('x', 'https://twitter.com/darnuwa'))).toBe('https://x.com/darnuwa');
    expect(channelLink(ch('telegram', 't.me/darnuwa_sa'))).toBe('https://t.me/darnuwa_sa');
    expect(channelLink(ch('youtube', 'https://www.youtube.com/@DarNuwa'))).toBe('https://www.youtube.com/@DarNuwa');
  });
  it('rejects handles in the wrong format or links from another network', () => {
    expect(parseHandle('instagram', 'dar..nuwa')).toBeNull();
    expect(parseHandle('instagram', 'https://tiktok.com/@darnuwa')).toBeNull();
    expect(parseHandle('instagram', 'https://instagram.com/p/abc123')).toBeNull();
    expect(parseHandle('x', 'a_name_that_is_too_long')).toBeNull();
    expect(parseHandle('telegram', 'abc')).toBeNull();
    expect(parseHandle('snapchat', '9start')).toBeNull();
  });
  it('shows the number or @handle to shoppers', () => {
    expect(channelShown(ch('whatsapp', '0501234567'))).toBe('+966501234567');
    expect(channelShown(ch('x', 'https://x.com/darnuwa'))).toBe('@darnuwa');
  });
});

describe('settings and where it shows', () => {
  const s = { ...FOLLOW_DEFAULTS, channels: [ch('whatsapp', '0501234567'), ch('instagram', '@darnuwa'), ch('phone', '920012345')] };
  it('validates: at least one channel, valid values, no duplicates, label, pages, delay', () => {
    expect(followProblems(s)).toEqual([]);
    expect(followProblems(FOLLOW_DEFAULTS)).toContain('none');
    expect(followProblems({ ...s, channels: [...s.channels, ch('email', 'bad', 'e')] })).toContain('invalid');
    expect(followProblems({ ...s, channels: [...s.channels, ch('instagram', 'https://instagram.com/darnuwa', 'i2')] })).toContain('dup');
    expect(followProblems({ ...s, pages: [] })).toContain('pages');
    expect(followProblems({ ...s, delay: 61 })).toContain('delay');
    expect(followProblems({ ...s, label: { ar: '', en: 'x' } })).toContain('label');
  });
  it('never two WhatsApp bubbles: WhatsApp leaves the list when the WhatsApp app shows its button', () => {
    expect(floatingChannels(s, false).map((c) => c.kind)).toEqual(['whatsapp', 'instagram', 'phone']);
    expect(floatingChannels(s, true).map((c) => c.kind)).toEqual(['instagram', 'phone']);
  });
  it('the footer row holds social accounts only; paused channels are hidden', () => {
    expect(footerChannels(s).map((c) => c.kind)).toEqual(['instagram']);
    expect(footerChannels({ channels: [ch('instagram', '@darnuwa', 'i', false)] })).toEqual([]);
  });
  it('pages, devices and the delay decide when the button shows; never at checkout', () => {
    expect(pageOf([])).toBe('home'); expect(pageOf(['p', 'x'])).toBe('product'); expect(pageOf(['checkout'])).toBe('checkout');
    expect(showsOn(s, 'checkout', true, 99)).toBe(false);
    expect(showsOn({ ...s, pages: ['product'] }, 'home', true, 0)).toBe(false);
    expect(showsOn({ ...s, devices: 'mobile' }, 'home', true, 0)).toBe(false);
    expect(showsOn({ ...s, devices: 'mobile' }, 'home', false, 0)).toBe(true);
    expect(showsOn({ ...s, delay: 5 }, 'home', false, 4)).toBe(false);
    expect(showsOn({ ...s, delay: 5 }, 'home', false, 5)).toBe(true);
  });
  it('reorders and counts real clicks per channel', () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(clickCounts(s.channels, [{ id: 'instagram' }, { id: 'instagram' }, { id: 'phone' }])).toEqual([{ id: 'instagram', n: 2 }, { id: 'phone', n: 1 }, { id: 'whatsapp', n: 0 }]);
  });
});
