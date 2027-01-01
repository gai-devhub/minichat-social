import React, { useMemo, useRef } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text } from '@/context/theme-context';
import type { Message } from '@/context/chat-context';
import { styles } from '@/components/chat/chat-thread-styles';
import { useColors } from '@/hooks/useColors';
import type {
  ChatFeedItem,
  MediaLoadingPolicy,
  SharedContact,
} from '@/components/chat/chat-helpers/messageUtils';
import { MessageBubble } from './MessageBubble';

export interface SwipeableBubbleProps {
  item: ChatFeedItem;
  accentColor?: string;
  isHighlighted?: boolean;
  onReply: (message: Message) => void;
  onQuickReply?: (message: Message, replyText: string) => void | Promise<void>;
  onPressQuotedReply?: (replyTo: NonNullable<Message['replyTo']>) => void;
  onPressMedia?: (
    message: Message,
    resolvedUri: string,
    groupMessages?: Message[],
    itemIndex?: number,
  ) => void;
  onPressContact?: (contact: SharedContact) => void;
  autoDownloadMedia: boolean;
  mediaLoadingPolicy: MediaLoadingPolicy;
  onLongPressMessage?: (message: Message) => void;
  onEditMessage?: (message: Message) => void;
  onPinMessage?: (message: Message) => void;
  onDeleteMessage?: (message: Message) => void;
  onReactToMessage?: (message: Message, reaction: string) => void;
  onDismissActions?: () => void;
  showActions?: boolean;
  conversationId?: string;
  conversationIsTeam?: boolean;
  onSelectMessages?: (messages: Message[]) => void;
  isSelecting?: boolean;
  isSelected?: boolean;
  isThrowingToBin?: boolean;
  registerRowRef?: (id: string, node: React.ComponentRef<typeof View> | null) => void;
}

