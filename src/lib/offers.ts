/**
 * Exam-season offers (mobile). Mirrors the web helpers in
 * simple-lecture-codex-latest-main/src/lib/offers.ts.
 *
 * courses.price_inr is the GST-inclusive price the student pays. While an offer
 * is live it is the offer price; otherwise it is the regular price. All offer UI
 * depends on isOfferLive(course) so nothing offer-related shows when it is off.
 */

export const DEFAULT_GST_PERCENT = 18;

export interface OfferContent {
  label?: string;
  banner_title?: string;
  banner_subtitle?: string;
  banner_cta?: string;
  base_price_inr?: number;
  gst_percent?: number;
}

export interface BatchFeature {
  icon?: string;
  title: string;
  highlight?: boolean;
}

export interface BatchInfo {
  enabled?: boolean;
  heading?: string;
  validity?: string;
  subjects?: string[];
  features?: BatchFeature[];
}

export interface OfferFields {
  offer_active?: boolean | null;
  offer_content?: unknown;
  batch_info?: unknown;
}

const asObject = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

const toNum = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const toStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function isOfferLive(course: OfferFields | null | undefined): boolean {
  return Boolean(course?.offer_active);
}

export function getOfferContent(course: OfferFields | null | undefined) {
  const c = asObject(course?.offer_content);
  return {
    label: toStr(c.label) || 'Exam Season Offer',
    banner_title: toStr(c.banner_title) || 'Exam Season Offer is LIVE',
    banner_subtitle: toStr(c.banner_subtitle) || 'Limited-time price for a limited period.',
    banner_cta: toStr(c.banner_cta) || 'Enroll Now',
  };
}

/** Base (pre-GST) price, GST %, and GST amount for the live offer total. */
export function getOfferPricing(course: OfferFields | null | undefined, total: number) {
  const c = asObject(course?.offer_content);
  const gst = toNum(c.gst_percent) > 0 ? toNum(c.gst_percent) : DEFAULT_GST_PERCENT;
  const base = toNum(c.base_price_inr) > 0 ? toNum(c.base_price_inr) : Math.round(total / (1 + gst / 100));
  return { total, base, gst, gstAmount: total - base };
}

/** The headline price: base (pre-GST) while a sale is live, otherwise the price as is. */
export function offerDisplayPrice(course: OfferFields | null | undefined, total: number): number {
  if (!isOfferLive(course) || total <= 0) return total;
  return getOfferPricing(course, total).base;
}

/** Savings for a live offer. Null when there is no real discount. */
export function getSavings(price: unknown, originalPrice: unknown) {
  const p = toNum(price);
  const o = toNum(originalPrice);
  if (p <= 0 || o <= p) return null;
  return { price: p, original: o, save: o - p, pct: Math.round(((o - p) / o) * 100) };
}

export function getBatchInfo(course: OfferFields | null | undefined): Required<Pick<BatchInfo, 'enabled' | 'heading' | 'validity' | 'subjects' | 'features'>> {
  const b = asObject(course?.batch_info);
  const features = Array.isArray(b.features)
    ? (b.features as unknown[])
        .map((f) => asObject(f))
        .filter((f) => toStr(f.title))
        .map((f) => ({ icon: toStr(f.icon), title: toStr(f.title), highlight: Boolean(f.highlight) }))
    : [];
  const subjects = Array.isArray(b.subjects)
    ? (b.subjects as unknown[]).map(toStr).filter(Boolean)
    : [];
  return {
    enabled: Boolean(b.enabled),
    heading: toStr(b.heading) || 'About the Batch',
    validity: toStr(b.validity),
    subjects,
    features,
  };
}

/** Web icon names mapped to Ionicons names. Unknown names fall back to 'sparkles'. */
export const BATCH_ICON_MAP: Record<string, string> = {
  'book-open': 'book-outline',
  bot: 'hardware-chip-outline',
  'messages-square': 'chatbubbles-outline',
  lightbulb: 'bulb-outline',
  'file-text': 'document-text-outline',
  'clipboard-check': 'clipboard-outline',
  target: 'locate-outline',
  play: 'play-circle-outline',
  calendar: 'calendar-outline',
  'graduation-cap': 'school-outline',
  sparkles: 'sparkles-outline',
  users: 'people-outline',
  layers: 'layers-outline',
};

export function getBatchIcon(name?: string): string {
  return (name && BATCH_ICON_MAP[name]) || 'sparkles-outline';
}
