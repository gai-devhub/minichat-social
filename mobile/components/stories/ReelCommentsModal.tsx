import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text, TextInput } from '@/context/theme-context';
import { useColors } from '@/hooks/useColors';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/common/EmojiKeyboardDrawer';
import { ModalCloseButton } from '@/components/common/ModalCloseButton';
import { UserAvatar } from '@/components/common/UserAvatar';
import type { StoryComment } from './StoryCommentsModal';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface ReelCommentsModalProps {
  visible: boolean;
  comments: StoryComment[];
  disabled?: boolean;
  onClose: () => void;
  onAddComment: (text: string, replyTo?: { author: string; text: string }) => void;
}

export function ReelCommentsModal({
  visible,
  comments,
  disabled = false,
  onClose,
  onAddComment,
}: ReelCommentsModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const isDark = colors.scheme === 'dark';

  const [newCommentInput, setNewCommentInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<{ author: string; text: string } | null>(null);
  const [emojiVisible, setEmojiVisible] = useState(false);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const inputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) {
      setReplyingTo(null);
      setEmojiVisible(false);
      setNewCommentInput('');
    }
  }, [visible]);

  const handleClose = () => {
    setEmojiVisible(false);
    setReplyingTo(null);
    onClose();
  };

  const handlePost = () => {
    const trimmed = newCommentInput.trim();
    if (!trimmed || disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onAddComment(trimmed, replyingTo || undefined);
    setNewCommentInput('');
    setReplyingTo(null);
    setEmojiVisible(false);
    Keyboard.dismiss();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingHorizontal: compact ? 14 : 18,
              paddingTop: compact ? 8 : 10,
              paddingBottom: emojiVisible ? 0 : compact ? 18 : 24,
              borderTopLeftRadius: compact ? 22 : 28,
              borderTopRightRadius: compact ? 22 : 28,
            },
          ]}
        >
          <View
            style={[
              styles.handle,
              {
                backgroundColor: isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.16)',
                marginBottom: compact ? 10 : 12,
              },
            ]}
          />

          {/* Header */}
          <View
            style={[
              styles.header,
              {
                borderBottomColor: colors.border,
                paddingBottom: compact ? 10 : 12,
                marginBottom: compact ? 10 : 12,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.title, { color: colors.foreground, fontSize: compact ? 14.5 : 16 }]}>
                Reel Comments
              </Text>
              {comments.length > 0 && (
                <Text style={{ color: colors.mutedForeground, fontSize: compact ? 12.5 : 13.5, fontWeight: '600' }}>
                  · {comments.length}
                </Text>
              )}
            </View>
            <ModalCloseButton onPress={handleClose} />
          </View>

          {/* Comments List */}
          <FlatList
            data={comments}
            keyExtractor={(item) => item.id}
            style={{ flex: 1 }}
            contentContainerStyle={[
              styles.listContent,
              { gap: compact ? 12 : 16, paddingBottom: compact ? 12 : 16 },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const isLiked = Boolean(likedIds[item.id]);
              return (
                <View style={[styles.row, { gap: compact ? 10 : 12 }]}>
                  <UserAvatar
                    url={item.avatar}
                    name={item.author}
                    size={compact ? 32 : 36}
                    shape="squircle"
                    showStatusDot={false}
                  />
                  <View style={styles.rowBody}>
                    <View style={styles.authorLine}>
                      <Text style={[styles.author, { color: colors.foreground, fontSize: compact ? 12.5 : 13.5 }]}>
                        {item.author}
                      </Text>
                      <Text style={[styles.time, { color: colors.mutedForeground, fontSize: compact ? 10.5 : 11 }]}>
                        {item.time}
                      </Text>
                    </View>

                    {item.replyTo && (
                      <View
                        style={[
                          styles.quoteBox,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.card,
                            borderLeftColor: colors.primary,
                          },
                        ]}
                      >
                        <Text style={[styles.quoteAuthor, { color: colors.primary }]} numberOfLines={1}>
                          @{item.replyTo.author}
                        </Text>
                        <Text style={[styles.quoteText, { color: colors.mutedForeground }]} numberOfLines={1}>
                          {item.replyTo.text}
                        </Text>
                      </View>
                    )}

                    <Text style={[styles.bodyText, { color: colors.foreground, fontSize: compact ? 13 : 14 }]}>
                      {item.text}
                    </Text>

                    {!disabled && (
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setReplyingTo({ author: item.author, text: item.text });
                          setTimeout(() => inputRef.current?.focus(), 60);
                        }}
                        hitSlop={8}
                        style={styles.replyAction}
                      >
                        <Text style={[styles.replyActionText, { color: colors.mutedForeground }]}>Reply</Text>
                      </Pressable>
                    )}
                  </View>

                  {/* Per-comment like toggle (Reels style) */}
                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      setLikedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }));
                    }}
                    hitSlop={8}
                    style={styles.likeCol}
                  >
                    <Ionicons
                      name={isLiked ? 'heart' : 'heart-outline'}
                      size={compact ? 15 : 17}
                      color={isLiked ? '#FF3B5C' : colors.mutedForeground}
                    />
                    {isLiked && (
                      <Text style={[styles.likeCount, { color: '#FF3B5C' }]}>1</Text>
                    )}
                  </Pressable>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Ionicons name="chatbubbles-outline" size={30} color={colors.mutedForeground} />
                <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
                  {disabled ? 'Comments are turned off for this reel.' : 'No comments yet. Start the conversation!'}
                </Text>
              </View>
            }
          />

          {/* Replying Banner */}
          {!disabled && replyingTo && (
            <View
              style={[
                styles.replyBanner,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.replyBannerTitle, { color: colors.primary }]}>
                  Replying to @{replyingTo.author}
                </Text>
                <Text style={[styles.replyBannerPreview, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {replyingTo.text}
                </Text>
              </View>
              <Pressable onPress={() => setReplyingTo(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
          )}

          {/* Clean Taller Input Bar */}
          <View
            style={[
              styles.inputBar,
              {
                borderTopColor: colors.border,
                gap: compact ? 8 : 10,
                paddingTop: compact ? 10 : 12,
              },
            ]}
          >
            {disabled ? (
              <View
                style={[
                  styles.inputPill,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.card,
                    borderColor: colors.border,
                    height: compact ? 42 : 50,
                    borderRadius: compact ? 21 : 25,
                    justifyContent: 'center',
                  },
                ]}
              >
                <Text style={{ color: colors.mutedForeground, fontSize: 13, fontStyle: 'italic' }}>
                  Comments are disabled for this reel
                </Text>
              </View>
            ) : (
              <>
                <View
                  style={[
                    styles.inputPill,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      height: compact ? 42 : 50,
                      borderRadius: compact ? 21 : 25,
                      paddingLeft: compact ? 14 : 18,
                      paddingRight: compact ? 8 : 10,
                    },
                  ]}
                >
                  <TextInput
                    ref={inputRef}
                    value={newCommentInput}
                    onChangeText={setNewCommentInput}
                    onFocus={() => setEmojiVisible(false)}
                    placeholder={replyingTo ? `Reply to @${replyingTo.author}...` : 'Add a comment...'}
                    placeholderTextColor={colors.mutedForeground}
                    style={[
                      styles.textInput,
                      {
                        color: colors.foreground,
                        fontSize: compact ? 13 : 14.5,
                        lineHeight: compact ? 18 : 20,
                      },
                      Platform.OS === 'web' && ({ outlineStyle: 'none', outlineWidth: 0 } as any),
                    ]}
                    returnKeyType="send"
                    onSubmitEditing={handlePost}
                  />

                  <Pressable
                    onPress={() => {
                      Haptics.selectionAsync();
                      if (emojiVisible) {
                        setEmojiVisible(false);
                        inputRef.current?.focus();
                      } else {
                        Keyboard.dismiss();
                        setEmojiVisible(true);
                      }
                    }}
                    style={({ pressed }) => [styles.emojiBtn, { opacity: pressed ? 0.6 : 1 }]}
                    hitSlop={6}
                  >
                    {emojiVisible ? (
                      <KeyboardGlyphIcon size={compact ? 18 : 20} color={colors.primary} />
                    ) : (
                      <Ionicons name="happy-outline" size={compact ? 18 : 20} color={colors.mutedForeground} />
                    )}
                  </Pressable>
                </View>

                <Pressable
                  onPress={handlePost}
                  disabled={!newCommentInput.trim()}
                  style={({ pressed }) => [
                    styles.sendBtn,
                    {
                      width: compact ? 42 : 50,
                      height: compact ? 42 : 50,
                      borderRadius: compact ? 21 : 25,
                      opacity: !newCommentInput.trim() ? 0.45 : pressed ? 0.7 : 1,
                    },
                  ]}
                  hitSlop={8}
                  accessibilityLabel="Send reel comment"
                >
                  <Ionicons
                    name={newCommentInput.trim() ? 'send' : 'paper-plane-outline'}
                    size={compact ? 19 : 22}
                    color={newCommentInput.trim() ? colors.primary : colors.mutedForeground}
                  />
                </Pressable>
              </>
            )}
          </View>

          <EmojiKeyboardDrawer
            visible={emojiVisible}
            activeAccent={colors.primary}
            onInsertEmoji={(emoji) => setNewCommentInput((prev) => prev + emoji)}
            onBackspace={() => {
              setNewCommentInput((prev) => {
                const arr = Array.from(prev);
                arr.pop();
                return arr.join('');
              });
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  sheet: {
    height: SCREEN_HEIGHT * 0.62,
    borderWidth: 1,
    borderBottomWidth: 0,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: {
    fontWeight: '700',
  },
  listContent: {
    paddingTop: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  authorLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  author: {
    fontWeight: '700',
  },
  time: {
    fontWeight: '500',
  },
  quoteBox: {
    borderLeftWidth: 2,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginVertical: 2,
  },
  quoteAuthor: {
    fontSize: 11,
    fontWeight: '700',
  },
  quoteText: {
    fontSize: 11.5,
  },
  bodyText: {
    lineHeight: 20,
  },
  replyAction: {
    alignSelf: 'flex-start',
    paddingTop: 2,
  },
  replyActionText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  likeCol: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    minWidth: 24,
    gap: 2,
  },
  likeCount: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyText: {
    fontSize: 13.5,
    textAlign: 'center',
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  replyBannerTitle: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  replyBannerPreview: {
    fontSize: 11.5,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  textInput: {
    flex: 1,
    paddingVertical: 0,
  },
  emojiBtn: {
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
