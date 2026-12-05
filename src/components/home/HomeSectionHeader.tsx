import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, fontFamily, borderRadius } from '../../constants/theme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  onSeeAll?: () => void;
  seeAllLabel?: string;
};

/** Section heading used on Home: tinted icon tile, title + subtitle, and a "See all" pill. */
export default function HomeSectionHeader({ icon, title, subtitle, onSeeAll, seeAllLabel = 'See all' }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <View style={styles.iconTile}>
          <Ionicons name={icon} size={16} color={colors.primaryDark} />
        </View>
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {!!subtitle && <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text>}
        </View>
      </View>
      {!!onSeeAll && (
        <TouchableOpacity
          style={styles.seeAll}
          onPress={onSeeAll}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`${seeAllLabel}: ${title}`}
        >
          <Text style={styles.seeAllText}>{seeAllLabel}</Text>
          <Ionicons name="arrow-forward" size={14} color={colors.primaryDark} />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm + 4,
    gap: spacing.sm,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#E6F7EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: {
    flex: 1,
  },
  title: {
    fontSize: fontSize.lg + 1,
    fontFamily: fontFamily.bold,
    color: colors.gray900,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: fontSize.sm,
    fontFamily: fontFamily.regular,
    color: colors.textSecondary,
    marginTop: 1,
  },
  seeAll: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: borderRadius.full,
  },
  seeAllText: {
    fontSize: fontSize.sm + 1,
    fontFamily: fontFamily.semiBold,
    color: colors.primaryDark,
  },
});
