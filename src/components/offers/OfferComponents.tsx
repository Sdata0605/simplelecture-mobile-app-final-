import React, { useContext, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle, Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { NavigationContext } from '@react-navigation/native';
import { colors } from '../../constants/theme';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import {
  getBatchIcon,
  getBatchInfo,
  getOfferContent,
  getOfferPricing,
  getSavings,
  isOfferLive,
  offerDisplayPrice,
  OfferFields,
} from '../../lib/offers';

/*
 * Motion. The old hooks started on mount, ran ~6-10 s once, and never restarted. The Home banner sits below the
 * hero banner, so by the time a student scrolled to it (or came back to Home, where the cached query keeps the
 * banner mounted) every loop had already finished. On top of that the sweep was 10% white painted UNDER the text,
 * the CTA pulse was 4% and the LIVE ring was a 7 px dot, so even a running loop was hard to see.
 * Now each loop restarts every time the screen gains focus, runs for ~25 s with a rest between beats, sits on top
 * of the content, and is stopped and reset whenever the OS reduce-motion setting is on.
 */

/** True while this component's screen is the focused one. Falls back to true outside a navigator. */
function useScreenFocused(): boolean {
  const nav = useContext(NavigationContext);
  const [focused, setFocused] = useState(() => nav?.isFocused() ?? true);
  useEffect(() => {
    if (!nav) return;
    setFocused(nav.isFocused());
    const offFocus = nav.addListener('focus', () => setFocused(true));
    const offBlur = nav.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [nav]);
  return focused;
}

/** Animate only while the screen is on top and the student has not asked the OS for less motion. */
function useMotionActive(): boolean {
  const reduce = useReduceMotion();
  const focused = useScreenFocused();
  return focused && !reduce;
}

/** Light sweep 0 to 1, then a rest. Restarts on focus; parked off-card (0) when inactive. */
function useShine(active: boolean, iterations = 8, sweepMs = 1300, restMs = 1600) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    if (!active) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: sweepMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(restMs),
      ]),
      { iterations }
    );
    anim.start();
    return () => {
      anim.stop();
      v.setValue(0);
    };
  }, [active, iterations, sweepMs, restMs, v]);
  return v;
}

/** Radar ping for the LIVE dot: 0 to 1 then a short rest. Parked at 1 (ring invisible) when inactive. */
function usePing(active: boolean, iterations = 16) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    v.setValue(1);
    if (!active) return;
    v.setValue(0);
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.delay(350),
      ]),
      { iterations }
    );
    anim.start();
    return () => {
      anim.stop();
      v.setValue(1);
    };
  }, [active, iterations, v]);
  return v;
}

/** One-time pop-in on mount. Always ends fully visible, even if reduce-motion resolves mid-way. */
function usePopIn() {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      v.stopAnimation();
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    anim.start();
    return () => {
      anim.stop();
      v.setValue(1);
    };
  }, [reduce, v]);
  return v;
}

const GOLD_RIBBON = ['#FDE68A', colors.offerLight, colors.offer, colors.offerDark] as const;
const GOLD_CTA = ['#FEF08A', colors.offerLight, colors.offer] as const;
const GOLD_FRAME = [colors.offerLight, '#FFF4C2', colors.offer, colors.offerDark] as const;
const WARM_PANEL = ['#9A3412', '#6A1B0C', '#3A0F14'] as const;
const SHINE_BAND = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0)'] as const;

const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

/** Gold pill on thumbnails and headers. Renders nothing unless the offer is live. */
export function OfferBadge({ course, style }: { course: OfferFields | null | undefined; style?: ViewStyle }) {
  if (!isOfferLive(course)) return null;
  return <LiveOfferBadge course={course as OfferFields} style={style} />;
}

