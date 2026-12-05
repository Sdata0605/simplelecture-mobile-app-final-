import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  Image,
  RefreshControl,
} from 'react-native';
import { CourseCardSkeleton } from '../components/SkeletonLoader';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, fontSize, borderRadius, fontFamily } from '../constants/theme';
import { RootStackParamList } from '../navigation/AppNavigator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase, ExploreCourse, EnrolledCourseWithCategory } from '../services/supabase';
import { getUnreadCount } from '../services/notificationStorage';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import HeaderMenuButton from '../components/HeaderMenuButton';
import HomeSectionHeader from '../components/home/HomeSectionHeader';
import HomeHeroBanner from '../components/HomeHeroBanner';
import HeroVideoBanner from '../components/HeroVideoBanner';
import { OfferBadge, OfferBanner, OfferPriceBlock } from '../components/offers/OfferComponents';
import { isOfferLive } from '../lib/offers';
import { useQuery } from '@tanstack/react-query';
import AITeacherShowcase from '../components/aiteacher/AITeacherShowcase';
import { useCourseFreePreviewLimits } from '../hooks/useCourseFreeAccess';

const SSLC_COURSE_ID = '4c10bc8e-acbc-4b76-b7f5-54376c030cb0';
const SSLC_COURSE_NAME = 'Class 10 (SSLC - Karnataka)';

