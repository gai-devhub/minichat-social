import { AppSwitch } from '@/components/common/AppSwitch';
import React, { useCallback, useEffect, useState } from 'react';
import { Text } from '@/context/theme-context';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColors } from '@/hooks/useColors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { useTranslation } from '@/i18n/translations';
import { ModalSheetHeader } from '@/components/common/ModalSheetHeader';
import { bundledChatTones, playChatTone, stopChatTone, type ChatTone } from '@/services/chatToneService';

const STORAGE_KEY = '@minichat_notification_settings_v1';

interface NotificationPrefs {
  messages_enabled: boolean;
  groups_enabled: boolean;
  mentions_enabled: boolean;
  calls_enabled: boolean;
  stories_enabled: boolean;
  marketing_enabled: boolean;
  in_app_sounds: boolean;
  in_app_vibrate: boolean;
  in_app_preview: boolean;
  show_message_preview: boolean;
  sound: string;
  vibration: string;
  preview_mode: string;
  include_muted_badge: boolean;
  count_unread_messages: boolean;
  contact_joined: boolean;
  pinned_messages: boolean;
}

const DEFAULT_PREFS: NotificationPrefs = {
  messages_enabled: true,
  groups_enabled: true,
  mentions_enabled: true,
  calls_enabled: true,
  stories_enabled: true,
  marketing_enabled: false,
  in_app_sounds: true,
  in_app_vibrate: true,
  in_app_preview: true,
  show_message_preview: true,
  sound: 'Chime',
  vibration: 'Default',
  preview_mode: 'Name & Message',
  include_muted_badge: false,
  count_unread_messages: true,
  contact_joined: true,
  pinned_messages: true,
};

const VIBRATION_OPTIONS = ['Default', 'Short', 'Long', 'Off'];
const RINGTONE_OPTIONS: string[] = [...bundledChatTones, 'Silent'];
const PREVIEW_OPTIONS = ['Name & Message', 'Name Only', 'No Preview'];

type PickerType = 'vibration' | 'sound' | 'preview_mode' | null;

