import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/context/theme-context';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { useColors } from '@/hooks/useColors';
import { APP_LANGUAGES, useTranslation } from '@/i18n/translations';

export interface LanguagePickerModalProps {
  visible: boolean;
  selectedLanguageId: string;
  onSelect: (langId: string) => void;
  onClose: () => void;
  eyebrow?: string;
}

export function LanguagePickerModal({
  visible,
  selectedLanguageId,
  onSelect,
  onClose,
  eyebrow = 'LANGUAGE',
}: LanguagePickerModalProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (visible) {
      setSearch('');
    }
  }, [visible]);

  const filteredLanguages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return APP_LANGUAGES;
    return APP_LANGUAGES.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.native.toLowerCase().includes(q) ||
        l.region.toLowerCase().includes(q),
    );
  }, [search]);

  const listMaxHeight = Math.min(Math.max(240, Math.round(height * 0.54)), 480);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.modalBackdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.bottomSheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          <ModalSheetHeader
            eyebrow={eyebrow}
            title={t('appearance.selectLanguage')}
            subtitle={t('appearance.selectLanguageSub')}
            onClose={onClose}
          />

          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons
              name="search-outline"
              size={17}
              color={colors.mutedForeground}
              style={styles.searchIcon}
            />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t('appearance.searchLanguages')}
              placeholderTextColor={colors.mutedForeground}
              style={[
                styles.searchInput,
                { color: colors.foreground, fontFamily: colors.systemFontFamily },
              ]}
              autoCapitalize="none"
              autoCorrect={false}
              clearButtonMode="while-editing"
            />
            {search.length > 0 && (
              <Pressable onPress={() => setSearch('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.mutedForeground} />
              </Pressable>
            )}
          </View>

          <ScrollView
            style={{ maxHeight: listMaxHeight }}
            contentContainerStyle={[
              styles.scrollContent,
              { paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {filteredLanguages.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text
                  style={[
                    styles.emptyText,
                    { color: colors.mutedForeground, fontFamily: colors.systemFontFamily },
                  ]}
                >
                  {t('appearance.noLanguagesFound')}
                </Text>
              </View>
            ) : (
              filteredLanguages.map((lang, index) => {
                const isSelected = selectedLanguageId === lang.id;
                return (
                  <React.Fragment key={lang.id}>
                    <Pressable
                      onPress={() => onSelect(lang.id)}
                      style={({ pressed }) => [
                        styles.row,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <View style={styles.rowTextWrap}>
                        <Text
                          preserveTranslation
                          style={[
                            styles.rowLabel,
                            {
                              color: isSelected ? colors.primary : colors.foreground,
                              fontFamily: isSelected
                                ? colors.systemFontFamilyBold
                                : colors.systemFontFamily,
                            },
                          ]}
                        >
                          {lang.label}
                        </Text>
                        <Text
                          preserveTranslation
                          style={[
                            styles.rowNative,
                            {
                              color: colors.mutedForeground,
                              fontFamily: colors.systemFontFamily,
                            },
                          ]}
                        >
                          {lang.native}
                        </Text>
                      </View>
                      {isSelected && (
                        <Ionicons
                          name="checkmark"
                          size={20}
                          color={colors.primary}
                          style={styles.checkmark}
                        />
                      )}
                    </Pressable>
                    {index < filteredLanguages.length - 1 && (
                      <View style={[styles.divider, { backgroundColor: colors.border }]} />
                    )}
                  </React.Fragment>
                );
              })
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheet: {
    maxHeight: '85%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 0,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 20,
    marginBottom: 8,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    height: '100%',
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: 4,
  },
  rowTextWrap: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: 14.5,
    marginBottom: 2,
  },
  rowNative: {
    fontSize: 12,
    lineHeight: 16,
  },
  checkmark: {
    marginLeft: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 4,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  emptyText: {
    fontSize: 13,
  },
});
