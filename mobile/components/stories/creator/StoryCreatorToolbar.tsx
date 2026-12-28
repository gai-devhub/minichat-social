import { SegmentedFilter } from '@/components/common/SegmentedFilter';
import { Text, TextInput } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { FONTS_LIST } from '@/hooks/useFonts';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import ColorPicker, { HueSlider, Panel1 } from 'reanimated-color-picker';
import { createStoryStyles as styles } from './createStoryStyles';
import { StatusCreatorMode } from './storyCreatorConstants';

export interface StoryCreatorToolbarProps {
  statusType: StatusCreatorMode;
  selectedFont: string;
  selectedBgColor: string;
  showFontDropdown: boolean;
  showColorPicker: boolean;
  fontSearchQuery: string;
  onChangeStatusType: (mode: StatusCreatorMode) => void;
  onToggleFontDropdown: () => void;
  onToggleColorPicker: () => void;
  onCloseColorPicker: () => void;
  onSelectBgColor: (hex: string) => void;
  onChangeFontSearchQuery: (q: string) => void;
  onSelectFont: (fontFamily: string) => void;
  onPickFromGallery: () => void;
  onTakePhoto: () => void;
}

export function StoryCreatorToolbar({
  statusType,
  selectedFont,
  selectedBgColor,
  showFontDropdown,
  showColorPicker,
  fontSearchQuery,
  onChangeStatusType,
  onToggleFontDropdown,
  onToggleColorPicker,
  onCloseColorPicker,
  onSelectBgColor,
  onChangeFontSearchQuery,
  onSelectFont,
  onPickFromGallery,
  onTakePhoto,
}: StoryCreatorToolbarProps) {
  const colors = useColors();

  const filteredFonts = useMemo(() => {
    if (!fontSearchQuery.trim()) return FONTS_LIST;
    const q = fontSearchQuery.toLowerCase();
    return FONTS_LIST.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        f.tag.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [fontSearchQuery]);

  return (
    <>
      {/* Unified Toolbar: [Font Picker + Color/Media Picker] ... [Text|Media|Audio Filter] */}
      <View style={styles.toolbarRow}>
        {/* LEFT: Font Picker + Color Picker (or Media actions) grouped together */}
        <View style={styles.toolbarLeftGroup}>
          <Pressable
            onPress={() => {
              Haptics.selectionAsync();
              onToggleFontDropdown();
            }}
            style={[
              styles.fontDropdownTrigger,
              colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
              {
                backgroundColor: showFontDropdown ? colors.primary : colors.background,
                borderColor: showFontDropdown ? colors.primary : colors.border,
              },
            ]}
          >
            <Text
              {...({ preserveFont: true } as any)}
              style={[
                styles.fontDropdownLabel,
                colors.compactUi && { fontSize: 13 },
                {
                  fontFamily: selectedFont,
                  color: showFontDropdown ? colors.primaryForeground : colors.primary,
                },
              ]}
            >
              Aa
            </Text>
          </Pressable>

          {statusType === 'media' ? (
            <View style={styles.mediaToolbarActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open gallery and videos"
                onPress={onPickFromGallery}
                style={[
                  styles.mediaToolbarButton,
                  colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Ionicons name="images-outline" size={colors.compactUi ? 15 : 17} color={colors.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open camera"
                onPress={onTakePhoto}
                style={[
                  styles.mediaToolbarButton,
                  colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Ionicons name="camera-outline" size={colors.compactUi ? 15 : 17} color={colors.primary} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.colorPickerWrapper}>
              {/* Floating color picker popover anchored below this button */}
              {showColorPicker && (
                <View style={[styles.miniPopoverCard, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  {/* Header */}
                  <View style={styles.miniPopoverHeader}>
                    <View style={styles.miniPopoverTitleRow}>
                      <View style={[styles.miniColorPreviewCircle, { backgroundColor: selectedBgColor }]} />
                      <Text style={[styles.miniPopoverTitle, { color: colors.foreground }]}>
                        {selectedBgColor.toUpperCase()}
                      </Text>
                    </View>
                    <Pressable onPress={onCloseColorPicker} hitSlop={8} style={styles.miniPopoverCloseBtn}>
                      <Ionicons name="close" size={15} color={colors.mutedForeground} />
                    </Pressable>
                  </View>

                  {/* Interactive Reanimated Color Picker (Compact) */}
                  <ColorPicker
                    value={selectedBgColor}
                    onChangeJS={({ hex }: { hex: string }) => {
                      onSelectBgColor(hex);
                    }}
                    onCompleteJS={({ hex }: { hex: string }) => {
                      onSelectBgColor(hex);
                    }}
                    style={styles.reanimatedPickerCompact}
                  >
                    <Panel1 style={styles.colorPickerPanelCompact} />
                    <HueSlider style={styles.colorPickerHueCompact} />
                  </ColorPicker>
                </View>
              )}

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onToggleColorPicker();
                }}
                style={[
                  styles.colorPickerTrigger,
                  colors.compactUi && { width: 32, height: 32, borderRadius: 10 },
                  {
                    backgroundColor: showColorPicker ? colors.primary : colors.background,
                    borderColor: showColorPicker ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="color-palette-outline"
                  size={colors.compactUi ? 16 : 20}
                  color={showColorPicker ? colors.primaryForeground : colors.primary}
                />
              </Pressable>
            </View>
          )}
        </View>

        {/* FAR RIGHT: Segmented Filter */}
        <SegmentedFilter
          options={
            [
              { key: 'text', label: 'Text' },
              { key: 'media', label: 'Media' },
              { key: 'audio', label: 'Audio' },
            ] as const
          }
          value={statusType}
          align="right"
          accessibilityLabel="Select status type"
          onChange={onChangeStatusType}
        />
      </View>

      {/* Font Dropdown Overlay */}
      {showFontDropdown && (
        <View style={[styles.fontDropdownOverlay, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.fontDropdownSearchRow, { backgroundColor: colors.background, borderColor: colors.border }]}>
            <Ionicons name="search-outline" size={13} color={colors.mutedForeground} />
            <TextInput
              value={fontSearchQuery}
              onChangeText={onChangeFontSearchQuery}
              placeholder="Search fonts..."
              placeholderTextColor={colors.mutedForeground}
              style={[styles.fontSearchInput, { color: colors.foreground }]}
              autoFocus
            />
            {fontSearchQuery.length > 0 && (
              <Pressable onPress={() => onChangeFontSearchQuery('')} hitSlop={6}>
                <Ionicons name="close-circle" size={13} color={colors.mutedForeground} />
              </Pressable>
            )}
          </View>
          <ScrollView
            style={styles.fontDropdownScroll}
            contentContainerStyle={styles.fontDropdownScrollContent}
            showsVerticalScrollIndicator={true}
            nestedScrollEnabled={true}
            keyboardShouldPersistTaps="handled"
          >
            {filteredFonts.length > 0 ? (
              filteredFonts.map((f) => {
                const targetFont = f.fontFamilyBold || f.fontFamily;
                const isSelected = selectedFont === targetFont || selectedFont === f.fontFamily;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => {
                      Haptics.selectionAsync();
                      onSelectFont(targetFont);
                    }}
                    style={[
                      styles.fontDropdownItem,
                      isSelected && { backgroundColor: colors.primary + '22' },
                    ]}
                  >
                    <Text
                      {...({ preserveFont: true } as any)}
                      style={[
                        styles.fontDropdownItemText,
                        { fontFamily: f.fontFamily, color: isSelected ? colors.primary : colors.foreground },
                      ]}
                      numberOfLines={1}
                    >
                      {f.name}
                    </Text>
                    {isSelected && <Ionicons name="checkmark" size={15} color={colors.primary} />}
                  </Pressable>
                );
              })
            ) : (
              <Text style={[styles.noFontText, { color: colors.mutedForeground }]}>
                No fonts matching "{fontSearchQuery}"
              </Text>
            )}
          </ScrollView>
        </View>
      )}
    </>
  );
}

