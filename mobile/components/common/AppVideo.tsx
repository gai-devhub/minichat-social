import React, { forwardRef, useEffect, useImperativeHandle, useState } from 'react';
import { Platform, StyleProp, View, ViewStyle } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { getCachedVideoUri, preloadVideo } from '@/services/mediaPreload';
let useVideoPlayer: any = null;
let createVideoPlayer: any = null;
let VideoView: any = null;

try {
  const expoVideo = require('expo-video');
  useVideoPlayer = expoVideo.useVideoPlayer;
  createVideoPlayer = expoVideo.createVideoPlayer;
  VideoView = expoVideo.VideoView;
} catch {
  // Graceful fallback
}

export type VideoContentFit = 'cover' | 'contain' | 'fill';

export interface AppVideoProps {
  source: { uri: string } | string;
  style?: StyleProp<ViewStyle>;
  contentFit?: VideoContentFit;
  resizeMode?: any;
  useNativeControls?: boolean;
  isLooping?: boolean;
  shouldPlay?: boolean;
  muted?: boolean;
  isMuted?: boolean;
  positionMillis?: number;
  onPlaybackStatusUpdate?: (status: any) => void;
  onReadyForDisplay?: (event?: any) => void;
  onLoad?: (status?: any) => void;
  onLoadStart?: () => void;
  onError?: (error: unknown) => void;
  videoStyle?: any;
}

