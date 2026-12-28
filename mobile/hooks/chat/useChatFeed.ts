import { useMemo } from 'react';
import type { Conversation, Message } from '@/context/chat-context';
import { parseEphemeralText } from '@/utils/chatEnhancements';
import {
  getChatFeedItemCreatedAt,
  getMessageDateKey,
  type ChatFeedItem,
} from '@/components/chat/chat-helpers/messageUtils';

export interface UseChatFeedOptions {
  conversation?: Conversation;
  currentUsername?: string;
  currentFullName?: string;
}

export function useChatFeed({
  conversation,
  currentUsername,
  currentFullName,
}: UseChatFeedOptions) {
  const chatFeedItems = useMemo<ChatFeedItem[]>(() => {
    const conversationMessages = conversation?.messages ?? [];
    const messageById = new Map(conversationMessages.map((message) => [message.id, message]));
    const allMessages = conversationMessages.filter((message) => !message.isDeleted);
    const myHandleLower = currentUsername ? currentUsername.replace(/^@/, '').toLowerCase() : '';
    const myNameLower = currentFullName?.trim().toLowerCase() || '';
    const peerHandle = conversation?.username ? `@${conversation.username.replace(/^@/, '')}` : '';
    const peerName = conversation?.name?.trim() || '';
    const peerNameLower = peerName.toLowerCase();

    const raw = allMessages.map((message) => {
      if (!message.replyTo) return message;
      const targetMsg = message.replyTo.id ? messageById.get(message.replyTo.id) : undefined;
      const rawSender = message.replyTo.senderName?.trim() || '';
      const rawSenderLower = rawSender.toLowerCase();
      const rawHandleLower = rawSender.replace(/^@/, '').toLowerCase();
      const rawIsGenericYou = rawSenderLower === 'you' || rawSenderLower === '@you';

      let resolvedSenderName = '';

      if (targetMsg) {
        if (targetMsg.sender === 'me') {
          resolvedSenderName = '@you';
        } else if (targetMsg.senderUsername) {
          resolvedSenderName = `@${targetMsg.senderUsername.replace(/^@/, '')}`;
        } else if (!conversation?.isTeam) {
          resolvedSenderName = peerHandle || peerName || (rawIsGenericYou ? '' : rawSender);
        } else {
          resolvedSenderName = rawIsGenericYou ? 'Team member' : rawSender || 'Team member';
        }
      } else if (rawSender && !rawIsGenericYou) {
        const matchesMe =
          (Boolean(myHandleLower) && rawHandleLower === myHandleLower) ||
          (Boolean(myNameLower) && rawSenderLower === myNameLower);

        if (matchesMe) {
          resolvedSenderName = '@you';
        } else if (rawSender.startsWith('@')) {
          resolvedSenderName = rawSender;
        } else if (!conversation?.isTeam && peerNameLower && rawSenderLower === peerNameLower && peerHandle) {
          resolvedSenderName = peerHandle;
        } else {
          resolvedSenderName = rawSender;
        }
      } else {
        if (message.sender === 'me') {
          resolvedSenderName =
            message.replyTo.sender === 'me'
              ? '@you'
              : !conversation?.isTeam
                ? peerHandle || peerName
                : '';
        } else if (message.replyTo.sender === 'me') {
          resolvedSenderName = message.senderUsername
            ? `@${message.senderUsername.replace(/^@/, '')}`
            : !conversation?.isTeam
              ? peerHandle || peerName
              : '';
        } else if (!conversation?.isTeam) {
          resolvedSenderName = '@you';
        }
      }

      if (!resolvedSenderName || message.replyTo.senderName === resolvedSenderName) return message;
      return {
        ...message,
        replyTo: { ...message.replyTo, senderName: resolvedSenderName },
      };
    });

    const grouped: ChatFeedItem[] = [];
    let i = 0;

    while (i < raw.length) {
      const msg = raw[i];
      const isMedia =
        !msg.isDeleted &&
        Boolean(msg.mediaUrl) &&
        !parseEphemeralText(msg.text).maxViews &&
        (msg.mediaType === 'image' ||
          msg.mediaType === 'video' ||
          (!msg.mediaType && /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)(\?.*)?$/i.test(msg.mediaUrl || '')));

      if (isMedia && !msg.replyTo) {
        const mediaGroup: Message[] = [msg];
        let j = i + 1;
        while (j < raw.length) {
          const nextMsg = raw[j];
          const isNextMedia =
            !nextMsg.isDeleted &&
            Boolean(nextMsg.mediaUrl) &&
            !parseEphemeralText(nextMsg.text).maxViews &&
            (nextMsg.mediaType === 'image' ||
              nextMsg.mediaType === 'video' ||
              (!nextMsg.mediaType &&
                /\.(jpe?g|png|webp|gif|mp4|mov|webm|m4v)(\?.*)?$/i.test(nextMsg.mediaUrl || '')));

          if (
            isNextMedia &&
            !nextMsg.replyTo &&
            nextMsg.sender === msg.sender &&
            Math.abs(new Date(nextMsg.createdAt).getTime() - new Date(msg.createdAt).getTime()) <= 120000
          ) {
            mediaGroup.push(nextMsg);
            j++;
          } else {
            break;
          }
        }

        if (mediaGroup.length > 1) {
          const lastInGroup = mediaGroup[mediaGroup.length - 1];
          grouped.push({
            type: 'media_group',
            id: `group_${mediaGroup.map((m) => m.id).join('_')}`,
            messages: mediaGroup,
            sender: msg.sender,
            createdAt: lastInGroup.createdAt,
            status: lastInGroup.status,
          });
          i = j;
          continue;
        }
      }

      grouped.push({ type: 'single', message: msg });
      i++;
    }

    return grouped.slice().reverse();
  }, [
    conversation?.isTeam,
    conversation?.messages,
    conversation?.name,
    conversation?.username,
    currentFullName,
    currentUsername,
  ]);

  const chatFeedDateKeys = useMemo(() => {
    return chatFeedItems.map((item) => getMessageDateKey(getChatFeedItemCreatedAt(item)));
  }, [chatFeedItems]);

  return { chatFeedItems, chatFeedDateKeys };
}
