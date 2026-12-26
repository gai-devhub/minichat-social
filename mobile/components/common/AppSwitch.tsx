import React from 'react';
import { Platform, Switch, type SwitchProps } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';

export interface AppSwitchProps extends Omit<SwitchProps, 'trackColor' | 'thumbColor' | 'ios_backgroundColor'> {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  /** Disable haptic feedback on toggle (enabled by default). */
  disableHaptics?: boolean;
}

/**
 * Shared MiniChat toggle switch matching the Notifications screen design.
 * Automatically adapts to theme accent color, light/dark borders, haptics, and Compact UI scaling.
 */
export function AppSwitch({
  value,
  onValueChange,
  disableHaptics = false,
  disabled,
  style,
  ...rest
}: AppSwitchProps) {
  const colors = useColors();

  const handleChange = (next: boolean) => {
    if (!disableHaptics && colors.hapticsEnabled) {
      Haptics.selectionAsync();
    }
    onValueChange?.(next);
  };

  return (
    <Switch
      {...rest}
      value={value}
      disabled={disabled}
      onValueChange={handleChange}
      trackColor={{ false: colors.border, true: colors.primary }}
      thumbColor={Platform.OS === 'android' ? '#FFFFFF' : undefined}
      ios_backgroundColor={colors.border}
      style={[
        colors.compactUi && { transform: [{ scale: 0.84 }] },
        style,
      ]}
    />
  );
}
