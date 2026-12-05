import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import * as ScreenCapture from 'expo-screen-capture';

// Reference count so that moving from one secure screen to another never
// re-enables capture in between (the old screen's cleanup runs after the new
// screen's focus effect on some navigations).
let secureCount = 0;

function acquire(): void {
  secureCount += 1;
  if (secureCount === 1) {
    ScreenCapture.preventScreenCaptureAsync().catch(() => {});
  }
}

function release(): void {
  secureCount = Math.max(0, secureCount - 1);
  if (secureCount === 0) {
    ScreenCapture.allowScreenCaptureAsync().catch(() => {});
  }
}

/**
 * Blocks screenshots and screen recording while the calling screen is focused.
 * Android: enforced by the OS (FLAG_SECURE; the window is also blank in the
 * recents view), so screenshots and screen recording are blocked.
 * iOS: screenshots cannot be prevented (OS limitation, per expo-screen-capture
 * docs). Do not rely on this hook for iOS.
 */
export function useSecureScreen(): void {
  useFocusEffect(
    useCallback(() => {
      acquire();
      return () => release();
    }, []),
  );
}
