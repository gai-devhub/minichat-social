import { useColorScheme } from 'react-native';
import colors from '@/constants/colors';
import { useThemePreference } from '@/context/theme-context';
import { getFontFamilyById, getFontBoldFamilyById } from '@/hooks/useFonts';

/**
 * Returns the design tokens for the current color scheme.
 *
 * The returned object contains all color tokens for the active palette
 * plus scheme-independent values like `radius`.
 *
 * Falls back to the light palette when no dark key is defined in
 * constants/colors.ts (the scaffold ships light-only by default).
 * When a sibling web artifact's dark tokens are synced into a `dark`
 * key, this hook will automatically switch palettes based on the
 * device's appearance setting.
 */
export function useColors() {
  const scheme = useColorScheme();
  const {
    theme,
    accentColor,
    chatFont = 'inter',
    systemFont = 'inter',
    chatBackground = '',
    trueBlackOled = false,
    compactBubbles = false,
    compactUi = false,
    systemPrefs,
  } = useThemePreference();
  const resolvedScheme = theme === 'system' ? scheme : theme;
  const basePalette =
    resolvedScheme === 'dark' && 'dark' in colors
      ? colors.dark
      : colors.light;
  const oledPalette =
    resolvedScheme === 'dark' && trueBlackOled
      ? {
          ...basePalette,
          background: '#000000',
          card: '#080a0c',
          secondary: '#0f1317',
          muted: '#0b0e12',
          border: '#1c2228',
          input: '#1c2228',
          canvas: '#000000',
          canvasBackground: '#000000',
        }
      : basePalette;
  const palette = systemPrefs?.highContrast
    ? resolvedScheme === 'dark'
      ? {
          ...oledPalette,
          text: '#ffffff',
          foreground: '#ffffff',
          cardForeground: '#ffffff',
          mutedForeground: '#e2e8f0',
          border: 'rgba(255, 255, 255, 0.22)',
          input: 'rgba(255, 255, 255, 0.45)',
        }
      : {
          ...oledPalette,
          text: '#000000',
          foreground: '#000000',
          cardForeground: '#000000',
          mutedForeground: '#1f2937',
          border: 'rgba(0, 0, 0, 0.18)',
          input: 'rgba(0, 0, 0, 0.45)',
        }
    : oledPalette;
  return {
    ...palette,
    primary: accentColor || palette.primary,
    tint: accentColor || palette.tint,
    accentColor: accentColor || palette.primary,
    radius: colors.radius,
    scheme: resolvedScheme ?? 'light',
    chatFont,
    chatFontFamily: getFontFamilyById(chatFont),
    chatFontFamilyBold: getFontBoldFamilyById(chatFont),
    systemFont,
    systemFontFamily: getFontFamilyById(systemFont),
    systemFontFamilyBold: getFontBoldFamilyById(systemFont),
    chatBackground,
    chatBubbleStyle: systemPrefs?.chatBubbleStyle ?? 'line',
    chatTickStyle: systemPrefs?.chatTickStyle ?? 'classic',
    chatFontSize: systemPrefs?.chatFontSize ?? 15,
    trueBlackOled,
    compactBubbles,
    compactUi,
    highContrast: Boolean(systemPrefs?.highContrast),
    reduceMotion: Boolean(systemPrefs?.reduceMotion),
    autoPlayMedia: systemPrefs?.autoPlayMedia ?? true,
    hapticsEnabled: systemPrefs?.hapticsEnabled ?? true,
    audioFeedback: Boolean(systemPrefs?.audioFeedback),
  };
}
