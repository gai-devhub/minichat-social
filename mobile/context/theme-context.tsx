import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, forwardRef, PropsWithChildren, useContext, useEffect, useState } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  TextInput as NativeTextInput,
  TextInputProps,
  TextProps,
} from 'react-native';
import { getFontBoldFamilyById, getFontFamilyById } from '@/hooks/useFonts';

export type ThemePreference = 'light' | 'dark' | 'system';

const STORAGE_KEY = '@mini-chat/theme-preference';
const ACCENT_STORAGE_KEY = '@mini-chat/accent-color';
const CHAT_FONT_STORAGE_KEY = '@mini-chat/chat-font';
const SYSTEM_FONT_STORAGE_KEY = '@mini-chat/system-font';
const CHAT_BG_STORAGE_KEY = '@mini-chat/chat-bg';
const OLED_STORAGE_KEY = '@mini-chat/true-black-oled';
const COMPACT_BUBBLES_STORAGE_KEY = '@mini-chat/compact-bubbles';
const COMPACT_UI_STORAGE_KEY = '@mini-chat/compact-ui';
const SYSTEM_PREFS_STORAGE_KEY = '@mini-chat/system-prefs';

export interface MobileSystemPrefs {
  reduceMotion: boolean;
  autoPlayMedia: boolean;
  hapticsEnabled: boolean;
  highContrast: boolean;
  audioFeedback: boolean;
}

const DEFAULT_MOBILE_SYSTEM_PREFS: MobileSystemPrefs = {
  reduceMotion: false,
  autoPlayMedia: true,
  hapticsEnabled: true,
  highContrast: false,
  audioFeedback: false,
};

type FontOverride = { preserveFont?: boolean };
export type TextInput = React.ElementRef<typeof NativeTextInput>;

function resolveSystemFont(systemFont: string, style: unknown) {
  const flat = StyleSheet.flatten(style as any);
  const currentFamily = typeof flat?.fontFamily === 'string' ? flat.fontFamily : '';
  const weight = flat?.fontWeight;
  const isBold = weight === 'bold' || weight === '600' || weight === '700' || weight === '800' || weight === '900' ||
    currentFamily.includes('Bold') || currentFamily.includes('SemiBold');
  return isBold ? getFontBoldFamilyById(systemFont) : getFontFamilyById(systemFont);
}

