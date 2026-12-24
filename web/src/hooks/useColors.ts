import { useTheme } from '../lib/ThemeContext';
import { getFontBoldFamilyById, getFontFamilyById } from './useFonts';

const LIGHT_PALETTE = {
  background: '#faf8f5',
  foreground: '#11202a',
  card: '#ffffff',
  cardForeground: '#11202a',
  secondary: '#ede8df',
  muted: '#f3efe8',
  mutedForeground: '#5e6b73',
  border: 'rgba(17, 32, 42, 0.1)',
  primary: '#f05a47',
  tint: '#f05a47',
};

const DARK_PALETTE = {
  background: '#0d171c',
  foreground: '#f7f5f1',
  card: '#13222a',
  cardForeground: '#f7f5f1',
  secondary: '#1c2f38',
  muted: '#17272e',
  mutedForeground: '#959da0',
  border: 'rgba(255, 255, 255, 0.09)',
  primary: '#ff6b55',
  tint: '#ff6b55',
};

/**
 * Returns theme-aware color tokens and font families matching mobile's useColors() hook.
 */
export function useColors() {
  const { resolvedTheme, accentColor, chatFont, systemFont } = useTheme();
  const palette = resolvedTheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

  return {
    ...palette,
    primary: accentColor || palette.primary,
    tint: accentColor || palette.tint,
    accentColor: accentColor || palette.primary,
    scheme: resolvedTheme,
    chatFont,
    chatFontFamily: getFontFamilyById(chatFont),
    chatFontFamilyBold: getFontBoldFamilyById(chatFont),
    systemFont,
    systemFontFamily: getFontFamilyById(systemFont),
    systemFontFamilyBold: getFontBoldFamilyById(systemFont),
  };
}
