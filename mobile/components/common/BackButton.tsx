import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React from 'react';
import {
  Insets,
  Pressable,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useColors } from '@/hooks/useColors';

export interface BackButtonProps {
  onPress?: () => void;
  size?: number;
  iconSize?: number;
  borderRadius?: number;
  color?: string;
  backgroundColor?: string;
  style?: StyleProp<ViewStyle>;
  hitSlop?: Insets | number;
  testID?: string;
  accessibilityLabel?: string;
}

export function BackButton({
  onPress,
  size = 38,
  iconSize = 20,
  borderRadius,
  color,
  backgroundColor,
  style,
  hitSlop = 10,
  testID = 'back-button',
  accessibilityLabel = 'Go back',
}: BackButtonProps) {
  const colors = useColors();
  const effectiveSize = colors.compactUi ? Math.round(size * 0.85) : size;
  const effectiveIconSize = colors.compactUi ? Math.round(iconSize * 0.9) : iconSize;
  const effectiveRadius =
    borderRadius !== undefined
      ? (colors.compactUi ? Math.round(borderRadius * 0.85) : borderRadius)
      : Math.round(effectiveSize / 2);

  const handlePress = () => {
    Haptics.selectionAsync();
    if (onPress) {
      onPress();
    } else {
      router.back();
    }
  };

  const softSurface =
    colors.scheme === 'dark' ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.62)';

  return (
    <Pressable
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        {
          width: effectiveSize,
          height: effectiveSize,
          borderRadius: effectiveRadius,
          backgroundColor: backgroundColor ?? softSurface,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
      hitSlop={hitSlop}
    >
      <Ionicons
        name="chevron-back"
        size={effectiveIconSize}
        color={color ?? colors.primary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