function LiveOfferBadge({ course, style }: { course: OfferFields; style?: ViewStyle }) {
  const label = getOfferContent(course).label;
  const shine = useShine(useMotionActive(), 6, 1100, 1900);
  return (
    <View style={[styles.badge, style]} accessibilityLabel={label}>
      <LinearGradient colors={GOLD_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.shine,
          {
            transform: [
              { translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-80, 160] }) },
              { rotate: '20deg' },
            ],
          },
        ]}
      />
      <Ionicons name="sparkles" size={11} color={colors.offerInk} />
      <Text style={styles.badgeText} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** "₹999 + 18% GST (incl. GST ₹1,179)". Shown only while the offer is live. */
export function OfferGstNote({
  course,
  total,
  tone = 'light',
}: {
  course: OfferFields | null | undefined;
  total: number;
  tone?: 'light' | 'dark';
}) {
  if (!isOfferLive(course) || total <= 0) return null;
  const p = getOfferPricing(course, total);
  return (
    <Text style={[styles.gstNote, tone === 'dark' && { color: colors.white }]}>
      {inr(p.base)} + {p.gst}% GST <Text style={styles.gstNoteMuted}>(incl. GST {inr(p.total)})</Text>
    </Text>
  );
}

/** Headline price: base price in gold while live, struck regular price, Save and % OFF chips, GST line. */
export function OfferPriceBlock({
  course,
  price,
  originalPrice,
  size = 'md',
  tone = 'light',
}: {
  course: OfferFields | null | undefined;
  price: number | null | undefined;
  originalPrice?: number | null;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
}) {
  const total = Number(price) || 0;
  const s = getSavings(total, originalPrice);
  const live = isOfferLive(course);
  const headline = live ? offerDisplayPrice(course, total) : total;
  const fontSize = size === 'lg' ? 34 : size === 'md' ? 26 : 18;
  const dark = tone === 'dark';
  return (
    <View style={styles.priceBlock}>
      <View style={styles.priceRow}>
        <Text
          style={[
            styles.headline,
            { fontSize },
            dark ? styles.headlineGold : live ? styles.headlineGreen : styles.headlinePlain,
          ]}
        >
          {inr(headline)}
        </Text>
        {!!s && <Text style={[styles.struck, dark && { color: 'rgba(255,255,255,0.7)' }]}>{inr(s.original)}</Text>}
      </View>
      {live && !!s && (
        <View style={styles.chipRow}>
          <Text style={styles.saveChip}>SAVE {inr(s.save)}</Text>
          <Text style={[styles.pctChip, dark && styles.pctChipDark]}>{s.pct}% OFF</Text>
        </View>
      )}
      <OfferGstNote course={course} total={total} tone={dark ? 'dark' : 'light'} />
    </View>
  );
}

/** Gold ribbon banner. `compact` drops the body text and price box. */
export function OfferBanner({
  course,
  price,
  originalPrice,
  onPress,
  compact = false,
  style,
}: {
  course: (OfferFields & { name?: string }) | null | undefined;
  price?: number | null;
  originalPrice?: number | null;
  onPress?: () => void;
  compact?: boolean;
  style?: ViewStyle;
}) {
  if (!isOfferLive(course)) return null;
  return (
    <LiveOfferBanner
      course={course as OfferFields}
      price={price}
      originalPrice={originalPrice}
      onPress={onPress}
      compact={compact}
      style={style}
    />
  );
}

