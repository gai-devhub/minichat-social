import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/context/theme-context';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { useColors } from '@/hooks/useColors';

interface ModalSheetHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
}

export function ModalSheetHeader({
  eyebrow,
  title,
  subtitle,
  onClose,
}: ModalSheetHeaderProps) {
  const colors = useColors();
  return (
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
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingTop: 22,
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
