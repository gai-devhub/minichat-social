import React from 'react';
import { Alert, Modal, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';

export interface ChatOptionsPopoverProps {
  visible: boolean;
  topInset: number;
  isChannel: boolean;
  conversationName: string;
  onClose: () => void;
  onOpenProfile: () => void;
  onOpenSharedMedia: () => void;
  onOpenSettings: () => void;
  onLeaveChannel: () => Promise<void>;
  onDeleteChannel: () => Promise<void>;
}

export function ChatOptionsPopover({
  visible,
  topInset,
  isChannel,
  conversationName,
  onClose,
  onOpenProfile,
  onOpenSharedMedia,
  onOpenSettings,
  onLeaveChannel,
  onDeleteChannel,
}: ChatOptionsPopoverProps) {
  const colors = useColors();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.popoverBackdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.popoverCard,
            {
              top: topInset + 46,
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {isChannel ? (
            <>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  setTimeout(onOpenProfile, 240);
                }}
                style={({ pressed }) => [
                  styles.popoverItem,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
              >
                <Ionicons name="information-circle-outline" size={15} color={colors.foreground} />
                <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                  Channel Info
                </Text>
              </Pressable>
              <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  Alert.alert(
                    'Leave Channel',
                    `Leave "${conversationName}"? You can subscribe again anytime from Channels.`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Leave',
                        style: 'destructive',
                        onPress: () => void onLeaveChannel(),
                      },
                    ],
                  );
                }}
                style={({ pressed }) => [
                  styles.popoverItem,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
              >
                <Ionicons name="exit-outline" size={15} color={colors.foreground} />
                <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                  Leave Channel
                </Text>
              </Pressable>
              <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  Alert.alert(
                    'Delete Channel',
                    `Delete "${conversationName}" and clear its messages on your end?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => void onDeleteChannel(),
                      },
                    ],
                  );
                }}
                style={({ pressed }) => [
                  styles.popoverItem,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
              >
                <Ionicons name="trash-outline" size={16} color="#EF4444" />
                <Text style={[styles.popoverItemText, { color: '#EF4444' }]}>Delete</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  setTimeout(onOpenProfile, 240);
                }}
                style={({ pressed }) => [
                  styles.popoverItem,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
              >
                <Ionicons name="person-outline" size={15} color={colors.foreground} />
                <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                  View Profile
                </Text>
              </Pressable>
              <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  onOpenSharedMedia();
                }}
                style={({ pressed }) => [
                  styles.popoverItem,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
              >
                <Ionicons name="images-outline" size={15} color={colors.foreground} />
                <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                  Shared Media
                </Text>
              </Pressable>
              <View style={[styles.popoverDivider, { backgroundColor: colors.border }]} />

              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onClose();
                  onOpenSettings();
                }}
                style={({ pressed }) => [
                  styles.popoverItem,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
              >
                <Ionicons name="settings-outline" size={15} color={colors.foreground} />
                <Text style={[styles.popoverItemText, { color: colors.foreground }]}>
                  Chat Settings
                </Text>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