function LiveOfferBanner({
  course,
  price,
  originalPrice,
  onPress,
  compact,
  style,
}: {
  course: OfferFields;
  price?: number | null;
  originalPrice?: number | null;
  onPress?: () => void;
  compact: boolean;
  style?: ViewStyle;
}) {
  const c = getOfferContent(course);
  const total = Number(price ?? 0) || 0;
  const s = getSavings(total, originalPrice);
  const active = useMotionActive();
  const shine = useShine(active);
  const ping = usePing(active);
  const pop = usePopIn();
  return (
    <Animated.View
      style={[
        styles.banner,
        style,
        { opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
      ]}
    >
      <LinearGradient colors={GOLD_FRAME} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bannerFrame}>
        <View style={styles.bannerInner}>
          <LinearGradient colors={GOLD_RIBBON} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ribbon}>
            <Text style={styles.ribbonText}>✦ {c.label.toUpperCase()}</Text>
            <Text style={styles.ribbonText}>LIMITED TIME</Text>
          </LinearGradient>
          <View style={styles.bannerBody}>
            <LinearGradient colors={WARM_PANEL} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <View pointerEvents="none" style={styles.bannerOrb} />
            <View pointerEvents="none" style={styles.bannerOrbSmall} />
            <View style={styles.liveChip}>
              <View style={styles.liveDotWrap}>
                <Animated.View
                  style={[
                    styles.liveRing,
                    {
                      opacity: ping.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
                      transform: [{ scale: ping.interpolate({ inputRange: [0, 1], outputRange: [1, 3.2] }) }],
                    },
                  ]}
                />
                <View style={styles.liveDot} />
              </View>
              <Text style={styles.liveText}>LIVE NOW</Text>
            </View>
            <Text style={compact ? styles.bannerTitleSm : styles.bannerTitle}>{c.banner_title}</Text>
            {!compact && !!c.banner_subtitle && <Text style={styles.bannerSub}>{c.banner_subtitle}</Text>}
            {!compact && total > 0 && !!s && (
              <View style={styles.bannerPriceBox}>
                <OfferPriceBlock course={course} price={total} originalPrice={originalPrice} size="sm" tone="dark" />
              </View>
            )}
            {!!onPress && (
              <View style={styles.ctaGlow}>
                <Pressable
                  onPress={onPress}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.cta, pressed && { opacity: 0.85 }]}
                >
                  <LinearGradient colors={GOLD_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                  <Text style={styles.ctaText}>{c.banner_cta}</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.offerInk} />
                </Pressable>
              </View>
            )}
          </View>
          {/* Drawn last so the sweep passes over the ribbon, text, price box and CTA. */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.shineWide,
              {
                transform: [
                  { translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [-220, 520] }) },
                  { rotate: '18deg' },
                ],
              },
            ]}
          >
            <LinearGradient colors={SHINE_BAND} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

