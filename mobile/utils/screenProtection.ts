import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

/**
 * Prevents screenshots and screen recording while `active` is true (used for
 * View Once / View Twice photos, videos, and streaks).
 * Safely degrades if the native `expo-screen-capture` module is not yet linked.
 */
export function usePreventScreenCapture(
  active: boolean,
  options?: { warnOnScreenshot?: boolean; tag?: string },
) {
  const warnOnScreenshot = options?.warnOnScreenshot ?? true;
  const tag = options?.tag ?? 'minichat-ephemeral';

  useEffect(() => {
    if (!active || Platform.OS === 'web') return;

    // Check native module availability first so Metro/Expo never throws a RedBox
    // when running against an older dev-client build without ExpoScreenCapture linked.
    if (!requireOptionalNativeModule('ExpoScreenCapture')) return;

    let ScreenCapture: any = null;
    try {
      ScreenCapture = require('expo-screen-capture');
    } catch {
      return;
    }
    if (!ScreenCapture) return;

    let subscription: { remove?: () => void } | null = null;
    let mounted = true;

    void (async () => {
      try {
        await ScreenCapture.preventScreenCaptureAsync?.(tag);
      } catch {
        // Ignore if unsupported on simulator or older native build
      }
      if (!mounted || !warnOnScreenshot) return;
      try {
        subscription = ScreenCapture.addScreenshotListener?.(() => {
          Alert.alert(
            'Screenshot Blocked',
            'Screenshots are restricted for View Once & Streak media to protect privacy.',
          );
        });
      } catch {
        // Ignore listener errors
      }
    })();

    return () => {
      mounted = false;
      try {
        subscription?.remove?.();
      } catch {}
      try {
        void ScreenCapture.allowScreenCaptureAsync?.(tag);
      } catch {}
    };
  }, [active, warnOnScreenshot, tag]);
}
