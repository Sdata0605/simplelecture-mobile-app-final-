// "Update available" check. The latest published Android build comes from the app_releases table (see
// supabase-migrations/app_releases.sql): publishing an update = inserting one row there after the new build is live
// on Google Play. Every failure is silent: no table, offline, or a slow server must never block the app.
import Constants from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';
import { fetchWithTimeout } from '../utils/fetchWithTimeout';

export const ANDROID_PACKAGE = 'com.edulearn.mobile';
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
export const PLAY_STORE_MARKET_URL = `market://details?id=${ANDROID_PACKAGE}`;

const DISMISSED_KEY = 'app_update_dismissed_version_code';

export interface AppRelease {
  version_code: number;
  version_name: string;
  title: string;
  message: string;
  is_mandatory: boolean;
  store_url: string | null;
}

/** versionCode of the build that is running (from app.json, baked in at build time). */
export function getInstalledVersionCode(): number | null {
  const code = Number(Constants.expoConfig?.android?.versionCode);
  return Number.isFinite(code) && code > 0 ? code : null;
}

/** Newest active Android release, or null when none is published. Throws on network/HTTP errors. */
export async function fetchLatestAndroidRelease(): Promise<AppRelease | null> {
  const url =
    `${SUPABASE_URL}/rest/v1/app_releases` +
    '?select=version_code,version_name,title,message,is_mandatory,store_url' +
    '&platform=eq.android&is_active=eq.true&order=version_code.desc&limit=1';
  const response = await fetchWithTimeout(url, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
  }, 8000);
  if (!response.ok) throw new Error(`app_releases ${response.status}`);
  const rows = (await response.json()) as AppRelease[];
  return rows[0] ?? null;
}

/** Whether a release should be shown: newer than the running build, and not already dismissed (optional only). */
export async function shouldShowRelease(release: AppRelease, installedVersionCode: number): Promise<boolean> {
  if (release.version_code <= installedVersionCode) return false;
  if (release.is_mandatory) return true;
  return (await getDismissedVersionCode()) < release.version_code;
}

export async function getDismissedVersionCode(): Promise<number> {
  try {
    return Number((await AsyncStorage.getItem(DISMISSED_KEY)) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/** Remember that the student closed the sheet for this version, so it stays closed until a newer one is published. */
export async function dismissRelease(versionCode: number): Promise<void> {
  try {
    await AsyncStorage.setItem(DISMISSED_KEY, String(versionCode));
  } catch {
    // Not persisted: the sheet may show again next launch. Acceptable.
  }
}