export const AppVideo = forwardRef<any, AppVideoProps>(function AppVideo(
  {
    source,
    style,
    contentFit,
    resizeMode,
    useNativeControls = false,
    isLooping = false,
    shouldPlay = false,
    muted,
    isMuted,
    positionMillis,
    onPlaybackStatusUpdate,
    onReadyForDisplay,
    onLoad,
    onLoadStart,
    onError,
  },
  ref
) {
  const rawUri = typeof source === 'string' ? source : source?.uri;
  const cachedUriOnMount = React.useMemo(() => getCachedVideoUri(rawUri), [rawUri]);
  const [resolvedLocalUri, setResolvedLocalUri] = useState<string | undefined>(cachedUriOnMount);
  const isRedirectMediaUrl = Boolean(
    Platform.OS !== 'web' && rawUri && /\/api\/upload\/media\//i.test(rawUri),
  );
  // iOS AVPlayer frequently fails on 302-redirected /api/upload/media/ video URLs;
  // prefer the local file:// cached copy as soon as preloadVideo resolves it.
  const uri = resolvedLocalUri || (isRedirectMediaUrl ? undefined : rawUri);
  const isMute = muted ?? isMuted ?? false;
  const lastLoadUri = React.useRef<string | null>(null);
  const shouldPlayRef = React.useRef(shouldPlay);
  shouldPlayRef.current = shouldPlay;
  const onLoadRef = React.useRef(onLoad);
  onLoadRef.current = onLoad;
  const onLoadStartRef = React.useRef(onLoadStart);
  onLoadStartRef.current = onLoadStart;
  const onErrorRef = React.useRef(onError);
  onErrorRef.current = onError;
  const onPlaybackStatusUpdateRef = React.useRef(onPlaybackStatusUpdate);
  onPlaybackStatusUpdateRef.current = onPlaybackStatusUpdate;
  const onReadyForDisplayRef = React.useRef(onReadyForDisplay);
  onReadyForDisplayRef.current = onReadyForDisplay;
  const readyEmittedRef = React.useRef(false);

  useEffect(() => {
    const syncCached = getCachedVideoUri(rawUri);
    if (syncCached) {
      setResolvedLocalUri(syncCached);
      return;
    }
    setResolvedLocalUri(undefined);
    if (!rawUri || Platform.OS === 'web') return;
    let cancelled = false;
    void preloadVideo(rawUri).then((localUri) => {
      if (!cancelled && localUri) {
        setResolvedLocalUri(localUri);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [rawUri]);

  const player = useVideoPlayer
    ? useVideoPlayer(uri || '', (p: any) => {
        p.loop = isLooping;
        p.muted = isMute;
        p.timeUpdateEventInterval = 0.1;
        if (positionMillis && positionMillis > 0) {
          p.currentTime = positionMillis / 1000;
        }
        if (shouldPlay) {
          p.play();
        }
      })
    : null;

  useImperativeHandle(ref, () => ({
    playAsync: async () => player?.play?.(),
    pauseAsync: async () => player?.pause?.(),
    replayAsync: async () => {
      if (player) {
        if (typeof player.replay === 'function') {
          player.replay();
        } else {
          player.currentTime = 0;
          player.play?.();
        }
      }
    },
    stopAsync: async () => {
      if (player) {
        player.pause?.();
        player.currentTime = 0;
      }
    },
    setPositionAsync: async (millis: number) => {
      if (player) {
        player.currentTime = millis / 1000;
      }
    },
    generateThumbnailAsync: async (time = 0.1) => {
      if (!player?.generateThumbnailsAsync) return null;
      const thumbnails = await player.generateThumbnailsAsync([time]);
      return thumbnails?.[0] ?? null;
    },
    setIsMutedAsync: async (m: boolean) => {
      if (player) {
        player.muted = m;
      }
    },
    presentFullscreenPlayer: () => {},
    dismissFullscreenPlayer: () => {},
  }));

  useEffect(() => {
    if (lastLoadUri.current !== uri) {
      lastLoadUri.current = uri || null;
      onLoadStartRef.current?.();
    }
    if (!player) {
      onErrorRef.current?.(new Error('Video playback is unavailable in this app build.'));
    }
  }, [uri, player]);

  useEffect(() => {
    if (!player) return;
    if (shouldPlay) {
      player.play();
    } else {
      player.pause();
    }
  }, [player, shouldPlay]);

  useEffect(() => {
    if (!player) return;
    player.loop = isLooping;
  }, [player, isLooping]);

  useEffect(() => {
    if (!player) return;
    player.muted = isMute;
  }, [player, isMute]);

  useEffect(() => {
    if (!player) return;
    player.timeUpdateEventInterval = 0.1;
  }, [player]);

  useEffect(() => {
    if (!player) return;
    readyEmittedRef.current = false;
    const emitReady = () => {
      if (readyEmittedRef.current) return;
      readyEmittedRef.current = true;
      if (shouldPlayRef.current) {
        player.play();
      }
      const statusObj = {
        isLoaded: true,
        isPlaying: player.playing,
        positionMillis: (player.currentTime || 0) * 1000,
        durationMillis: (player.duration || 0) * 1000,
      };
      onLoadRef.current?.(statusObj);
      onReadyForDisplayRef.current?.(statusObj);
      onPlaybackStatusUpdateRef.current?.(statusObj);
    };

    if (player.status === 'readyToPlay') {
      emitReady();
    }

    const statusSub = player.addListener('statusChange', (statusPayload: any) => {
      const isReady = statusPayload?.status === 'readyToPlay' || (statusPayload as any) === 'readyToPlay';
      if (statusPayload?.status === 'error') {
        if (rawUri && !resolvedLocalUri && Platform.OS !== 'web') {
          void preloadVideo(rawUri).then((localUri) => {
            if (localUri) {
              setResolvedLocalUri(localUri);
            } else {
              onErrorRef.current?.(statusPayload.error || new Error('This video could not be loaded.'));
            }
          });
          return;
        }
        onErrorRef.current?.(statusPayload.error || new Error('This video could not be loaded.'));
      }
      if (isReady) {
        emitReady();
        return;
      }
      const statusObj = {
        isLoaded: false,
        isPlaying: player.playing,
        positionMillis: (player.currentTime || 0) * 1000,
        durationMillis: (player.duration || 0) * 1000,
      };
      onPlaybackStatusUpdateRef.current?.(statusObj);
    });
    const timeSub = player.addListener('timeUpdate', (timePayload: any) => {
      onPlaybackStatusUpdateRef.current?.({
        isLoaded: player.status === 'readyToPlay',
        isPlaying: player.playing,
        didJustFinish: false,
        positionMillis: (timePayload?.currentTime ?? player.currentTime ?? 0) * 1000,
        durationMillis: (player.duration || 0) * 1000,
      });
    });
    const endSub = player.addListener('playToEnd', () => {
      const durationMillis = (player.duration || 0) * 1000;
      onPlaybackStatusUpdateRef.current?.({
        isLoaded: true,
        isPlaying: false,
        didJustFinish: true,
        positionMillis: durationMillis,
        durationMillis,
      });
    });
    return () => {
      statusSub.remove();
      timeSub.remove();
      endSub.remove();
    };
  }, [player, uri]);

  const fit: VideoContentFit =
    contentFit ??
    (resizeMode === 'contain' ? 'contain' : resizeMode === 'stretch' ? 'fill' : 'cover');

  if (!uri || !VideoView || !player) {
    return <View style={style} />;
  }

  return (
    <VideoView
      player={player}
      style={style}
      contentFit={fit}
      nativeControls={useNativeControls}
      allowsVideoFrameAnalysis={useNativeControls}
      onFirstFrameRender={() => {
        if (shouldPlayRef.current && !player.playing) {
          player.play();
        }
        if (!readyEmittedRef.current) {
          readyEmittedRef.current = true;
          const statusObj = {
            isLoaded: true,
            isPlaying: player.playing,
            positionMillis: (player.currentTime || 0) * 1000,
            durationMillis: (player.duration || 0) * 1000,
          };
          onLoadRef.current?.(statusObj);
          onReadyForDisplayRef.current?.(statusObj);
          onPlaybackStatusUpdateRef.current?.(statusObj);
        }
      }}
      // TextureView composes correctly with overlays (the story blur, controls,
      // and loading state) on Android. SurfaceView can otherwise appear black
      // or be drawn above sibling views.
      surfaceType="textureView"
    />
  );
});

export const ResizeMode = {
  CONTAIN: 'contain',
  COVER: 'cover',
  STRETCH: 'fill',
} as const;

const videoThumbnailCache = new Map<string, any>();

export interface VideoStillFrameProps {
  uri: string;
  style?: StyleProp<ViewStyle>;
  contentFit?: VideoContentFit;
  resizeMode?: any;
  blurRadius?: number;
}

/** Renders a static snapshot frame from a video without playing it. */
export function VideoStillFrame({
  uri,
  style,
  contentFit,
  resizeMode,
  blurRadius,
}: VideoStillFrameProps) {
  const cachedUri = React.useMemo(() => getCachedVideoUri(uri), [uri]);
  const resolvedUri = cachedUri || uri;
  const fit: VideoContentFit =
    contentFit ??
    (resizeMode === 'contain' ? 'contain' : resizeMode === 'stretch' ? 'fill' : 'cover');

  const [thumbnail, setThumbnail] = useState<any>(() =>
    resolvedUri ? videoThumbnailCache.get(resolvedUri) ?? null : null
  );
  const [fallbackToVideo, setFallbackToVideo] = useState<boolean>(
    () => Platform.OS === 'web' || !createVideoPlayer
  );

  useEffect(() => {
    if (!resolvedUri) {
      setThumbnail(null);
      return;
    }

    const cachedThumb = videoThumbnailCache.get(resolvedUri);
    if (cachedThumb) {
      setThumbnail(cachedThumb);
      setFallbackToVideo(false);
      return;
    }

    if (Platform.OS === 'web' || !createVideoPlayer) {
      setThumbnail(null);
      setFallbackToVideo(true);
      return;
    }

    setThumbnail(null);
    setFallbackToVideo(false);

    let cancelled = false;
    let released = false;
    let statusSub: { remove?: () => void } | null = null;
    let player: any = null;

    const releasePlayer = () => {
      statusSub?.remove?.();
      statusSub = null;
      if (!released && player) {
        released = true;
        try {
          player.release?.();
        } catch {
          // Ignore release errors
        }
      }
    };

    const storeThumbnail = (thumb: any) => {
      if (videoThumbnailCache.size >= 50) {
        const oldestKey = videoThumbnailCache.keys().next().value;
        if (oldestKey) videoThumbnailCache.delete(oldestKey);
      }
      videoThumbnailCache.set(resolvedUri, thumb);
      setThumbnail(thumb);
    };

    try {
      player = createVideoPlayer(resolvedUri);
      player.muted = true;
    } catch {
      setFallbackToVideo(true);
      return;
    }

    const attemptGenerate = async (isRetry: boolean) => {
      if (cancelled || released || !player?.generateThumbnailsAsync) {
        if (!cancelled && !isRetry) setFallbackToVideo(true);
        releasePlayer();
        return;
      }
      try {
        const thumbs = await player.generateThumbnailsAsync([0.1]);
        const thumb = thumbs?.[0] ?? null;
        if (cancelled) {
          releasePlayer();
          return;
        }
        if (thumb) {
          storeThumbnail(thumb);
          releasePlayer();
          return;
        }
        if (isRetry) {
          setFallbackToVideo(true);
          releasePlayer();
        }
      } catch {
        if (!cancelled && isRetry) {
          setFallbackToVideo(true);
          releasePlayer();
        }
      }
    };

    statusSub = player.addListener?.('statusChange', (payload: any) => {
      const nextStatus = payload?.status ?? payload;
      if (nextStatus === 'readyToPlay') {
        void attemptGenerate(true);
      } else if (nextStatus === 'error') {
        if (!cancelled) setFallbackToVideo(true);
        releasePlayer();
      }
    }) ?? null;

    void attemptGenerate(player.status === 'readyToPlay');

    return () => {
      cancelled = true;
      releasePlayer();
    };
  }, [resolvedUri]);

  if (thumbnail) {
    return (
      <ExpoImage
        source={thumbnail}
        style={style as any}
        contentFit={fit}
        blurRadius={blurRadius}
      />
    );
  }

  if (fallbackToVideo && resolvedUri) {
    return (
      <AppVideo
        source={{ uri: resolvedUri }}
        style={style}
        contentFit={fit}
        shouldPlay={false}
        isMuted
        positionMillis={100}
        useNativeControls={false}
      />
    );
  }

  return <View style={[style, { backgroundColor: '#101820' }]} />;
}

export default AppVideo;
