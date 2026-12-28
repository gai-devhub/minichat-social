import { VoiceMessagePlayer } from '../../chat/VoiceMessagePlayer';
import { CustomVideoPlayer } from '../../chat/CustomVideoPlayer';
import { resolveStatusFontCss } from '../../../hooks/useFonts';
import type { StatusStory } from '../../../lib/types';
import { markImageLoaded } from '../../../services/mediaPreload';
import { resolveMediaUrl } from '../../../services/upload';

export function StoryAmbientBackground({
  activeImageUrl,
  activeVideoUrl,
  mediaReady,
}: {
  activeImageUrl: string;
  activeVideoUrl: string;
  mediaReady: boolean;
}) {
  return (
    <>
      {activeImageUrl && (
        <img
          src={activeImageUrl}
          alt=""
          aria-hidden="true"
          className={`media-modal__ambient-bg${mediaReady ? ' is-loaded' : ' is-loading'}`}
        />
      )}
      {!activeImageUrl && activeVideoUrl && (
        <video
          src={`${activeVideoUrl}#t=0.1`}
          muted
          preload="auto"
          playsInline
          aria-hidden="true"
          className={`media-modal__ambient-bg${mediaReady ? ' is-loaded' : ' is-loading'}`}
        />
      )}
    </>
  );
}

export function StoryMediaCanvas({
  activeStory,
  activeImageUrl,
  activeVideoUrl,
  mediaReady,
  isPlaybackPaused,
  onPrev,
  onNext,
  onMediaLoaded,
  onProgress,
}: {
  activeStory: StatusStory;
  activeImageUrl: string;
  activeVideoUrl: string;
  mediaReady: boolean;
  isPlaybackPaused: boolean;
  onPrev: () => void;
  onNext: () => void;
  onMediaLoaded: (key: string) => void;
  onProgress: (progress: number) => void;
}) {
  return (
    <div className="story-viewer__stage">
      <button type="button" className="story-viewer__tap story-viewer__tap--left" onClick={onPrev} aria-label="Previous" />
      <button type="button" className="story-viewer__tap story-viewer__tap--right" onClick={onNext} aria-label="Next" />

      {activeImageUrl && (
        <img
          key={activeImageUrl}
          src={activeImageUrl}
          alt="Status"
          decoding="async"
          className={`story-viewer__media${mediaReady ? ' is-loaded' : ' is-loading'}`}
          onLoad={() => {
            markImageLoaded(activeImageUrl);
            onMediaLoaded(activeImageUrl);
          }}
          onError={() => onMediaLoaded(activeImageUrl)}
        />
      )}
      {activeVideoUrl && (
        <CustomVideoPlayer
          key={activeVideoUrl}
          src={activeVideoUrl}
          className="story-viewer__media"
          autoPlay
          showProgress={false}
          preload="auto"
          paused={isPlaybackPaused}
          onReady={() => onMediaLoaded(activeVideoUrl)}
          onProgress={onProgress}
          onEnded={onNext}
        />
      )}
      {activeStory.audio_url && (
        <div className="story-viewer__audio-wrap">
          <VoiceMessagePlayer src={resolveMediaUrl(activeStory.audio_url)} />
        </div>
      )}
      {activeStory.text && !activeStory.image_url && !activeStory.video_url && !activeStory.audio_url && (
        <p
          className="story-viewer__text"
          style={{ fontFamily: resolveStatusFontCss(activeStory.font_family) }}
        >
          {activeStory.text}
        </p>
      )}
    </div>
  );
}
