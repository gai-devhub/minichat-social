import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useColors } from '@/hooks/useColors';
import { AVAILABILITY_OPTIONS, getAvailabilityMeta } from './profileConstants';
import { profileStyles as styles } from './profileStyles';

interface ProfileAvailabilityModalProps {
  visible: boolean;
  availabilityStatus: string;
  onClose: () => void;
  onSelect: (value: string) => void;
}

export function ProfileAvailabilityModal({
  visible,
  availabilityStatus,
  onClose,
  onSelect,
}: ProfileAvailabilityModalProps) {
  const colors = useColors();
  const currentAvailability = getAvailabilityMeta(availabilityStatus);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.availabilityBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.availabilitySheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.availabilitySheetHeader, { borderBottomColor: colors.border }]}>
            <Text style={[styles.availabilitySheetTitle, { color: colors.foreground }]}>
              Availability
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={18} color={colors.mutedForeground} />
            </Pressable>
          </View>
          {AVAILABILITY_OPTIONS.map((opt, idx) => {
            const active = currentAvailability.value === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => onSelect(opt.value)}
                style={({ pressed }) => [
                  styles.availabilityOptionRow,
                  idx < AVAILABILITY_OPTIONS.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: colors.border,
                  },
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <View style={[styles.statusDotLg, { backgroundColor: opt.color }]} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.availabilityOptionLabel, { color: colors.foreground }]}>
                    {opt.label}
                  </Text>
                  <Text style={[styles.availabilityOptionDesc, { color: colors.mutedForeground }]}>
                    {opt.desc}
                  </Text>
                </View>
                {active && <Ionicons name="checkmark" size={18} color={colors.primary} />}
              </Pressable>
            );
          })}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

interface ProfileOptionsMenuProps {
  visible: boolean;
  topInset: number;
  onClose: () => void;
  onEditProfile: () => void;
}

export function ProfileOptionsMenu({
  visible,
  topInset,
  onClose,
  onEditProfile,
}: ProfileOptionsMenuProps) {
  const colors = useColors();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={[styles.menuBackdrop, { paddingTop: topInset + 44 }]}
        onPress={onClose}
      >
        <View style={[styles.menuSheet, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            onPress={() => {
              onClose();
              onEditProfile();
            }}
            style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
          >
            <Ionicons name="pencil-outline" size={15} color={colors.foreground} />
            <Text style={[styles.menuItemText, { color: colors.foreground }]}>Edit Profile</Text>
          </Pressable>
          <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
          <Pressable
            onPress={() => {
              onClose();
              router.push('/account/qr-code' as any);
            }}
            style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
          >
            <Ionicons name="qr-code-outline" size={15} color={colors.foreground} />
            <Text style={[styles.menuItemText, { color: colors.foreground }]}>Show QR Code</Text>
          </Pressable>
          <View style={[styles.menuDivider, { backgroundColor: colors.border }]} />
          <Pressable
            onPress={() => {
              onClose();
              router.push('/account/settings' as any);
            }}
            style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: colors.muted }]}
          >
            <Ionicons name="settings-outline" size={15} color={colors.foreground} />
            <Text style={[styles.menuItemText, { color: colors.foreground }]}>Settings</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  );
}