/** "About the Batch". Renders nothing unless the offer is live and the course has batch info enabled. */
export function AboutTheBatch({ course }: { course: OfferFields | null | undefined }) {
  if (!isOfferLive(course)) return null;
  const b = getBatchInfo(course);
  if (!b.enabled) return null;
  return (
    <View style={styles.batchWrap}>
      <Text style={styles.batchHeading}>{b.heading}</Text>
      {!!b.validity && (
        <Text style={styles.batchValidity}>
          <Text style={styles.batchValidityLabel}>Course validity: </Text>
          {b.validity}
        </Text>
      )}
      {b.subjects.length > 0 && (
        <View style={styles.subjectRow}>
          {b.subjects.map((s, i) => (
            <Text key={`${s}-${i}`} style={styles.subjectChip}>
              {s}
            </Text>
          ))}
        </View>
      )}
      <View style={styles.featureGrid}>
        {b.features.map((f, i) => (
          <View key={`${f.title}-${i}`} style={[styles.featureCard, f.highlight && styles.featureHighlight]}>
            <View style={[styles.featureIcon, f.highlight && { backgroundColor: colors.primary }]}>
              <Ionicons name={getBatchIcon(f.icon) as any} size={18} color={f.highlight ? colors.white : colors.primary} />
            </View>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>{f.title}</Text>
              {f.highlight && <Text style={styles.keyFeature}>Key feature</Text>}
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shine: {
    position: 'absolute',
    top: -6,
    bottom: -6,
    width: 26,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  shineWide: {
    position: 'absolute',
    top: -60,
    bottom: -60,
    left: 0,
    width: 110,
  },
  liveDotWrap: { width: 16, height: 16, alignItems: 'center', justifyContent: 'center' },
  liveRing: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4D4D' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.offer,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    overflow: 'hidden',
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: colors.offerInk, textTransform: 'uppercase', letterSpacing: 0.4 },

  gstNote: { fontSize: 11, fontWeight: '600', color: colors.textSecondary, marginTop: 2 },
  gstNoteMuted: { color: colors.textMuted },

  priceBlock: { gap: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 },
  headline: { fontWeight: '900' },
  headlineGold: { color: colors.offer },
  headlineGreen: { color: colors.primaryDark },
  headlinePlain: { color: colors.text },
  struck: { fontSize: 14, color: colors.textMuted, textDecorationLine: 'line-through' },
  chipRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  saveChip: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.offerInk,
    backgroundColor: colors.offer,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  pctChip: {
    fontSize: 11,
    fontWeight: '800',
    color: colors.white,
    backgroundColor: colors.success,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  pctChipDark: { backgroundColor: 'rgba(255,255,255,0.15)' },

  // Outer shell carries the gold glow; its background lets Android draw the elevation shadow.
  banner: {
    borderRadius: 20,
    backgroundColor: colors.offerDark,
    shadowColor: colors.offer,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55,
    shadowRadius: 16,
    elevation: 10,
  },
  // 2.5 px gold gradient border.
  bannerFrame: { borderRadius: 20, padding: 2.5 },
  bannerInner: { borderRadius: 17.5, overflow: 'hidden' },
  ribbon: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  ribbonText: { fontSize: 10.5, fontWeight: '900', color: colors.offerInk, letterSpacing: 0.8 },
  bannerBody: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 10, overflow: 'hidden' },
  bannerOrb: {
    position: 'absolute',
    top: -70,
    right: -50,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(251,191,36,0.22)',
  },
  bannerOrbSmall: {
    position: 'absolute',
    bottom: -40,
    left: -30,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(245,158,11,0.14)',
  },
  liveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,77,77,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,120,120,0.55)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FF4D4D' },
  liveText: { fontSize: 10, fontWeight: '900', color: colors.white, letterSpacing: 1 },
  bannerTitle: {
    fontSize: 23,
    lineHeight: 28,
    fontWeight: '900',
    color: colors.white,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  bannerTitleSm: { fontSize: 17, fontWeight: '800', color: colors.white },
  bannerSub: { fontSize: 13.5, color: '#FFE9C7', lineHeight: 19 },
  bannerPriceBox: {
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.45)',
    padding: 12,
  },
  ctaGlow: {
    marginTop: 4,
    borderRadius: 14,
    backgroundColor: colors.offer,
    shadowColor: colors.offerLight,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.7,
    shadowRadius: 10,
    elevation: 6,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 50,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
  },
  ctaText: { fontSize: 15.5, fontWeight: '900', color: colors.offerInk, letterSpacing: 0.2 },

  batchWrap: { gap: 10 },
  batchHeading: { fontSize: 18, fontWeight: '800', color: colors.text },
  batchValidity: { fontSize: 13, color: colors.textSecondary },
  batchValidityLabel: { fontWeight: '700', color: colors.text },
  subjectRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  subjectChip: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.primaryDark,
    borderWidth: 1,
    borderColor: 'rgba(43,189,110,0.4)',
    backgroundColor: 'rgba(43,189,110,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  featureGrid: { gap: 8 },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  featureHighlight: { borderColor: colors.offer, borderWidth: 2, backgroundColor: 'rgba(245,158,11,0.06)' },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(43,189,110,0.12)',
  },
  featureText: { flex: 1 },
  featureTitle: { fontSize: 14, fontWeight: '600', color: colors.text, lineHeight: 19 },
  keyFeature: { fontSize: 11, fontWeight: '700', color: colors.primaryDark, marginTop: 2 },
});