const { width } = Dimensions.get('window');

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { user, refreshUser } = useAuth();
  const { openSidebar } = useSidebar();
  const { aiLimit: sslcAiLimit, doubtsLimit: sslcDoubtsLimit } = useCourseFreePreviewLimits(SSLC_COURSE_ID);

  const [featuredMyCourses, setFeaturedMyCourses] = useState<ExploreCourse[]>([]);
  const [newestMyCourses, setNewestMyCourses] = useState<ExploreCourse[]>([]);
  const [bestMyCourses, setBestMyCourses] = useState<ExploreCourse[]>([]);
  const [enrolledMyCourses, setEnrolledMyCourses] = useState<EnrolledCourseWithCategory[]>([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);
  const [loadingNewest, setLoadingNewest] = useState(true);
  const [loadingBest, setLoadingBest] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notifUnreadCount, setNotifUnreadCount] = useState(0);

  // Live exam-season offers. The banner renders only while an offer is live.
  const { data: liveOffersData } = useQuery({
    queryKey: ['live-offers'],
    queryFn: async () => {
      const res = await supabase.getLiveOfferCourses();
      if (!res.success) throw new Error(res.error || 'Failed to load offers');
      return res.courses ?? [];
    },
    staleTime: 60_000,
    retry: 1,
  });
  const liveOffers = liveOffersData ?? [];

  const openAITeacher = useCallback(() => {
    navigation.navigate('AITeacher');
  }, [navigation]);

  const loadHomeData = useCallback(async () => {
    setLoadingFeatured(true);
    setLoadingNewest(true);
    setLoadingBest(true);

    try {
      // Purchased / enrolled courses for the signed-in user (shown in their own section)
      const enrolledPromise = user?.id
        ? supabase.getEnrolledCoursesWithCategories(user.id)
        : Promise.resolve({ success: true, courses: [] as EnrolledCourseWithCategory[] });

      // Top-level category picks + subcategory picks, merged and de-duplicated
      const savedIds: string[] = [];
      for (const key of ['@user_interests', '@user_subcategories']) {
        try {
          const raw = await AsyncStorage.getItem(key);
          const parsed = raw ? JSON.parse(raw) : [];
          if (Array.isArray(parsed)) {
            parsed.forEach((id: any) => {
              if (typeof id === 'string') savedIds.push(id);
            });
          }
        } catch {}
      }
      const savedInterests = Array.from(new Set(savedIds));

      // Expand selected top-level categories to include all descendant categories
      let categoryIds: string[] = [];
      if (savedInterests.length > 0) {
        const catRes = await supabase.getCategories();
        if (catRes.success && catRes.categories && catRes.categories.length > 0) {
          const idSet = new Set<string>();
          savedInterests.forEach((id) => {
            supabase
              .getAllDescendantCategoryIds(catRes.categories!, id)
              .forEach((d) => idSet.add(d));
          });
          categoryIds = Array.from(idSet);
        } else {
          categoryIds = savedInterests;
        }
      }

      if (categoryIds.length > 0) {
        // Personalized: derive all discovery sections from the category-restricted pool only
        const [poolRes, enrolledRes] = await Promise.all([
          supabase.getCoursesByCategory(categoryIds),
          enrolledPromise,
        ]);

        const pool = poolRes.success && poolRes.courses ? poolRes.courses : [];

        if (pool.length > 0) {
          const featured = [...pool]
            .sort((a, b) => (b.student_count || 0) - (a.student_count || 0))
            .slice(0, 5);
          const newest = [...pool]
            .sort(
              (a, b) =>
                new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
            )
            .slice(0, 5);
          const best = [...pool]
            .filter((c) => c.rating != null)
            .sort(
              (a, b) =>
                (b.rating || 0) - (a.rating || 0) ||
                (b.review_count || 0) - (a.review_count || 0)
            )
            .slice(0, 5);

          setFeaturedMyCourses(featured);
          setNewestMyCourses(newest);
          setBestMyCourses(best);
        } else {
          // Selected categories have no courses yet -> graceful fallback so New Courses is never empty
          const [fallbackRes, newestRes] = await Promise.all([
            supabase.getFeaturedCourses(3),
            supabase.getNewestCourses(5),
          ]);
          setFeaturedMyCourses(fallbackRes.success && fallbackRes.courses ? fallbackRes.courses : []);
          setNewestMyCourses(newestRes.success && newestRes.courses ? newestRes.courses : []);
          setBestMyCourses([]);
        }

        setEnrolledMyCourses(enrolledRes.success && enrolledRes.courses ? enrolledRes.courses : []);
      } else {
        // No saved interests -> fall back to the prior all-category behavior so Home isn't empty
        const [featuredRes, newestRes, bestRes, enrolledRes] = await Promise.all([
          supabase.getFeaturedCourses(3),
          supabase.getNewestCourses(5),
          supabase.getBestCourses(5),
          enrolledPromise,
        ]);

        setFeaturedMyCourses(featuredRes.success && featuredRes.courses ? featuredRes.courses : []);
        setNewestMyCourses(newestRes.success && newestRes.courses ? newestRes.courses : []);
        setBestMyCourses(bestRes.success && bestRes.courses ? bestRes.courses : []);
        setEnrolledMyCourses(enrolledRes.success && enrolledRes.courses ? enrolledRes.courses : []);
      }
    } catch (e) {
      console.warn('[Home] loadHomeData failed', e);
    } finally {
      setLoadingFeatured(false);
      setLoadingNewest(false);
      setLoadingBest(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      getUnreadCount().then(setNotifUnreadCount);
      refreshUser();
      loadHomeData();
    }, [loadHomeData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    getUnreadCount().then(setNotifUnreadCount);
    refreshUser();
    try {
      await loadHomeData();
    } finally {
      setRefreshing(false);
    }
  }, [loadHomeData]);

  const formatDuration = (months: number | null) => {
    if (!months) return 'Self-paced';
    return months === 1 ? '1 Month' : `${months} Months`;
  };

  const formatPrice = (price: number | null) => {
    if (!price) return 'Free';
    return `₹${price.toLocaleString('en-IN')}`;
  };

  const displayName = user?.full_name || user?.email?.split('@')[0] || 'there';
  const firstName = displayName.split(' ')[0];
  const initial = (displayName.trim().charAt(0) || 'S').toUpperCase();

  return (
    <View style={styles.container}>
      {/* Main Content */}
      <View style={styles.mainContent}>
        <View style={styles.mainContentInner}>
          <LinearGradient
            colors={[colors.offerGreen, colors.primaryDark, colors.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.header, { paddingTop: insets.top + spacing.sm }]}
          >
            <View style={styles.headerGlow} pointerEvents="none" />
            <View style={styles.headerTop}>
              <View style={styles.avatar}>
                <Text style={styles.avatarInitial}>{initial}</Text>
              </View>
              <View style={styles.greeting}>
                <Text style={styles.greetingSubtext}>Welcome back</Text>
                <Text style={styles.greetingName} numberOfLines={1}>Hi {firstName}</Text>
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() => navigation.navigate('MainTabs', { screen: 'MyCourses' })}
                  data-testid="button-search-courses"
                  accessibilityLabel="Search courses"
                >
                  <Ionicons name="search" size={20} color={colors.white} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() => navigation.navigate('Notifications')}
                  data-testid="button-notifications"
                  accessibilityLabel="Notifications"
                >
                  <Ionicons name="notifications-outline" size={20} color={colors.white} />
                  {notifUnreadCount > 0 && (
                    <View style={styles.notifBadge}>
                      <Text style={styles.notifBadgeText}>
                        {notifUnreadCount > 9 ? '9+' : notifUnreadCount}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
                <HeaderMenuButton onPress={openSidebar} style={styles.iconButton} />
              </View>
            </View>
            <Text style={styles.headerTagline}>Let's start learning!</Text>
          </LinearGradient>

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.contentContainer}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
          >
            <HomeHeroBanner
              onPrimaryPress={() => navigation.navigate('MainTabs', { screen: 'MyCourses' })}
              onPreviewPress={() =>
                navigation.navigate('LearningPath', {
                  courseId: SSLC_COURSE_ID,
                  courseName: SSLC_COURSE_NAME,
                  isPreview: true,
                  previewAiLimit: sslcAiLimit ?? 3,
                  previewDoubtsLimit: sslcDoubtsLimit ?? 3,
                })
              }
            />

            {!!liveOffers[0] && (
              <OfferBanner
                course={liveOffers[0]}
                price={liveOffers[0].price_inr}
                originalPrice={liveOffers[0].original_price_inr}
                onPress={() => navigation.navigate('ViewCourse', { courseId: liveOffers[0].id })}
                style={styles.homeOfferBanner}
              />
            )}

            <HeroVideoBanner />

            <AITeacherShowcase onPress={openAITeacher} />

            {enrolledMyCourses.length > 0 && (
              <View style={styles.section}>
                <HomeSectionHeader
                  icon="book"
                  title="Continue Learning"
                  subtitle="Pick up where you left off"
                  onSeeAll={() => navigation.navigate('MainTabs', { screen: 'MyCourses' })}
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
                  <View style={styles.coursesRow}>
                    {enrolledMyCourses.map((course) => (
                      <TouchableOpacity
                        key={course.id}
                        style={[styles.courseCard, styles.enrolledCard]}
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('LearningPath', { courseId: course.id })}
                        data-testid={`card-enrolled-course-${course.id}`}
                      >
                        <View style={styles.cardMedia}>
                          {course.thumbnail_url && !course.thumbnail_url.startsWith('data:') ? (
                            <Image
                              source={{ uri: course.thumbnail_url }}
                              style={styles.courseImage}
                              resizeMode="cover"
                            />
                          ) : (
                            <LinearGradient
                              colors={['#DCFCE7', '#BBF7D0']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={styles.courseImage}
                            />
                          )}
                          <View style={styles.mediaPlay}>
                            <Ionicons name="play" size={16} color={colors.primaryDark} />
                          </View>
                        </View>
                        <View style={styles.cardInfo}>
                          <Text style={styles.cardTitle} numberOfLines={2}>{course.name}</Text>
                          {course.short_description && (
                            <Text style={styles.cardDescription} numberOfLines={1}>
                              {course.short_description}
                            </Text>
                          )}
                          <View style={styles.cardFooterRow}>
                            <View style={styles.enrolledBadge}>
                              <Ionicons name="checkmark-circle" size={12} color={colors.primaryDark} />
                              <Text style={styles.enrolledBadgeText}>Enrolled</Text>
                            </View>
                            <View style={styles.resumeChip}>
                              <Text style={styles.resumeText}>Resume</Text>
                              <Ionicons name="arrow-forward" size={12} color={colors.white} />
                            </View>
                          </View>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}

            <View style={styles.section}>
              <HomeSectionHeader
                icon="star"
                title="Featured MyCourses"
                subtitle="Popular with students like you"
                onSeeAll={() => navigation.navigate('MainTabs', { screen: 'MyCourses' })}
              />

              {loadingFeatured ? (
                <CourseCardSkeleton variant="featured" />
              ) : featuredMyCourses.length === 0 ? (
                <View style={styles.emptyState}>
                  <View style={styles.emptyIconContainer}>
                    <Ionicons name="school-outline" size={32} color={colors.primary} />
                  </View>
                  <Text style={styles.emptyStateText}>No featured courses available</Text>
                </View>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.horizontalScroll}>
                  <View style={styles.coursesRow}>
                    {featuredMyCourses.map((course) => (
                      <TouchableOpacity
                        key={course.id}
                        style={[styles.courseCard, isOfferLive(course) && styles.courseCardOffer]}
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('ViewCourse', { courseId: course.id })}
                        data-testid={`card-featured-course-${course.id}`}
                      >
                        <LinearGradient
                          colors={
                            isOfferLive(course)
                              ? ['#FDE68A', colors.offerLight, colors.offer, colors.offerDark]
                              : [colors.primary, '#5EEAD4']
                          }
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.cardStrip}
                        />
                        <View style={styles.cardMedia}>
                          {course.thumbnail_url && !course.thumbnail_url.startsWith('data:') ? (
                            <Image
                              source={{ uri: course.thumbnail_url }}
                              style={styles.courseImage}
                              resizeMode="cover"
                            />
                          ) : (
                            <LinearGradient
                              colors={['#DCFCE7', '#BBF7D0']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={[styles.courseImage, styles.courseImageCenter]}
                            >
                              <View style={styles.smallPlayIcon}>
                                <Ionicons name="play" size={18} color={colors.primary} />
                              </View>
                            </LinearGradient>
                          )}
                          {course.is_coming_soon ? (
                            <View style={[styles.mediaTag, styles.comingSoonBadge]}>
                              <Text style={styles.comingSoonText}>Coming Soon</Text>
                            </View>
                          ) : (!isOfferLive(course) && !!course.rating && course.rating >= 4.5 && (
                            <View style={[styles.mediaTag, styles.bestsellerBadge]}>
                              <Ionicons name="flame" size={10} color="#7C2D12" />
                              <Text style={styles.bestsellerText}>Bestseller</Text>
                            </View>
                          ))}
                        </View>
                        <View style={styles.cardInfo}>
                          <OfferBadge course={course} style={styles.cardOfferBadge} />
                          <Text style={styles.cardTitle} numberOfLines={2}>{course.name}</Text>
                          {course.short_description && (
                            <Text style={styles.cardDescription} numberOfLines={1}>
                              {course.short_description}
                            </Text>
                          )}
                          {!!course.rating && (
                            <View style={styles.ratingRow}>
                              <Ionicons name="star" size={12} color={colors.offer} />
                              <Text style={styles.ratingNumber}>{course.rating.toFixed(1)}</Text>
                              {!!course.review_count && (
                                <Text style={styles.reviewCount}>({course.review_count.toLocaleString()})</Text>
                              )}
                            </View>
                          )}
                          {isOfferLive(course) ? (
                            <View style={[styles.pricePanel, styles.pricePanelOffer]}>
                              <OfferPriceBlock course={course} price={course.price_inr} originalPrice={course.original_price_inr} size="sm" />
                            </View>
                          ) : (
                            <View style={[styles.pricePanel, styles.priceRow]}>
                              <Text style={styles.cardPrice}>{formatPrice(course.price_inr)}</Text>
                              <View style={styles.priceArrow}>
                                <Ionicons name="arrow-forward" size={14} color={colors.white} />
                              </View>
                            </View>
                          )}
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              )}
            </View>

            <View style={styles.bottomSpacer} />
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const CARD_WIDTH = Math.min(236, Math.round(width * 0.64));
const CARD_RADIUS = 20;

const cardShadow = {
  shadowColor: '#0F3D26',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 12,
  elevation: 3,
};

const styles = StyleSheet.create({
  homeOfferBanner: { marginHorizontal: spacing.md, marginTop: spacing.lg, marginBottom: spacing.xs },
  container: {
    flex: 1,
    backgroundColor: colors.offerGreen,
  },
  mainContent: {
    flex: 1,
    backgroundColor: '#F6F8F7',
    overflow: 'hidden',
  },
  mainContentInner: {
    flex: 1,
  },
  header: {
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.md,
    borderBottomLeftRadius: borderRadius.xl,
    borderBottomRightRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  headerGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 90,
    right: -50,
    top: -70,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: colors.white,
    fontSize: fontSize.lg + 2,
    fontFamily: fontFamily.bold,
  },
  greeting: {
    flex: 1,
  },
  greetingSubtext: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: fontSize.sm,
    fontFamily: fontFamily.medium,
  },
  greetingName: {
    color: colors.white,
    fontSize: fontSize.xl + 2,
    fontFamily: fontFamily.bold,
    letterSpacing: -0.3,
  },
  headerTagline: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: fontSize.sm + 1,
    fontFamily: fontFamily.regular,
    marginTop: spacing.sm,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.offer,
    borderWidth: 1.5,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notifBadgeText: {
    color: colors.offerInk,
    fontSize: 10,
    fontWeight: '800',
    lineHeight: 12,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingTop: spacing.xs,
  },
  section: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  horizontalScroll: {
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
  },
  coursesRow: {
    flexDirection: 'row',
    gap: spacing.sm + 4,
    paddingRight: spacing.xl,
    paddingBottom: spacing.sm + 4,
    paddingTop: 2,
  },
  courseCard: {
    width: CARD_WIDTH,
    backgroundColor: colors.white,
    borderRadius: CARD_RADIUS,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E3EAE6',
    ...cardShadow,
  },
  // Live-offer course: gold frame and a warm glow instead of the neutral card edge.
  courseCardOffer: {
    borderWidth: 1.5,
    borderColor: colors.offerLight,
    shadowColor: colors.offer,
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 6,
  },
  // Gradient header strip across the top of each featured card (gold while an offer is live, green otherwise).
  cardStrip: {
    height: 6,
    borderTopLeftRadius: CARD_RADIUS,
    borderTopRightRadius: CARD_RADIUS,
  },
  pricePanel: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md + 2,
    backgroundColor: '#F1F7F4',
  },
  pricePanelOffer: {
    backgroundColor: '#FFF8E6',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
  },
  enrolledCard: {
    width: Math.min(220, CARD_WIDTH),
  },
  cardMedia: {
    margin: 8,
    marginTop: 6,
    marginBottom: 0,
    height: Math.round(CARD_WIDTH * 0.52),
    borderRadius: borderRadius.md + 2,
    overflow: 'hidden',
    backgroundColor: '#E6F7EE',
  },
  courseImage: {
    width: '100%',
    height: '100%',
  },
  courseImageCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPlayIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaPlay: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaTag: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  cardInfo: {
    paddingHorizontal: spacing.sm + 6,
    paddingTop: spacing.sm + 4,
    paddingBottom: spacing.sm + 6,
  },
  cardOfferBadge: {
    marginBottom: 6,
  },
  cardTitle: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
    color: colors.gray900,
    lineHeight: 19,
    marginBottom: 3,
  },
  cardDescription: {
    fontSize: fontSize.sm,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 16,
    marginBottom: 6,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  ratingNumber: {
    fontSize: fontSize.sm,
    fontFamily: fontFamily.bold,
    color: colors.gray800,
  },
  reviewCount: {
    fontSize: fontSize.sm - 1,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  cardDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardPrice: {
    fontSize: fontSize.lg + 1,
    fontFamily: fontFamily.extraBold,
    color: colors.gray900,
    letterSpacing: -0.2,
  },
  priceArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  enrolledBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E6F7EE',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
  },
  enrolledBadgeText: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    color: colors.primaryDark,
  },
  resumeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
  },
  resumeText: {
    fontSize: 11,
    fontFamily: fontFamily.bold,
    color: colors.white,
  },
  bestsellerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  bestsellerText: {
    fontSize: 10,
    fontFamily: fontFamily.bold,
    color: '#7C2D12',
  },
  comingSoonBadge: {
    backgroundColor: '#E0F2FE',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
  },
  comingSoonText: {
    fontSize: 10,
    fontFamily: fontFamily.bold,
    color: '#0369A1',
  },
  emptyState: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E3EAE6',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    ...cardShadow,
  },
  emptyIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#E6F7EE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm + 4,
  },
  emptyStateText: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  bottomSpacer: {
    height: 100,
  },
});
