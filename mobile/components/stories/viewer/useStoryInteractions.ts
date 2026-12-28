import AsyncStorage from '@react-native-async-storage/async-storage';
import { ReplyTarget } from '@/context/chat-context';
import { getApiBaseUrl } from '@/services/apiBaseUrl';
import { uploadMediaFile } from '@/services/uploadService';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard } from 'react-native';
import { StoryComment } from '../StoryCommentsModal';
import { StatusStory } from './storyViewerTypes';

export interface UseStoryInteractionsParams {
  visible: boolean;
  stories: StatusStory[];
  currentStory?: StatusStory;
  isMyStory: boolean;
  currentMediaUri?: string;
  user: any;
  conversations: any[];
  sendMessage: (
    conversationId: string,
    text: string,
    mediaUrl?: string,
    mediaType?: any,
    replyTo?: ReplyTarget
  ) => Promise<any>;
  refreshChatsFromDatabase: () => Promise<any>;
  registerStatusListener?: (cb: (data: any) => void) => () => void;
  onUpdateStories: (updated: StatusStory[]) => void;
  showToast: (msg: string) => void;
  replyText: string;
  setReplyText: React.Dispatch<React.SetStateAction<string>>;
  setIsReplying: React.Dispatch<React.SetStateAction<boolean>>;
  setReplyEmojiVisible: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useStoryInteractions({
  visible,
  stories,
  currentStory,
  isMyStory,
  currentMediaUri,
  user,
  conversations,
  sendMessage,
  refreshChatsFromDatabase,
  registerStatusListener,
  onUpdateStories,
  showToast,
  replyText,
  setReplyText,
  setIsReplying,
  setReplyEmojiVisible,
}: UseStoryInteractionsParams) {
  const [isRefreshingLikers, setIsRefreshingLikers] = useState(false);
  const migratingStoryIds = useRef<Set<string>>(new Set());
  const interactionRefreshes = useRef<Set<string>>(new Set());

  // Migrate legacy local/ph:// story media URIs to hosted storage
  useEffect(() => {
    if (!visible || !currentStory || !isMyStory || !currentStory.id || !currentMediaUri) return;
    if (/^https?:\/\//i.test(currentMediaUri)) return;
    if (migratingStoryIds.current.has(currentStory.id)) return;

    migratingStoryIds.current.add(currentStory.id);
    let cancelled = false;
    (async () => {
      try {
        const mimeType = currentStory.mediaType === 'video' ? 'video/mp4' : undefined;
        const hostedUrl = await uploadMediaFile(currentMediaUri, { folder: 'stories', mimeType });
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const mediaType =
          currentStory.mediaType ||
          (currentStory.videoUrl ? 'video' : currentStory.audioUrl ? 'audio' : 'image');
        const body = {
          image_url: mediaType === 'image' ? hostedUrl : null,
          video_url: mediaType === 'video' ? hostedUrl : null,
          audio_url: mediaType === 'audio' ? hostedUrl : null,
          media_type: mediaType,
        };
        const response = await fetch(`${getApiBaseUrl()}/status/${currentStory.id}`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`Story update failed (${response.status})`);
        onUpdateStories(
          stories.map((story) =>
            story.id === currentStory.id
              ? {
                  ...story,
                  imageUrl: body.image_url || undefined,
                  videoUrl: body.video_url || undefined,
                  audioUrl: body.audio_url || undefined,
                  mediaType: mediaType as StatusStory['mediaType'],
                }
              : story
          )
        );
      } catch (error) {
        console.warn('Could not migrate this story media to hosted storage:', error);
        if (!cancelled) showToast('This story image is unavailable. Please repost it from this device.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    visible,
    currentStory?.id,
    currentStory?.imageUrl,
    currentStory?.videoUrl,
    currentStory?.audioUrl,
    currentStory?.mediaType,
    currentMediaUri,
    isMyStory,
  ]);

  // Real-time status listeners for likes, comments, viewers, and updates
  useEffect(() => {
    if (!registerStatusListener) return;

    const unsubscribe = registerStatusListener((data) => {
      if (!data || !data.type) return;

      if (data.type === 'status_like_update') {
        const { status_id, likes_count, is_liked, likers, user_id: senderUserId } = data;
        const currentUserId = user?.id || 'you';
        onUpdateStories(
          stories.map((s) => {
            if (s.id === status_id) {
              const myIsLiked = senderUserId === currentUserId ? is_liked : s.isLiked;
              return {
                ...s,
                likesCount: typeof likes_count === 'number' ? likes_count : s.likesCount,
                isLiked: myIsLiked,
                likers: Array.isArray(likers) ? likers : s.likers,
              };
            }
            return s;
          })
        );
      } else if (data.type === 'status_comment_added') {
        const { status_id, comment } = data;
        if (!comment) return;
        const currentUserId = user?.id || 'you';
        const isFromMe = comment.user_id === currentUserId || comment.author === 'You';
        const formattedComment: StoryComment = {
          id: String(comment.id || `c-${Date.now()}`),
          author: isFromMe ? 'You' : comment.author || 'User',
          avatar: comment.avatar || (isFromMe ? user?.avatarUrl : undefined),
          text: comment.text || '',
          time: comment.time || 'Just now',
          replyTo: comment.reply_to,
        };

        onUpdateStories(
          stories.map((s) => {
            if (s.id === status_id) {
              const existingList = s.comments || [];
              const exists = existingList.some(
                (c) =>
                  c.id === formattedComment.id ||
                  (c.id.startsWith('c-') && c.text.trim() === formattedComment.text.trim() && isFromMe)
              );
              if (exists) {
                return {
                  ...s,
                  comments: existingList.map((c) =>
                    c.id.startsWith('c-') && c.text.trim() === formattedComment.text.trim() && isFromMe
                      ? { ...c, id: formattedComment.id, time: formattedComment.time }
                      : c
                  ),
                };
              }
              return {
                ...s,
                comments: [...existingList, formattedComment],
              };
            }
            return s;
          })
        );
      } else if (data.type === 'status_view_update') {
        const { status_id, views_count, viewers, viewer_id } = data;
        const wasViewedByCurrentUser =
          String(viewer_id || '').toLowerCase() === String(user?.id || '').toLowerCase();
        onUpdateStories(
          stories.map((s) => {
            if (s.id === status_id) {
              return {
                ...s,
                viewed: s.viewed || wasViewedByCurrentUser,
                viewsCount: typeof views_count === 'number' ? views_count : s.viewsCount,
                viewers: Array.isArray(viewers) ? viewers : s.viewers,
              };
            }
            return s;
          })
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [registerStatusListener, stories, user?.id, onUpdateStories]);

  // Persist the viewer's own seen state
  useEffect(() => {
    if (!visible || !currentStory || !currentStory.id) return;
    let isCurrentStory = true;
    (async () => {
      try {
        const token = await AsyncStorage.getItem('@minichat_access_token');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        const response = await fetch(`${getApiBaseUrl()}/status/${currentStory.id}/view`, {
          method: 'POST',
          headers,
        });
        if (!response.ok || !isCurrentStory) return;
        const result = await response.json();
        onUpdateStories(
          stories.map((story) =>
            story.id === currentStory.id
              ? {
                  ...story,
                  viewed: true,
                  viewsCount: typeof result.views_count === 'number' ? result.views_count : story.viewsCount,
                  viewers: Array.isArray(result.viewers) ? result.viewers : story.viewers,
                }
              : story
          )
        );
      } catch {
        // Silently catch local/demo story IDs
      }
    })();
    return () => {
      isCurrentStory = false;
    };
  }, [visible, currentStory?.id]);

  const refreshStoryInteractions = async (story: StatusStory) => {
    if (interactionRefreshes.current.has(story.id)) return;
    interactionRefreshes.current.add(story.id);
    setIsRefreshingLikers(true);
    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) throw new Error('Sign in again to view story reactions.');
      const response = await fetch(getApiBaseUrl() + '/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Could not refresh reactions (${response.status}).`);
      const data = await response.json();
      const savedStory = Array.isArray(data) ? data.find((item: any) => String(item.id) === story.id) : null;
      if (!savedStory) throw new Error('This story could not be found on the server.');
      const savedLikers = Array.isArray(savedStory.likers)
        ? savedStory.likers.map((liker: any) => ({
            id: String(liker.id),
            name: liker.name || 'User',
            avatar: liker.avatar || '',
            time: liker.time || 'Just now',
            reaction: liker.reaction || '❤️',
          }))
        : [];

      const updatedStories = stories.map((item) =>
        item.id === story.id
          ? {
              ...item,
              likesCount: Math.max(Number(savedStory.likes_count) || 0, savedLikers.length),
              likers: savedLikers,
              comments: Array.isArray(savedStory.comments)
                ? savedStory.comments.map((comment: any) => ({
                    id: String(comment.id),
                    author: comment.author || 'User',
                    avatar: comment.avatar || '',
                    text: comment.text || '',
                    time: comment.time || 'Just now',
                    replyTo: comment.reply_to,
                  }))
                : item.comments,
            }
          : item
      );
      onUpdateStories(updatedStories);
    } catch (error) {
      console.warn('Could not refresh story reactions:', error);
      showToast(error instanceof Error ? error.message : 'Could not load story reactions.');
    } finally {
      interactionRefreshes.current.delete(story.id);
      setIsRefreshingLikers(false);
    }
  };

  // Fetch authoritative persisted interactions whenever a story is opened or advanced to
  useEffect(() => {
    if (!visible || !currentStory?.id) return;
    void refreshStoryInteractions(currentStory);
  }, [visible, currentStory?.id]);

  const handleToggleLike = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const storyToLike = currentStory;
    if (!storyToLike) return;

    const nextLiked = !storyToLike.isLiked;
    const nextLikesCount = nextLiked
      ? (storyToLike.likesCount || 0) + 1
      : Math.max(0, (storyToLike.likesCount || 0) - 1);
    const userAvatar = user?.avatarUrl || '';
    const userName = user?.fullName || 'You';
    const userId = String(user?.id || 'you');
    let nextLikers = Array.isArray(storyToLike.likers) ? [...storyToLike.likers] : [];
    if (nextLiked) {
      if (!nextLikers.some((liker) => String(liker.id) === userId || liker.name === userName || liker.name === 'You')) {
        nextLikers.unshift({ id: userId, name: 'You', avatar: userAvatar, time: 'Just now', reaction: '❤️' });
      }
    } else {
      nextLikers = nextLikers.filter(
        (liker) => String(liker.id) !== userId && liker.name !== userName && liker.name !== 'You'
      );
    }

    const optimistic = stories.map((story) =>
      story.id === storyToLike.id
        ? { ...story, isLiked: nextLiked, likesCount: nextLikesCount, likers: nextLikers }
        : story
    );
    onUpdateStories(optimistic);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) throw new Error('Sign in again to like this story.');
      const response = await fetch(`${getApiBaseUrl()}/status/${storyToLike.id}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await response.text();
      if (!response.ok) {
        let detail = body;
        try {
          detail = JSON.parse(body).detail || body;
        } catch {}
        throw new Error(detail || `Request failed (${response.status}).`);
      }
      const result = JSON.parse(body);
      onUpdateStories(
        stories.map((story) =>
          story.id === storyToLike.id
            ? {
                ...story,
                isLiked: Boolean(result.is_liked),
                likesCount: Number(result.likes_count) || 0,
                likers: Array.isArray(result.likers) ? result.likers : story.likers,
              }
            : story
        )
      );
    } catch (error) {
      onUpdateStories(
        stories.map((story) =>
          story.id === storyToLike.id
            ? {
                ...story,
                isLiked: storyToLike.isLiked,
                likesCount: storyToLike.likesCount,
                likers: storyToLike.likers,
              }
            : story
        )
      );
      console.warn('Failed to persist status like:', error);
      showToast(error instanceof Error ? `Like not saved: ${error.message}` : 'Like not saved. Please try again.');
    }
  };

  const handleAddComment = async (text: string, replyTo?: { author: string; text: string }) => {
    const cleanText = text.trim();
    if (!cleanText || !currentStory) return;
    const storyToComment = currentStory;
    const commentObj: StoryComment = {
      id: `pending-${Date.now()}`,
      author: 'You',
      avatar: user?.avatarUrl || '',
      text: cleanText,
      time: 'Just now',
      replyTo,
    };
    const optimistic = stories.map((story) =>
      story.id === storyToComment.id
        ? { ...story, comments: [...(story.comments || []), commentObj] }
        : story
    );
    onUpdateStories(optimistic);

    try {
      const token = await AsyncStorage.getItem('@minichat_access_token');
      if (!token) throw new Error('Sign in again to comment on this story.');
      const response = await fetch(`${getApiBaseUrl()}/status/${storyToComment.id}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          text: cleanText,
          reply_to_author: replyTo?.author,
          reply_to_text: replyTo?.text,
        }),
      });
      const body = await response.text();
      if (!response.ok) {
        let detail = body;
        try {
          detail = JSON.parse(body).detail || body;
        } catch {}
        throw new Error(detail || `Request failed (${response.status}).`);
      }
      const savedComment = JSON.parse(body);
      onUpdateStories(
        stories.map((story) =>
          story.id === storyToComment.id
            ? {
                ...story,
                comments: [
                  ...(story.comments || []).filter((comment) => comment.id !== commentObj.id),
                  {
                    ...commentObj,
                    id: String(savedComment.id),
                    author: savedComment.author || commentObj.author,
                    avatar: savedComment.avatar || commentObj.avatar,
                    time: savedComment.time || commentObj.time,
                  },
                ],
              }
            : story
        )
      );
    } catch (error) {
      onUpdateStories(
        stories.map((story) =>
          story.id === storyToComment.id
            ? { ...story, comments: (story.comments || []).filter((comment) => comment.id !== commentObj.id) }
            : story
        )
      );
      console.warn('Failed to persist status comment:', error);
      showToast(
        error instanceof Error ? `Comment not sent: ${error.message}` : 'Comment not sent. Please try again.'
      );
    }
  };

  const ensureReplyConversation = async () => {
    if (!currentStory) throw new Error('No active status.');
    const storyUserId = String(currentStory.userId || '');
    const existingConversation = conversations.find(
      (conversation) =>
        conversation.userId === storyUserId ||
        conversation.id === storyUserId ||
        conversation.name.trim().toLowerCase() === currentStory.userName.trim().toLowerCase()
    );
    if (existingConversation) return existingConversation.id;

    if (!storyUserId || storyUserId === 'you') {
      throw new Error('Could not identify this status owner.');
    }

    const token = await AsyncStorage.getItem('@minichat_access_token');
    if (!token) throw new Error('You need to sign in before replying.');

    const response = await fetch(`${getApiBaseUrl()}/chats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: currentStory.userName,
        username: storyUserId,
        avatar_url: currentStory.userAvatar,
        is_team: false,
      }),
    });
    if (!response.ok) {
      throw new Error(`Could not open this chat (HTTP ${response.status}).`);
    }

    const conversation = await response.json();
    if (!conversation?.id) throw new Error('The server did not return a conversation ID.');
    await refreshChatsFromDatabase();
    return String(conversation.id);
  };

  const buildReplySnapshot = (story: StatusStory): ReplyTarget => ({
    id: story.id,
    text:
      story.text ||
      (story.imageUrl
        ? 'Photo status'
        : story.videoUrl
          ? 'Video status'
          : story.audioUrl
            ? 'Voice status'
            : 'Status update'),
    sender: 'them',
    senderName: story.userName,
    mediaUrl: story.imageUrl || story.videoUrl || story.audioUrl,
    mediaType: story.imageUrl
      ? 'image'
      : story.videoUrl
        ? 'video'
        : story.audioUrl
          ? 'audio'
          : undefined,
  });

  const handleSendReply = async () => {
    if (!currentStory) return;
    const trimmed = replyText.trim();
    if (!trimmed) {
      Haptics.selectionAsync();
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (isMyStory) {
      Alert.alert('Status Reply', 'You cannot send a direct message reply to your own status.');
      setReplyText('');
      setIsReplying(false);
      return;
    }

    const replySnapshot = buildReplySnapshot(currentStory);

    try {
      const conversationId = await ensureReplyConversation();
      await sendMessage(conversationId, trimmed, undefined, undefined, replySnapshot);
      showToast(`Reply sent to ${currentStory.userName}`);
    } catch (error) {
      console.warn('Failed to send story reply:', error);
      Alert.alert('Reply not sent', error instanceof Error ? error.message : 'Please try again.');
      return;
    }

    setReplyText('');
    setIsReplying(false);
    setReplyEmojiVisible(false);
    Keyboard.dismiss();
  };

  const handleSendReplyWithMedia = async (mediaUrl: string, _mediaType: 'image' = 'image') => {
    if (!currentStory) return;
    if (isMyStory) {
      Alert.alert('Status Reply', 'You cannot send a direct message reply to your own status.');
      setReplyEmojiVisible(false);
      return;
    }

    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const replySnapshot = buildReplySnapshot(currentStory);

    try {
      const conversationId = await ensureReplyConversation();
      await sendMessage(conversationId, '', mediaUrl, 'image', replySnapshot);
      showToast(`Reply sent to ${currentStory.userName}`);
    } catch (error) {
      console.warn('Failed to send story media reply:', error);
      Alert.alert('Reply not sent', error instanceof Error ? error.message : 'Please try again.');
      return;
    }

    setReplyEmojiVisible(false);
  };

  return {
    isRefreshingLikers,
    refreshStoryInteractions,
    handleToggleLike,
    handleAddComment,
    handleSendReply,
    handleSendReplyWithMedia,
  };
}

