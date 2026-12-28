/** @jsxImportSource react */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { ensureFontLoaded, getFontById } from './fonts';
import { resolveActiveOccasion, type SeasonalOverride } from './occasions';
import { resolveAppIconId, type AppIconId } from '../components/common/AppIcons';
import type { ChatTickStyle } from '../components/chat/MessageTick';
import { installWebDomTranslator } from './i18n';

export type Theme = 'light' | 'dark';
export type ThemePreference = Theme | 'system';

export interface SystemAppearancePrefs {
  autoThemeSchedule: boolean;
  trueBlackOled: boolean;
  compactBubbles: boolean;
  compactUi: boolean;
  reduceMotion: boolean;
  autoPlayMedia: boolean;
  highContrast: boolean;
  audioFeedback: boolean;
  seasonalAnimations: boolean;
  seasonalOverride: SeasonalOverride;
  appIcon: AppIconId;
  linkPreviews: boolean;
  sendWithEnter: boolean;
  keepChatsArchived: boolean;
  defaultViewLimit: 0 | 1 | 2;
  chatTickStyle: ChatTickStyle;
}

export const DEFAULT_ACCENT_COLOR = '#f05a47';

const DEFAULT_SYSTEM_PREFS: SystemAppearancePrefs = {
  autoThemeSchedule: true,
  trueBlackOled: false,
  compactBubbles: false,
  compactUi: false,
  reduceMotion: false,
  autoPlayMedia: true,
  highContrast: false,
  audioFeedback: false,
  seasonalAnimations: true,
  seasonalOverride: 'auto',
  appIcon: 'auto',
  linkPreviews: true,
  sendWithEnter: true,
  keepChatsArchived: false,
  defaultViewLimit: 0,
  chatTickStyle: 'classic',
};

