import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  Archive,
  Accessibility,
  Check,
  ChevronRight,
  Clock,
  // CloudOff,
  Contrast,
  CornerDownLeft,
  Eye,
  Gift,
  HardDrive,
  ImagePlus,
  Link2,
  Minimize2,
  Monitor,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Search,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
  Zap,
} from 'lucide-react';

import { useToast } from '../common/Toast';
import { CHAT_TICK_OPTIONS, MessageTick } from '../chat/MessageTick';
// Offline Mode sending is disabled on web (web receives offline messages normally).
// import {
//   getOfflineSendMode,
//   OFFLINE_MONTHLY_LIMIT,
//   setOfflineSendMode,
//   syncOfflineQuota,
//   type OfflineQuotaState,
// } from '../../services/offlineMessaging';
import { ensureFontLoaded, FONTS_LIST, getFontById } from '../../hooks/useFonts';
import {
  DEFAULT_ACCENT_COLOR,
  useTheme,
  type ThemePreference,
} from '../../lib/ThemeContext';
import {
  OCCASION_LIST,
  detectOccasionForDate,
  OCCASIONS,
  type SeasonalOverride,
} from '../../lib/occasions';
import { SeasonalHatSvg } from '../common/SeasonalDecor';
import {
  APP_ICON_CATALOG,
  MiniChatAppIcon,
  resolveAppIconId,
  type AppIconId,
} from '../common/AppIcons';
import { SettingsGroup, SettingsRow, ToggleRow } from './SettingsControls';

type PrefTab = 'display' | 'performance' | 'accessibility' | 'storage';

