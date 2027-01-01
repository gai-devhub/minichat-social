import type { ComponentRef } from 'react';
import { View } from 'react-native';
import type { Message, ReplyTarget } from '@/context/chat-context';

export function formatMessageTime(date: string) {
  return new Date(date).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export type SharedContact = {
  name: string;
  phone?: string;
  email?: string;
  note?: string;
};

export const SHARED_CONTACT_PREFIX = 'mini-chat-contact:';

export function getSharedContact(text?: string): SharedContact | null {
  if (!text) return null;

  if (text.startsWith(SHARED_CONTACT_PREFIX)) {
    try {
      const parsed: unknown = JSON.parse(text.slice(SHARED_CONTACT_PREFIX.length));
      if (typeof parsed === 'object' && parsed !== null && 'name' in parsed && typeof parsed.name === 'string') {
        return {
          name: parsed.name,
          phone: 'phone' in parsed && typeof parsed.phone === 'string' ? parsed.phone : undefined,
          email: 'email' in parsed && typeof parsed.email === 'string' ? parsed.email : undefined,
          note: 'note' in parsed && typeof parsed.note === 'string' ? parsed.note : undefined,
        };
      }
    } catch (error) {
      console.warn('Could not read shared contact details:', error);
    }
    return { name: 'Shared Contact' };
  }

  const [name, ...details] = text.split(' • ');
  const phone = details.find((detail) => /[+\d][\d\s().-]{5,}/.test(detail));
  const email = details.find((detail) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(detail));
  return {
    name: name || 'Shared Contact',
    phone,
    email,
    note: details.filter((detail) => detail !== phone && detail !== email).join(' • ') || undefined,
  };
}

export function getMessageDateKey(dateInput: string | Date): string | null {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatMessageDate(dateKey: string): string {
  const today = new Date();
  const todayKey = getMessageDateKey(today);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayKey = getMessageDateKey(yesterday);

  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';

  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return '';
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${day} ${monthNames[month - 1]} ${year}`;
}

export function formatChatStartDate(dateStr?: string): string {
  if (!dateStr) return 'Today';
  const target = new Date(dateStr);
  if (isNaN(target.getTime())) return 'Today';

  const now = new Date();
  const targetDay = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  const nowDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((nowDay.getTime() - targetDay.getTime()) / (1000 * 60 * 60 * 24));
  const diffYears = now.getFullYear() - target.getFullYear();

  const day = target.getDate().toString().padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[target.getMonth()];
  const year = target.getFullYear();
  const formattedDate = `${day} ${month} ${year}`;

  if (diffDays === 0) {
    return 'Today';
  } else if (diffDays === 1) {
    return 'Yesterday';
  } else if (diffYears === 0) {
    return formattedDate;
  } else if (diffYears === 1) {
    return `${formattedDate} · Last year`;
  } else {
    return `${formattedDate} · ${diffYears} years ago`;
  }
}

export function isEmojiOnly(str: string): boolean {
  if (!str) return false;
  const clean = str.trim();
  if (!clean) return false;
  const emojiRegex = /^(\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Emoji_Modifier}|\p{Emoji_Component}|\s)+$/u;
  return emojiRegex.test(clean) && clean.length <= 20;
}

export function getReplyPreviewLabel(message?: Message | ReplyTarget | null): string {
  if (!message) return 'Message';
  if (message.mediaType === 'coffee_match') return '☕ Coffee break pairing';
  if (message.mediaType === 'contact') {
    return `👤 ${getSharedContact(message.text)?.name || 'Contact Card'}`;
  }
  if (message.mediaType === 'audio' || /\.(mp3|m4a|wav|aac|ogg)(\?.*)?$/i.test(message.mediaUrl || '')) {
    return '🎙 Audio';
  }
  const isVideo = message.mediaType === 'video' || (Boolean(message.mediaUrl) && /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(message.mediaUrl!));
  if (isVideo) return 'Video';
  const trimmedText = message.text?.trim() || '';
  if (trimmedText === '🎥 Video') return 'Video';
  if (trimmedText === '📷 Photo') return 'Photo';
  if (
    trimmedText &&
    trimmedText.toLowerCase() !== 'image attachment' &&
    trimmedText.toLowerCase() !== 'video attachment'
  ) {
    return trimmedText;
  }
  if (message.mediaType === 'image') {
    if (message.mediaUrl?.endsWith('.gif') || message.mediaUrl?.includes('giphy') || message.mediaUrl?.includes('tenor')) {
      return 'GIF';
    }
    return 'Photo';
  }
  if (message.mediaType === 'document') return 'Document';
  if (message.mediaType === 'contact') return '👤 Contact Card';
  if (message.mediaType === 'video_call') return '📹 Video Call';
  if (message.mediaType === 'voice_call') return '📞 Voice Call';
  if (message.mediaUrl) {
    if (message.mediaUrl.endsWith('.gif') || message.mediaUrl.includes('giphy') || message.mediaUrl.includes('tenor')) {
      return 'GIF';
    }
    return 'Photo';
  }
  return 'Message';
}

export type ChatFeedItem =
  | { type: 'single'; message: Message }
  | {
      type: 'media_group';
      id: string;
      messages: Message[];
      sender: 'me' | 'them';
      createdAt: string;
      status: 'sent' | 'read' | 'blocked';
    };

export function getChatFeedItemCreatedAt(item: ChatFeedItem): string {
  return item.type === 'single' ? item.message.createdAt : item.createdAt;
}

export type MediaLoadingPolicy = {
  photos: boolean;
  videos: boolean;
  documents: boolean;
  voice: boolean;
  autoplayVideos: boolean;
  autoplayGifs: boolean;
};

export function getMediaCornerRadii(bubbleStyle: string, mine: boolean) {
  const r = bubbleStyle === 'neo' ? 10 : bubbleStyle === 'elevated' ? 12 : 16;
  if (bubbleStyle === 'line') {
    return {
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderBottomLeftRadius: 16,
      borderBottomRightRadius: 16,
    };
  }
  const tailCornerR = Math.min(r, 12);
  if (bubbleStyle === 'leaf') {
    return {
      borderTopLeftRadius: mine ? r : tailCornerR,
      borderTopRightRadius: mine ? tailCornerR : r,
      borderBottomLeftRadius: r,
      borderBottomRightRadius: r,
    };
  }
  return {
    borderTopLeftRadius: r,
    borderTopRightRadius: r,
    borderBottomLeftRadius: mine ? r : tailCornerR,
    borderBottomRightRadius: mine ? tailCornerR : r,
  };
}

export function measureInWindowAsync(
  node: ComponentRef<typeof View> | null,
): Promise<{ x: number; y: number; width: number; height: number } | null> {
  return new Promise((resolve) => {
    if (!node || typeof node.measureInWindow !== 'function') {
      resolve(null);
      return;
    }
    node.measureInWindow((x, y, width, height) => {
      resolve({ x, y, width, height });
    });
  });
}

export const CHAT_THEME_COLOR_OPTIONS = [
  { key: 'coral', hex: '#FF6B55', label: 'Coral' },
  { key: 'mint', hex: '#2DD4BF', label: 'Mint' },
  { key: 'gold', hex: '#FBBF24', label: 'Gold' },
  { key: 'blue', hex: '#38BDF8', label: 'Blue' },
  { key: 'purple', hex: '#A855F7', label: 'Purple' },
] as const;