export function SwipeableBubble({
  item,
  accentColor,
  isHighlighted,
  onReply,
  onQuickReply,
  onPressQuotedReply,
  onPressMedia,
  onPressContact,
  autoDownloadMedia,
  mediaLoadingPolicy,
  onLongPressMessage,
  onEditMessage,
  onPinMessage,
  onDeleteMessage,
  onReactToMessage,
  onDismissActions,
  showActions,
  conversationId,
  conversationIsTeam,
  onSelectMessages,
  isSelecting,
  isSelected,
  isThrowingToBin,
  registerRowRef,
}: SwipeableBubbleProps) {
  const colors = useColors();
  const selectionAccent = accentColor || colors.primary;
  const mine = item.type === 'single' ? item.message.sender === 'me' : item.sender === 'me';
  const isCallLog =
    item.type === 'single' &&
    (item.message.mediaType === 'voice_call' || item.message.mediaType === 'video_call');
  const effectiveShowActions = Boolean(showActions) && !isCallLog;
  const leadMessage = item.type === 'single' ? item.message : item.messages[0];
  const panX = useRef(new Animated.Value(0)).current;
  const hasTriggeredHaptic = useRef(false);
  const longPressTriggered = useRef(false);

  const openMessageActionMenu = () => {
    if (isSelecting || item.type !== 'single' || !onLongPressMessage) return;
    longPressTriggered.current = true;
    onLongPressMessage(item.message);
  };

  const inlineActions =
    item.type === 'single' && effectiveShowActions ? (
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'nowrap',
          alignItems: 'center',
          gap: 1,
          paddingHorizontal: 1,
        }}
      >
        {conversationIsTeam && !item.message.isDeleted && (
          <View style={{ flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', gap: 0 }}>
            {['❤️', '👍', '😂', '😮', '😢', '🙏'].map((emoji) => (
              <Pressable
                key={emoji}
                accessibilityLabel={`React ${emoji}`}
                onPress={() => onReactToMessage?.(item.message, emoji)}
                style={{ width: 21, height: 28, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 14 }}>{emoji}</Text>
              </Pressable>
            ))}
          </View>
        )}
        <Pressable
          accessibilityLabel="Reply"
          onPress={() => {
            onDismissActions?.();
            onReply(item.message);
          }}
          style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name="arrow-undo-outline" size={17} color={colors.foreground} />
        </Pressable>
        {item.message.sender === 'me' && Boolean(item.message.text) && !item.message.isDeleted && (
          <Pressable
            accessibilityLabel="Edit message"
            onPress={() => onEditMessage?.(item.message)}
            style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="pencil-outline" size={16} color={colors.foreground} />
          </Pressable>
        )}
        {!item.message.isDeleted && (
          <Pressable
            accessibilityLabel={item.message.isPinned ? 'Unpin message' : 'Pin message'}
            onPress={() => onPinMessage?.(item.message)}
            style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons
              name={item.message.isPinned ? 'pin' : 'pin-outline'}
              size={16}
              color={colors.foreground}
            />
          </Pressable>
        )}
        {!item.message.isDeleted && (
          <Pressable
            accessibilityLabel="Select messages to delete"
            onPress={() => onDeleteMessage?.(item.message)}
            style={{ width: 25, height: 30, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="trash-outline" size={16} color="#EF4444" />
          </Pressable>
        )}
      </View>
    ) : null;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (isCallLog) return false;
          const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.3;
          if (!isHorizontal || Math.abs(gestureState.dx) < 10) return false;
          if (!mine && gestureState.dx > 10) return true;
          if (mine && gestureState.dx < -10) return true;
          return false;
        },
        onPanResponderGrant: () => {
          hasTriggeredHaptic.current = false;
        },
        onPanResponderMove: (_, gestureState) => {
          const dx = gestureState.dx;
          if (!mine) {
            if (dx > 0) {
              const clamped = Math.min(dx * 0.7, 72);
              panX.setValue(clamped);
              if (clamped >= 44 && !hasTriggeredHaptic.current) {
                hasTriggeredHaptic.current = true;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } else if (clamped < 44) {
                hasTriggeredHaptic.current = false;
              }
            } else {
              panX.setValue(0);
            }
          } else {
            if (dx < 0) {
              const clamped = Math.max(dx * 0.7, -72);
              panX.setValue(clamped);
              if (clamped <= -44 && !hasTriggeredHaptic.current) {
                hasTriggeredHaptic.current = true;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              } else if (clamped > -44) {
                hasTriggeredHaptic.current = false;
              }
            } else {
              panX.setValue(0);
            }
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          const dx = gestureState.dx;
          const passedThreshold = (!mine && dx >= 44) || (mine && dx <= -44);
          if (passedThreshold) {
            onReply(leadMessage);
          }
          Animated.spring(panX, {
            toValue: 0,
            friction: 7,
            tension: 70,
            useNativeDriver: true,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(panX, {
            toValue: 0,
            friction: 7,
            tension: 70,
            useNativeDriver: true,
          }).start();
        },
      }),
    [mine, isCallLog, leadMessage, onReply, panX],
  );

  const iconScale = panX.interpolate({
    inputRange: mine ? [-50, -20, 0] : [0, 20, 50],
    outputRange: mine ? [1, 0.6, 0.001] : [0.001, 0.6, 1],
    extrapolate: 'clamp',
  });

  const iconOpacity = panX.interpolate({
    inputRange: mine ? [-45, -15, 0] : [0, 15, 45],
    outputRange: mine ? [1, 0.4, 0] : [0, 0.4, 1],
    extrapolate: 'clamp',
  });

  const iconTranslateX = panX.interpolate({
    inputRange: mine ? [-60, 0] : [0, 60],
    outputRange: mine ? [-4, 18] : [-18, 4],
    extrapolate: 'clamp',
  });

  return (
    <Pressable
      accessibilityRole={isSelecting ? 'button' : undefined}
      accessibilityLabel={
        isSelecting
          ? item.type === 'media_group'
            ? isSelected
              ? 'Deselect media messages'
              : 'Select media messages'
            : isSelected
              ? 'Deselect message'
              : 'Select message'
          : undefined
      }
      onPress={
        isSelecting
          ? () => onSelectMessages?.(item.type === 'single' ? [item.message] : item.messages)
          : undefined
      }
      style={[
        styles.swipeableRowContainer,
        mine ? styles.swipeableRowMine : styles.swipeableRowThem,
        showActions && {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: mine ? 'flex-end' : 'flex-start',
          gap: 3,
        },
      ]}
    >
      {(isSelected || isHighlighted) && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: -8,
            right: -8,
            backgroundColor: `${selectionAccent}12`,
          }}
        />
      )}
      {!showActions && !mine ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.swipeReplyIconWrap,
            styles.swipeReplyIconLeft,
            {
              opacity: iconOpacity,
              transform: [{ scale: iconScale }, { translateX: iconTranslateX }],
              backgroundColor: accentColor || colors.primary,
            },
          ]}
        >
          <Ionicons name="arrow-undo" size={15} color="#FFFFFF" />
        </Animated.View>
      ) : !showActions ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.swipeReplyIconWrap,
            styles.swipeReplyIconRight,
            {
              opacity: iconOpacity,
              transform: [{ scale: iconScale }, { translateX: iconTranslateX }],
              backgroundColor: accentColor || colors.primary,
            },
          ]}
        >
          <Ionicons name="arrow-undo" size={15} color="#FFFFFF" />
        </Animated.View>
      ) : null}

      {effectiveShowActions && !mine && inlineActions}

      <Pressable
        style={
          effectiveShowActions
            ? { flexShrink: 0, alignItems: mine ? 'flex-end' : 'flex-start' }
            : { width: '100%' }
        }
        pointerEvents={isSelecting ? 'none' : 'auto'}
        delayLongPress={450}
        onPress={() => {
          if (longPressTriggered.current) {
            longPressTriggered.current = false;
            return;
          }
          onDismissActions?.();
        }}
        onLongPress={openMessageActionMenu}
        disabled={item.type !== 'single' || (!onLongPressMessage && !isSelecting)}
      >
        <Animated.View
          style={{
            transform: [{ translateX: panX }],
            opacity: isThrowingToBin ? 0 : 1,
            width: effectiveShowActions ? 'auto' : '100%',
            position: 'relative',
            alignSelf: mine ? 'flex-end' : 'flex-start',
          }}
          {...panResponder.panHandlers}
        >
          <View
            collapsable={false}
            ref={(node) => {
              if (!registerRowRef) return;
              if (item.type === 'single') {
                registerRowRef(item.message.id, node);
              } else {
                for (const m of item.messages) registerRowRef(m.id, node);
              }
            }}
            style={{
              width: effectiveShowActions ? 'auto' : '100%',
              alignSelf: mine ? 'flex-end' : 'flex-start',
            }}
          >
            <MessageBubble
              item={item}
              accentColor={accentColor}
              isHighlighted={Boolean(isHighlighted)}
              onPressQuotedReply={onPressQuotedReply}
              onPressMedia={onPressMedia}
              onPressContact={onPressContact}
              onQuickReply={onQuickReply}
              autoDownloadMedia={autoDownloadMedia}
              mediaLoadingPolicy={mediaLoadingPolicy}
              compactActionLayout={effectiveShowActions}
              conversationId={conversationId}
              conversationIsTeam={conversationIsTeam}
            />
          </View>
          {item.type === 'single' && Boolean(item.message.reactions?.length) && (
            <View
              style={{
                alignSelf: item.message.sender === 'me' ? 'flex-end' : 'flex-start',
                flexDirection: 'row',
                gap: 5,
                marginTop: -3,
                marginHorizontal: 8,
              }}
            >
              {(item.message.reactions || []).map((reaction) => (
                <View
                  key={reaction.reaction}
                  style={{
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                    borderRadius: 12,
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  }}
                >
                  <Text style={{ color: colors.foreground, fontSize: 12 }}>
                    {reaction.reaction} {reaction.count}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </Animated.View>
      </Pressable>
      {effectiveShowActions && mine && inlineActions}
    </Pressable>
  );
}
