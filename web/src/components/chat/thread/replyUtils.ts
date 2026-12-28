import { isGroupableMediaMessage } from '../ChatMediaTile';
import type { Conversation, Message } from '../../../lib/types';

export const QUICK_EMOJIS = [
  '😀', '😂', '😊', '😍', '🥹', '😎', '🤔', '😭',
  '👍', '🙌', '👏', '🤝', '🙏', '❤️', '🔥', '✨',
  '🎉', '🥳', '👀', '💯',
];

export const QUICK_REACTIONS = [
  '👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '👏', '🎉', '💯', '😍', '🤔',
];

export function formatReplyPreviewText(
  text?: string | null,
  mediaType?: string | null,
  mediaUrl?: string | null,
): string {
  const clean = text?.trim() || '';
  const lower = clean.toLowerCase();
  const type = (mediaType || '').toLowerCase();
  const isVideo =
    type === 'video' ||
    (Boolean(mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(mediaUrl!));
  if (isVideo) return 'Video';
  if (
    !clean ||
    lower === `${type} attachment` ||
    lower === 'image attachment' ||
    lower === 'video attachment' ||
    clean === '📷 Photo' ||
    clean === '🎥 Video'
  ) {
    if (type === 'image' || clean === '📷 Photo') return 'Photo';
    if (type === 'video' || clean === '🎥 Video') return 'Video';
    if (type === 'audio') return 'Voice message';
    if (type === 'document') return 'Document';
    return clean || 'Attachment';
  }
  return clean;
}

export function formatReplyHandle(username?: string | null): string | undefined {
  const trimmed = username?.trim();
  if (!trimmed) return undefined;
  return `@${trimmed.replace(/^@/, '')}`;
}

export function resolveReplySenderLabel(
  message: Message,
  conversation: Conversation,
  currentUser: { full_name?: string | null; username?: string | null } | null | undefined,
  threadMessages: Message[],
): string | undefined {
  const snapshot = message.reply_target_snapshot;
  const rawName = snapshot?.senderName ? String(snapshot.senderName).trim() : '';
  const targetId = (snapshot?.id ? String(snapshot.id) : '') || message.reply_to_id || '';
  const targetMessage = targetId ? threadMessages.find((item) => item.id === targetId) : undefined;

  const myName = currentUser?.full_name?.trim().toLowerCase() || '';
  const myHandle = currentUser?.username
    ? currentUser.username.replace(/^@/, '').toLowerCase()
    : '';

  const isMine =
    Boolean(targetMessage && (targetMessage.is_me ?? targetMessage.sender === 'me')) ||
    snapshot?.sender === 'me' ||
    rawName.toLowerCase() === 'you' ||
    (Boolean(myName) && rawName.toLowerCase() === myName) ||
    (Boolean(myHandle) && rawName.replace(/^@/, '').toLowerCase() === myHandle);

  if (isMine) return 'You';

  if (conversation.is_team) {
    return formatReplyHandle(targetMessage?.sender_username) || rawName || undefined;
  }

  return formatReplyHandle(conversation.username) || rawName || conversation.name;
}

export function buildReplyTargetSnapshot(
  replyingTo: Message,
  conversation: Conversation,
  currentUser: { full_name?: string | null; username?: string | null } | null | undefined,
) {
  return {
    id: replyingTo.id,
    senderName: (replyingTo.is_me ?? replyingTo.sender === 'me')
      ? (formatReplyHandle(currentUser?.username) || currentUser?.full_name || 'You')
      : conversation.is_team
        ? (formatReplyHandle(replyingTo.sender_username) || conversation.name)
        : (formatReplyHandle(conversation.username) || conversation.name),
    text: formatReplyPreviewText(replyingTo.text, replyingTo.media_type, replyingTo.media_url),
    mediaUrl: replyingTo.media_url ?? undefined,
    mediaType: replyingTo.media_type ?? undefined,
  };
}

export type WebFeedItem =
  | { type: 'single'; message: Message; createdAt: string }
  | { type: 'media_group'; id: string; messages: Message[]; mine: boolean; createdAt: string };

export function groupFeedMessages(list: Message[], allowGrouping: boolean): WebFeedItem[] {
  const feedItems: WebFeedItem[] = [];
  let i = 0;
  while (i < list.length) {
    const msg = list[i];
    if (allowGrouping && isGroupableMediaMessage(msg)) {
      const group: Message[] = [msg];
      const msgSenderKey =
        (msg.is_me ?? msg.sender === 'me')
          ? '__me__'
          : (msg.sender_username || msg.sender || '__them__');
      let j = i + 1;
      while (j < list.length) {
        const nextMsg = list[j];
        const nextSenderKey =
          (nextMsg.is_me ?? nextMsg.sender === 'me')
            ? '__me__'
            : (nextMsg.sender_username || nextMsg.sender || '__them__');
        if (
          isGroupableMediaMessage(nextMsg) &&
          nextSenderKey === msgSenderKey &&
          Math.abs(new Date(nextMsg.created_at).getTime() - new Date(msg.created_at).getTime()) <= 120000
        ) {
          group.push(nextMsg);
          j += 1;
        } else {
          break;
        }
      }
      if (group.length > 1) {
        feedItems.push({
          type: 'media_group',
          id: `group_${group.map((m) => m.id).join('_')}`,
          messages: group,
          mine: msg.is_me ?? msg.sender === 'me',
          createdAt: group[group.length - 1].created_at,
        });
        i = j;
        continue;
      }
    }
    feedItems.push({ type: 'single', message: msg, createdAt: msg.created_at });
    i += 1;
  }
  return feedItems;
}