function hexToHsv(hex: string): { h: number; s: number; v: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

function hsvToHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function AppearancePanel() {
  const { notify, notifyError } = useToast();
  const {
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
    systemPrefs,
    updateSystemPrefs,
    resetAppearanceDefaults,
  } = useTheme();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bgPopoverOpen, setBgPopoverOpen] = useState(false);
  const [bgUrlInput, setBgUrlInput] = useState('');
  const [hsv, setHsv] = useState(() => hexToHsv(accentColor));
  const [hexInput, setHexInput] = useState(accentColor.toUpperCase());
  const [activeTab, setActiveTab] = useState<PrefTab>('display');
  const [fontPopoverAnchor, setFontPopoverAnchor] = useState<'preview-chat' | 'display-system' | null>(null);
  const [fontSearch, setFontSearch] = useState('');
  // Offline Mode toggle disabled on web (web can still receive offline messages).
  // const [offlineEnabled, setOfflineEnabled] = useState<boolean>(() => getOfflineSendMode());
  const savedAppIcon: AppIconId = systemPrefs.appIcon ?? 'auto';
  const [draftAppIcon, setDraftAppIcon] = useState<AppIconId>(savedAppIcon);

  useEffect(() => {
    setDraftAppIcon(savedAppIcon);
  }, [savedAppIcon]);
  // const [offlineQuota, setOfflineQuota] = useState<OfflineQuotaState>({
  //   month: '',
  //   used: 0,
  //   limit: OFFLINE_MONTHLY_LIMIT,
  //   remaining: OFFLINE_MONTHLY_LIMIT,
  // });
  //
  // useEffect(() => {
  //   void syncOfflineQuota().then(setOfflineQuota);
  // }, []);

  const svPanelRef = useRef<HTMLDivElement>(null);
  const hueSliderRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<'sv' | 'hue' | null>(null);

  const chatFontOption = getFontById(chatFont);
  const systemFontOption = getFontById(systemFont);

  useEffect(() => {
    setHsv(hexToHsv(accentColor));
    setHexInput(accentColor.toUpperCase());
  }, [accentColor]);

  const filteredFonts = useMemo(() => {
    const q = fontSearch.trim().toLowerCase();
    if (!q) return FONTS_LIST;
    return FONTS_LIST.filter(
      (font) =>
        font.name.toLowerCase().includes(q) ||
        font.id.toLowerCase().includes(q) ||
        font.category.toLowerCase().includes(q),
    );
  }, [fontSearch]);

  useEffect(() => {
    if (!fontPopoverAnchor) return;
    filteredFonts.forEach((font) => ensureFontLoaded(font));
  }, [fontPopoverAnchor, filteredFonts]);

  useEffect(() => {
    if (!paletteOpen && !bgPopoverOpen && !fontPopoverAnchor) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.appearance-popover-anchor')) {
        return;
      }
      setPaletteOpen(false);
      setBgPopoverOpen(false);
      setFontPopoverAnchor(null);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPaletteOpen(false);
        setBgPopoverOpen(false);
        setFontPopoverAnchor(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [paletteOpen, bgPopoverOpen, fontPopoverAnchor]);

  const updateSvFromPointer = (clientX: number, clientY: number) => {
    const rect = svPanelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const s = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next = { ...hsv, s, v };
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexInput(hex);
    setAccentColor(hex);
  };

  const updateHueFromPointer = (clientX: number) => {
    const rect = hueSliderRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const next = { ...hsv, h: ratio * 360 };
    setHsv(next);
    const hex = hsvToHex(next.h, next.s, next.v);
    setHexInput(hex);
    setAccentColor(hex);
  };

  const handleSvPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = 'sv';
    event.currentTarget.setPointerCapture(event.pointerId);
    updateSvFromPointer(event.clientX, event.clientY);
  };

  const handleHuePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = 'hue';
    event.currentTarget.setPointerCapture(event.pointerId);
    updateHueFromPointer(event.clientX);
  };

  const applyHex = () => {
    const candidate = hexInput.trim();
    if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(candidate)) {
      notifyError('Enter a valid hex color (e.g. #EC7043)');
      return;
    }
    setAccentColor(candidate);
    setHsv(hexToHsv(candidate));
    setPaletteOpen(false);
    notify('Accent color updated');
  };

  const handleBgFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notifyError('Please select an image file');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setChatBackground(reader.result);
        setBgPopoverOpen(false);
        notify('Chat background updated');
      }
    };
    reader.readAsDataURL(file);
  };

  const themeOptions: { value: ThemePreference; label: string; hint: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light Mode', hint: 'Warm paper workspace', icon: Sun },
    { value: 'dark', label: 'Dark Mode', hint: 'Deep slate workspace', icon: Moon },
    { value: 'system', label: 'System Default', hint: 'Follows your OS schedule', icon: Monitor },
  ];

  const hueColor = hsvToHex(hsv.h, 1, 1);
  const currentHex = hsvToHex(hsv.h, hsv.s, hsv.v);

  const renderFontPopover = (target: 'chat' | 'system') => (
    <div className="font-popover" role="dialog" aria-label={target === 'system' ? 'Select System Font' : 'Select Chat Font'}>
      <div className="font-popover__head">
        <strong>{target === 'system' ? 'System Font' : 'Chat Font'}</strong>
        <button
          type="button"
          className="color-popover__close"
          aria-label="Close font picker"
          onClick={() => setFontPopoverAnchor(null)}
        >
          <X size={14} />
        </button>
      </div>
      <div className="font-popover__search">
        <Search size={13} />
        <input
          className="input"
          placeholder="Search fonts..."
          value={fontSearch}
          onChange={(event) => setFontSearch(event.target.value)}
        />
      </div>
      <div className="font-popover__list">
        {filteredFonts.map((font) => {
          const selectedId = target === 'system' ? systemFont : chatFont;
          const isSelected = selectedId === font.id;
          return (
            <button
              key={font.id}
              type="button"
              className={`font-popover__item${isSelected ? ' is-selected' : ''}`}
              onMouseEnter={() => ensureFontLoaded(font)}
              onClick={() => {
                ensureFontLoaded(font);
                if (target === 'system') {
                  setSystemFont(font.id);
                } else {
                  setChatFont(font.id);
                }
                notify(`${font.name} applied`);
                setFontPopoverAnchor(null);
              }}
            >
              <span style={{ fontFamily: font.cssFamily }}>{font.name}</span>
              {isSelected && <Check size={14} color={accentColor} />}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="stack">
      {/* Chat Preview + Aa & Palette Buttons */}
      <div className="appearance-preview-section">
        <div className="appearance-preview-bar">
          <span className="settings-group__title" style={{ color: accentColor }}>
            Chat Preview
          </span>
          <div className="appearance-preview-bar__actions">
            <div className="appearance-popover-anchor">
              <button
                type="button"
                className={`appearance-icon-btn${fontPopoverAnchor === 'preview-chat' ? ' is-active' : ''}`}
                title="Select Chat Font"
                aria-label="Select Chat Font"
                style={
                  fontPopoverAnchor === 'preview-chat'
                    ? { backgroundColor: accentColor, borderColor: accentColor, color: '#fff' }
                    : undefined
                }
                onClick={() => {
                  setPaletteOpen(false);
                  setFontSearch('');
                  setFontPopoverAnchor((prev) => (prev === 'preview-chat' ? null : 'preview-chat'));
                }}
              >
                <span
                  className="appearance-icon-btn__aa"
                  style={fontPopoverAnchor === 'preview-chat' ? { color: '#fff' } : { color: accentColor }}
                >
                  Aa
                </span>
              </button>
              {fontPopoverAnchor === 'preview-chat' && renderFontPopover('chat')}
            </div>
            <button
              type="button"
              className={`appearance-icon-btn${paletteOpen ? ' is-active' : ''}`}
              title="Pick Accent Color"
              aria-label="Pick Accent Color"
              style={paletteOpen ? { backgroundColor: accentColor, borderColor: accentColor, color: '#fff' } : undefined}
              onClick={() => {
                setFontPopoverAnchor(null);
                setBgPopoverOpen(false);
                setPaletteOpen((v) => !v);
              }}
            >
              <Palette size={17} style={!paletteOpen ? { color: accentColor } : undefined} />
            </button>
            <div className="appearance-popover-anchor">
              <button
                type="button"
                className={`appearance-icon-btn${bgPopoverOpen ? ' is-active' : ''}`}
                title="Chat Background Image"
                aria-label="Chat Background Image"
                style={bgPopoverOpen ? { backgroundColor: accentColor, borderColor: accentColor, color: '#fff' } : undefined}
                onClick={() => {
                  setFontPopoverAnchor(null);
                  setPaletteOpen(false);
                  setBgPopoverOpen((v) => !v);
                }}
              >
                <ImagePlus size={17} style={!bgPopoverOpen ? { color: accentColor } : undefined} />
              </button>
              {bgPopoverOpen && (
                <div className="font-popover" role="dialog" aria-label="Chat background image">
                  <div className="font-popover__head">
                    <strong>Chat Background</strong>
                    <button
                      type="button"
                      className="color-popover__close"
                      aria-label="Close background picker"
                      onClick={() => setBgPopoverOpen(false)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <label className="btn btn-secondary btn-sm bg-popover__upload">
                    <Upload size={14} />
                    <span>Upload image</span>
                    <input type="file" accept="image/*" hidden onChange={handleBgFileUpload} />
                  </label>
                  <div className="color-popover__footer">
                    <input
                      className="input"
                      value={bgUrlInput}
                      onChange={(e) => setBgUrlInput(e.target.value)}
                      placeholder="Paste image URL..."
                      aria-label="Background image URL"
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (!bgUrlInput.trim()) return;
                        setChatBackground(bgUrlInput.trim());
                        setBgUrlInput('');
                        setBgPopoverOpen(false);
                        notify('Chat background updated');
                      }}
                    >
                      Set
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {[
                      { label: 'Default', value: '', swatch: 'var(--bg)' },
                      { label: 'Sunset', value: '#1C1210', swatch: '#E07A5F' },
                      { label: 'Ocean', value: '#0E1722', swatch: '#3B82F6' },
                      { label: 'Forest', value: '#0F1A14', swatch: '#10B981' },
                      { label: 'Midnight', value: '#111827', swatch: '#6366F1' },
                      { label: 'Rose', value: '#1E1118', swatch: '#EC4899' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        className={`btn btn-sm ${chatBackground === preset.value ? 'btn-primary' : 'btn-ghost'}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 8px', fontSize: 11.5 }}
                        onClick={() => {
                          setChatBackground(preset.value);
                          notify(`Chat background: ${preset.label}`);
                        }}
                      >
                        <span style={{ width: 10, height: 10, borderRadius: 99, background: preset.swatch, border: '1px solid rgba(255,255,255,0.25)' }} />
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {chatBackground && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setChatBackground('');
                        setBgPopoverOpen(false);
                        notify('Chat background removed');
                      }}
                    >
                      Remove background
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="appearance-preview-wrap">
          <div
            className="appearance-preview"
            style={{
              fontFamily: chatFontOption.cssFamily,
              backgroundColor: /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(chatBackground.trim())
                ? chatBackground.trim()
                : undefined,
              backgroundImage: chatBackground && !/^#/.test(chatBackground.trim())
                ? `linear-gradient(color-mix(in srgb, var(--bg) 70%, transparent), color-mix(in srgb, var(--bg) 70%, transparent)), url("${chatBackground}")`
                : undefined,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }}
          >
            <div className="appearance-preview__row appearance-preview__row--them">
              <span className="appearance-preview__bar appearance-preview__bar--them" />
              <div className="appearance-preview__msg">
                <p>Hello Gilbert, how are you doing?</p>
                <span>11:21 AM</span>
              </div>
            </div>

            <div className="appearance-preview__row appearance-preview__row--me">
              <div className="appearance-preview__msg">
                <p>hello there, boss</p>
                <span>12:04 PM ✓</span>
              </div>
              <span className="appearance-preview__bar" style={{ backgroundColor: accentColor }} />
            </div>

            <div className="appearance-preview__row appearance-preview__row--them">
              <span className="appearance-preview__bar appearance-preview__bar--them" />
              <div className="appearance-preview__msg">
                <p>Typography looks crisp and smooth, which font is it?</p>
                <span>12:05 PM</span>
              </div>
            </div>

            <div className="appearance-preview__row appearance-preview__row--me">
              <div className="appearance-preview__msg">
                <p>Please the font is {chatFontOption.id}</p>
                <span>12:04 PM ✓</span>
              </div>
              <span className="appearance-preview__bar" style={{ backgroundColor: accentColor }} />
            </div>
          </div>

          {paletteOpen && (
            <div className="color-popover" role="dialog" aria-label="Accent color picker">
              <div className="color-popover__head">
                <div className="color-popover__preview">
                  <span className="color-popover__swatch" style={{ backgroundColor: currentHex }} />
                  <strong>{currentHex}</strong>
                </div>
                <button
                  type="button"
                  className="color-popover__close"
                  aria-label="Close color picker"
                  onClick={() => setPaletteOpen(false)}
                >
                  <X size={15} />
                </button>
              </div>

              <div
                ref={svPanelRef}
                className="color-popover__sv"
                style={{ backgroundColor: hueColor }}
                onPointerDown={handleSvPointerDown}
                onPointerMove={(e) => {
                  if (draggingRef.current === 'sv') updateSvFromPointer(e.clientX, e.clientY);
                }}
                onPointerUp={() => {
                  draggingRef.current = null;
                }}
              >
                <div className="color-popover__sv-white" />
                <div className="color-popover__sv-black" />
                <span
                  className="color-popover__thumb"
                  style={{
                    left: `${hsv.s * 100}%`,
                    top: `${(1 - hsv.v) * 100}%`,
                    backgroundColor: currentHex,
                  }}
                />
              </div>

              <div
                ref={hueSliderRef}
                className="color-popover__hue"
                onPointerDown={handleHuePointerDown}
                onPointerMove={(e) => {
                  if (draggingRef.current === 'hue') updateHueFromPointer(e.clientX);
                }}
                onPointerUp={() => {
                  draggingRef.current = null;
                }}
              >
                <span
                  className="color-popover__hue-thumb"
                  style={{
                    left: `${(hsv.h / 360) * 100}%`,
                    backgroundColor: hueColor,
                  }}
                />
              </div>

              <div className="color-popover__footer">
                <input
                  className="input"
                  value={hexInput}
                  onChange={(event) => setHexInput(event.target.value)}
                  placeholder="#EC7043"
                  maxLength={7}
                  aria-label="Hex color"
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ backgroundColor: currentHex }}
                  onClick={applyHex}
                >
                  Apply
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="field__hint">
          This is how your chats will look with the selected font, accent color, and theme.
        </p>
      </div>

      {/* Color Theme */}
      <SettingsGroup title="Color Theme">
        <div className="appearance-theme-grid" role="radiogroup" aria-label="Color theme">
          {themeOptions.map((item) => {
            const Icon = item.icon;
            const active = theme === item.value;
            return (
              <button
                key={item.value}
                type="button"
                role="radio"
                aria-checked={active}
                className={`appearance-theme-card${active ? ' is-active' : ''}`}
                onClick={() => setTheme(item.value)}
              >
                <span className="appearance-theme-card__icon">
                  <Icon size={18} />
                </span>
                <span className="appearance-theme-card__text">
                  <strong>{item.label}</strong>
                  <span>{item.hint}</span>
                </span>
                {active && <Check size={16} className="appearance-theme-card__check" />}
              </button>
            );
          })}
        </div>
      </SettingsGroup>

      {/* System Preferences */}
      <SettingsGroup title="System Preferences">
        <div className="appearance-tabs" role="tablist">
          {([
            { id: 'display', label: 'Display', icon: Monitor },
            { id: 'performance', label: 'Performance', icon: Zap },
            { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
            { id: 'storage', label: 'Storage', icon: HardDrive },
          ] as const).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`appearance-tab${activeTab === tab.id ? ' is-active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'display' && (
          <div className="stack">
            <SettingsRow
              icon={<span className="appearance-row-aa" style={{ color: accentColor }}>Aa</span>}
              title="System UI Font"
              hint="Global typeface for navigation, headers, and UI"
              control={
                <div className="appearance-popover-anchor">
                  <button
                    type="button"
                    className="appearance-font-pill"
                    style={{ color: accentColor }}
                    onClick={() => {
                      setPaletteOpen(false);
                      setFontSearch('');
                      setFontPopoverAnchor((prev) => (prev === 'display-system' ? null : 'display-system'));
                    }}
                  >
                    <span style={{ fontFamily: systemFontOption.cssFamily }}>{systemFontOption.name}</span>
                    <ChevronRight size={14} />
                  </button>
                  {fontPopoverAnchor === 'display-system' && renderFontPopover('system')}
                </div>
              }
            />
            <ToggleRow
              icon={<Clock size={16} />}
              title="Follow Device Schedule"
              hint="Auto-switch theme at sunrise and sunset"
              checked={systemPrefs.autoThemeSchedule}
              onChange={(checked) => {
                updateSystemPrefs({ autoThemeSchedule: checked });
                if (checked) setTheme('system');
              }}
            />
            <ToggleRow
              icon={<Contrast size={16} />}
              title="True Black OLED Mode"
              hint="Deep pure black for battery saving on OLED"
              checked={systemPrefs.trueBlackOled}
              onChange={(checked) => updateSystemPrefs({ trueBlackOled: checked })}
            />
            <ToggleRow
              icon={<Smartphone size={16} />}
              title="Compact Message Bubbles"
              hint="Tighter padding for high-density chats"
              checked={systemPrefs.compactBubbles}
              onChange={(checked) => updateSystemPrefs({ compactBubbles: checked })}
            />
            <ToggleRow
              icon={<Minimize2 size={16} />}
              title="Compact UI"
              hint="Tighter spacing, cards, and controls across the app"
              checked={systemPrefs.compactUi}
              onChange={(checked) => updateSystemPrefs({ compactUi: checked })}
            />
            <ToggleRow
              icon={<Gift size={16} />}
              title="Seasonal Animations"
              hint="Festive app icon hats & subtle ambient animations for holidays"
              checked={systemPrefs.seasonalAnimations ?? true}
              onChange={(checked) => updateSystemPrefs({ seasonalAnimations: checked })}
            />
            {(systemPrefs.seasonalAnimations ?? true) && (() => {
              const autoId = detectOccasionForDate();
              const autoLabel = autoId ? `Auto (${OCCASIONS[autoId].shortLabel})` : 'Auto (by date)';
              const currentOverride: SeasonalOverride = systemPrefs.seasonalOverride ?? 'auto';
              return (
                <div className="seasonal-picker-box">
                  <div className="seasonal-picker-box__head">
                    <span className="seasonal-picker-box__title">Occasion Theme &amp; Preview</span>
                    <span className="seasonal-picker-box__sub">
                      {currentOverride === 'auto'
                        ? autoId
                          ? `Active today: ${OCCASIONS[autoId].name}`
                          : 'Automatically activates on holidays'
                        : currentOverride === 'none'
                          ? 'Hidden'
                          : `Previewing ${OCCASIONS[currentOverride].name}`}
                    </span>
                  </div>
                  <div className="seasonal-chips" role="radiogroup" aria-label="Seasonal occasion">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={currentOverride === 'auto'}
                      className={`seasonal-chip${currentOverride === 'auto' ? ' is-active' : ''}`}
                      onClick={() => updateSystemPrefs({ seasonalOverride: 'auto' })}
                    >
                      <span>{autoLabel}</span>
                    </button>
                    {OCCASION_LIST.map((item) => {
                      const active = currentOverride === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`seasonal-chip${active ? ' is-active' : ''}`}
                          onClick={() => updateSystemPrefs({ seasonalOverride: item.id })}
                        >
                          <SeasonalHatSvg occasion={item.id} size={18} />
                          <span>{item.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Custom App Icon Gallery (16 Icons: Auto + Classic + 8 Occasions + 7 Styles) */}
            {(() => {
              const selectedIcon: AppIconId = draftAppIcon;
              const hasIconChanges = draftAppIcon !== savedAppIcon;
              const autoResolved = resolveAppIconId('auto');
              const handleSaveAppIcon = () => {
                updateSystemPrefs({ appIcon: draftAppIcon });
                const label =
                  draftAppIcon === 'auto'
                    ? 'Auto (seasonal)'
                    : APP_ICON_CATALOG.find((i) => i.id === draftAppIcon)?.name ?? 'Classic';
                notify(`App icon updated to ${label}`);
              };
              return (
                <div className="seasonal-picker-box">
                  <div className="seasonal-picker-box__head">
                    <span className="seasonal-picker-box__title">App Icon ({APP_ICON_CATALOG.length} Styles)</span>
                    <span className="row" style={{ gap: 8, alignItems: 'center' }}>
                      <span className="seasonal-picker-box__sub">
                        {selectedIcon === 'auto'
                          ? 'Auto-switches for holidays'
                          : `Selected: ${APP_ICON_CATALOG.find((i) => i.id === selectedIcon)?.name ?? 'Classic'}`}
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveAppIcon}
                        aria-label="Save app icon"
                        title="Save app icon"
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: '999px',
                          border: '1px solid var(--border)',
                          background: hasIconChanges ? 'var(--primary)' : 'var(--card)',
                          color: hasIconChanges ? '#fff' : 'var(--primary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <Check size={15} strokeWidth={2.5} />
                      </button>
                    </span>
                  </div>
                  <div className="app-icon-grid" role="radiogroup" aria-label="App icon">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selectedIcon === 'auto'}
                      className={`app-icon-tile${selectedIcon === 'auto' ? ' is-active' : ''}`}
                      onClick={() => setDraftAppIcon('auto')}
                    >
                      <MiniChatAppIcon iconId={autoResolved} size={44} />
                      <span>Auto</span>
                    </button>
                    {APP_ICON_CATALOG.map((icon) => {
                      const active = selectedIcon === icon.id;
                      return (
                        <button
                          key={icon.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`app-icon-tile${active ? ' is-active' : ''}`}
                          onClick={() => setDraftAppIcon(icon.id)}
                        >
                          <MiniChatAppIcon iconId={icon.id} size={44} />
                          <span>{icon.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {/* Chat Controls */}
            {/* Offline & Emergency Texts toggle disabled on web (web receives offline messages, mobile sends them)
            <ToggleRow
              icon={<CloudOff size={16} />}
              title="Offline & Emergency Texts"
              hint={`Send text messages without coming online (${offlineQuota.remaining}/${offlineQuota.limit} left this month)`}
              checked={offlineEnabled}
              onChange={(checked) => {
                setOfflineEnabled(checked);
                setOfflineSendMode(checked);
              }}
            />
            */}
            <ToggleRow
              icon={<Link2 size={16} />}
              title="Rich Link Previews"
              hint="Generate rich preview cards for website links in chat"
              checked={systemPrefs.linkPreviews ?? true}
              onChange={(checked) => updateSystemPrefs({ linkPreviews: checked })}
            />
            <ToggleRow
              icon={<CornerDownLeft size={16} />}
              title="Enter Key Sends Message"
              hint="Press Enter to send, Shift+Enter for a new line"
              checked={systemPrefs.sendWithEnter ?? true}
              onChange={(checked) => updateSystemPrefs({ sendWithEnter: checked })}
            />
            <ToggleRow
              icon={<Archive size={16} />}
              title="Keep Chats Archived"
              hint="Archived chats stay archived even when new messages arrive"
              checked={systemPrefs.keepChatsArchived ?? false}
              onChange={(checked) => updateSystemPrefs({ keepChatsArchived: checked })}
            />
            <SettingsRow
              icon={<Check size={16} />}
              title="Send Tick Style"
              hint="Choose how sent & read indicators appear on your messages"
              control={
                <div className="seasonal-chips" role="radiogroup" aria-label="Send tick style" style={{ flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: 360 }}>
                  {CHAT_TICK_OPTIONS.map((opt) => {
                    const active = (systemPrefs.chatTickStyle ?? 'classic') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`seasonal-chip${active ? ' is-active' : ''}`}
                        onClick={() => updateSystemPrefs({ chatTickStyle: opt.id })}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                      >
                        <MessageTick status="read" tickStyle={opt.id} size={12} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              }
            />
            <SettingsRow
              icon={<Eye size={16} />}
              title="Default View-Once / Twice Mode"
              hint="Default ephemeral view limit for newly composed messages"
              control={
                <div className="seasonal-chips" role="radiogroup" aria-label="Default view limit">
                  {([
                    { val: 0, label: 'Off' },
                    { val: 1, label: '1× Once' },
                    { val: 2, label: '2× Twice' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      role="radio"
                      aria-checked={(systemPrefs.defaultViewLimit ?? 0) === opt.val}
                      className={`seasonal-chip${(systemPrefs.defaultViewLimit ?? 0) === opt.val ? ' is-active' : ''}`}
                      onClick={() => updateSystemPrefs({ defaultViewLimit: opt.val })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              }
            />
          </div>
        )}

        {activeTab === 'performance' && (
          <div className="stack">
            <ToggleRow
              icon={<Zap size={16} />}
              title="Reduce Animations & Blur"
              hint="Disables transitions and backdrop blur effects"
              checked={systemPrefs.reduceMotion}
              onChange={(checked) => updateSystemPrefs({ reduceMotion: checked })}
            />
            <ToggleRow
              icon={<Play size={16} />}
              title="Auto-Play Media & GIFs"
              hint="Automatically play animated media in chats"
              checked={systemPrefs.autoPlayMedia}
              onChange={(checked) => updateSystemPrefs({ autoPlayMedia: checked })}
            />
          </div>
        )}

        {activeTab === 'accessibility' && (
          <div className="stack">
            <ToggleRow
              icon={<Accessibility size={16} />}
              title="High Contrast Typography"
              hint="Increases border visibility and text contrast"
              checked={systemPrefs.highContrast}
              onChange={(checked) => updateSystemPrefs({ highContrast: checked })}
            />
            <ToggleRow
              icon={<Volume2 size={16} />}
              title="In-App Audio Feedback"
              hint="Play subtle audio cues for sent and received messages"
              checked={systemPrefs.audioFeedback}
              onChange={(checked) => updateSystemPrefs({ audioFeedback: checked })}
            />
          </div>
        )}

        {activeTab === 'storage' && (
          <div className="stack">
            <SettingsRow
              icon={<Trash2 size={16} />}
              title="Clear Font Cache"
              hint="Refresh cached webfont stylesheets"
              control={
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => notify('Font cache cleared')}
                >
                  Clear
                </button>
              }
            />
            <SettingsRow
              icon={<RotateCcw size={16} />}
              title="Reset All to System Defaults"
              hint="Restores theme, accent color (#f05a47), Inter fonts, and display toggles"
              control={
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    resetAppearanceDefaults();
                    setHexInput(DEFAULT_ACCENT_COLOR);
                    notify('Appearance reset to defaults');
                  }}
                >
                  <RotateCcw size={14} /> Reset Defaults
                </button>
              }
            />
          </div>
        )}
      </SettingsGroup>

    </div>
  );
}
