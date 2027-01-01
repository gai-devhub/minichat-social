import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';

export const AVAILABILITY_OPTIONS = [
  { value: 'Show Active', label: 'Show Active', color: '#22C55E' },
  { value: 'Do Not Disturb', label: 'Do Not Disturb', color: '#EF4444' },
  { value: 'Away', label: 'Away', color: '#F59E0B' },
  { value: 'Busy', label: 'Busy', color: '#F97316' },
  { value: 'Appear Offline', label: 'Appear Offline', color: '#64748B' },
] as const;

export function normalizeAvailabilityValue(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'available') return 'Show Active';
  const found = AVAILABILITY_OPTIONS.find(
    (opt) => opt.value.toLowerCase() === trimmed.toLowerCase(),
  );
  return found ? found.value : 'Show Active';
}

interface AvailabilityPopoverProps {
  value: string;
  onChange: (next: string) => void;
  align?: 'left' | 'right' | 'center';
}

/**
 * Compact floating availability popover anchored right underneath the trigger pill
 * (matches SegmentedFilter's popup style instead of an inline expanding dropdown).
 */
export function AvailabilityPopover({
  value,
  onChange,
  align = 'right',
}: AvailabilityPopoverProps) {
  const colors = useColors();
  const isDark = colors.scheme === 'dark';
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const triggerRef = useRef<React.ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  const normalized = normalizeAvailabilityValue(value);
  const activeOption =
    AVAILABILITY_OPTIONS.find((opt) => opt.value === normalized) ?? AVAILABILITY_OPTIONS[0];

  const openPopover = useCallback(() => {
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

  const menuPos = useMemo(() => {
    const menuWidth = 186;
    const menuHeight = AVAILABILITY_OPTIONS.length * 38 + 12;
    const margin = 12;

    if (!anchor) {
      return {
        top: Math.max(margin, windowHeight * 0.28),
        left: Math.max(margin, windowWidth - menuWidth - margin),
      };
    }

    let left =
      align === 'left'
        ? anchor.x
        : align === 'center'
          ? anchor.x + anchor.width / 2 - menuWidth / 2
          : anchor.x + anchor.width - menuWidth;
    left = Math.max(margin, Math.min(left, windowWidth - menuWidth - margin));

    let top = anchor.y + anchor.height + 6;
    if (top + menuHeight > windowHeight - margin) {
      top = Math.max(margin, anchor.y - menuHeight - 6);
    }

    return { top, left };
  }, [anchor, align, windowWidth, windowHeight]);

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <Pressable
          onPress={openPopover}
          style={({ pressed }) => [
            styles.triggerPlain,
            { opacity: pressed ? 0.65 : 1 },
          ]}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Availability: ${activeOption.label}`}
        >
          <View style={[styles.dot, { backgroundColor: activeOption.color }]} />
          <Text style={[styles.triggerText, { color: colors.foreground }]}>
            {activeOption.label}
          </Text>
          <Ionicons
            name={open ? 'chevron-up' : 'chevron-down'}
            size={13}
            color={colors.mutedForeground}
          />
        </Pressable>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View
            onStartShouldSetResponder={() => true}
            style={[
              styles.popoverCard,
              colors.compactUi && styles.popoverCardCompact,
              {
                top: menuPos.top,
                left: menuPos.left,
                backgroundColor: colors.card,
                borderColor: colors.border,
                shadowColor: '#000000',
                shadowOpacity: isDark ? 0.36 : 0.14,
              },
            ]}
          >
            {AVAILABILITY_OPTIONS.map((opt, idx) => {
              const selected = opt.value === normalized;
              return (
                <React.Fragment key={opt.value}>
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setOpen(false);
                      if (opt.value !== normalized) onChange(opt.value);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    style={({ pressed }) => [
                      styles.optionRow,
                      colors.compactUi && styles.optionRowCompact,
                      pressed && { backgroundColor: colors.muted },
                    ]}
                  >
                    <View style={styles.optionLeft}>
                      <View style={[styles.dot, { backgroundColor: opt.color }]} />
                      <Text
                        style={[
                          styles.optionText,
                          colors.compactUi && styles.optionTextCompact,
                          {
                            color: selected ? colors.primary : colors.foreground,
                            fontFamily: selected ? 'Inter_600SemiBold' : 'Inter_500Medium',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </View>
                    {selected && (
                      <Ionicons name="checkmark" size={15} color={colors.primary} />
                    )}
                  </Pressable>
                  {idx < AVAILABILITY_OPTIONS.length - 1 && (
                    <View style={[styles.optionDivider, { backgroundColor: colors.border }]} />
                  )}
                </React.Fragment>
              );
            })}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  triggerPlain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  triggerText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12.5,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  popoverCard: {
    position: 'absolute',
    minWidth: 186,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 10,
    overflow: 'hidden',
  },
  popoverCardCompact: {
    minWidth: 172,
    borderRadius: 12,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  optionRowCompact: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flexShrink: 1,
  },
  optionDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
  },
  optionText: {
    fontSize: 13.5,
    letterSpacing: -0.1,
  },
  optionTextCompact: {
    fontSize: 12.5,
  },
});
