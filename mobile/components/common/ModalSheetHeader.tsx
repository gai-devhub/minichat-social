import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/context/theme-context';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { useColors } from '@/hooks/useColors';

export function ModalSheetHandle({ style }: { style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return (
    <View style={[styles.handleWrap, style]}>
      <View style={[styles.handleBar, { backgroundColor: colors.border }]} />
    </View>
  );
}

interface ModalSheetHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  showHandle?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ModalSheetHeader({
  eyebrow,
  title,
  subtitle,
  onClose,
  showHandle = true,
  style,
}: ModalSheetHeaderProps) {
  const colors = useColors();
  return (
    <View style={style}>
      {showHandle && <ModalSheetHandle />}
      <View style={styles.header}>
        <View style={styles.textWrap}>
          {Boolean(eyebrow) && (
            <Text
              style={[
                styles.eyebrow,
                { color: colors.primary, fontFamily: colors.systemFontFamilyBold },
              ]}
              numberOfLines={1}
            >
              {eyebrow}
            </Text>
          )}
          <Text
            style={[
              styles.title,
              { color: colors.foreground, fontFamily: colors.systemFontFamilyBold },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {Boolean(subtitle) && (
            <Text
              style={[
                styles.subtitle,
                { color: colors.mutedForeground, fontFamily: colors.systemFontFamily },
              ]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          )}
        </View>
        <ModalCloseButton onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  handleWrap: {
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 2,
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingTop: 8,
    paddingHorizontal: 20,
    paddingBottom: 14,
    gap: 12,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  title: {
    fontSize: 22,
    lineHeight: 27,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 1,
  },
});
