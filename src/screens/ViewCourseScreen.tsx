import { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, fontSize, borderRadius, fontFamily } from '../constants/theme';
import { supabase, ExploreCourse, CourseSubjectItem } from '../services/supabase';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import { useCourseFreeAccess, useCourseFreePreviewLimits } from '../hooks/useCourseFreeAccess';
import FreePreviewCard from '../components/course/FreePreviewCard';
import CourseSection, { courseCardShadow } from '../components/course/CourseSection';
import { OfferBadge, OfferBanner, OfferPriceBlock, AboutTheBatch } from '../components/offers/OfferComponents';
import { isOfferLive } from '../lib/offers';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ViewCourseRouteProp = RouteProp<RootStackParamList, 'ViewCourse'>;

export default function ViewCourseScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ViewCourseRouteProp>();
  const { courseId } = route.params;
  const { addToCart, isInCart } = useCart();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();

  const [course, setCourse] = useState<ExploreCourse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null);
  const [addedToCart, setAddedToCart] = useState(false);
  const [isEnrolled, setIsEnrolled] = useState(false);

  const { freeChapterCount } = useCourseFreeAccess(courseId);
  const { aiLimit, doubtsLimit } = useCourseFreePreviewLimits(courseId);

  useEffect(() => {
    fetchCourseDetails();
    checkEnrollment();
  }, [courseId, user?.id]);

  const fetchCourseDetails = async () => {
    setIsLoading(true);
    setError(null);
    const result = await supabase.getCourseDetails(courseId);
    if (result.success && result.course) {
      setCourse(result.course);
    } else {
      setError(result.error || 'Failed to load course details');
    }
    setIsLoading(false);
  };

  const checkEnrollment = async () => {
    if (!user?.id) {
      setIsEnrolled(false);
      return;
    }
    const result = await supabase.getEnrolledCourses(user.id);
    if (result.success && result.enrollments) {
      const enrolled = result.enrollments.some((e: any) => e.course_id === courseId);
      setIsEnrolled(enrolled);
    } else {
      setIsEnrolled(false);
    }
  };

  const handleStartLearning = () => {
    navigation.navigate('LearningPath', { courseId });
  };

  const handleFreePreview = async () => {
    if (!course) return;
    const result = await supabase.getCourseSubjects(courseId);
    if (result.success && result.subjects && result.subjects.length > 0) {
      navigation.navigate('LearningPath', {
        courseId,
        courseName: course.name,
        isPreview: true,
        previewAiLimit: aiLimit ?? 3,
        previewDoubtsLimit: doubtsLimit ?? 3,
      });
    } else {
      Alert.alert('Not Available', 'No content found for this course yet.');
    }
  };

  const formatPrice = (price: number | null) => {
    if (price === null) return 'Free';
    return `₹${price.toLocaleString('en-IN')}`;
  };

  const getDiscountPercent = (original: number | null, current: number | null) => {
    if (!original || !current || original <= current) return null;
    return Math.round(((original - current) / original) * 100);
  };

  const handleAddToCart = () => {
    if (!course) return;
    if (course.is_coming_soon) return;
    
    if (isInCart(course.id)) {
      Alert.alert('Already in Cart', 'This course is already in your cart.');
      return;
    }
    
    addToCart({
      id: course.id,
      name: course.name,
      price: course.price_inr || 0,
      originalPrice: course.original_price_inr || undefined,
      offer_active: course.offer_active,
      offer_content: course.offer_content,
      thumbnail_url: course.thumbnail_url,
    });
    
    setAddedToCart(true);
    Alert.alert('Added to Cart', `${course.name} has been added to your cart.`, [
      { text: 'Continue Shopping', style: 'cancel' },
      { text: 'Go to Cart', onPress: () => navigation.navigate('Cart', {}) },
    ]);
  };

  const handleBuyNow = () => {
    if (!course) return;
    if (course.is_coming_soon) return;
    
    if (!isInCart(course.id)) {
      addToCart({
        id: course.id,
        name: course.name,
        price: course.price_inr || 0,
        originalPrice: course.original_price_inr || undefined,
        offer_active: course.offer_active,
        offer_content: course.offer_content,
        thumbnail_url: course.thumbnail_url,
      });
    }
    
    navigation.navigate('Cart', {});
  };

  const handleSubjectPress = (subject: CourseSubjectItem) => {
    navigation.navigate('Curriculum', {
      subjectId: subject.id,
      subjectName: subject.name,
    });
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading course details...</Text>
      </View>
    );
  }

  if (error || !course) {
    return (
      <View style={styles.errorContainer}>
        <View style={styles.errorIconContainer}>
          <Ionicons name="alert-circle" size={40} color="#EF4444" />
        </View>
        <Text style={styles.errorText}>{error || 'Course not found'}</Text>
        <TouchableOpacity onPress={fetchCourseDetails}>
          <LinearGradient colors={[colors.primary, '#4ADE80']} style={styles.retryButton}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </LinearGradient>
        </TouchableOpacity>
        <TouchableOpacity style={styles.backLink} onPress={() => navigation.goBack()}>
          <Text style={styles.backLinkText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const discount = getDiscountPercent(course.original_price_inr, course.price_inr);
  const hasStrikePrice = !!course.original_price_inr && course.original_price_inr > (course.price_inr || 0);

  return (
    <View style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View style={[styles.headerImageContainer, { height: HERO_HEIGHT + insets.top }]}>
          {course.thumbnail_url && !course.thumbnail_url.startsWith('data:') ? (
            <Image source={{ uri: course.thumbnail_url }} style={styles.headerImage} resizeMode="cover" />
          ) : (
            <LinearGradient
              colors={[colors.offerGreen, colors.primaryDark, colors.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.headerImage}
            >
              <View style={styles.placeholderIcon}>
                <Ionicons name="book" size={32} color={colors.white} />
              </View>
            </LinearGradient>
          )}

          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)', 'rgba(6,43,30,0.92)']}
            locations={[0, 0.35, 1]}
            style={styles.headerOverlayFull}
          />

          <TouchableOpacity
            style={[styles.backButton, { top: insets.top + spacing.sm }]}
            onPress={() => navigation.goBack()}
            data-testid="button-back"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color={colors.white} />
          </TouchableOpacity>

          {!!discount && (
            <View style={[styles.discountBadge, { top: insets.top + spacing.sm + 9 }]}>
              <Ionicons name="pricetag" size={11} color={colors.offerInk} />
              <Text style={styles.discountText}>{discount}% OFF</Text>
            </View>
          )}

          <View style={styles.headerTitleOverlay}>
            {isOfferLive(course) && <OfferBadge course={course} style={styles.heroOfferBadge} />}
            <Text style={styles.headerTitle} numberOfLines={2}>{course.name}</Text>
            <View style={styles.headerStatsRow}>
              {!!course.rating && (
                <View style={styles.headerStatItem}>
                  <Ionicons name="star" size={12} color={colors.offerLight} />
                  <Text style={styles.headerStatText}>{course.rating.toFixed(1)}</Text>
                </View>
              )}
              {!!course.student_count && (
                <View style={styles.headerStatItem}>
                  <Ionicons name="people" size={12} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.headerStatText}>{course.student_count.toLocaleString()}</Text>
                </View>
              )}
              {!!course.duration_months && (
                <View style={styles.headerStatItem}>
                  <Ionicons name="time" size={12} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.headerStatText}>{course.duration_months}mo</Text>
                </View>
              )}
            </View>
          </View>
        </View>

        <View style={styles.content}>
          <View style={styles.compactInfoRow}>
            <View style={styles.badgesRow}>
              {course.categories && course.categories.length > 0 && course.categories.map((cat, index) => (
                <View key={`cat-${index}`} style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>{cat.name}</Text>
                </View>
              ))}
              {course.subjects && course.subjects.length > 0 && course.subjects.slice(0, 3).map((subject, index) => (
                <View key={`sub-${index}`} style={styles.subjectBadge}>
                  <Text style={styles.subjectBadgeText}>{subject.name}</Text>
                </View>
              ))}
              {course.subjects && course.subjects.length > 3 && (
                <View style={styles.subjectBadge}>
                  <Text style={styles.subjectBadgeText}>+{course.subjects.length - 3}</Text>
                </View>
              )}
            </View>
          </View>

          {isOfferLive(course) && (
            <OfferBanner
              course={course}
              price={course.price_inr}
              originalPrice={course.original_price_inr}
              onPress={isEnrolled ? handleStartLearning : handleBuyNow}
              style={styles.offerBannerCompact}
            />
          )}

          <View style={styles.priceCard}>
            {isEnrolled ? (
              <TouchableOpacity onPress={handleStartLearning} data-testid="button-start-learning">
                <LinearGradient
                  colors={[colors.primaryDark, colors.primary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.startLearningButton}
                >
                  <Ionicons name="play-circle" size={20} color={colors.white} />
                  <Text style={styles.startLearningText}>Start Learning</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.white} />
                </LinearGradient>
              </TouchableOpacity>
            ) : course.is_coming_soon ? (
              <View style={styles.comingSoonRow}>
                <Ionicons name="time-outline" size={20} color={colors.primaryDark} />
                <Text style={styles.comingSoonLabel}>Coming Soon</Text>
              </View>
            ) : (
              <View style={styles.compactPriceRow}>
                {isOfferLive(course) ? (
                  <View style={styles.priceBlockWrap}>
                    <OfferPriceBlock course={course} price={course.price_inr} originalPrice={course.original_price_inr} size="md" />
                  </View>
                ) : (
                  <View style={styles.priceBlockWrap}>
                    <Text style={styles.priceLabel}>Course fee</Text>
                    <View style={styles.priceLeft}>
                      <Text style={styles.price}>{formatPrice(course.price_inr)}</Text>
                      {hasStrikePrice && (
                        <Text style={styles.originalPrice}>{formatPrice(course.original_price_inr)}</Text>
                      )}
                    </View>
                  </View>
                )}
                <View style={styles.compactButtons}>
                  <TouchableOpacity
                    onPress={handleAddToCart}
                    style={[styles.compactCartButton, isInCart(course.id) && styles.addToCartButtonDisabled]}
                    data-testid="button-add-to-cart"
                    accessibilityLabel={isInCart(course.id) ? 'In cart' : 'Add to cart'}
                  >
                    <Ionicons name={isInCart(course.id) ? "checkmark-circle" : "cart-outline"} size={20} color={isInCart(course.id) ? "#10B981" : colors.primaryDark} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={handleBuyNow} data-testid="button-buy-now">
                    <LinearGradient
                      colors={[colors.primaryDark, colors.primary]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.compactBuyButton}
                    >
                      <Text style={styles.buyNowButtonText}>Buy Now</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {freeChapterCount > 0 && (
            <View style={styles.freePreviewWrap}>
              <FreePreviewCard
                courseId={courseId}
                courseSlug={course.slug}
                chapterCount={freeChapterCount}
                onPress={handleFreePreview}
              />
            </View>
          )}

          {isOfferLive(course) && (
            <View style={styles.batchSection}>
              <AboutTheBatch course={course} />
            </View>
          )}

          {course.short_description && (
            <CourseSection icon="document-text" title="About This Course">
              <Text style={styles.description}>{course.short_description}</Text>
              {course.detailed_description && course.detailed_description !== course.short_description && (
                <Text style={styles.descriptionFull}>{course.detailed_description}</Text>
              )}
            </CourseSection>
          )}

          {course.what_you_learn && course.what_you_learn.length > 0 && (
            <CourseSection icon="checkmark-circle" title="What You'll Learn">
              <View style={styles.featuresList}>
                {course.what_you_learn.map((item, index) => (
                  <View key={index} style={styles.featureItem}>
                    <View style={styles.featureCheck}>
                      <Ionicons name="checkmark" size={13} color={colors.primaryDark} />
                    </View>
                    <Text style={styles.featureText}>{item}</Text>
                  </View>
                ))}
              </View>
            </CourseSection>
          )}

          {(() => {
            const includes = (course.course_includes ?? [])
              .map((item) =>
                typeof item === 'string' ? item : item?.text ?? item?.label ?? ''
              )
              .map((text) => (typeof text === 'string' ? text.trim() : ''))
              .filter((text) => text.length > 0);

            if (includes.length === 0) return null;

            return (
              <CourseSection icon="gift" title="What's Included">
                <View style={styles.featuresList}>
                  {includes.map((text, index) => (
                    <View key={index} style={styles.featureItem}>
                      <View style={styles.featureCheck}>
                        <Ionicons name="checkmark" size={13} color={colors.primaryDark} />
                      </View>
                      <Text style={styles.featureText}>{text}</Text>
                    </View>
                  ))}
                </View>
              </CourseSection>
            );
          })()}

          {course.instructor_name && (
            <CourseSection icon="school" title="Instructor">
              <View style={styles.instructorCard}>
                {course.instructor_avatar_url ? (
                  <Image
                    source={{ uri: course.instructor_avatar_url }}
                    style={styles.instructorAvatar}
                  />
                ) : (
                  <LinearGradient
                    colors={[colors.primaryDark, colors.primary]}
                    style={styles.instructorAvatarPlaceholder}
                  >
                    <Text style={styles.instructorInitial}>
                      {course.instructor_name.charAt(0).toUpperCase()}
                    </Text>
                  </LinearGradient>
                )}
                <View style={styles.instructorInfo}>
                  <Text style={styles.instructorName}>{course.instructor_name}</Text>
                  {course.instructor_bio && (
                    <Text style={styles.instructorSpec}>{course.instructor_bio}</Text>
                  )}
                </View>
              </View>
            </CourseSection>
          )}

          {course.categories && course.categories.length > 0 && (
            <CourseSection icon="pricetags" title="Categories">
              <View style={styles.categoriesList}>
                {course.categories.map((cat, index) => (
                  <View key={index} style={styles.categoryChip}>
                    <Text style={styles.categoryText}>{cat.name}</Text>
                  </View>
                ))}
              </View>
            </CourseSection>
          )}

          {course.subjects && course.subjects.length > 0 && (
            <CourseSection icon="library" title="Subjects You'll Master" bare>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.subjectsScroll}
                contentContainerStyle={styles.subjectsScrollContent}
              >
                {course.subjects.map((subject, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.subjectCard}
                    activeOpacity={0.8}
                    onPress={() => handleSubjectPress(subject)}
                    data-testid={`subject-card-${subject.slug}`}
                  >
                    {subject.thumbnail_url ? (
                      <Image source={{ uri: subject.thumbnail_url }} style={styles.subjectThumbnail} />
                    ) : (
                      <View style={styles.subjectThumbnailPlaceholder}>
                        <Ionicons name="book" size={24} color={colors.primary} />
                      </View>
                    )}
                    <View style={styles.subjectNameRow}>
                      <Text style={styles.subjectName} numberOfLines={2}>{subject.name}</Text>
                      <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </CourseSection>
          )}

          <CourseSection icon="star" title="Course Features" bare>
            <View style={styles.featuresGrid}>
              {COURSE_FEATURES.map((f) => (
                <View key={f.title} style={styles.featureCard}>
                  <View style={styles.featureIconContainer}>
                    <Ionicons name={f.icon} size={20} color={colors.primaryDark} />
                  </View>
                  <Text style={styles.featureCardTitle}>{f.title}</Text>
                  <Text style={styles.featureCardDesc}>{f.desc}</Text>
                </View>
              ))}
            </View>
          </CourseSection>

          {course.faqs && course.faqs.length > 0 && (
            <CourseSection icon="help-circle" title="Frequently Asked Questions" bare>
              <View style={styles.faqList}>
                {course.faqs.map((faq) => (
                  <TouchableOpacity
                    key={faq.id}
                    style={[styles.faqItem, expandedFaq === faq.id && styles.faqItemOpen]}
                    onPress={() => setExpandedFaq(expandedFaq === faq.id ? null : faq.id)}
                    activeOpacity={0.7}
                    data-testid={`faq-${faq.id}`}
                  >
                    <View style={styles.faqQuestion}>
                      <Text style={styles.faqQuestionText}>{faq.question}</Text>
                      <View style={styles.faqChevron}>
                        <Ionicons
                          name={expandedFaq === faq.id ? 'chevron-up' : 'chevron-down'}
                          size={16}
                          color={colors.primaryDark}
                        />
                      </View>
                    </View>
                    {expandedFaq === faq.id && (
                      <Text style={styles.faqAnswer}>{faq.answer}</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </CourseSection>
          )}

          <View style={[styles.bottomSpacer, { height: 110 + insets.bottom }]} />
        </View>
      </ScrollView>

      <View style={[styles.floatingFooter, { paddingBottom: Math.max(insets.bottom, spacing.sm) + spacing.sm }]}>
        {isEnrolled ? (
          <TouchableOpacity onPress={handleStartLearning} style={{ flex: 1 }} data-testid="button-start-learning-footer">
            <LinearGradient
              colors={[colors.primaryDark, colors.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.footerStartLearningGradient}
            >
              <Ionicons name="play-circle" size={22} color={colors.white} />
              <Text style={styles.footerBuyText}>Start Learning</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
        ) : course.is_coming_soon ? (
          <View style={styles.footerComingSoon}>
            <Ionicons name="time-outline" size={22} color={colors.primaryDark} />
            <Text style={styles.footerComingSoonText}>Coming Soon</Text>
          </View>
        ) : (
          <>
            <View style={styles.footerPrice}>
              <Text style={styles.footerPriceLabel} numberOfLines={1}>{isOfferLive(course) ? 'Offer total · incl. GST' : 'Total'}</Text>
              <View style={styles.footerPriceValueRow}>
                <Text style={styles.footerPriceValue} numberOfLines={1}>{formatPrice(course.price_inr)}</Text>
                {hasStrikePrice && (
                  <Text style={styles.footerOriginalPrice} numberOfLines={1}>{formatPrice(course.original_price_inr)}</Text>
                )}
              </View>
            </View>
            <View style={styles.footerButtons}>
              <TouchableOpacity
                onPress={handleAddToCart}
                style={[styles.footerAddToCartButton, isInCart(course.id) && styles.addToCartButtonDisabled]}
                data-testid="button-add-to-cart-footer"
                accessibilityLabel={isInCart(course.id) ? 'In cart' : 'Add to cart'}
              >
                <Ionicons name={isInCart(course.id) ? "checkmark-circle" : "cart-outline"} size={20} color={isInCart(course.id) ? "#10B981" : colors.primaryDark} />
              </TouchableOpacity>
              <TouchableOpacity onPress={handleBuyNow} style={styles.footerBuyButton} data-testid="button-buy-now-footer">
                <LinearGradient
                  colors={[colors.primaryDark, colors.primary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.footerBuyGradient}
                >
                  <Text style={styles.footerBuyText}>Buy Now</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.white} />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const HERO_HEIGHT = 250;

const COURSE_FEATURES: { icon: keyof typeof Ionicons.glyphMap; title: string; desc: string }[] = [
  { icon: 'videocam', title: 'Video Lectures', desc: 'HD quality lessons' },
  { icon: 'clipboard', title: 'Practice Tests', desc: 'Regular mock exams' },
  { icon: 'document-text', title: 'Study Material', desc: 'Comprehensive notes' },
  { icon: 'chatbubbles', title: 'Doubt Support', desc: 'Expert assistance' },
  { icon: 'analytics', title: 'Progress Tracking', desc: 'Performance insights' },
  { icon: 'trophy', title: 'Certification', desc: 'Course completion' },
];

const SURFACE = '#F6F8F7';
const CARD_BORDER = '#E3EAE6';
const TINT = '#E6F7EE';

const styles = StyleSheet.create({
  heroOfferBadge: { marginBottom: 8 },
  offerBannerCompact: { marginBottom: spacing.sm + 4 },
  batchSection: { paddingVertical: spacing.sm, marginBottom: spacing.sm },
  freePreviewWrap: { marginHorizontal: -spacing.md, marginBottom: spacing.sm },
  container: {
    flex: 1,
    backgroundColor: SURFACE,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SURFACE,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: fontSize.md,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SURFACE,
    padding: spacing.xl,
  },
  errorIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 28,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  errorText: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.medium,
    color: '#B91C1C',
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  retryButton: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    borderRadius: borderRadius.full,
  },
  retryButtonText: {
    color: colors.white,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.md,
  },
  backLink: {
    marginTop: spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  backLinkText: {
    color: colors.primaryDark,
    fontFamily: fontFamily.semiBold,
  },
  headerImageContainer: {
    position: 'relative',
    backgroundColor: colors.offerGreenDeep,
  },
  headerImage: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerOverlayFull: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  backButton: {
    position: 'absolute',
    left: spacing.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  discountBadge: {
    position: 'absolute',
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.offer,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
  },
  discountText: {
    fontSize: 12,
    fontFamily: fontFamily.extraBold,
    color: colors.offerInk,
  },
  headerTitleOverlay: {
    position: 'absolute',
    bottom: spacing.lg + 12,
    left: spacing.md,
    right: spacing.md,
  },
  headerTitle: {
    fontSize: 23,
    fontFamily: fontFamily.extraBold,
    color: colors.white,
    lineHeight: 29,
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  headerStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.sm + 2,
  },
  headerStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.3)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
  },
  headerStatText: {
    fontSize: 12,
    fontFamily: fontFamily.semiBold,
    color: colors.white,
  },
  content: {
    marginTop: -spacing.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md + 4,
    backgroundColor: SURFACE,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
  },
  compactInfoRow: {
    marginBottom: spacing.md,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroBadge: {
    backgroundColor: colors.offerGreen,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
  },
  heroBadgeText: {
    fontSize: 12,
    fontFamily: fontFamily.semiBold,
    color: colors.white,
  },
  subjectBadge: {
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: CARD_BORDER,
  },
  subjectBadgeText: {
    fontSize: 12,
    fontFamily: fontFamily.medium,
    color: colors.gray700,
  },
  priceCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: CARD_BORDER,
    padding: spacing.sm + 6,
    marginBottom: spacing.md,
    ...courseCardShadow,
  },
  comingSoonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TINT,
    borderRadius: borderRadius.md,
    minHeight: 48,
  },
  comingSoonLabel: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
    color: colors.primaryDark,
  },
  footerComingSoon: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: TINT,
    borderRadius: borderRadius.full,
    minHeight: 52,
  },
  footerComingSoonText: {
    fontSize: fontSize.lg,
    fontFamily: fontFamily.bold,
    color: colors.primaryDark,
  },
  compactPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  priceBlockWrap: {
    flex: 1,
    flexShrink: 1,
  },
  priceLabel: {
    fontSize: 11,
    fontFamily: fontFamily.semiBold,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  priceLeft: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: 8,
  },
  price: {
    fontSize: 22,
    fontFamily: fontFamily.extraBold,
    color: colors.gray900,
    letterSpacing: -0.3,
  },
  originalPrice: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.medium,
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  compactButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compactCartButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: TINT,
  },
  compactBuyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
  },
  addToCartButtonDisabled: {
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
  },
  startLearningButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: borderRadius.full,
  },
  startLearningText: {
    fontSize: fontSize.md + 1,
    fontFamily: fontFamily.bold,
    color: colors.white,
  },
  buyNowButtonText: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
    color: colors.white,
  },
  description: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.regular,
    color: colors.gray700,
    lineHeight: 22,
  },
  descriptionFull: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 22,
    marginTop: spacing.sm + 2,
  },
  featuresList: {
    gap: spacing.sm + 4,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  featureCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: TINT,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  featureText: {
    flex: 1,
    fontSize: fontSize.md,
    fontFamily: fontFamily.regular,
    color: colors.gray800,
    lineHeight: 21,
  },
  instructorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  instructorAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: TINT,
  },
  instructorAvatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  instructorInitial: {
    fontSize: fontSize.xl,
    fontFamily: fontFamily.bold,
    color: colors.white,
  },
  instructorInfo: {
    flex: 1,
  },
  instructorName: {
    fontSize: fontSize.lg,
    fontFamily: fontFamily.bold,
    color: colors.gray900,
  },
  instructorSpec: {
    fontSize: fontSize.sm + 1,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    lineHeight: 18,
    marginTop: 3,
  },
  categoriesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  categoryChip: {
    backgroundColor: TINT,
    paddingHorizontal: spacing.sm + 6,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
  },
  categoryText: {
    fontSize: fontSize.sm + 1,
    fontFamily: fontFamily.semiBold,
    color: colors.offerGreen,
  },
  subjectsScroll: {
    marginHorizontal: -spacing.md,
  },
  subjectsScrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    paddingTop: 2,
    gap: spacing.sm + 4,
  },
  subjectCard: {
    width: 136,
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: CARD_BORDER,
    overflow: 'hidden',
    ...courseCardShadow,
  },
  subjectThumbnail: {
    width: '100%',
    height: 84,
    backgroundColor: TINT,
  },
  subjectThumbnailPlaceholder: {
    width: '100%',
    height: 84,
    backgroundColor: TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subjectNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 10,
    minHeight: 48,
  },
  subjectName: {
    flex: 1,
    fontSize: fontSize.sm + 1,
    fontFamily: fontFamily.semiBold,
    color: colors.gray900,
    lineHeight: 17,
  },
  featuresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: spacing.sm + 2,
  },
  featureCard: {
    width: '48.5%',
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: CARD_BORDER,
    padding: spacing.sm + 6,
    ...courseCardShadow,
  },
  featureIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: TINT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm + 2,
  },
  featureCardTitle: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
    color: colors.gray900,
    marginBottom: 2,
  },
  featureCardDesc: {
    fontSize: fontSize.sm,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
  },
  faqList: {
    gap: spacing.sm,
  },
  faqItem: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: CARD_BORDER,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 6,
    minHeight: 52,
    justifyContent: 'center',
  },
  faqItemOpen: {
    borderColor: 'rgba(43,189,110,0.45)',
  },
  faqQuestion: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  faqQuestionText: {
    flex: 1,
    fontSize: fontSize.md,
    fontFamily: fontFamily.semiBold,
    color: colors.gray900,
    lineHeight: 20,
  },
  faqChevron: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faqAnswer: {
    fontSize: fontSize.md,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 21,
  },
  bottomSpacer: {
    height: 110,
  },
  floatingFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 4,
    borderTopLeftRadius: borderRadius.lg + 4,
    borderTopRightRadius: borderRadius.lg + 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: CARD_BORDER,
    shadowColor: '#0F3D26',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 16,
  },
  footerPrice: {
    flex: 1,
  },
  footerPriceLabel: {
    fontSize: 11,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  footerPriceValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  footerPriceValue: {
    fontSize: fontSize.xl + 2,
    fontFamily: fontFamily.extraBold,
    color: colors.gray900,
    letterSpacing: -0.3,
  },
  footerOriginalPrice: {
    flexShrink: 1,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.medium,
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  footerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    width: 180,
  },
  footerAddToCartButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    backgroundColor: TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBuyButton: {
    flex: 1,
  },
  footerBuyGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 52,
    borderRadius: 26,
  },
  footerStartLearningGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 26,
    gap: 8,
  },
  footerBuyText: {
    fontSize: fontSize.md + 1,
    fontFamily: fontFamily.bold,
    color: colors.white,
  },
});
