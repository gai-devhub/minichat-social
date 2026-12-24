import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useColors } from '@/hooks/useColors';

export interface ModalCloseButtonProps {
  onPress: () => void;
}

const CLOSE_BUTTON_SIZE = 32;

export function ModalCloseButton({ onPress }: ModalCloseButtonProps) {
  const colors = useColors();
  const btnSize = colors.compactUi ? 27 : CLOSE_BUTTON_SIZE;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      hitSlop={8}
      style={({ pressed }) => [
        styles.closeBtn,
        {
          width: btnSize,
          height: btnSize,
          borderRadius: Math.round(btnSize * 0.35),
          backgroundColor: colors.card,
          borderColor: colors.border,
          opacity: pressed ? 0.75 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Close modal"
    >
      <Ionicons name="close" size={Math.round(btnSize * 0.56)} color={colors.foreground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  closeBtn: {
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
