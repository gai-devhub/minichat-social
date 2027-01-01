import React from 'react';
import { Animated, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text, useThemePreference } from '@/context/theme-context';
import type { Conversation } from '@/context/chat-context';
import { BackButton } from '@/components/common/BackButton';
import { Avatar } from '@/components/common/UserAvatar';
import { MiniChatAppIcon, resolveAppIconId } from '@/components/common/AppIcons';
import { TypingIndicator } from '@/components/chat/chat-helpers';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';

export interface ChatHeaderProps {
  topInset: number;
  conversation: Conversation;
  isChannel: boolean;
  isOfficialMiniChatChannel: boolean;
  activeOccasionId: Parameters<typeof resolveAppIconId>[1];
  channelSubtitle: string;
  teamMembersSubtitle: string;
  currentUsername?: string;
  isTyping: boolean;
  selectedMessageCount: number;
  trashBinAnimating: boolean;
  headerTrashRef: React.RefObject<React.ComponentRef<typeof View> | null>;
  binScale: Animated.Value;
  binShake: Animated.Value;
  menuVisible: boolean;
  onOpenProfile: () => void;
  onCancelSelection: () => void;
  onPressDeleteSelected: () => void;
  onStartVoiceCall: () => void;
  onStartVideoCall: () => void;
  onToggleMenu: () => void;
}

export function ChatHeader({
  topInset,
  conversation,
  isChannel,
  isOfficialMiniChatChannel,
  activeOccasionId,
  channelSubtitle,
  teamMembersSubtitle,
  currentUsername,
  isTyping,
  selectedMessageCount,
  trashBinAnimating,
  headerTrashRef,
  binScale,
  binShake,
  menuVisible,
  onOpenProfile,
  onCancelSelection,
  onPressDeleteSelected,
  onStartVoiceCall,
  onStartVideoCall,
  onToggleMenu,
}: ChatHeaderProps) {
  const colors = useColors();
  const { systemPrefs } = useThemePreference();

  const subtitle = isChannel
    ? channelSubtitle
    : conversation.conversationType === 'saved'
      ? currentUsername
        ? `@${currentUsername.replace(/^@/, '')}`
        : conversation.username || ''
      : conversation.isTeam
        ? teamMembersSubtitle
        : conversation.profileRole || '';

  return (
    <View
      style={[
        styles.chatHeader,
        {
          paddingTop: topInset + 4,
          paddingBottom: 10,
        },
      ]}
    >
      <BackButton />

      <Pressable
        style={styles.headerIdentity}
        onPress={() => {
          if (selectedMessageCount > 0) return;
          Haptics.selectionAsync();
          onOpenProfile();
        }}
      >
        <View style={styles.threadAvatarWrapper}>
          {isOfficialMiniChatChannel ? (
            <MiniChatAppIcon
              iconId={resolveAppIconId(systemPrefs.appIcon ?? 'auto', activeOccasionId)}
              size={36}
            />
          ) : isChannel && !conversation.avatarUrl ? (
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: colors.primary + '22',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="megaphone" size={18} color={colors.primary} />
            </View>
          ) : (
            <Avatar
              conversation={conversation}
              size={36}
              showStatusDot={conversation.conversationType !== 'saved'}
            />
          )}
        </View>
        <View style={styles.headerTitles}>
          <Text style={[styles.threadName, { color: colors.foreground }]} numberOfLines={1}>
            {conversation.name}
          </Text>
          {isTyping ? (
            <TypingIndicator color={colors.primary} />
          ) : (
            <Text style={[styles.presence, { color: colors.primary }]} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
        </View>
      </Pressable>

      <View style={styles.headerRightActions}>
        {selectedMessageCount > 0 || trashBinAnimating ? (
          <>
            {selectedMessageCount > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel message selection"
                onPress={onCancelSelection}
                style={({ pressed }) => [
                  styles.headerActionBtn,
                  { backgroundColor: pressed ? colors.muted : 'transparent' },
                ]}
                hitSlop={6}
              >
                <Ionicons name="close" size={21} color={colors.foreground} />
              </Pressable>
            )}
            <View ref={headerTrashRef} collapsable={false}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${selectedMessageCount} selected ${selectedMessageCount === 1 ? 'message' : 'messages'}`}
                onPress={() => {
                  if (selectedMessageCount > 0) onPressDeleteSelected();
                }}
                style={({ pressed }) => [
                  styles.headerActionBtn,
                  { position: 'relative' },
                  { backgroundColor: pressed ? '#EF444430' : 'transparent' },
                ]}
                hitSlop={6}
              >
                <Animated.View
                  style={{
                    transform: [
                      { scale: binScale },
                      {
                        rotate: binShake.interpolate({
                          inputRange: [-1, 0, 1],
                          outputRange: ['-14deg', '0deg', '14deg'],
                        }),
                      },
                    ],
                  }}
                >
                  <Ionicons name="trash-outline" size={20} color="#EF4444" />
                </Animated.View>
                {selectedMessageCount > 0 && (
                  <View style={[styles.selectionCountBadge, { borderColor: colors.background }]}>
                    <Text style={styles.selectionCountBadgeText}>
                      {selectedMessageCount > 99 ? '99+' : selectedMessageCount}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
          </>
        ) : (
          <>
            {!isChannel && conversation.conversationType !== 'saved' && (
              <>
                <Pressable
                  testID="audio-call-button"
                  accessibilityLabel="Audio Call"
                  onPress={() => {
                    Haptics.selectionAsync();
                    onStartVoiceCall();
                  }}
                  style={({ pressed }) => [
                    styles.headerActionBtn,
                    { backgroundColor: pressed ? colors.muted : 'transparent' },
                  ]}
                  hitSlop={6}
                >
                  <Ionicons name="call-outline" size={19} color={colors.foreground} />
                </Pressable>

                <Pressable
                  testID="video-call-button"
                  accessibilityLabel="Video Call"
                  onPress={() => {
                    Haptics.selectionAsync();
                    onStartVideoCall();
                  }}
                  style={({ pressed }) => [
                    styles.headerActionBtn,
                    { backgroundColor: pressed ? colors.muted : 'transparent' },
                  ]}
                  hitSlop={6}
                >
                  <Ionicons name="videocam-outline" size={20} color={colors.foreground} />
                </Pressable>
              </>
            )}

            <Pressable
              testID="chat-menu-button"
              accessibilityLabel="Open chat options"
              onPress={() => {
                Haptics.selectionAsync();
                onToggleMenu();
              }}
              style={({ pressed }) => [
                styles.headerActionBtn,
                {
                  backgroundColor: menuVisible ? colors.muted : 'transparent',
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              hitSlop={6}
            >
              <Ionicons name="ellipsis-vertical" size={19} color={colors.foreground} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}
