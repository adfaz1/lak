// Email newsletter free app: pure rules. A campaign is a subject and a list of blocks (heading, text, product, button),
// sent to customers who consented to email, or to a saved segment of them. Sending, opens and clicks are simulated
// (deterministic per recipient); orders from the newsletter are real orders placed after a visit through its links.
import type { L } from '../../../merchant/domain';
import type { Customer } from '../../../merchant/workspace';
import { hashOf } from '../../../merchant/growth';

export type BlockKind = 'heading' | 'text' | 'product' | 'button';
export interface Block { id: string; kind: BlockKind; text: string; productId?: string; path?: string }
export type Audience = { kind: 'consent' } | { kind: 'segment'; id: string };
export type CampaignStatus = 'draft' | 'scheduled' | 'sent';
export interface Campaign {
  id: string;
  name: string;
  subject: string;
  lang: 'ar' | 'en';
  blocks: Block[];
  audience: Audience;
  status: CampaignStatus;
  scheduledAt?: number;
  sentAt?: number;
  /** Customer ids it went to (fixed at send time). */
  recipients?: string[];
  tests: { to: string; at: number }[];
  by: string;
  updatedAt: number;
}
export interface NewsletterSettings extends Record<string, unknown> { fromName: string; footer: L }
export const NL_DEFAULTS: NewsletterSettings = {
  fromName: '',
  footer: { ar: 'وصلتك هذه الرسالة لأنك وافقت على تلقي رسائلنا البريدية.', en: 'You received this email because you agreed to hear from us.' },
};

export const SUBJECT_MAX = 90;
export const NL_MAX_BLOCKS = 12;
export const NL_TOUCH_DAYS = 7;

export const newCampaign = (id: string, lang: 'ar' | 'en', by: string, now: number): Campaign => ({
  id, name: lang === 'ar' ? 'نشرة جديدة' : 'New newsletter', subject: '', lang, audience: { kind: 'consent' }, status: 'draft', tests: [], by, updatedAt: now,
  blocks: [{ id: 'b1', kind: 'heading', text: '' }, { id: 'b2', kind: 'text', text: '' }, { id: 'b3', kind: 'button', text: lang === 'ar' ? 'تسوّق الآن' : 'Shop now', path: '/' }],
});
export const nextCampaignId = (list: Campaign[]) => `NL-${list.reduce((m, c) => Math.max(m, Number(c.id.replace(/\D/g, '')) || 0), 200) + 1}`;
export const nextBlockId = (blocks: Block[]) => `b${blocks.reduce((m, b) => Math.max(m, Number(b.id.replace(/\D/g, '')) || 0), 0) + 1}`;

/** Recipients: not blocked, email consent and an address; a segment narrows that list. */
export function recipientsOf(customers: Customer[], inSegment: ((c: Customer) => boolean) | null) {
  const pool = customers.filter((c) => !c.blocked && (!inSegment || inSegment(c)));
  const reach = pool.filter((c) => c.consent.email && /\S+@\S+\.\S+/.test(c.email));
  return { reach, noConsent: pool.filter((c) => !c.consent.email).length };
}

/** Store paths a button may open: home, a category, a product, a page or the blog. */
export const validPath = (p: string | undefined) => !!p && /^\/(?:$|c\/[\w-]+$|p\/[\w-]+$|page\/[\w-]+$|blog(?:\/[\w-]+)?$|lp\/[\w-]+$)/.test(p.trim());

export type CampaignError = 'subject' | 'subjectLong' | 'name' | 'empty' | 'blockText' | 'product' | 'path' | 'nobody' | 'when' | 'tooMany';
export function campaignErrors(c: Campaign, d: { productIds: string[]; reach: number; now: number }): CampaignError[] {
  const out: CampaignError[] = [];
  if (!c.name.trim()) out.push('name');
  if (!c.subject.trim()) out.push('subject');
  else if ([...c.subject].length > SUBJECT_MAX) out.push('subjectLong');
  if (!c.blocks.length) out.push('empty');
  if (c.blocks.length > NL_MAX_BLOCKS) out.push('tooMany');
  if (c.blocks.some((b) => (b.kind === 'heading' || b.kind === 'text' || b.kind === 'button') && !b.text.trim())) out.push('blockText');
  if (c.blocks.some((b) => b.kind === 'product' && (!b.productId || !d.productIds.includes(b.productId)))) out.push('product');
  if (c.blocks.some((b) => b.kind === 'button' && !validPath(b.path))) out.push('path');
  if (!d.reach) out.push('nobody');
  if (c.status !== 'sent' && c.scheduledAt !== undefined && c.scheduledAt <= d.now) out.push('when');
  return out;
}

/** Store link carried by every newsletter link: the visit is remembered and an order within NL_TOUCH_DAYS is credited. */
export const nlLink = (path: string, campaignId: string) => `#/store${path === '/' ? '' : path}?nl=${encodeURIComponent(campaignId)}`;
/** Unsubscribe link: customer id plus a short signature so links can't be guessed for other customers. */
export const unsubSig = (customerId: string) => (hashOf(`unsub:${customerId}`) % 1_679_616).toString(36).toUpperCase().padStart(4, '0');
export const unsubToken = (customerId: string) => `${customerId}.${unsubSig(customerId)}`;
export function unsubCustomer(token: string): string | null {
  const [id, sig] = token.split('.');
  return id && sig && unsubSig(id) === sig ? id : null;
}

/** Simulated engagement per recipient (deterministic): about 38% open, and of those about 1 in 4 click. */
export const simOpened = (campaignId: string, customerId: string) => hashOf(`open:${campaignId}:${customerId}`) % 100 < 38;
export const simClicked = (campaignId: string, customerId: string) => simOpened(campaignId, customerId) && hashOf(`click:${campaignId}:${customerId}`) % 4 === 0;
export function engagement(c: Campaign) {
  const r = c.recipients ?? [];
  return { sent: r.length, opened: r.filter((id) => simOpened(c.id, id)).length, clicked: r.filter((id) => simClicked(c.id, id)).length };
}

/** Send a campaign now: recipients fixed, status sent. */
export const sendCampaign = (c: Campaign, recipients: string[], now: number): Campaign => ({ ...c, status: 'sent', sentAt: now, recipients, scheduledAt: undefined, updatedAt: now });
/** Scheduled campaigns whose time has come. */
export const dueCampaigns = (list: Campaign[], now: number) => list.filter((c) => c.status === 'scheduled' && c.scheduledAt !== undefined && c.scheduledAt <= now);

/** Orders credited to each campaign (from the attribution map) and their revenue. */
export function campaignOrders(campaignId: string, credited: Record<string, { src: string; id: string }>, orders: { ref: string; total: number }[]) {
  const refs = new Set(Object.entries(credited).filter(([, v]) => v.src === 'nl' && v.id === campaignId).map(([k]) => k));
  const mine = orders.filter((o) => refs.has(o.ref));
  return { orders: mine.length, revenue: mine.reduce((s, o) => s + o.total, 0) };
}
