// Settings screen of each free app, loaded only when opened. An app without its own screen yet shows a short note.
import { lazy, type ComponentType } from 'react';
import type { FreeAppId } from './registry';

export type AppScreen = ComponentType<{ id: FreeAppId }>;

export const SCREENS: Partial<Record<FreeAppId, AppScreen>> = {
  // Filled as each app is built, e.g. whatsapp: lazy(() => import('./whatsapp')),
  whatsapp: lazy(() => import('./whatsapp')),
  google: lazy(() => import('./google')),
  accounting: lazy(() => import('./accounting')),
  currency: lazy(() => import('./currency')),
  qr: lazy(() => import('./qr')),
  livechat: lazy(() => import('./livechat')),
  popup: lazy(() => import('./popup')),
  bar: lazy(() => import('./bar')),
  upsell: lazy(() => import('./upsell')),
  proof: lazy(() => import('./proof')),
  // Product page
  volume: lazy(() => import('./volume')),
  freegift: lazy(() => import('./freegift')),
  compare: lazy(() => import('./compare')),
  recent: lazy(() => import('./recent')),
  stickybuy: lazy(() => import('./stickybuy')),
  fitfinder: lazy(() => import('./fitfinder')),
  badges: lazy(() => import('./badges')),
  shiptoday: lazy(() => import('./shiptoday')),
  // Checkout & orders
  giftwrap: lazy(() => import('./giftwrap')),
  roundup: lazy(() => import('./roundup')),
  slots: lazy(() => import('./slots')),
  minorder: lazy(() => import('./minorder')),
  codconfirm: lazy(() => import('./codconfirm')),
  fraud: lazy(() => import('./fraud')),
  customorder: lazy(() => import('./customorder')),
  // Marketing & messages
  sms:lazy(() => import('./sms')),
  newsletter: lazy(() => import('./newsletter')),
  faq: lazy(() => import('./faq')),
  reviewask: lazy(() => import('./reviewask')),
  referral: lazy(() => import('./referral')),
  linkbio: lazy(() => import('./linkbio')),
  nps: lazy(() => import('./nps')),
  // Operations & insight
  seocheck: lazy(() => import('./seocheck')),
  health: lazy(() => import('./health')),
  barcodes: lazy(() => import('./barcodes')),
  purchase: lazy(() => import('./purchase')),
  reports: lazy(() => import('./reports')),
  backup: lazy(() => import('./backup')),
  hours: lazy(() => import('./hours')),
  webhooks: lazy(() => import('./webhooks')),
  aibot: lazy(() => import('./aibot')),
  follow: lazy(() => import('./follow')),
  heatmap: lazy(() => import('./heatmap')),
  tags: lazy(() => import('./tags')),
  businessmail: lazy(() => import('./businessmail')),
  locator: lazy(() => import('./locator')),
  dropship: lazy(() => import('./dropship')),
  spin360: lazy(() => import('./spin360')),
  colorimages: lazy(() => import('./colorimages')),
  wishlist: lazy(() => import('./wishlist')),
  wheel: lazy(() => import('./wheel')),
  push: lazy(() => import('./push')),
  videoshop: lazy(() => import('./videoshop')),
  zoom: lazy(() => import('./zoom')),
  sidecart: lazy(() => import('./sidecart')),
  watermark: lazy(() => import('./watermark')),
  drivers: lazy(() => import('./drivers')),
  contactform: lazy(() => import('./contactform')),
  smartsearch: lazy(() => import('./smartsearch')),
  swatches: lazy(() => import('./swatches')),
  subscribe: lazy(() => import('./subscribe')),
  goldprice: lazy(() => import('./goldprice')),
  tryon: lazy(() => import('./tryon')),
};

export const hasScreen = (id: FreeAppId) => !!SCREENS[id];
void lazy;
