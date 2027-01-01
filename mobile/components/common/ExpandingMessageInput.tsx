import React, { forwardRef, useRef, type ReactNode } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { TextInput } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';

export interface ExpandingMessageInputProps
  extends Omit<TextInputProps, 'style' | 'multiline'> {
  value: string;
  onChangeText: (text: string) => void;
  /** Optional slot rendered inside the pill on the right (e.g. emoji button, view-once pill). */
  rightAccessory?: ReactNode;
  /** Optional custom content replacing the TextInput (e.g. live voice recorder waveform). */
  overlayContent?: ReactNode;
  /** Called when Enter (without Shift) is pressed on web. */
  onSubmit?: () => void;
  /** Compact density mode (smaller padding/minHeight). */
  compact?: boolean;
  /** Minimum pill height in px (default 44, or 40 when compact). */
  minHeight?: number;
  /** Maximum pill height before internal scrolling begins (default 132). */
  maxHeight?: number;
  /** Preserve custom chat font family instead of system font. */
  preserveFont?: boolean;
  /** Extra style on the outer pill container. */
  containerStyle?: StyleProp<ViewStyle>;
  /** Extra style on the TextInput itself. */
  inputStyle?: StyleProp<TextStyle>;
}

/**
 * Shared WhatsApp / Telegram-style auto-expanding pill message composer.
 * Uses native Yoga/Fabric intrinsic multiline sizing inside a scrollbar-free ScrollView
 * so typing, word-wrapping, and Return newlines expand smoothly upward with zero visible
 * scrollbar on iOS, Android, and Web, and shrink back immediately when cleared.
 */
export const ExpandingMessageInput = forwardRef<TextInput, ExpandingMessageInputProps>(
  function ExpandingMessageInput(
    {
      value,
      onChangeText,
      rightAccessory,
      overlayContent,
      onSubmit,
      compact = false,
      minHeight,
      maxHeight = 132,
      preserveFont = false,
      containerStyle,
      inputStyle,
      placeholderTextColor,
      editable = true,
      maxLength = 2000,
      onKeyPress,
      ...rest
    },
    ref,
  ) {
    const colors = useColors();
    const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
    const resolvedMinHeight = minHeight ?? (compact ? 40 : 44);
    const verticalPadding = 12; // 6 top + 6 bottom on outer pill
    const minInputHeight = Math.max(28, resolvedMinHeight - verticalPadding);
    const maxInputHeight = Math.max(minInputHeight, maxHeight - verticalPadding);

    return (
      <View
        style={[
          styles.pillContainer,
          {
            minHeight: resolvedMinHeight,
            maxHeight,
            backgroundColor: colors.card,
          },
          containerStyle,
        ]}
      >
        {overlayContent ? (
          <View style={styles.overlayWrap}>{overlayContent}</View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={[styles.scrollWrap, { maxHeight: maxInputHeight }]}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            showsHorizontalScrollIndicator={false}
            bounces={false}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              scrollRef.current?.scrollToEnd({ animated: false });
            }}
          >
            <TextInput
              ref={ref}
              {...({ preserveFont } as any)}
              {...rest}
              value={value}
              onChangeText={onChangeText}
              editable={editable}
              multiline
              submitBehavior="newline"
              blurOnSubmit={false}
              scrollEnabled={false}
              maxLength={maxLength}
              placeholderTextColor={placeholderTextColor ?? colors.mutedForeground}
              onKeyPress={(e: any) => {
                onKeyPress?.(e);
                if (
                  onSubmit &&
                  Platform.OS === 'web' &&
                  e.nativeEvent?.key === 'Enter' &&
                  !e.nativeEvent?.shiftKey
                ) {
                  e.preventDefault?.();
                  onSubmit();
                }
              }}
              style={[
                styles.textInput,
                {
                  minHeight: minInputHeight,
                  color: colors.foreground,
                  fontSize: compact ? 14 : 15,
                  lineHeight: compact ? 19 : 21,
                },
                preserveFont && { fontFamily: colors.chatFontFamily },
                Platform.OS === 'web' &&
                  ({ outlineStyle: 'none', outlineWidth: 0, scrollbarWidth: 'none' } as any),
                inputStyle,
              ]}
            />
          </ScrollView>
        )}

        {Boolean(rightAccessory) && (
          <View style={styles.rightAccessoryWrap}>{rightAccessory}</View>
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  pillContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderRadius: 22,
    paddingLeft: 16,
    paddingRight: 8,
    paddingVertical: 6,
  },
  overlayWrap: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 32,
  },
  scrollWrap: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  textInput: {
    flex: 1,
    paddingTop: Platform.OS === 'ios' ? 5 : 4,
    paddingBottom: Platform.OS === 'ios' ? 5 : 4,
    paddingHorizontal: 0,
    margin: 0,
    textAlignVertical: 'center',
  },
  rightAccessoryWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 6,
    minHeight: 32,
    justifyContent: 'center',
  },
});
