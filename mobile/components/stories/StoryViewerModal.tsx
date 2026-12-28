import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text, TextInput } from '@/context/theme-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/context/auth-context';
import { useChat } from '@/context/chat-context';
import { useColors } from '@/hooks/useColors';
import { StoryCommentsModal, StoryComment } from './StoryCommentsModal';
import { StoryLikesModal } from './StoryLikesModal';
import { StoryViewersModal, StoryViewer } from './StoryViewersModal';
import { DoubleTapHeartBurst } from './StoryInteractiveOverlay';
import { usePreventScreenCapture } from '@/utils/screenProtection';
import { applyMediaRetentionPeriod } from '@/services/downloadServices';
import { fetchMediaBehaviorSettings } from '@/services/dataSettingsService';
import {
  getStoryMediaFlags,
  StatusStory,
  StoryUserSettings,
  StoryViewerModalProps,
} from './viewer/storyViewerTypes';
import { storyViewerStyles as styles } from './viewer/storyViewerStyles';
import { CircularSegmentedProgress } from './viewer/CircularSegmentedProgress';
import { StoryViewerHeader } from './viewer/StoryViewerHeader';
import { StoryBodyOverlay, StoryMediaCanvas } from './viewer/StoryMediaCanvas';
import { StoryViewerFooter } from './viewer/StoryViewerFooter';
import { useStoryPlayback } from './viewer/useStoryPlayback';
import { useStoryInteractions } from './viewer/useStoryInteractions';

export { StoryComment, StoryViewer };
export type { StatusStory, StoryViewerModalProps };

