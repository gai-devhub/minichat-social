import React, { useRef, useState, useEffect } from 'react';
import { Text, TextInput } from '@/context/theme-context';
import { Dimensions, FlatList, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/hooks/useColors';
import { ModalCloseButton } from '@/components/ModalCloseButton';
import { EmojiKeyboardDrawer, KeyboardGlyphIcon } from '@/components/EmojiKeyboardDrawer';
import { UserAvatar } from '@/components/UserAvatar';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export interface StoryComment {
  id: string;
  author: string;
  avatar: string;
  text: string;
  time: string;
  replyTo?: {
    author: string;
    text: string;
  };
}

interface StoryCommentsModalProps {
  visible: boolean;
  comments: StoryComment[];
  disabled?: boolean;
  onClose: () => void;
  onAddComment: (text: string, replyTo?: { author: string; text: string }) => void;
}

export function StoryCommentsModal({
  visible,
  comments,
  disabled = false,
  onClose,
  onAddComment,
}: StoryCommentsModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const isDark = colors.scheme === 'dark';

  const [newCommentInput, setNewCommentInput] = useState('');
  const [commentEmojiVisible, setCommentEmojiVisible] = useState(false);
  const [replyingToComment, setReplyingToComment] = useState<StoryComment | null>(null);
  const commentInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!visible) {
      setNewCommentInput('');
      setCommentEmojiVisible(false);
      setReplyingToComment(null);
    }
  }, [visible]);

  const handlePost = () => {
    const trimmed = newCommentInput.trim();
    if (!trimmed) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    onAddComment(
      trimmed,
      replyingToComment
        ? {
            author: replyingToComment.author,
            text: replyingToComment.text,
          }
        : undefined
    );

    setNewCommentInput('');
    setReplyingToComment(null);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        setCommentEmojiVisible(false);
        onClose();
      }}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.commentsBackdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            setCommentEmojiVisible(false);
            onClose();
          }}
        />

        <View
          style={[
            styles.commentsSheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              height: commentEmojiVisible ? SCREEN_HEIGHT * 0.76 : SCREEN_HEIGHT * 0.55,
              borderTopLeftRadius: compact ? 22 : 28,
              borderTopRightRadius: compact ? 22 : 28,
              paddingHorizontal: compact ? 14 : 20,
              paddingTop: compact ? 10 : 12,
              paddingBottom: compact ? 16 : 24,
            },
          ]}
        >
          {/* Drag Handle Pill */}
          <View style={{ alignItems: 'center', paddingBottom: compact ? 6 : 10 }}>
            <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
          </View>

          <View
            style={[
              styles.commentsHeader,
              {
                marginBottom: compact ? 10 : 14,
                paddingBottom: compact ? 8 : 12,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.commentsTitle, { color: colors.foreground, fontSize: compact ? 14.5 : 16 }]}>
              Comments · {comments?.length || 0}
            </Text>
            <ModalCloseButton
              onPress={() => {
                setCommentEmojiVisible(false);
                onClose();
              }}
            />
          </View>

          {/* Comments List */}
          <FlatList
            data={comments || []}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.commentsListContent,
              { gap: compact ? 10 : 16, paddingBottom: compact ? 10 : 16 },
            ]}
            renderItem={({ item }) => (
              <View style={[styles.commentItemRow, { gap: compact ? 8 : 12 }]}>
                <UserAvatar
                  url={item.avatar}
                  name={item.author}
                  size={compact ? 28 : 34}
                  shape="squircle"
                />
                <View style={[styles.commentCopy, { gap: compact ? 6 : 8 }]}>
                  <View style={styles.commentMainContent}>
                    <Text style={[styles.commentAuthor, { color: colors.foreground, fontSize: compact ? 12 : 13 }]}>{item.author}</Text>

                    {/* Quoted parent comment if this is a reply */}
                    {Boolean(item.replyTo) && (
                      <View
                        style={[
                          styles.commentQuotedBubble,
                          {
                            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.secondary,
                            borderLeftColor: colors.primary,
                            paddingLeft: compact ? 6 : 8,
                            paddingVertical: compact ? 2 : 3,
                            marginVertical: compact ? 2 : 4,
                          },
                        ]}
                      >
                        <Text style={[styles.commentQuotedAuthor, { color: colors.primary, fontSize: compact ? 10 : 10.5 }]}>
                          @{item.replyTo?.author}
                        </Text>
                        <Text
                          style={[styles.commentQuotedText, { color: colors.mutedForeground, fontSize: compact ? 10.5 : 11 }]}
                          numberOfLines={1}
                        >
                          {item.replyTo?.text}
                        </Text>
                      </View>
                    )}

                    <Text
                      style={[
                        styles.commentText,
                        { color: colors.foreground, fontSize: compact ? 12 : 13, lineHeight: compact ? 16 : 18 },
                      ]}
                    >
                      {item.text}
                    </Text>
                  </View>

                  {/* Right Column: Time on top, Reply button underneath */}
                  <View style={[styles.commentMetaRight, { gap: compact ? 2 : 4 }]}>
                    <Text style={[styles.commentTime, { color: colors.mutedForeground, fontSize: compact ? 10 : 11 }]}>{item.time}</Text>
                    {!disabled && (
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync();
                          setReplyingToComment(item);
                          commentInputRef.current?.focus();
                        }}
                        hitSlop={8}
                        style={[
                          styles.commentReplyBtn,
                          { paddingVertical: compact ? 1 : 2, paddingHorizontal: compact ? 3 : 4 },
                        ]}
                      >
                        <Ionicons name="arrow-undo-outline" size={compact ? 11 : 12} color={colors.primary} style={{ marginRight: 3 }} />
                        <Text style={[styles.commentReplyBtnText, { color: colors.primary, fontSize: compact ? 10 : 11 }]}>Reply</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            )}
            ListEmptyComponent={
              <View style={[styles.emptyCommentsWrap, { paddingVertical: compact ? 24 : 36, gap: compact ? 6 : 8 }]}>
                <Ionicons name="chatbubbles-outline" size={compact ? 26 : 32} color={colors.mutedForeground} />
                <Text style={[styles.emptyCommentsText, { color: colors.mutedForeground, fontSize: compact ? 12 : 13 }]}>
                  {disabled ? 'Comments are disabled for this status story.' : 'No comments yet. Be the first to comment!'}
                </Text>
              </View>
            }
          />

          {/* Quoted Replying Banner */}
          {!disabled && replyingToComment && (
            <View
              style={[
                styles.commentReplyingBanner,
                {
                  backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : colors.card,
                  borderColor: colors.border,
                  paddingHorizontal: compact ? 10 : 12,
                  paddingVertical: compact ? 6 : 8,
                  borderRadius: compact ? 10 : 12,
                  marginTop: compact ? 6 : 8,
                  marginBottom: compact ? 2 : 4,
                  gap: compact ? 6 : 8,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.commentReplyingTitle, { color: colors.primary, fontSize: compact ? 10.5 : 11 }]}>
                  Replying to @{replyingToComment.author}
                </Text>
                <Text
                  style={[styles.commentReplyingPreview, { color: colors.mutedForeground, fontSize: compact ? 10.5 : 11 }]}
                  numberOfLines={1}
                >
                  {replyingToComment.text}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync();
                  setReplyingToComment(null);
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={compact ? 16 : 18} color={colors.mutedForeground} />
              </Pressable>
            </View>
          )}

          {/* Add Comment Input Bar - Disabled Notice or Active Input */}
          <View
            style={[
              styles.commentInputContainer,
              {
                gap: compact ? 8 : 10,
                marginTop: compact ? 6 : 8,
                paddingTop: compact ? 10 : 12,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
              },
            ]}
          >
            {disabled ? (
              <View
                style={[
                  styles.commentInputWrapper,
                  {
                    backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : colors.card,
                    borderColor: colors.border,
                    justifyContent: 'center',
                    alignItems: 'center',
                    height: compact ? 42 : 50,
                    borderRadius: compact ? 21 : 25,
                    paddingVertical: compact ? 8 : 12,
                  },
                ]}
              >
                <Text style={{ color: colors.mutedForeground, fontSize: compact ? 12.5 : 13.5, fontStyle: 'italic' }}>
                  Comments are disabled for this story
                </Text>
              </View>
            ) : (
              <>
                <View
                  style={[
                    styles.commentInputWrapper,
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
                    ref={commentInputRef}
                    value={newCommentInput}
                    onChangeText={setNewCommentInput}
                    onFocus={() => {
                      setCommentEmojiVisible(false);
                    }}
                    placeholder={replyingToComment ? `Reply to @${replyingToComment.author}...` : 'Add a comment...'}
                    placeholderTextColor={colors.mutedForeground}
                    style={[
                      styles.commentTextInput,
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
                      if (commentEmojiVisible) {
                        setCommentEmojiVisible(false);
                        commentInputRef.current?.focus();
                      } else {
                        Keyboard.dismiss();
                        setCommentEmojiVisible(true);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.emojiInsideBtn,
                      { height: compact ? 32 : 36, opacity: pressed ? 0.6 : 1 },
                    ]}
                    hitSlop={6}
                  >
                    {commentEmojiVisible ? (
                      <KeyboardGlyphIcon size={compact ? 18 : 20} color={colors.primary} />
                    ) : (
                      <Ionicons
                        name="happy-outline"
                        size={compact ? 18 : 20}
                        color={colors.mutedForeground}
                      />
                    )}
                  </Pressable>
                </View>

                <Pressable
                  onPress={handlePost}
                  disabled={!newCommentInput.trim()}
                  style={({ pressed }) => [
                    styles.outsideSendBtn,
                    {
                      width: compact ? 42 : 50,
                      height: compact ? 42 : 50,
                      borderRadius: compact ? 21 : 25,
                      opacity: !newCommentInput.trim() ? 0.45 : pressed ? 0.7 : 1,
                    },
                  ]}
                  hitSlop={8}
                  accessibilityLabel="Send comment"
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

          {/* Modular Emoji Drawer for Comments Sheet */}
          <EmojiKeyboardDrawer
            visible={commentEmojiVisible}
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
  commentsBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  commentsSheet: {
    height: SCREEN_HEIGHT * 0.55,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  commentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  commentsTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
  },
  commentsListContent: {
    gap: 16,
    paddingBottom: 16,
  },
  commentItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  commentAvatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
  },
  commentCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  commentMainContent: {
    flex: 1,
    gap: 2,
  },
  commentMetaRight: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    gap: 4,
    paddingTop: 1,
  },
  commentAuthor: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
  },
  commentTime: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  commentText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
  },
  commentQuotedBubble: {
    borderLeftWidth: 2.5,
    paddingLeft: 8,
    paddingVertical: 3,
    borderRadius: 4,
    marginVertical: 4,
  },
  commentQuotedAuthor: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10.5,
    marginBottom: 1,
  },
  commentQuotedText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
  },
  commentReplyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  commentReplyBtnText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  commentReplyingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 8,
    marginBottom: 4,
    gap: 8,
  },
  commentReplyingTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
  },
  commentReplyingPreview: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    marginTop: 1,
  },
  emptyCommentsWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    gap: 8,
  },
  emptyCommentsText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    textAlign: 'center',
  },
  commentInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  commentInputWrapper: {
    flex: 1,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 16,
    paddingRight: 8,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
  },
  commentTextInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 13.5,
    borderWidth: 0,
    paddingVertical: 0,
    height: '100%',
    textAlignVertical: 'center',
    includeFontPadding: false,
    lineHeight: 18,
  },
  emojiInsideBtn: {
    paddingHorizontal: 4,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  outsideSendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
