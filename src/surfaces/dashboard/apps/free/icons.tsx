// One icon per free app, tinted by category, for the catalogue and each app's page.
import {
  MessageCircle, MessagesSquare, Megaphone, Truck, Sparkles, Users2, BarChart3, BookOpenCheck, Coins, QrCode,
  Layers, Gift, Columns3, History, MousePointerClick, Ruler, Award, Timer,
  Package2, HeartHandshake, CalendarClock, ShoppingBasket, PhoneCall, ShieldAlert, FileSignature,
  Smartphone, Mail, CircleHelp, Star, UserPlus, Link2, Smile,
  SearchCheck, Stethoscope, Barcode, ClipboardList, CalendarRange, DatabaseBackup, Clock, Webhook,
  Activity, Tags, Bot, Share2, PackageSearch, AtSign, MapPin, FerrisWheel, BellRing, Rotate3d, Palette, Heart,
  ScanSearch, ScanFace, SwatchBook, Clapperboard, ZoomIn, Repeat, Gem, Bike, ContactRound, PanelRightOpen, Stamp,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '../../../../ds/ui';
import type { FreeAppId, FreeCat } from './registry';

export const APP_ICON: Record<FreeAppId, LucideIcon> = {
  whatsapp: MessageCircle, livechat: MessagesSquare, popup: Megaphone, bar: Truck, upsell: Sparkles, proof: Users2,
  google: BarChart3, accounting: BookOpenCheck, currency: Coins, qr: QrCode,
  volume: Layers, freegift: Gift, compare: Columns3, recent: History, stickybuy: MousePointerClick, fitfinder: Ruler, badges: Award, shiptoday: Timer,
  giftwrap: Package2, roundup: HeartHandshake, slots: CalendarClock, minorder: ShoppingBasket, codconfirm: PhoneCall, fraud: ShieldAlert, customorder: FileSignature,
  sms: Smartphone, newsletter: Mail, faq: CircleHelp, reviewask: Star, referral: UserPlus, linkbio: Link2, nps: Smile,
  seocheck: SearchCheck, health: Stethoscope, barcodes: Barcode, purchase: ClipboardList, reports: CalendarRange, backup: DatabaseBackup, hours: Clock, webhooks: Webhook,
  heatmap: Activity, tags: Tags, aibot: Bot, follow: Share2, dropship: PackageSearch, businessmail: AtSign, locator: MapPin, wheel: FerrisWheel, push: BellRing, spin360: Rotate3d, colorimages: Palette, wishlist: Heart,
  smartsearch: ScanSearch, swatches: SwatchBook, videoshop: Clapperboard, zoom: ZoomIn, subscribe: Repeat, goldprice: Gem, drivers: Bike, contactform: ContactRound, sidecart: PanelRightOpen, watermark: Stamp,
  tryon: ScanFace,
};

const TINT: Record<FreeCat, string> = {
  messages: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  conversion: 'bg-brand-500/12 text-brand-700 dark:text-brand-300',
  insight: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  ops: 'bg-amber-500/14 text-amber-700 dark:text-amber-300',
};

export function AppIcon({ id, cat, size = 'md' }: { id: FreeAppId; cat: FreeCat; size?: 'md' | 'lg' }) {
  const I = APP_ICON[id];
  return (
    <span aria-hidden="true" className={cn('grid shrink-0 place-items-center rounded-xl', TINT[cat], size === 'lg' ? 'size-14 rounded-2xl' : 'size-11')}>
      <I className={size === 'lg' ? 'size-7' : 'size-[22px]'} strokeWidth={1.8} />
    </span>
  );
}
