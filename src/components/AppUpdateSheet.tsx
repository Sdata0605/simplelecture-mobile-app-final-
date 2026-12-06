// Bottom sheet shown when a newer Android build has been published in app_releases. "Update now" opens the Play
// Store listing. The sheet is shown once every time the app is opened. Closing it (Later, outside tap, back button)
// hides it until the next app open; nothing is saved. Mandatory updates cannot be closed.
import { useCallback, useEffect, useState } from 'react';
import { AppState, AppStateStatus, Linking, Modal, Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, fontSize, spacing, borderRadius } from '../constants/theme';
import {
  AppRelease,
  PLAY_STORE_MARKET_URL,
  PLAY_STORE_URL,
  fetchLatestAndroidRelease,
  getInstalledVersionCode,
  isNewerThanInstalled,
} from '../services/appUpdate';

// One successful check per app open (process start). Cleared only when the app is killed and reopened.
let checkedThisLaunch = false;

export default function AppUpdateSheet() {
  const [release, setRelease] = useState<AppRelease | null>(null);

  const check = useCallback(async () => {
    if (checkedThisLaunch || Platform.OS !== 'android') return;
    const installed = getInstalledVersionCode();
    if (!installed) return;
    try {
      const latest = await fetchLatestAndroidRelease();
      checkedThisLaunch = true;
      if (latest && isNewerThanInstalled(latest, installed)) setRelease(latest);
    } catch {
      // Offline, slow, or the table does not exist yet: stay silent. A later foreground event retries.
    }
  }, []);

  useEffect(() => {
    void check();
    // If the first check failed (e.g. offline), try again when the app comes to the foreground.
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') void check();
    });
    return () => subscription.remove();
  }, [check]);

  if (!release) return null;

  const mandatory = release.is_mandatory;

  const close = () => {
    if (mandatory) return;
    setRelease(null);
  };

  const openStore = async () => {
    try {
      await Linking.openURL(release.store_url || PLAY_STORE_MARKET_URL);
    } catch {
      await Linking.openURL(PLAY_STORE_URL).catch(() => {});
    }
  };

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      // Android back button: closes an optional update, does nothing for a mandatory one.
      onRequestClose={close}
    >
      <View style={styles.root}>
        {/* Backdrop: tapping outside closes an optional update only. */}
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close update sheet" />
        <View style={styles.sheet} accessibilityRole="alert">
          <View style={styles.handle} />
          <View style={styles.iconWrap}>
            <Ionicons name="cloud-download-outline" size={30} color={colors.primary} />
          </View>
          <Text style={styles.title}>{release.title || 'Update available'}</Text>
          <Text style={styles.version}>
            Version {release.version_name || release.version_code} is now available
            {mandatory ? ' and is required to continue.' : '.'}
          </Text>
          {!!release.message && <Text style={styles.message}>{release.message}</Text>}

          <TouchableOpacity style={styles.primaryBtn} onPress={openStore} accessibilityRole="button">
            <Ionicons name="logo-google-playstore" size={18} color={colors.white} />
            <Text style={styles.primaryBtnText}>Update now</Text>
          </TouchableOpacity>

          {!mandatory && (
            <TouchableOpacity style={styles.secondaryBtn} onPress={close} accessibilityRole="button">
              <Text style={styles.secondaryBtnText}>Later</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    paddingTop: spacing.sm,
    alignItems: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(43, 189, 110, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
  },
  version: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  message: {
    fontSize: fontSize.md,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 22,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: borderRadius.lg,
    paddingVertical: 14,
    alignSelf: 'stretch',
    marginTop: spacing.lg,
  },
  primaryBtnText: {
    color: colors.white,
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingVertical: 12,
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  secondaryBtnText: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
});
