import { useEffect } from 'react';

import { useTheme } from '../lib/ThemeContext';
import {
  FONT_CATEGORIES,
  FONTS_LIST,
  ensureFontLoaded,
  getFontById,
  type FontCategory,
  type FontOption,
} from '../lib/fonts';
import {
  PRIMARY_STATUS_COLORS,
  STATUS_FONTS,
  ensureStatusFontsLoaded,
  resolveStatusFontCss,
  type StatusFontOption,
} from '../lib/statusFonts';

export {
  FONT_CATEGORIES,
  FONTS_LIST,
  PRIMARY_STATUS_COLORS,
  STATUS_FONTS,
  ensureFontLoaded,
  ensureStatusFontsLoaded,
  getFontById,
  resolveStatusFontCss,
  type FontCategory,
  type FontOption,
  type StatusFontOption,
};

export function getFontFamilyById(fontId?: string): string {
  return getFontById(fontId || 'inter').cssFamily;
}

export function getFontBoldFamilyById(fontId?: string): string {
  return getFontById(fontId || 'inter').cssFamily;
}

/**
 * Ensures the active chat & system fonts are loaded and returns their CSS font families.
 */
export function useFonts() {
  const { chatFont, systemFont } = useTheme();

  useEffect(() => {
    ensureFontLoaded(getFontById(chatFont));
    ensureFontLoaded(getFontById(systemFont));
  }, [chatFont, systemFont]);

  return {
    loaded: true,
    chatFont,
    systemFont,
    chatFontFamily: getFontFamilyById(chatFont),
    chatFontFamilyBold: getFontBoldFamilyById(chatFont),
    systemFontFamily: getFontFamilyById(systemFont),
    systemFontFamilyBold: getFontBoldFamilyById(systemFont),
  };
}
