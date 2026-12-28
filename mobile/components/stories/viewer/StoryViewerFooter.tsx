import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { ExpandingMessageInput } from '@/components/common/ExpandingMessageInput';
import { Text, TextInput } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { storyViewerStyles as styles } from './storyViewerStyles';
import { StatusStory, StoryUserSettings } from './storyViewerTypes';

function CancelledCommentIcon({ size = 24, color }: { size?: number; color: string }) {
  return (
    <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
      <Ionicons name="chatbubble-outline" size={size} color={color} style={{ opacity: 0.55 }} />
      <View
        style={{
          position: 'absolute',
          width: size + 3,
          height: 2,
          backgroundColor: '#FF6B55',
          borderRadius: 1,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
}

export interface StoryViewerFooterProps {
  story: StatusStory;
  isMyStory: boolean;
  isCommentsDisabled: boolean;
  compact: boolean;
  bottomInset: number;
  userSettings: StoryUserSettings;
  replyText: string;
  replyEmojiVisible: boolean;
  replyInputRef: React.RefObject<TextInput | null>;
  onChangeReplyText: React.Dispatch<React.SetStateAction<string>>;
  onSetIsReplying: (replying: boolean) => void;
  onSetReplyEmojiVisible: (visible: boolean) => void;
  onToggleLike: () => void;
  onOpenLikes: () => void;
  onOpenComments: () => void;
  onSendReply: () => void;
  onSendReplyWithMedia: (url: string, mediaType?: 'image') => void;
}

export function StoryViewerFooter({
  story,
  isMyStory,
  isCommentsDisabled,
  compact,
  bottomInset,
  userSettings,
  replyText,
  replyEmojiVisible,
  replyInputRef,
  onChangeReplyText,
  onSetIsReplying,
  onSetReplyEmojiVisible,
  onToggleLike,
  onOpenLikes,
  onOpenComments,
  onSendReply,
  onSendReplyWithMedia,
}: StoryViewerFooterProps) {
  const colors = useColors();

  return (
    <>
      <View
        style={[
          styles.socialBar,
          {
            paddingTop: compact ? 10 : 14,
            paddingBottom: replyEmojiVisible ? 4 : Math.max(bottomInset, compact ? 12 : 16) + 4,
            paddingHorizontal: isMyStory ? (compact ? 18 : 24) : compact ? 12 : 16,
            gap: compact ? 8 : 12,
          },
        ]}
      >
        {isMyStory ? (
          <>
            {/* Like Button on far left - opens who loved your status modal */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onOpenLikes();
              }}
              style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
              hitSlop={8}
            >
              <Ionicons
                name={(story.likesCount || 0) > 0 ? 'heart' : 'heart-outline'}
                size={compact ? 22 : 26}
                color={(story.likesCount || 0) > 0 ? '#FF6B55' : colors.foreground}
              />
              <Text
                style={[
                  styles.socialCountText,
                  {
                    color: (story.likesCount || 0) > 0 ? '#FF6B55' : colors.foreground,
                    fontSize: compact ? 12 : 13,
                  },
                ]}
              >
                {story.likesCount || 0}
              </Text>
            </Pressable>

            {/* Comment Button on far right */}
            <Pressable
              onPress={() => {
                Haptics.selectionAsync();
                onOpenComments();
              }}
              style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
              hitSlop={8}
            >
              {isCommentsDisabled ? (
                <CancelledCommentIcon size={compact ? 20 : 24} color={colors.foreground} />
              ) : (
                <Ionicons name="chatbubble-outline" size={compact ? 20 : 24} color={colors.foreground} />
              )}
              <Text
                style={[
                  styles.socialCountText,
                  {
                    color: isCommentsDisabled ? colors.mutedForeground : colors.foreground,
                    fontSize: compact ? 12 : 13,
                  },
                ]}
              >
                {story.comments?.length || 0}
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={[styles.socialLeftActions, { gap: compact ? 12 : 18 }]}>
              {/* Like Button */}
              <Pressable
                onPress={onToggleLike}
                style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
                hitSlop={8}
              >
                <Ionicons
                  name={story.isLiked ? 'heart' : 'heart-outline'}
                  size={compact ? 22 : 26}
                  color={story.isLiked ? '#FF6B55' : colors.foreground}
                />
                <Text
                  style={[
                    styles.socialCountText,
                    { color: story.isLiked ? '#FF6B55' : colors.foreground, fontSize: compact ? 12 : 13 },
                  ]}
                >
                  {story.likesCount || 0}
                </Text>
              </Pressable>

              {/* Comment Button */}
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  onOpenComments();
                }}
                style={[styles.socialActionBtn, { gap: compact ? 4 : 6 }]}
                hitSlop={8}
              >
                {isCommentsDisabled ? (
                  <CancelledCommentIcon size={compact ? 20 : 24} color={colors.foreground} />
                ) : (
                  <Ionicons name="chatbubble-outline" size={compact ? 20 : 24} color={colors.foreground} />
                )}
                <Text
                  style={[
                    styles.socialCountText,
                    {
                      color: isCommentsDisabled ? colors.mutedForeground : colors.foreground,
                      fontSize: compact ? 12 : 13,
                    },
                  ]}
                >
                  {story.comments?.length || 0}
                </Text>
              </Pressable>
            </View>

            {/* Reply Text Input Pill - sends real-time direct chat message to story author */}
            <ExpandingMessageInput
              ref={replyInputRef}
              compact={compact}
              minHeight={compact ? 38 : 44}
              value={replyText}
              onChangeText={onChangeReplyText}
              onSubmit={onSendReply}
              onFocus={() => {
                onSetIsReplying(true);
                onSetReplyEmojiVisible(false);
              }}
              onBlur={() => onSetIsReplying(false)}
              placeholder="Reply..."
              rightAccessory={
                userSettings.allowQuickReactions !== false ? (
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (replyEmojiVisible) {
                        onSetReplyEmojiVisible(false);
                        replyInputRef.current?.focus();
                      } else {
                        Keyboard.dismiss();
                        onSetReplyEmojiVisible(true);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.emojiInsideBtn,
                      { height: compact ? 28 : 32, opacity: pressed ? 0.6 : 1 },
                    ]}
                    hitSlop={6}
                  >
                    {replyEmojiVisible ? (
                      <KeyboardGlyphIcon size={compact ? 17 : 19} color={colors.primary} />
                    ) : (
                      <Ionicons
                        name="happy-outline"
                        size={compact ? 17 : 19}
                        color={colors.mutedForeground}
                      />
                    )}
                  </Pressable>
                ) : undefined
              }
            />

            {/* Send Reply or Forward Button */}
            {Boolean(replyText.trim()) ? (
              <Pressable
                onPress={onSendReply}
                style={({ pressed }) => [
                  styles.socialActionBtn,
                  { gap: compact ? 4 : 6 },
                  pressed && { opacity: 0.7 },
                ]}
                hitSlop={8}
              >
                <Ionicons name="send" size={compact ? 18 : 21} color={colors.primary} />
              </Pressable>
            ) : userSettings.allowForwarding !== false ? (
              <Pressable
                onPress={onSendReply}
                style={({ pressed }) => [
                  styles.socialActionBtn,
                  { gap: compact ? 4 : 6 },
                  pressed && { opacity: 0.7 },
                ]}
                hitSlop={8}
              >
                <Ionicons name="paper-plane-outline" size={compact ? 20 : 23} color={colors.foreground} />
              </Pressable>
            ) : null}
          </>
        )}
      </View>

      {/* Modular Emoji Drawer for Story Reply with safe area bottom clearance */}
      {!isMyStory && replyEmojiVisible && (
        <View style={{ paddingBottom: 0 }}>
          <EmojiKeyboardDrawer
            visible={replyEmojiVisible}
            activeAccent={colors.primary}
            onInsertEmoji={(emoji) => onChangeReplyText((prev) => prev + emoji)}
            onSendSticker={(url) => {
              onSendReplyWithMedia(url, 'image');
            }}
            onSendGif={(url) => {
              onSendReplyWithMedia(url, 'image');
            }}
            onBackspace={() => {
              onChangeReplyText((prev) => {
                const arr = Array.from(prev);
                arr.pop();
                return arr.join('');
              });
            }}
          />
        </View>
      )}
    </>
  );
}

