import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

/**
 * Whether the student may pick an existing photo from the gallery.
 *
 * Android 13 (API 33) and newer open the system photo picker, which needs no photo permission, so nothing is asked
 * and the app does not declare READ_MEDIA_IMAGES / READ_MEDIA_VIDEO (see app.json blockedPermissions). Older Android
 * versions still need the media library (storage) permission before the gallery opens.
 */
export async function ensureGalleryAccess(): Promise<boolean> {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) return true;
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  return perm.granted;
}