function resolveCompactTextStyle(compactUi: boolean, style: unknown, isInput = false) {
  if (!compactUi) return undefined;
  const flat = StyleSheet.flatten(style as any);
  if (!flat) return undefined;
  const next: {
    fontSize?: number;
    lineHeight?: number;
    height?: number;
    minHeight?: number;
    paddingVertical?: number;
    paddingHorizontal?: number;
  } = {};
  if (typeof flat.fontSize === 'number' && flat.fontSize >= 13) {
    next.fontSize = Math.max(11, Math.round(flat.fontSize - 1));
  }
  if (typeof flat.lineHeight === 'number' && flat.lineHeight >= 16) {
    next.lineHeight = Math.max(14, Math.round(flat.lineHeight - 1.5));
  }
  if (isInput) {
    if (typeof flat.height === 'number' && flat.height >= 38) {
      next.height = Math.max(32, flat.height - 6);
    }
    if (typeof flat.minHeight === 'number' && flat.minHeight >= 38) {
      next.minHeight = Math.max(32, flat.minHeight - 6);
    }
    if (typeof flat.paddingVertical === 'number' && flat.paddingVertical >= 8) {
      next.paddingVertical = Math.max(4, flat.paddingVertical - 3);
    }
    if (typeof flat.paddingHorizontal === 'number' && flat.paddingHorizontal >= 12) {
      next.paddingHorizontal = Math.max(9, flat.paddingHorizontal - 3);
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

export const Text = forwardRef<any, TextProps & FontOverride>(function ThemedText(
  { preserveFont, style, ...props },
  ref,
) {
  const { systemFont, compactUi } = useThemePreference();
  const compactStyle = preserveFont ? undefined : resolveCompactTextStyle(compactUi, style, false);
  return (
    <NativeText
      ref={ref}
      {...props}
      style={preserveFont ? style : [style, { fontFamily: resolveSystemFont(systemFont, style) }, compactStyle]}
    />
  );
});

export const TextInput = forwardRef<any, TextInputProps & FontOverride>(function ThemedTextInput(
  { preserveFont, style, ...props },
  ref,
) {
  const { systemFont, compactUi } = useThemePreference();
  const compactStyle = preserveFont ? undefined : resolveCompactTextStyle(compactUi, style, true);
  return (
    <NativeTextInput
      ref={ref}
      {...props}
      style={preserveFont ? style : [style, { fontFamily: resolveSystemFont(systemFont, style) }, compactStyle]}
    />
  );
});

const ThemeContext = createContext<{
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  accentColor: string;
  setAccentColor: (color: string) => void;
  chatFont: string;
  setChatFont: (font: string) => void;
  systemFont: string;
  setSystemFont: (font: string) => void;
  chatBackground: string;
  setChatBackground: (bg: string) => void;
  trueBlackOled: boolean;
  setTrueBlackOled: (val: boolean) => void;
  compactBubbles: boolean;
  setCompactBubbles: (val: boolean) => void;
  compactUi: boolean;
  setCompactUi: (val: boolean) => void;
  systemPrefs: MobileSystemPrefs;
  updateSystemPrefs: (patch: Partial<MobileSystemPrefs>) => void;
}>({
  theme: 'dark',
  setTheme: () => { },
  accentColor: '#f05a47',
  setAccentColor: () => { },
  chatFont: 'inter',
  setChatFont: () => { },
  systemFont: 'inter',
  setSystemFont: () => { },
  chatBackground: '',
  setChatBackground: () => { },
  trueBlackOled: false,
  setTrueBlackOled: () => { },
  compactBubbles: false,
  setCompactBubbles: () => { },
  compactUi: false,
  setCompactUi: () => { },
  systemPrefs: DEFAULT_MOBILE_SYSTEM_PREFS,
  updateSystemPrefs: () => { },
});

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setThemeState] = useState<ThemePreference>('dark');
  const [accentColor, setAccentColorState] = useState<string>('#f05a47');
  const [chatFont, setChatFontState] = useState<string>('inter');
  const [systemFont, setSystemFontState] = useState<string>('inter');
  const [chatBackground, setChatBackgroundState] = useState<string>('');
  const [trueBlackOled, setTrueBlackOledState] = useState<boolean>(false);
  const [compactBubbles, setCompactBubblesState] = useState<boolean>(false);
  const [compactUi, setCompactUiState] = useState<boolean>(false);
  const [systemPrefs, setSystemPrefs] = useState<MobileSystemPrefs>(DEFAULT_MOBILE_SYSTEM_PREFS);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored === 'light' || stored === 'dark' || stored === 'system') setThemeState(stored);
    }).catch(() => { });

    AsyncStorage.getItem(ACCENT_STORAGE_KEY).then((stored) => {
      if (stored) setAccentColorState(stored);
    }).catch(() => { });

    AsyncStorage.getItem(CHAT_FONT_STORAGE_KEY).then((stored) => {
      if (stored) {
        setChatFontState(stored);
      }
    }).catch(() => { });

    AsyncStorage.getItem(SYSTEM_FONT_STORAGE_KEY).then((stored) => {
      if (stored) {
        setSystemFontState(stored);
      }
    }).catch(() => { });

    AsyncStorage.getItem(CHAT_BG_STORAGE_KEY).then((stored) => {
      if (stored) setChatBackgroundState(stored);
    }).catch(() => { });

    AsyncStorage.getItem(OLED_STORAGE_KEY).then((stored) => {
      if (stored === 'true') setTrueBlackOledState(true);
    }).catch(() => { });

    AsyncStorage.getItem(COMPACT_BUBBLES_STORAGE_KEY).then((stored) => {
      if (stored === 'true') setCompactBubblesState(true);
    }).catch(() => { });

    AsyncStorage.getItem(COMPACT_UI_STORAGE_KEY).then((stored) => {
      if (stored === 'true') setCompactUiState(true);
    }).catch(() => { });

    AsyncStorage.getItem(SYSTEM_PREFS_STORAGE_KEY).then((stored) => {
      if (stored) {
        try {
          setSystemPrefs({ ...DEFAULT_MOBILE_SYSTEM_PREFS, ...JSON.parse(stored) });
        } catch {
          /* ignore malformed prefs */
        }
      }
    }).catch(() => { });
  }, []);

  const setTheme = (nextTheme: ThemePreference) => {
    setThemeState(nextTheme);
    AsyncStorage.setItem(STORAGE_KEY, nextTheme).catch(() => { });
  };

  const setAccentColor = (nextAccent: string) => {
    setAccentColorState(nextAccent);
    AsyncStorage.setItem(ACCENT_STORAGE_KEY, nextAccent).catch(() => { });
  };

  const setChatFont = (nextFont: string) => {
    setChatFontState(nextFont);
    AsyncStorage.setItem(CHAT_FONT_STORAGE_KEY, nextFont).catch(() => { });
  };

  const setSystemFont = (nextFont: string) => {
    setSystemFontState(nextFont);
    AsyncStorage.setItem(SYSTEM_FONT_STORAGE_KEY, nextFont).catch(() => { });
  };

  const setChatBackground = (nextBg: string) => {
    setChatBackgroundState(nextBg);
    AsyncStorage.setItem(CHAT_BG_STORAGE_KEY, nextBg).catch(() => { });
  };

  const setTrueBlackOled = (val: boolean) => {
    setTrueBlackOledState(val);
    AsyncStorage.setItem(OLED_STORAGE_KEY, val ? 'true' : 'false').catch(() => { });
  };

  const setCompactBubbles = (val: boolean) => {
    setCompactBubblesState(val);
    AsyncStorage.setItem(COMPACT_BUBBLES_STORAGE_KEY, val ? 'true' : 'false').catch(() => { });
  };

  const setCompactUi = (val: boolean) => {
    setCompactUiState(val);
    AsyncStorage.setItem(COMPACT_UI_STORAGE_KEY, val ? 'true' : 'false').catch(() => { });
  };

  const updateSystemPrefs = (patch: Partial<MobileSystemPrefs>) => {
    setSystemPrefs((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(SYSTEM_PREFS_STORAGE_KEY, JSON.stringify(next)).catch(() => { });
      return next;
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        accentColor,
        setAccentColor,
        chatFont,
        setChatFont,
        systemFont,
        setSystemFont,
        chatBackground,
        setChatBackground,
        trueBlackOled,
        setTrueBlackOled,
        compactBubbles,
        setCompactBubbles,
        compactUi,
        setCompactUi,
        systemPrefs,
        updateSystemPrefs,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemePreference() {
  return useContext(ThemeContext);
}
