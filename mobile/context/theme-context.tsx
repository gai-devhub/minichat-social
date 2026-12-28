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
import { resolveActiveOccasion, type SeasonalOverride } from '@/utils/occasions';
import { resolveAppIconId, type AppIconId, type ConcreteAppIconId } from '@/components/common/AppIcons';
import { translateUiText } from '@/i18n/uiPhrasebook';
import { requireOptionalNativeModule } from 'expo';

type AlternateAppIconsModule = {
  supportsAlternateIcons?: boolean;
  getAppIconName?: () => string | null;
  setAlternateAppIcon?: (name: string | null) => Promise<string | null>;
};

function getAlternateAppIconsModule(): AlternateAppIconsModule | null {
  try {
    if (!requireOptionalNativeModule('ExpoAlternateAppIcons')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-alternate-app-icons') as AlternateAppIconsModule;
  } catch {
    return null;
  }
}

const NATIVE_ICON_MAP: Record<ConcreteAppIconId, string | null> = {
  classic: null,
  christmas: 'Christmas',
  new_year: 'NewYear',
  valentine: 'Valentine',
  easter: 'Easter',
  eid_al_fitr: 'EidAlFitr',
  eid_al_adha: 'EidAlAdha',
  halloween: 'Halloween',
  diwali: 'Diwali',
  sunset: 'Sunset',
  ocean: 'Ocean',
  emerald: 'Emerald',
  aurora: 'Aurora',
  gold_noir: 'GoldNoir',
  minimal_light: 'MinimalLight',
  cyber_neon: 'CyberNeon',
  sakura: 'Sakura',
  midnight_violet: 'MidnightViolet',
  crimson_carbon: 'CrimsonCarbon',
  frosted_glass: 'FrostedGlass',
  amber_bronze: 'AmberBronze',
  mint_matcha: 'MintMatcha',
  daylight_white: 'DaylightWhite',
  cloud_sky: 'CloudSky',
  cobalt_sapphire: 'CobaltSapphire',
  rose_gold: 'RoseGold',
  obsidian_chrome: 'ObsidianChrome',
};

let pendingNativeIconJob: Promise<{ status: 'applied' | 'unsupported' | 'failed'; error?: string }> | null = null;
let lastRequestedNativeIcon: string | null | undefined = undefined;

export async function applyNativeAppIcon(
  resolvedId: ConcreteAppIconId,
  force = false,
): Promise<{ status: 'applied' | 'unsupported' | 'failed'; error?: string }> {
  const altIcons = getAlternateAppIconsModule();
  if (!altIcons?.supportsAlternateIcons || !altIcons.setAlternateAppIcon) {
    return { status: 'unsupported' };
  }
  const targetNativeName = NATIVE_ICON_MAP[resolvedId] ?? null;

  // Avoid firing duplicate concurrent UIApplication.setAlternateIconName calls
  if (!force && pendingNativeIconJob && lastRequestedNativeIcon === targetNativeName) {
    return pendingNativeIconJob;
  }

  lastRequestedNativeIcon = targetNativeName;

  const run = async (): Promise<{ status: 'applied' | 'unsupported' | 'failed'; error?: string }> => {
    try {
      const currentNativeName = altIcons.getAppIconName?.() ?? null;
      if (currentNativeName !== targetNativeName) {
        await altIcons.setAlternateAppIcon!(targetNativeName);
      }
      return { status: 'applied' };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { status: 'failed', error: msg };
    } finally {
      pendingNativeIconJob = null;
    }
  };

  pendingNativeIconJob = pendingNativeIconJob
    ? pendingNativeIconJob.then(run, run)
    : run();
  return pendingNativeIconJob;
}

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
const APP_LANGUAGE_STORAGE_KEY = '@mini-chat/app-language';

export type ChatTickStyle =
  | 'classic'
  | 'accent_double'
  | 'circle_check'
  | 'dots'
  | 'eye'
  | 'text'
  | 'emerald'
  | 'gold'
  | 'violet'
  | 'double_circle'
  | 'square_check'
  | 'shield'
  | 'heart'
  | 'star'
  | 'sparkle'
  | 'bolt'
  | 'flame'
  | 'paper_plane'
  | 'lock'
  | 'ribbon'
  | 'bars'
  | 'pill'
  | 'seen_text'
  | 'minimal_dot';

export type ChatBubbleStyle =
  | 'line'
  | 'bubble'
  | 'outlined'
  | 'gradient'
  | 'glass'
  | 'minimal'
  | 'leaf'
  | 'neo'
  | 'elevated';

export interface MobileSystemPrefs {
  reduceMotion: boolean;
  autoPlayMedia: boolean;
  hapticsEnabled: boolean;
  highContrast: boolean;
  audioFeedback: boolean;
  seasonalAnimations: boolean;
  seasonalOverride: SeasonalOverride;
  appIcon: AppIconId;
  linkPreviews: boolean;
  keepChatsArchived: boolean;
  defaultViewLimit: 0 | 1 | 2;
  chatTickStyle: ChatTickStyle;
  chatBubbleStyle: ChatBubbleStyle;
  chatBubbleRadius: number;
  chatFontSize: number;
  wallpaperDim: boolean;
  autoThemeSchedule: boolean;
}

export const DEFAULT_MOBILE_SYSTEM_PREFS: MobileSystemPrefs = {
  reduceMotion: false,
  autoPlayMedia: true,
  hapticsEnabled: true,
  highContrast: false,
  audioFeedback: false,
  seasonalAnimations: true,
  seasonalOverride: 'auto',
  appIcon: 'auto',
  linkPreviews: true,
  keepChatsArchived: false,
  defaultViewLimit: 0,
  chatTickStyle: 'classic',
  chatBubbleStyle: 'line',
  chatBubbleRadius: 16,
  chatFontSize: 15,
  wallpaperDim: false,
  autoThemeSchedule: true,
};

type FontOverride = { preserveFont?: boolean; preserveTranslation?: boolean };
export type TextInput = React.ElementRef<typeof NativeTextInput>;

function resolveSystemFontFromFlat(systemFont: string, flat: any) {
  const currentFamily = typeof flat?.fontFamily === 'string' ? flat.fontFamily : '';
  const weight = flat?.fontWeight;
  const isBold = weight === 'bold' || weight === '600' || weight === '700' || weight === '800' || weight === '900' ||
    currentFamily.includes('Bold') || currentFamily.includes('SemiBold');
  return isBold ? getFontBoldFamilyById(systemFont) : getFontFamilyById(systemFont);
}

function resolveCompactTextStyleFromFlat(compactUi: boolean, flat: any, isInput = false) {
  if (!compactUi || !flat) return undefined;
  const next: {
    fontSize?: number;
    lineHeight?: number;
    height?: number;
    minHeight?: number;
    paddingVertical?: number;
    paddingHorizontal?: number;
    marginTop?: number;
    marginBottom?: number;
  } = {};
  if (typeof flat.fontSize === 'number' && flat.fontSize >= 12) {
    next.fontSize = Math.max(10.5, Math.round((flat.fontSize - 1.5) * 2) / 2);
  }
  if (typeof flat.lineHeight === 'number' && flat.lineHeight >= 15) {
    next.lineHeight = Math.max(13, Math.round(flat.lineHeight - 2.5));
  }
  if (typeof flat.marginTop === 'number' && flat.marginTop >= 4) {
    next.marginTop = Math.max(1, Math.round(flat.marginTop * 0.6));
  }
  if (typeof flat.marginBottom === 'number' && flat.marginBottom >= 4) {
    next.marginBottom = Math.max(1, Math.round(flat.marginBottom * 0.6));
  }
  if (isInput) {
    if (typeof flat.height === 'number' && flat.height >= 36) {
      next.height = Math.max(30, flat.height - 8);
    }
    if (typeof flat.minHeight === 'number' && flat.minHeight >= 36) {
      next.minHeight = Math.max(30, flat.minHeight - 8);
    }
    if (typeof flat.paddingVertical === 'number' && flat.paddingVertical >= 6) {
      next.paddingVertical = Math.max(3, flat.paddingVertical - 4);
    }
    if (typeof flat.paddingHorizontal === 'number' && flat.paddingHorizontal >= 10) {
      next.paddingHorizontal = Math.max(8, flat.paddingHorizontal - 4);
    }
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function translateNodeChildren(language: string, children: React.ReactNode): React.ReactNode {
  if (!language || language === 'en' || language === 'en-gb') return children;
  if (typeof children === 'string') return translateUiText(language, children);
  if (Array.isArray(children)) {
    let changed = false;
    const mapped = children.map((child) => {
      if (typeof child === 'string') {
        const next = translateUiText(language, child);
        if (next !== child) changed = true;
        return next;
      }
      return child;
    });
    return changed ? mapped : children;
  }
  return children;
}

export const Text = forwardRef<any, TextProps & FontOverride>(function ThemedText(
  { preserveFont, preserveTranslation, style, children, ...props },
  ref,
) {
  const { systemFont, compactUi, appLanguage } = useThemePreference();
  const flat = !preserveFont && style ? StyleSheet.flatten(style as any) : undefined;
  const compactStyle = preserveFont ? undefined : resolveCompactTextStyleFromFlat(compactUi, flat, false);
  const translatedChildren = preserveTranslation
    ? children
    : translateNodeChildren(appLanguage, children);
  return (
    <NativeText
      ref={ref}
      {...props}
      style={preserveFont ? style : [style, { fontFamily: resolveSystemFontFromFlat(systemFont, flat) }, compactStyle]}
    >
      {translatedChildren}
    </NativeText>
  );
});

export const TextInput = forwardRef<any, TextInputProps & FontOverride>(function ThemedTextInput(
  { preserveFont, preserveTranslation, style, placeholder, ...props },
  ref,
) {
  const { systemFont, compactUi, appLanguage } = useThemePreference();
  const flat = !preserveFont && style ? StyleSheet.flatten(style as any) : undefined;
  const compactStyle = preserveFont ? undefined : resolveCompactTextStyleFromFlat(compactUi, flat, true);
  const translatedPlaceholder =
    !preserveTranslation && typeof placeholder === 'string'
      ? translateUiText(appLanguage, placeholder)
      : placeholder;
  return (
    <NativeTextInput
      ref={ref}
      {...props}
      placeholder={translatedPlaceholder}
      style={preserveFont ? style : [style, { fontFamily: resolveSystemFontFromFlat(systemFont, flat) }, compactStyle]}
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
  appLanguage: string;
  setAppLanguage: (lang: string) => void;
  systemPrefs: MobileSystemPrefs;
  updateSystemPrefs: (patch: Partial<MobileSystemPrefs>) => void;
}>({
  theme: 'system',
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
  appLanguage: 'en',
  setAppLanguage: () => { },
  systemPrefs: DEFAULT_MOBILE_SYSTEM_PREFS,
  updateSystemPrefs: () => { },
});

export function ThemeProvider({ children }: PropsWithChildren) {
  const [theme, setThemeState] = useState<ThemePreference>('system');
  const [accentColor, setAccentColorState] = useState<string>('#f05a47');
  const [chatFont, setChatFontState] = useState<string>('inter');
  const [systemFont, setSystemFontState] = useState<string>('inter');
  const [chatBackground, setChatBackgroundState] = useState<string>('preset:doodle');
  const [trueBlackOled, setTrueBlackOledState] = useState<boolean>(false);
  const [compactBubbles, setCompactBubblesState] = useState<boolean>(false);
  const [compactUi, setCompactUiState] = useState<boolean>(false);
  const [appLanguage, setAppLanguageState] = useState<string>('en');
  const [systemPrefs, setSystemPrefs] = useState<MobileSystemPrefs>(DEFAULT_MOBILE_SYSTEM_PREFS);
  const [prefsHydrated, setPrefsHydrated] = useState(false);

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
      if (stored === 'none') {
        setChatBackgroundState('none');
      } else if (stored) {
        setChatBackgroundState(stored);
      }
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

    AsyncStorage.getItem(APP_LANGUAGE_STORAGE_KEY).then((stored) => {
      if (stored) setAppLanguageState(stored);
    }).catch(() => { });

    AsyncStorage.getItem(SYSTEM_PREFS_STORAGE_KEY).then((stored) => {
      if (stored) {
        try {
          setSystemPrefs({ ...DEFAULT_MOBILE_SYSTEM_PREFS, ...JSON.parse(stored) });
        } catch {
          /* ignore malformed prefs */
        }
      }
    }).catch(() => { }).finally(() => {
      setPrefsHydrated(true);
    });
  }, []);

  // Dynamically sync native iOS/Android Home Screen icon with active occasion or user selection
  useEffect(() => {
    if (!prefsHydrated) return;
    const activeOcc = resolveActiveOccasion(
      systemPrefs.seasonalAnimations ?? true,
      systemPrefs.seasonalOverride ?? 'auto',
    );
    const resolvedId = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOcc?.id ?? null);
    void applyNativeAppIcon(resolvedId);
  }, [
    prefsHydrated,
    systemPrefs.appIcon,
    systemPrefs.seasonalAnimations,
    systemPrefs.seasonalOverride,
  ]);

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
    AsyncStorage.setItem(CHAT_BG_STORAGE_KEY, nextBg || 'none').catch(() => { });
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

  const setAppLanguage = (lang: string) => {
    const clean = (lang || 'en').trim();
    setAppLanguageState(clean);
    AsyncStorage.setItem(APP_LANGUAGE_STORAGE_KEY, clean).catch(() => { });
  };

  const updateSystemPrefs = (patch: Partial<MobileSystemPrefs>) => {
    setSystemPrefs((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(SYSTEM_PREFS_STORAGE_KEY, JSON.stringify(next)).catch(() => { });
      return next;
    });
  };

  const contextValue = React.useMemo(
    () => ({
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
      appLanguage,
      setAppLanguage,
      systemPrefs,
      updateSystemPrefs,
    }),
    [
      theme,
      accentColor,
      chatFont,
      systemFont,
      chatBackground,
      trueBlackOled,
      compactBubbles,
      compactUi,
      appLanguage,
      systemPrefs,
    ],
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemePreference() {
  return useContext(ThemeContext);
}