const THEME_KEY = '@minichat_web_theme';
const ACCENT_KEY = '@minichat_web_accent';
const CHAT_FONT_KEY = '@minichat_web_chat_font';
const SYSTEM_FONT_KEY = '@minichat_web_system_font';
const CHAT_BG_KEY = '@minichat_web_chat_bg';
const SYSTEM_PREFS_KEY = '@minichat_web_system_prefs';
const LANGUAGE_KEY = '@minichat_web_language';

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: Theme;
  setTheme: (next: ThemePreference) => void;
  toggleTheme: () => void;
  accentColor: string;
  setAccentColor: (hex: string) => void;
  chatFont: string;
  setChatFont: (fontId: string) => void;
  systemFont: string;
  setSystemFont: (fontId: string) => void;
  chatBackground: string;
  setChatBackground: (bg: string) => void;
  appLanguage: string;
  setAppLanguage: (lang: string) => void;
  systemPrefs: SystemAppearancePrefs;
  updateSystemPrefs: (patch: Partial<SystemAppearancePrefs>) => void;
  resetAppearanceDefaults: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function readStoredSystemPrefs(): SystemAppearancePrefs {
  try {
    const raw = localStorage.getItem(SYSTEM_PREFS_KEY);
    if (!raw) return DEFAULT_SYSTEM_PREFS;
    return { ...DEFAULT_SYSTEM_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SYSTEM_PREFS;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  });
  const [systemTheme, setSystemTheme] = useState<Theme>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  );
  const [accentColor, setAccentColorState] = useState<string>(
    () => localStorage.getItem(ACCENT_KEY) || DEFAULT_ACCENT_COLOR,
  );
  const [chatFont, setChatFontState] = useState<string>(
    () => localStorage.getItem(CHAT_FONT_KEY) || 'inter',
  );
  const [systemFont, setSystemFontState] = useState<string>(
    () => localStorage.getItem(SYSTEM_FONT_KEY) || 'inter',
  );
  const [chatBackground, setChatBackgroundState] = useState<string>(
    () => localStorage.getItem(CHAT_BG_KEY) || '',
  );
  const [appLanguage, setAppLanguageState] = useState<string>(
    () => localStorage.getItem(LANGUAGE_KEY) || 'en',
  );
  const [systemPrefs, setSystemPrefs] = useState<SystemAppearancePrefs>(readStoredSystemPrefs);

  useEffect(() => {
    return installWebDomTranslator(appLanguage);
  }, [appLanguage]);

  const resolvedTheme: Theme = preference === 'system' ? systemTheme : preference;

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedTheme);
    root.setAttribute('data-oled', systemPrefs.trueBlackOled ? 'true' : 'false');
    root.setAttribute('data-compact-bubbles', systemPrefs.compactBubbles ? 'true' : 'false');
    root.setAttribute('data-compact-ui', systemPrefs.compactUi ? 'true' : 'false');
    root.setAttribute('data-reduce-motion', systemPrefs.reduceMotion ? 'true' : 'false');
    root.setAttribute('data-high-contrast', systemPrefs.highContrast ? 'true' : 'false');

    const effectiveAccent =
      accentColor === DEFAULT_ACCENT_COLOR && resolvedTheme === 'dark'
        ? '#ff806c'
        : accentColor;
    root.style.setProperty('--primary', effectiveAccent);
    root.style.setProperty('--coral-soft', `${effectiveAccent}24`);
  }, [resolvedTheme, accentColor, systemPrefs]);

  // Sync macOS Dock icon (Electron) & browser favicon with active occasion / chosen icon
  useEffect(() => {
    const activeOcc = resolveActiveOccasion(
      systemPrefs.seasonalAnimations ?? true,
      systemPrefs.seasonalOverride ?? 'auto',
    );
    const iconId = resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOcc?.id ?? null);

    // 1. Update browser favicon
    const href = `./images/icons/${iconId}.png`;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = href;

    // 2. Update Electron or Tauri macOS Dock icon
    const bridge = (window as Window & { minichatDesktop?: { setAppIcon?: (id: string) => Promise<boolean> } })
      .minichatDesktop;
    if (bridge?.setAppIcon) {
      bridge.setAppIcon(iconId).catch(() => {});
    } else if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('set_app_icon', { iconId }))
        .catch(() => {});
    }
  }, [systemPrefs.appIcon, systemPrefs.seasonalAnimations, systemPrefs.seasonalOverride]);

  useEffect(() => {
    const sysOption = getFontById(systemFont);
    const chatOption = getFontById(chatFont);
    ensureFontLoaded(sysOption);
    ensureFontLoaded(chatOption);
    const root = document.documentElement;
    root.style.setProperty('--system-font-family', sysOption.cssFamily);
    root.style.setProperty('--chat-font-family', chatOption.cssFamily);
    root.style.fontFamily = sysOption.cssFamily;
    document.body.style.fontFamily = sysOption.cssFamily;
  }, [systemFont, chatFont]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-has-chat-bg', chatBackground ? 'true' : 'false');
    if (!chatBackground) {
      root.style.removeProperty('--chat-bg-image');
    } else if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(chatBackground.trim())) {
      const hex = chatBackground.trim();
      root.style.setProperty('--chat-bg-image', `linear-gradient(${hex}, ${hex})`);
    } else if (chatBackground.startsWith('linear-gradient') || chatBackground.startsWith('radial-gradient')) {
      root.style.setProperty('--chat-bg-image', chatBackground);
    } else {
      root.style.setProperty('--chat-bg-image', `url("${chatBackground}")`);
    }
  }, [chatBackground]);

  const setTheme = (next: ThemePreference) => {
    localStorage.setItem(THEME_KEY, next);
    setPreference(next);
  };

  const toggleTheme = () => {
    const nextTheme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
  };

  const setAccentColor = (hex: string) => {
    const normalized = hex.trim();
    localStorage.setItem(ACCENT_KEY, normalized);
    setAccentColorState(normalized);
  };

  const setChatFont = (fontId: string) => {
    localStorage.setItem(CHAT_FONT_KEY, fontId);
    setChatFontState(fontId);
  };

  const setSystemFont = (fontId: string) => {
    localStorage.setItem(SYSTEM_FONT_KEY, fontId);
    setSystemFontState(fontId);
  };

  const setChatBackground = (bg: string) => {
    if (bg) {
      localStorage.setItem(CHAT_BG_KEY, bg);
    } else {
      localStorage.removeItem(CHAT_BG_KEY);
    }
    setChatBackgroundState(bg);
  };

  const setAppLanguage = (lang: string) => {
    const clean = (lang || 'en').trim();
    localStorage.setItem(LANGUAGE_KEY, clean);
    setAppLanguageState(clean);
  };

  const updateSystemPrefs = (patch: Partial<SystemAppearancePrefs>) => {
    setSystemPrefs((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(SYSTEM_PREFS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const resetAppearanceDefaults = () => {
    setTheme('system');
    setAccentColor(DEFAULT_ACCENT_COLOR);
    setChatFont('inter');
    setSystemFont('inter');
    setChatBackground('');
    localStorage.setItem(SYSTEM_PREFS_KEY, JSON.stringify(DEFAULT_SYSTEM_PREFS));
    setSystemPrefs(DEFAULT_SYSTEM_PREFS);
  };

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: preference,
      resolvedTheme,
      setTheme,
      toggleTheme,
      accentColor,
      setAccentColor,
      chatFont,
      setChatFont,
      systemFont,
      setSystemFont,
      chatBackground,
      setChatBackground,
      appLanguage,
      setAppLanguage,
      systemPrefs,
      updateSystemPrefs,
      resetAppearanceDefaults,
    }),
    [
      preference,
      resolvedTheme,
      accentColor,
      chatFont,
      systemFont,
      chatBackground,
      appLanguage,
      systemPrefs,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
}
