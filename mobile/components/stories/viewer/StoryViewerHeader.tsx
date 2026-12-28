import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Text } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React from 'react';
import { Alert, Pressable, View } from 'react-native';
import { storyViewerStyles as styles } from './storyViewerStyles';
import { StatusStory, StoryUserSettings } from './storyViewerTypes';

export interface StoryViewerHeaderProps {
  story: StatusStory;
  isMyStory: boolean;
  isOnline: boolean;
  isVideo: boolean;
  isAudio: boolean;
  isMuted: boolean;
  compact: boolean;
  topInset: number;
  userSettings: StoryUserSettings;
  onToggleMute: () => void;
  onOpenViewers: () => void;
  onClose: () => void;
}

export function StoryViewerHeader({
  story,
  isMyStory,
  isOnline,
  isVideo,
  isAudio,
  isMuted,
  compact,
  topInset,
  userSettings,
  onToggleMute,
  onOpenViewers,
  onClose,
}: StoryViewerHeaderProps) {
  return (
    <View
      style={[
        styles.storyTopBar,
        {
          paddingTop: Math.max(topInset, 44) + (compact ? 6 : 8),
          paddingHorizontal: compact ? 12 : 16,
        },
      ]}
    >
      <View style={styles.viewerHeader}>
        <View style={[styles.viewerUserRow, { gap: compact ? 8 : 10 }]}>
          <UserAvatar
            url={story.userAvatar}
            name={story.userName}
            isOnline={isOnline}
            size={compact ? 32 : 38}
            shape="squircle"
            showStatusDot={false}
          />
          <View style={styles.viewerUserCopy}>
            <Text style={[styles.viewerUserName, { fontSize: compact ? 13.5 : 15 }]}>
              {isMyStory ? 'You' : story.userName}
            </Text>
            <Text style={[styles.viewerTime, { fontSize: compact ? 10 : 11 }]}>{story.timestamp}</Text>
          </View>
        </View>

        {/* Top Right Flexed Actions: View List + Mute Toggle + Close Button */}
        <View style={[styles.topRightActions, { gap: compact ? 6 : 8 }]}>
          {/* Mute/Unmute for Videos and Audios */}
          {(isVideo || isAudio) && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onToggleMute();
              }}
              style={({ pressed }) => [
                {
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: compact ? 4 : 6,
                  paddingVertical: 4,
                },
                pressed && { opacity: 0.7 },
              ]}
              hitSlop={8}
              accessibilityLabel={isMuted ? 'Unmute' : 'Mute'}
            >
              <Ionicons
                name={isMuted ? 'volume-mute-outline' : 'volume-high-outline'}
                size={compact ? 17 : 19}
                color="#FFF"
              />
            </Pressable>
          )}

          {isMyStory && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                if (userSettings.readReceipts === false) {
                  Alert.alert(
                    'View Receipts Disabled',
                    'You have turned off status view receipts in Settings. Turn view receipts back on to see who viewed your status.',
                    [{ text: 'OK' }]
                  );
                  return;
                }
                onOpenViewers();
              }}
              style={({ pressed }) => [
                {
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: compact ? 4 : 6,
                  paddingVertical: 4,
                  gap: compact ? 4 : 5,
                },
                pressed && { opacity: 0.7 },
              ]}
              hitSlop={8}
              accessibilityLabel="View story viewers list"
            >
              <Ionicons
                name={userSettings.readReceipts === false ? 'eye-off-outline' : 'eye-outline'}
                size={compact ? 16 : 18}
                color="#FFF"
              />
              <Text style={[styles.viewsBadgeText, { fontSize: compact ? 12 : 13 }]}>
                {userSettings.readReceipts === false ? 'Off' : (story.viewers?.length ?? story.viewsCount ?? 0)}
              </Text>
            </Pressable>
          )}

          {isMyStory && (
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onClose();
                router.push('/manage-stories' as any);
              }}
              style={({ pressed }) => [
                {
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: compact ? 4 : 6,
                  paddingVertical: 4,
                },
                pressed && { opacity: 0.7 },
              ]}
              hitSlop={8}
              accessibilityLabel="Manage my statuses"
            >
              <Ionicons name="create-outline" size={compact ? 16 : 18} color="#FFF" />
            </Pressable>
          )}

          <ModalCloseButton onPress={onClose} />
        </View>
      </View>
    </View>
  );
}

