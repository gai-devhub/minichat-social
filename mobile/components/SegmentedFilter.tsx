import * as Haptics from 'expo-haptics';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Text } from '@/context/theme-context';
import {
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useColors } from '@/hooks/useColors';

export interface SegmentedFilterOption<T extends string = string> {
  key: T;
  label: string;
  badge?: number | string;
}

interface SegmentedFilterProps<T extends string = string> {
  options: ReadonlyArray<SegmentedFilterOption<T> | T>;
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  align?: 'right' | 'center' | 'left';
}

interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function withSoftTint(color: string, isDark: boolean): string {
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return `${color}${isDark ? '29' : '1F'}`;
  }
  return isDark ? 'rgba(255, 128, 108, 0.16)' : 'rgba(240, 90, 71, 0.12)';
}

export function SegmentedFilter<T extends string = string>({
  options,
  value,
  onChange,
  style,
  accessibilityLabel,
  align = 'right',
}: SegmentedFilterProps<T>) {
  const colors = useColors();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorRect | null>(null);
  const [measuredMenuWidth, setMeasuredMenuWidth] = useState<number | null>(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((option) => {
        if (typeof option === 'string') {
          return {
            key: option as T,
            label: option.charAt(0).toUpperCase() + option.slice(1),
            badge: undefined as number | string | undefined,
          };
        }
        return option;
      }),
    [options],
  );

  const activeOption = normalizedOptions.find((opt) => opt.key === value);
  const denseDashes = normalizedOptions.length >= 4;
  const dashHeight = denseDashes ? 2.4 : 2.8;
  const dashGap = denseDashes ? 1.8 : 2.3;
  const dashRadius = dashHeight / 2;

  const openMenu = useCallback(() => {
    Haptics.selectionAsync();
    if (triggerRef.current && typeof triggerRef.current.measureInWindow === 'function') {
      triggerRef.current.measureInWindow((x, y, width, height) => {
        setAnchor({ x, y, width, height });
        setOpen(true);
      });
    } else {
      setAnchor(null);
      setOpen(true);
    }
  }, []);

  const handleSelect = useCallback(
    (key: T) => {
      Haptics.selectionAsync();
      setOpen(false);
      if (key !== value) {
        onChange(key);
      }
    },
    [onChange, value],
  );

  const menuPosition = useMemo(() => {
    const minW = colors.compactUi ? 86 : 94;
    const longestLabelChars = normalizedOptions.reduce(
      (max, opt) => Math.max(max, opt.label.length),
      0,
    );
    const fallbackWidth = Math.max(minW, Math.round(longestLabelChars * 7.5 + 34));
    const effectiveWidth = measuredMenuWidth ?? fallbackWidth;
    const estimatedHeight =
      normalizedOptions.length * (colors.compactUi ? 32 : 35) + 12;
    const edgeMargin = 12;

    if (!anchor) {
      return {
        top: Math.max(edgeMargin, windowHeight * 0.2),
        left: Math.max(edgeMargin, windowWidth - effectiveWidth - edgeMargin),
      };
    }

    let left: number;
    if (align === 'center') {
      left = anchor.x + anchor.width / 2 - effectiveWidth / 2;
    } else if (align === 'left') {
      left = anchor.x;
    } else {
      left = anchor.x + anchor.width - effectiveWidth;
    }
    left = Math.min(
      Math.max(edgeMargin, left),
      Math.max(edgeMargin, windowWidth - effectiveWidth - edgeMargin),
    );

    let top = anchor.y + anchor.height + 8;
    if (top + estimatedHeight > windowHeight - 24) {
      top = Math.max(24, anchor.y - estimatedHeight - 8);
    }

    return { top, left };
  }, [
    align,
    anchor,
    colors.compactUi,
    measuredMenuWidth,
    normalizedOptions,
    windowHeight,
    windowWidth,
  ]);

  const activeBg = withSoftTint(colors.primary, colors.scheme === 'dark');

  return (
    <View ref={triggerRef} collapsable={false} style={[styles.wrap, style]}>
      <Pressable
        onPress={openMenu}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={
          accessibilityLabel ??
          `Filter: ${activeOption?.label ?? String(value)}`
        }
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [
          styles.triggerBtn,
          (open || pressed) && styles.triggerBtnPressed,
        ]}
      >
        <View style={[styles.dashStack, { gap: dashGap }]}>
          {normalizedOptions.map((option) => {
            const isActive = option.key === value;
            return (
              <View
                key={option.key}
                style={[
                  styles.dash,
                  {
                    height: dashHeight,
                    borderRadius: dashRadius,
                    backgroundColor: isActive
                      ? colors.primary
                      : colors.mutedForeground,
                  },
                ]}
              />
            );
          })}
        </View>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setOpen(false)}
          accessibilityLabel="Close filter menu"
        >
          <View
            onStartShouldSetResponder={() => true}
            onLayout={(event) => {
              const nextWidth = Math.ceil(event.nativeEvent.layout.width);
              if (nextWidth > 0 && nextWidth !== measuredMenuWidth) {
                setMeasuredMenuWidth(nextWidth);
              }
            }}
            style={[
              styles.menu,
              colors.compactUi && styles.menuCompact,
              {
                top: menuPosition.top,
                left: menuPosition.left,
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            {normalizedOptions.map((option) => {
              const isActive = option.key === value;
              return (
                <Pressable
                  key={option.key}
                  onPress={() => handleSelect(option.key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isActive }}
                  style={({ pressed }) => [
                    styles.option,
                    colors.compactUi && styles.optionCompact,
                    isActive && { backgroundColor: activeBg },
                    pressed && !isActive && { backgroundColor: colors.muted },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.optionText,
                      colors.compactUi && styles.optionTextCompact,
                      {
                        color: isActive ? colors.primary : colors.foreground,
                        fontFamily: isActive ? 'Inter_700Bold' : 'Inter_600SemiBold',
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                  {option.badge !== undefined && (
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: isActive ? colors.primary : colors.muted,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.badgeText,
                          {
                            color: isActive
                              ? colors.primaryForeground
                              : colors.mutedForeground,
                          },
                        ]}
                      >
                        {option.badge}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexGrow: 0,
    flexShrink: 0,
  },
  triggerBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  triggerBtnPressed: {
    opacity: 0.78,
  },
  dashStack: {
    width: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dash: {
    width: 16,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  menu: {
    position: 'absolute',
    minWidth: 94,
    padding: 5,
    gap: 2,
    borderRadius: 13,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 10,
  },
  menuCompact: {
    minWidth: 86,
    padding: 4,
    borderRadius: 11,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  optionCompact: {
    paddingVertical: 5.5,
    paddingHorizontal: 9,
    borderRadius: 8,
  },
  optionText: {
    fontSize: 13,
    letterSpacing: -0.1,
  },
  optionTextCompact: {
    fontSize: 12,
  },
  badge: {
    paddingHorizontal: 5.5,
    paddingVertical: 1,
    borderRadius: 8,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    lineHeight: 12,
  },
});