export default function NotificationsScreen() {
  const colors = useColors();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [activePicker, setActivePicker] = useState<PickerType>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const cached = await AsyncStorage.getItem(STORAGE_KEY);
        if (cached && active) {
          setPrefs((prev) => ({ ...prev, ...JSON.parse(cached) }));
        }
      } catch {}

      try {
        const token = await AsyncStorage.getItem('@minichat_access_token');
        if (!token) return;
        const res = await fetch(`${getApiBaseUrl()}/auth/notification-settings`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok && active) {
          const data = await res.json();
          setPrefs((prev) => {
            const merged = { ...prev, ...data };
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
            return merged;
          });
        }
      } catch {}
    })();
    return () => {
      active = false;
    };
  }, []);

  const updatePref = useCallback(async (patch: Partial<NotificationPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      (async () => {
        try {
          const token = await AsyncStorage.getItem('@minichat_access_token');
          if (!token) return;
          await fetch(`${getApiBaseUrl()}/auth/notification-settings`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              messages_enabled: next.messages_enabled,
              groups_enabled: next.groups_enabled,
              mentions_enabled: next.mentions_enabled,
              calls_enabled: next.calls_enabled,
              stories_enabled: next.stories_enabled,
              marketing_enabled: next.marketing_enabled,
              in_app_sounds: next.in_app_sounds,
              in_app_vibrate: next.in_app_vibrate,
              in_app_preview: next.in_app_preview,
              show_message_preview: next.preview_mode !== 'No Preview',
              sound: next.sound,
              vibration: next.vibration,
              preview_mode: next.preview_mode,
            }),
          });
        } catch {}
      })();
      return next;
    });
  }, []);

  const handleResetAll = () => {
    Haptics.selectionAsync();
    Alert.alert(
      'Reset All Notifications',
      'Reset all notification sounds, previews, and alert toggles back to defaults?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            void updatePref({ ...DEFAULT_PREFS });
          },
        },
      ],
    );
  };

  const pickerOptions =
    activePicker === 'vibration'
      ? VIBRATION_OPTIONS
      : activePicker === 'sound'
        ? RINGTONE_OPTIONS
        : PREVIEW_OPTIONS;
  const pickerCurrent =
    activePicker === 'vibration'
      ? prefs.vibration
      : activePicker === 'sound'
        ? prefs.sound
        : prefs.preview_mode;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Stack.Screen options={{ title: t('notifications.title') }} />

      <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}>
        {/* Message Notifications */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('notifications.section.messages')}</Text>
          <View style={styles.listContainer}>
            <RowToggle
              label={t('notifications.privateChats')}
              value={prefs.messages_enabled}
              onValueChange={(v) => void updatePref({ messages_enabled: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle
              label={t('notifications.groups')}
              value={prefs.groups_enabled}
              onValueChange={(v) => void updatePref({ groups_enabled: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle
              label={t('notifications.channelsStories')}
              value={prefs.stories_enabled}
              onValueChange={(v) => void updatePref({ stories_enabled: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowLink
              label={t('notifications.preview')}
              value={prefs.preview_mode}
              colors={colors}
              onPress={() => setActivePicker('preview_mode')}
            />
          </View>
        </View>

        {/* In-App Notifications */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('notifications.section.inApp')}</Text>
          <View style={styles.listContainer}>
            <RowToggle
              label={t('notifications.inAppSounds')}
              value={prefs.in_app_sounds}
              onValueChange={(v) => void updatePref({ in_app_sounds: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle
              label={t('notifications.inAppVibrate')}
              value={prefs.in_app_vibrate}
              onValueChange={(v) => void updatePref({ in_app_vibrate: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle
              label={t('notifications.inAppPreview')}
              value={prefs.in_app_preview}
              onValueChange={(v) => void updatePref({ in_app_preview: v })}
              colors={colors}
            />
          </View>
        </View>

        {/* Calls */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('notifications.section.calls')}</Text>
          <View style={styles.listContainer}>
            <RowToggle
              label={t('notifications.callNotifications')}
              value={prefs.calls_enabled}
              onValueChange={(v) => void updatePref({ calls_enabled: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowLink
              label={t('notifications.vibrate')}
              value={prefs.vibration}
              colors={colors}
              onPress={() => setActivePicker('vibration')}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowLink
              label={t('notifications.ringtone')}
              value={prefs.sound}
              colors={colors}
              onPress={() => setActivePicker('sound')}
            />
          </View>
        </View>

        {/* Badge Counter */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('notifications.section.badge')}</Text>
          <View style={styles.listContainer}>
            <RowToggle
              label={t('notifications.includeMuted')}
              value={prefs.include_muted_badge}
              onValueChange={(v) => void updatePref({ include_muted_badge: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle
              label={t('notifications.countUnread')}
              value={prefs.count_unread_messages}
              onValueChange={(v) => void updatePref({ count_unread_messages: v })}
              colors={colors}
            />
          </View>
        </View>

        {/* Events */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('notifications.section.events')}</Text>
          <View style={styles.listContainer}>
            <RowToggle
              label={t('notifications.contactJoined')}
              value={prefs.contact_joined}
              onValueChange={(v) => void updatePref({ contact_joined: v })}
              colors={colors}
            />
            <View style={[styles.listDivider, { backgroundColor: colors.border }]} />
            <RowToggle
              label={t('notifications.pinnedMessages')}
              value={prefs.pinned_messages}
              onValueChange={(v) => void updatePref({ pinned_messages: v })}
              colors={colors}
            />
          </View>
        </View>

        {/* Reset */}
        <View style={[styles.sectionWrap, colors.compactUi && { marginTop: 12 }]}>
          <View style={styles.listContainer}>
            <RowLink label={t('notifications.resetAll')} colors={colors} isDestructive onPress={handleResetAll} />
          </View>
          <Text style={[styles.helperText, { color: colors.mutedForeground }]}>
            Undo all custom notification settings for all your contacts, groups and channels.
          </Text>
        </View>
      </ScrollView>

      {/* Uniform System Bottom-Sheet Selection Modal */}
      <Modal visible={activePicker !== null} transparent animationType="slide" onRequestClose={() => setActivePicker(null)}>
        <Pressable style={styles.sheetOverlay} onPress={() => setActivePicker(null)}>
          <Pressable
            style={[
              styles.sheetCard,
              { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 20) + 12 },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <ModalSheetHeader
              eyebrow="NOTIFICATIONS"
              title={
                activePicker === 'vibration'
                  ? t('notifications.vibrate')
                  : activePicker === 'sound'
                    ? t('notifications.ringtone')
                    : t('notifications.preview')
              }
              onClose={() => setActivePicker(null)}
            />
            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingHorizontal: 20 }} showsVerticalScrollIndicator={false}>
              {pickerOptions.map((opt, idx) => {
                const selected = pickerCurrent === opt;
                return (
                  <React.Fragment key={opt}>
                    {idx > 0 && <View style={[styles.sheetDivider, { backgroundColor: colors.border }]} />}
                    <Pressable
                      style={({ pressed }) => [styles.sheetRow, pressed && { opacity: 0.7 }]}
                      onPress={() => {
                        Haptics.selectionAsync();
                        if (activePicker === 'vibration') void updatePref({ vibration: opt });
                        else if (activePicker === 'sound') {
                          void updatePref({ sound: opt });
                          if (opt === 'Silent') stopChatTone();
                          else if ((bundledChatTones as readonly string[]).includes(opt)) {
                            playChatTone(opt as ChatTone);
                          }
                        } else if (activePicker === 'preview_mode') {
                          void updatePref({
                            preview_mode: opt,
                            show_message_preview: opt !== 'No Preview',
                          });
                        }
                        setActivePicker(null);
                      }}
                    >
                      <Text
                        style={[
                          styles.sheetRowText,
                          { color: selected ? colors.primary : colors.foreground },
                          selected && { fontFamily: 'Inter_600SemiBold' },
                        ]}
                      >
                        {opt}
                      </Text>
                      {selected && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function RowToggle({
  label,
  value,
  onValueChange,
  colors,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  colors: any;
}) {
  return (
    <View style={[styles.listRow, colors.compactUi && { paddingVertical: 8, paddingHorizontal: 14 }]}>
      <Text style={[styles.rowLabel, { color: colors.foreground }]}>{label}</Text>
      <AppSwitch
        value={value}
        onValueChange={(val) => {
          Haptics.selectionAsync();
          onValueChange(val);
        }}
      />
    </View>
  );
}

function RowLink({
  label,
  value,
  colors,
  isDestructive,
  onPress,
}: {
  label: string;
  value?: string;
  colors: any;
  isDestructive?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.listRow, pressed && { opacity: 0.7 }]}
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
    >
      <Text style={[styles.rowLabel, { color: isDestructive ? '#EF4444' : colors.foreground }]}>{label}</Text>
      <View style={styles.rowRight}>
        {value && <Text style={[styles.rowDesc, { color: colors.mutedForeground }]}>{value}</Text>}
        {!isDestructive && (
          <Ionicons name="chevron-forward" size={18} color={colors.mutedForeground} style={{ marginLeft: 6, opacity: 0.5 }} />
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingTop: 24 },
  sectionWrap: { marginBottom: 32 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 11, letterSpacing: 1.2, paddingHorizontal: 12, marginBottom: 12 },
  listContainer: {},
  listRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 12 },
  listDivider: { height: StyleSheet.hairlineWidth, marginLeft: 12 },
  rowLabel: { fontFamily: 'Inter_500Medium', fontSize: 15 },
  rowRight: { flexDirection: 'row', alignItems: 'center' },
  rowDesc: { fontFamily: 'Inter_400Regular', fontSize: 14 },
  helperText: { fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18, marginTop: 8, paddingHorizontal: 12 },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
  },
  sheetRowText: {
    fontFamily: 'Inter_500Medium',
    fontSize: 15.5,
  },
  sheetDivider: {
    height: StyleSheet.hairlineWidth,
  },
});
