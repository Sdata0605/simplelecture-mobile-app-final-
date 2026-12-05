import { ReactNode } from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, fontSize, fontFamily, borderRadius } from '../../constants/theme';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  children: ReactNode;
  /** Render the body flush (no white card), e.g. for horizontal carousels. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A titled block on the course page: icon tile + heading, body inside a soft white card. */
export default function CourseSection({ icon, title, children, bare, style }: Props) {
  return (
    <View style={[styles.section, style]}>
      <View style={styles.header}>
        <View style={styles.iconTile}>
          <Ionicons name={icon} size={16} color={colors.primaryDark} />
        </View>
        <Text style={styles.title}>{title}</Text>
      </View>
      {bare ? children : <View style={styles.card}>{children}</View>}
    </View>
  );
}

export const courseCardShadow = {
  shadowColor: '#0F3D26',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.07,
  shadowRadius: 10,
  elevation: 2,
};

const styles = StyleSheet.create({
  section: {
    marginBottom: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.sm + 2,
  },
  iconTile: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: '#E6F7EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: fontSize.lg + 1,
    fontFamily: fontFamily.bold,
    color: colors.gray900,
    letterSpacing: -0.2,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E3EAE6',
    padding: spacing.md,
    ...courseCardShadow,
  },
});
