import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';

export interface FloatingSaveButtonProps {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  visible?: boolean;
  accessibilityLabel?: string;
  bottomOffset?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable floating action button (bottom-right) used across Profile and Settings pages.
 */
export function FloatingSaveButton({
  onPress,
  loading = false,
  disabled = false,
  visible = true,
  accessibilityLabel = 'Save changes',
  bottomOffset = 0,
  icon = 'checkmark',
  style,
}: FloatingSaveButtonProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  if (!visible) return null;

  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    Haptics.selectionAsync();
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={isDisabled}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        {
          bottom: Math.max(insets.bottom, 18) + bottomOffset,
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed || isDisabled ? 0.72 : 1,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Ionicons name={icon} size={18} color={colors.primary} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 20,
    zIndex: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 4,
  },
});