export function StoryViewerModal({
  visible,
  initialIndex,
  stories,
  onClose,
  onUpdateStories,
}: StoryViewerModalProps) {
  const colors = useColors();
  const compact = colors.compactUi;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { conversations, sendMessage, refreshChatsFromDatabase, registerStatusListener } = useChat();

  const [activeStoryIndex, setActiveStoryIndex] = useState(initialIndex);
  const [storyProgress, setStoryProgress] = useState(0);
  const [commentsSheetVisible, setCommentsSheetVisible] = useState(false);
  const [likesSheetVisible, setLikesSheetVisible] = useState(false);
  const [viewersSheetVisible, setViewersSheetVisible] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isReplying, setIsReplying] = useState(false);
  const [replyEmojiVisible, setReplyEmojiVisible] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isStoryMediaLoading, setIsStoryMediaLoading] = useState(false);
  const [storyMediaLoadError, setStoryMediaLoadError] = useState(false);
  const [videoBackdropThumb, setVideoBackdropThumb] = useState<any>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [userSettings, setUserSettings] = useState<StoryUserSettings>({});
  const [heartBurstKey, setHeartBurstKey] = useState(0);

  const storyVideoRef = useRef<any>(null);
  const generatedVideoThumbUriRef = useRef<string | null>(null);
  const videoWebRef = useRef<any>(null);
  const audioWebRef = useRef<any>(null);
  const replyInputRef = useRef<TextInput>(null);
  const lastDoubleTapRef = useRef<number>(0);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  };

  useEffect(() => {
    if (!visible) return;
    void fetchMediaBehaviorSettings()
      .then((settings) => applyMediaRetentionPeriod(settings.keep_media_period))
      .catch((error) => console.warn('Could not apply media retention policy:', error));
  }, [visible]);

  // Sync index and load status settings when opening
  useEffect(() => {
    if (visible) {
      setActiveStoryIndex(initialIndex);
      setStoryProgress(0);
      setCommentsSheetVisible(false);
      setLikesSheetVisible(false);
      setViewersSheetVisible(false);
      setReplyText('');
      setIsReplying(false);
      setReplyEmojiVisible(false);

      AsyncStorage.getItem('mini_chat_status_settings_v1')
        .then((raw) => {
          if (raw) {
            setUserSettings(JSON.parse(raw));
          }
        })
        .catch(() => {});
    }
  }, [visible, initialIndex]);

  // Reset emoji drawers when switching stories
  useEffect(() => {
    setReplyEmojiVisible(false);
  }, [activeStoryIndex]);

  const currentStory = stories[activeStoryIndex] || stories[0];
  usePreventScreenCapture(visible, { warnOnScreenshot: true, tag: 'story-streak-viewer' });

  const isMyStory = Boolean(
    currentStory &&
      (currentStory.userId === 'you' ||
        currentStory.userId === user?.id ||
        currentStory.userName?.toLowerCase() === 'you' ||
        (user?.fullName && currentStory.userName?.toLowerCase() === user.fullName.toLowerCase()))
  );

  const mediaFlags = getStoryMediaFlags(currentStory);

  const isStoryPaused =
    !visible ||
    commentsSheetVisible ||
    likesSheetVisible ||
    viewersSheetVisible ||
    isReplying ||
    replyText.length > 0;
  const isStoryPausedRef = useRef(isStoryPaused);
  isStoryPausedRef.current = isStoryPaused;

  useStoryPlayback({
    visible,
    stories,
    activeStoryIndex,
    currentStory,
    isVideoStory: mediaFlags.isVideo,
    isAudioStory: mediaFlags.isAudio,
    isVisualStory: mediaFlags.isVisual,
    currentMediaUri: mediaFlags.rawMediaUri,
    isMuted,
    isStoryPaused,
    isStoryPausedRef,
    isStoryMediaLoading,
    storyMediaLoadError,
    storyProgress,
    videoWebRef,
    audioWebRef,
    setActiveStoryIndex,
    setStoryProgress,
    setIsStoryMediaLoading,
    setStoryMediaLoadError,
    onClose,
  });

  const {
    isRefreshingLikers,
    refreshStoryInteractions,
    handleToggleLike,
    handleAddComment,
    handleSendReply,
    handleSendReplyWithMedia,
  } = useStoryInteractions({
    visible,
    stories,
    currentStory,
    isMyStory,
    currentMediaUri: mediaFlags.rawMediaUri,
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
  });

  const handleCardDoubleTapCheck = () => {
    const now = Date.now();
    if (now - lastDoubleTapRef.current < 280) {
      lastDoubleTapRef.current = 0;
      setHeartBurstKey((k) => k + 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      if (currentStory && !currentStory.isLiked) {
        void handleToggleLike();
      }
      return true;
    }
    lastDoubleTapRef.current = now;
    return false;
  };

  const isCommentsDisabledForCurrentStory = isMyStory
    ? userSettings.allowComments === false
    : currentStory?.allowComments === false;

  const handleNextStory = () => {
    Haptics.selectionAsync();
    if (activeStoryIndex < stories.length - 1) {
      setActiveStoryIndex((prev) => prev + 1);
      setStoryProgress(0);
    } else {
      onClose();
    }
  };

  const handlePrevStory = () => {
    Haptics.selectionAsync();
    if (activeStoryIndex > 0) {
      setActiveStoryIndex((prev) => prev - 1);
      setStoryProgress(0);
    }
  };

  if (!visible || !currentStory) return null;

  const { isVideo, isAudio, isMusicLink, isImage, isVisual, mediaUri, safeImageUrl } = mediaFlags;
  const isAuthorOnline =
    isMyStory ||
    conversations.find((conversation) => conversation.userId === currentStory.userId)?.online === true;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.viewerBackdrop,
          { backgroundColor: colors.canvasBackground || (colors.scheme === 'light' ? '#E6E1D7' : '#0D161C') },
        ]}
      >
        {/* Main Story Container: Touches top, left, right edges, with curved bottom */}
        <View
          style={[
            styles.curvedStoryCard,
            {
              backgroundColor: isImage || isVideo ? '#0A1117' : currentStory.bgColor || '#102A43',
              borderBottomLeftRadius: compact ? 22 : 28,
              borderBottomRightRadius: compact ? 22 : 28,
            },
          ]}
        >
          <StoryMediaCanvas
            story={currentStory}
            isVideo={isVideo}
            isAudio={isAudio}
            isMusicLink={isMusicLink}
            isImage={isImage}
            isVisual={isVisual}
            mediaUri={mediaUri}
            safeImageUrl={safeImageUrl}
            isMuted={isMuted}
            isStoryPaused={isStoryPaused}
            isStoryPausedRef={isStoryPausedRef}
            isStoryMediaLoading={isStoryMediaLoading}
            storyMediaLoadError={storyMediaLoadError}
            videoBackdropThumb={videoBackdropThumb}
            storyVideoRef={storyVideoRef}
            videoWebRef={videoWebRef}
            audioWebRef={audioWebRef}
            generatedVideoThumbUriRef={generatedVideoThumbUriRef}
            topInset={insets.top}
            compact={compact}
            onSetMediaLoading={setIsStoryMediaLoading}
            onSetMediaLoadError={setStoryMediaLoadError}
            onSetVideoBackdropThumb={setVideoBackdropThumb}
            onSetStoryProgress={setStoryProgress}
          />

          {/* Tap navigation zones */}
          <View style={styles.tapZones}>
            <Pressable style={styles.leftTapZone} onPress={handlePrevStory} />
            <Pressable style={styles.rightTapZone} onPress={handleNextStory} />
          </View>

          {/* Top Bar */}
          <StoryViewerHeader
            story={currentStory}
            isMyStory={isMyStory}
            isOnline={isAuthorOnline}
            isVideo={isVideo}
            isAudio={isAudio}
            isMuted={isMuted}
            compact={compact}
            topInset={insets.top}
            userSettings={userSettings}
            onToggleMute={() => setIsMuted((m) => !m)}
            onOpenViewers={() => setViewersSheetVisible(true)}
            onClose={onClose}
          />

          {/* Centered Text / Audio / Music Link + Bottom Caption */}
          <StoryBodyOverlay
            story={currentStory}
            isVideo={isVideo}
            isAudio={isAudio}
            isMusicLink={isMusicLink}
            isImage={isImage}
            compact={compact}
          />

          {/* Double-tap heart burst */}
          <Pressable
            onPress={() => {
              handleCardDoubleTapCheck();
            }}
            style={StyleSheet.absoluteFill}
            pointerEvents="box-none"
          />
          <DoubleTapHeartBurst triggerKey={heartBurstKey} />

          {/* Circular Segmented Progress Indicator (Bottom Right Corner of Card) */}
          <View style={[styles.bottomRightIndicatorWrap, { bottom: compact ? 10 : 12, right: compact ? 10 : 12 }]}>
            <CircularSegmentedProgress
              total={stories.length}
              activeIndex={activeStoryIndex}
              progress={storyProgress}
              size={compact ? 24 : 28}
            />
          </View>

          {/* Bottom Spacer so centered text and audio status are balanced against topBar */}
          {(!isVideo && !isImage && !Boolean(currentStory.text)) || (!isVideo && !isAudio && !isImage) ? (
            <View style={styles.bottomSpacer} />
          ) : null}
        </View>

        {/* Social Media Action Bar & Emoji Drawer */}
        <StoryViewerFooter
          story={currentStory}
          isMyStory={isMyStory}
          isCommentsDisabled={isCommentsDisabledForCurrentStory}
          compact={compact}
          bottomInset={insets.bottom}
          userSettings={userSettings}
          replyText={replyText}
          replyEmojiVisible={replyEmojiVisible}
          replyInputRef={replyInputRef}
          onChangeReplyText={setReplyText}
          onSetIsReplying={setIsReplying}
          onSetReplyEmojiVisible={setReplyEmojiVisible}
          onToggleLike={() => void handleToggleLike()}
          onOpenLikes={() => {
            setLikesSheetVisible(true);
            if (currentStory) void refreshStoryInteractions(currentStory);
          }}
          onOpenComments={() => {
            setCommentsSheetVisible(true);
            if (isMyStory && currentStory) void refreshStoryInteractions(currentStory);
          }}
          onSendReply={() => void handleSendReply()}
          onSendReplyWithMedia={(url, mediaType) => void handleSendReplyWithMedia(url, mediaType)}
        />
      </KeyboardAvoidingView>

      {/* Modular Social Media Comments Bottom Sheet Modal */}
      <StoryCommentsModal
        visible={commentsSheetVisible}
        comments={currentStory.comments || []}
        disabled={isCommentsDisabledForCurrentStory}
        onClose={() => setCommentsSheetVisible(false)}
        onAddComment={handleAddComment}
      />

      {/* Modular Story Likes/Loved Bottom Sheet Modal (Only for status owner) */}
      <StoryLikesModal
        visible={likesSheetVisible}
        likesCount={currentStory.likesCount || 0}
        likers={currentStory.likers}
        isRefreshing={isRefreshingLikers}
        onClose={() => setLikesSheetVisible(false)}
      />

      {/* Modular Status Viewers Bottom Sheet Modal (Only shown for status owner) */}
      <StoryViewersModal
        visible={viewersSheetVisible}
        viewsCount={currentStory.viewsCount}
        viewers={currentStory.viewers}
        onClose={() => setViewersSheetVisible(false)}
      />

      {/* Floating Toast Alert Notification */}
      {toastMessage && (
        <View
          style={[
            styles.toastContainer,
            {
              bottom: compact ? 70 : 84,
              paddingHorizontal: compact ? 14 : 18,
              paddingVertical: compact ? 8 : 10,
              borderRadius: compact ? 18 : 22,
              gap: compact ? 6 : 8,
            },
          ]}
          pointerEvents="none"
        >
          <Ionicons name="checkmark-circle" size={compact ? 16 : 18} color="#FFFFFF" />
          <Text style={[styles.toastText, { fontSize: compact ? 12 : 13 }]}>{toastMessage}</Text>
        </View>
      )}
    </Modal>
  );
}
