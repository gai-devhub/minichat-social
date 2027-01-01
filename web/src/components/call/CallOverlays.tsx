import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bluetooth,
  ChevronDown,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Phone,
  Video,
  VideoOff,
  Volume1,
  Volume2,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { GroupCallStage } from './GroupCallStage';
import { useCall } from '../../lib/callContext';
import { playCallSound, stopCallSound } from '../../lib/callSound';
import { resolveMediaUrl } from '../../services/upload';

function syncStylesToWindow(targetWin: Window) {
  const targetDoc = targetWin.document;
  const srcRoot = document.documentElement;
  const dstRoot = targetDoc.documentElement;

  dstRoot.className = srcRoot.className;
  dstRoot.style.cssText = srcRoot.style.cssText;
  for (const attr of Array.from(srcRoot.attributes)) {
    if (attr.name.startsWith('data-')) {
      dstRoot.setAttribute(attr.name, attr.value);
    }
  }

  targetDoc.head.innerHTML = '';

  const baseStyle = targetDoc.createElement('style');
  baseStyle.textContent =
    'html, body, #call-mini-root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #121a20; }';
  targetDoc.head.appendChild(baseStyle);

  document.head.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    if (node.tagName === 'LINK') {
      const srcLink = node as HTMLLinkElement;
      const link = targetDoc.createElement('link');
      link.rel = 'stylesheet';
      link.href = srcLink.href;
      targetDoc.head.appendChild(link);
    } else {
      const style = targetDoc.createElement('style');
      style.textContent = node.textContent;
      targetDoc.head.appendChild(style);
    }
  });
}

function useCallMiniWindow(isOpen: boolean, title: string, onExternalClose: () => void, isGroup = false) {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const popupRef = useRef<Window | null>(null);
  const closingProgrammaticallyRef = useRef(false);
  const onExternalCloseRef = useRef(onExternalClose);
  onExternalCloseRef.current = onExternalClose;

  useEffect(() => {
    if (popupRef.current && !popupRef.current.closed) {
      popupRef.current.document.title = title;
    }
  }, [title]);

  useEffect(() => {
    if (!isOpen) {
      const existing = popupRef.current;
      if (existing && !existing.closed) {
        closingProgrammaticallyRef.current = true;
        existing.close();
      }
      popupRef.current = null;
      setContainer(null);
      return;
    }

    const popup = window.open(
      '',
      'minichat-call-window',
      isGroup
        ? 'width=680,height=620,resizable=yes,menubar=no,toolbar=no,location=no,status=no'
        : 'width=400,height=580,resizable=yes,menubar=no,toolbar=no,location=no,status=no',
    );

    if (!popup) {
      setContainer(null);
      return;
    }

    closingProgrammaticallyRef.current = false;
    popupRef.current = popup;
    popup.document.title = title;
    syncStylesToWindow(popup);

    popup.document.body.innerHTML = '';
    const mount = popup.document.createElement('div');
    mount.id = 'call-mini-root';
    popup.document.body.appendChild(mount);
    setContainer(mount);

    try {
      popup.focus();
    } catch {
      // Ignore focus errors
    }

    const handlePopupUnload = () => {
      if (closingProgrammaticallyRef.current) return;
      popupRef.current = null;
      setContainer(null);
      onExternalCloseRef.current();
    };

    const handleMainUnload = () => {
      if (popupRef.current && !popupRef.current.closed) {
        closingProgrammaticallyRef.current = true;
        popupRef.current.close();
      }
    };

    popup.addEventListener('beforeunload', handlePopupUnload);
    window.addEventListener('beforeunload', handleMainUnload);

    return () => {
      popup.removeEventListener('beforeunload', handlePopupUnload);
      window.removeEventListener('beforeunload', handleMainUnload);
      if (!popup.closed) {
        closingProgrammaticallyRef.current = true;
        popup.close();
      }
      if (popupRef.current === popup) {
        popupRef.current = null;
      }
      setContainer(null);
    };
  }, [isOpen]);

  return container;
}

const BAR_COUNT = 15;
const BAR_WEIGHTS = [
  0.35, 0.5, 0.7, 0.85, 0.94, 0.98, 1.0, 1.0, 1.0, 0.98, 0.94, 0.85, 0.7, 0.5, 0.35,
];

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHandle(handle: string | undefined | null): string {
  if (!handle) return '';
  const cleaned = handle.trim().replace(/^@+/, '');
  return cleaned ? `@${cleaned}` : '';
}

function useVoiceMetering(isActive: boolean, isMuted: boolean): number[] {
  const [levels, setLevels] = useState<number[]>(() => new Array(BAR_COUNT).fill(0));

  useEffect(() => {
    let mounted = true;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let rafId: number | null = null;

    if (!isActive || isMuted) {
      setLevels(new Array(BAR_COUNT).fill(0));
      return;
    }

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) return;
        const mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!mounted) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = mediaStream;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.35;
        const source = audioCtx.createMediaStreamSource(mediaStream);
        source.connect(analyser);

        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);

        const tick = () => {
          if (!mounted) return;
          analyser.getByteFrequencyData(dataArray);

          let speechSum = 0;
          let speechCount = 0;
          for (let k = 1; k < Math.min(bufferLength, 14); k += 1) {
            speechSum += dataArray[k] || 0;
            speechCount += 1;
          }
          const avgSpeech = speechCount > 0 ? speechSum / speechCount : 0;
          const speechLevel = avgSpeech > 10 ? Math.min(1, (avgSpeech - 10) / 100) : 0;

          const now = Date.now();
          const next = BAR_WEIGHTS.map((weight, idx) => {
            const distFromCenter = Math.abs(idx - 7);
            const subBand = (dataArray[Math.min(bufferLength - 1, 1 + distFromCenter)] || 0) / 255;
            const ripple = speechLevel > 0 ? Math.sin(now / 80 + idx * 0.7) * 0.14 : 0;
            const combined = speechLevel * 0.75 + subBand * 0.25 + ripple;
            return Math.max(0, Math.min(1, combined * weight));
          });

          setLevels(next);
          rafId = window.requestAnimationFrame(tick);
        };

        rafId = window.requestAnimationFrame(tick);
      } catch {
        // Mic permission denied or unavailable; waveform stays gently idle
      }
    }

    void start();

    return () => {
      mounted = false;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (audioCtx) void audioCtx.close().catch(() => undefined);
    };
  }, [isActive, isMuted]);

  return levels;
}

export function CallOverlays() {
  const {
    call,
    incomingCall,
    videoSwitchRequest,
    isVideoSwitchPending,
    isMinimized,
    callNotice,
    acceptCall,
    declineCall,
    endCall,
    minimizeCall,
    expandCall,
    toggleMute,
    toggleSpeaker,
    toggleVideo,
    toggleHandRaise,
    pinParticipant,
    setViewMode,
    muteAllParticipants,
    requestVideoSwitch,
    acceptVideoSwitch,
    declineVideoSwitch,
  } = useCall();

  const [isBluetooth, setIsBluetooth] = useState(false);
  const localVideoRef = useRef<HTMLVideoElement>(null);

  const showIncoming = Boolean(incomingCall && !call);
  const showActive = Boolean(call && !isMinimized);
  const miniWindowTitle = call
    ? `${call.teamName || call.callerName} — ${call.type === 'video' ? 'Video Call' : 'Voice Call'}`
    : incomingCall
      ? `Incoming ${incomingCall.type === 'video' ? 'Video' : 'Voice'} Call — ${incomingCall.teamName || incomingCall.callerName}`
      : 'MiniChat Call';

  const miniWindowContainer = useCallMiniWindow(
    showIncoming || showActive,
    miniWindowTitle,
    () => {
      if (call) {
        minimizeCall();
      } else if (incomingCall) {
        declineCall();
      }
    },
    Boolean(call?.isGroup),
  );

  const isVoiceConnected = Boolean(call && !isMinimized && call.type === 'voice' && call.status === 'connected');
  const voiceLevels = useVoiceMetering(isVoiceConnected, Boolean(call?.isMuted));

  const [ringingDots, setRingingDots] = useState('.');
  const isOutgoingRinging = Boolean(showActive && call && call.status !== 'connected');
  const isAnyOutgoingRinging = Boolean(call && call.status !== 'connected');

  useEffect(() => {
    if (showIncoming) {
      playCallSound('incoming');
      return;
    }
    if (isAnyOutgoingRinging) {
      playCallSound('ringing');
      return;
    }
    stopCallSound();
  }, [showIncoming, isAnyOutgoingRinging]);

  useEffect(() => {
    return () => {
      stopCallSound();
    };
  }, []);

  useEffect(() => {
    if (!isOutgoingRinging) return;
    const interval = window.setInterval(() => {
      setRingingDots((prev) => (prev === '.' ? '..' : prev === '..' ? '...' : '.'));
    }, 450);
    return () => window.clearInterval(interval);
  }, [isOutgoingRinging]);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;

    if (call && call.type === 'video' && !call.isVideoOff && !isMinimized) {
      if (navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true, audio: false })
          .then((mediaStream) => {
            if (!active) {
              mediaStream.getTracks().forEach((t) => t.stop());
              return;
            }
            stream = mediaStream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = mediaStream;
            }
          })
          .catch(() => undefined);
      }
    }

    return () => {
      active = false;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [call?.id, call?.type, call?.isVideoOff, isMinimized, miniWindowContainer]);

  const activeAvatarUrl = call ? resolveMediaUrl(call.teamAvatarUrl || call.callerAvatarUrl) : '';
  const incomingAvatarUrl = incomingCall
    ? resolveMediaUrl(incomingCall.teamAvatarUrl || incomingCall.callerAvatarUrl)
    : '';

  const incomingOverlay = showIncoming && incomingCall ? (
    <div className="call-shell" role="dialog" aria-modal="true" aria-label="Incoming call">
      <div className="call-screen">
        <div className="call-screen__ambient" aria-hidden="true">
          {incomingAvatarUrl && (
            <img className="call-screen__ambient-img" src={incomingAvatarUrl} alt="" />
          )}
          <div className="call-screen__ambient-scrim" />
        </div>

        <header className="call-top-header">
          <div className="call-top-header__spacer" />
          <div className="call-top-header__center">
            <span className="call-encryption-row">
              <Lock size={11} />
              <span>End-to-end encrypted</span>
            </span>
            <span className="call-type-heading">
              {incomingCall.type === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call'}
            </span>
          </div>
          <div className="call-top-header__spacer" />
        </header>

        <div className="call-center-stage">
          <div className="call-squircle-avatar">
            <Avatar
              name={incomingCall.teamName || incomingCall.callerName}
              src={incomingCall.teamAvatarUrl || incomingCall.callerAvatarUrl}
              size="xl"
            />
          </div>

          <h2 className="call-caller-name">{incomingCall.teamName || incomingCall.callerName}</h2>
          {formatHandle(incomingCall.callerHandle) && (
            <p className="call-caller-handle">{formatHandle(incomingCall.callerHandle)}</p>
          )}
        </div>

        <div className="call-bottom-bar">
          <div className="call-bottom-bar__inner call-bottom-bar__inner--incoming">
            <div className="call-incoming-action">
              <button
                type="button"
                className="call-end-circle"
                onClick={declineCall}
                aria-label="Decline call"
              >
                <Phone size={24} fill="currentColor" className="call-hangup-icon" />
              </button>
              <span className="call-ctrl__label">Decline</span>
            </div>

            <div className="call-incoming-action">
              <button
                type="button"
                className="call-accept-circle"
                onClick={acceptCall}
                aria-label="Accept call"
              >
                {incomingCall.type === 'video' ? (
                  <Video size={24} fill="currentColor" />
                ) : (
                  <Phone size={24} fill="currentColor" className="call-ring-wobble" />
                )}
              </button>
              <span className="call-ctrl__label">Accept</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  const activeOverlay = showActive && call ? (
    <div className="call-shell" role="dialog" aria-modal="true" aria-label="Active call">
      <div className="call-screen">
        <div className="call-screen__ambient" aria-hidden="true">
          {activeAvatarUrl && (
            <img className="call-screen__ambient-img" src={activeAvatarUrl} alt="" />
          )}
          <div className="call-screen__ambient-scrim" />
        </div>

        {/* Video Switch Request Banner inside stage */}
        {videoSwitchRequest && (
          <div className="call-switch-banner" role="alertdialog" aria-label="Video switch request">
            <div className="call-switch-banner__avatar">
              <Avatar
                name={videoSwitchRequest.requesterName}
                src={videoSwitchRequest.requesterAvatarUrl}
                size="sm"
              />
            </div>
            <div className="call-switch-banner__text">
              <strong>{videoSwitchRequest.requesterName}</strong>
              <span>wants to switch to video</span>
            </div>
            <div className="call-switch-banner__actions">
              <button
                type="button"
                className="call-switch-btn call-switch-btn--decline"
                onClick={declineVideoSwitch}
                aria-label="Decline video switch"
              >
                <Phone size={14} fill="currentColor" className="call-hangup-icon" />
              </button>
              <button
                type="button"
                className="call-switch-btn call-switch-btn--accept"
                onClick={acceptVideoSwitch}
                aria-label="Accept video switch"
              >
                <Video size={14} fill="currentColor" />
              </button>
            </div>
          </div>
        )}

        <header className="call-top-header">
          <div className="call-top-header__center">
            <span className="call-encryption-row">
              <Lock size={11} />
              <span>End-to-end encrypted</span>
            </span>
            <span className="call-type-heading">
              {call.type === 'video' ? 'Video Call' : 'Voice Call'}
            </span>
          </div>

          <button
            type="button"
            className="call-min-circle"
            onClick={minimizeCall}
            aria-label="Minimize call"
            title="Minimize"
          >
            <ChevronDown size={20} />
          </button>
        </header>

        {call.isGroup && call.participants.length > 0 ? (
          <GroupCallStage
            callType={call.type}
            participants={call.participants}
            pinnedParticipantId={call.pinnedParticipantId}
            viewMode={call.viewMode}
            handRaised={call.handRaised}
            maxParticipants={call.maxParticipants}
            isVideoOff={call.isVideoOff}
            localVideoRef={localVideoRef}
            onPinParticipant={pinParticipant}
            onSetViewMode={setViewMode}
            onToggleHandRaise={toggleHandRaise}
            onMuteAll={muteAllParticipants}
          />
        ) : call.type === 'video' ? (
          <div className="call-video-stage">
            <div className="call-center-stage">
              <div className={`call-squircle-avatar${call.status !== 'connected' ? ' is-ringing' : ''}`}>
                <Avatar
                  name={call.teamName || call.callerName}
                  src={call.teamAvatarUrl || call.callerAvatarUrl}
                  size="xl"
                />
              </div>
              <h2 className="call-caller-name">{call.teamName || call.callerName}</h2>
              {formatHandle(call.callerHandle) && !call.teamName && (
                <p className="call-caller-handle">{formatHandle(call.callerHandle)}</p>
              )}
              <div className="call-status-chip">
                {call.status === 'connected' ? (
                  <>
                    <span className="call-live-dot" />
                    <span className="call-status-timer">{formatDuration(call.durationSeconds)}</span>
                  </>
                ) : (
                  <span>Ringing{ringingDots}</span>
                )}
              </div>
            </div>
            {!call.isVideoOff && (
              <video ref={localVideoRef} className="call-video-local" autoPlay muted playsInline />
            )}
          </div>
        ) : (
          <div className="call-center-stage">
            <div className={`call-squircle-avatar${call.status !== 'connected' ? ' is-ringing' : ''}`}>
              <Avatar
                name={call.teamName || call.callerName}
                src={call.teamAvatarUrl || call.callerAvatarUrl}
                size="xl"
              />
            </div>

            <h2 className="call-caller-name">{call.teamName || call.callerName}</h2>
            {formatHandle(call.callerHandle) && !call.teamName && (
              <p className="call-caller-handle">{formatHandle(call.callerHandle)}</p>
            )}

            <div className="call-status-chip">
              {call.status === 'connected' ? (
                <>
                  <span className="call-live-dot" />
                  <span className="call-status-timer">{formatDuration(call.durationSeconds)}</span>
                </>
              ) : (
                <span>Ringing{ringingDots}</span>
              )}
            </div>

            <div className="call-waveform" aria-hidden="true">
              {voiceLevels.map((level, index) => {
                const isSpeaking = isVoiceConnected && !call.isMuted && level > 0.04;
                const scaleY = isVoiceConnected && !call.isMuted
                  ? Math.max(0.16, Math.min(1, 0.16 + level * 0.84))
                  : 0.16;
                return (
                  <span
                    key={index}
                    className={`call-waveform__bar${isSpeaking ? ' is-speaking' : ''}`}
                    style={{ transform: `scaleY(${scaleY})` }}
                  />
                );
              })}
            </div>
          </div>
        )}

        <footer className="call-bottom-bar" role="toolbar" aria-label="Call controls">
          <div className="call-bottom-bar__inner">
            <button
              type="button"
              className={`call-ctrl${call.isMuted ? ' is-active' : ''}`}
              onClick={toggleMute}
              aria-label={call.isMuted ? 'Unmute' : 'Mute'}
              aria-pressed={call.isMuted}
            >
              {call.isMuted ? <MicOff size={21} /> : <Mic size={21} />}
              <span className="call-ctrl__label">{call.isMuted ? 'Muted' : 'Mute'}</span>
            </button>

            <button
              type="button"
              className={`call-ctrl${call.isSpeaker ? ' is-active' : ''}`}
              onClick={toggleSpeaker}
              aria-label={call.isSpeaker ? 'Disable speaker' : 'Enable speaker'}
              aria-pressed={call.isSpeaker}
            >
              {call.isSpeaker ? <Volume2 size={21} /> : <Volume1 size={21} />}
              <span className="call-ctrl__label">Speaker</span>
            </button>

            <button
              type="button"
              className="call-end-circle"
              onClick={endCall}
              aria-label="End call"
              title="End call"
            >
              <Phone size={24} fill="currentColor" className="call-hangup-icon" />
            </button>

            {call.type === 'video' ? (
              <button
                type="button"
                className={`call-ctrl${call.isVideoOff ? ' is-active' : ''}`}
                onClick={toggleVideo}
                aria-label={call.isVideoOff ? 'Turn camera on' : 'Turn camera off'}
                aria-pressed={call.isVideoOff}
              >
                {call.isVideoOff ? <VideoOff size={21} /> : <Video size={21} />}
                <span className="call-ctrl__label">{call.isVideoOff ? 'Cam Off' : 'Video'}</span>
              </button>
            ) : (
              <button
                type="button"
                className={`call-ctrl${isVideoSwitchPending ? ' is-active' : ''}`}
                onClick={requestVideoSwitch}
                disabled={call.status !== 'connected' || isVideoSwitchPending}
                aria-label="Switch to video call"
                title={
                  call.status !== 'connected'
                    ? 'Available once connected'
                    : isVideoSwitchPending
                      ? 'Waiting for peer...'
                      : 'Switch to video'
                }
              >
                <Video size={21} />
                <span className="call-ctrl__label">{isVideoSwitchPending ? 'Requested' : 'Video'}</span>
              </button>
            )}

            <button
              type="button"
              className={`call-ctrl${isBluetooth ? ' is-active' : ''}`}
              onClick={() => setIsBluetooth((b) => !b)}
              aria-label="Toggle audio output"
              aria-pressed={isBluetooth}
            >
              {isBluetooth ? <Bluetooth size={20} /> : <Headphones size={20} />}
              <span className="call-ctrl__label">Audio</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  ) : null;

  const overlayContent = incomingOverlay ?? activeOverlay;

  return (
    <>
      {callNotice && (
        <div className="call-notice" role="status">
          {callNotice}
        </div>
      )}

      {/* Minimized Call Pill — Exact mobile style */}
      {call && isMinimized && (
        <div
          className="call-pill"
          role="region"
          aria-label={`Active call with ${call.teamName || call.callerName}`}
          onClick={expandCall}
          title="Click to expand call"
        >
          <div className={`call-pill__badge-wrap${call.status === 'connected' ? ' is-live' : ' is-ringing'}`}>
            <span className="call-pill__halo" aria-hidden="true" />
            <span className="call-pill__badge" aria-hidden="true">
              {call.type === 'video' ? (
                <Video size={13} fill="currentColor" strokeWidth={1.75} />
              ) : (
                <Phone size={13} fill="currentColor" strokeWidth={1.75} />
              )}
            </span>
          </div>

          <div className="call-pill__meta">
            <strong>{call.teamName || call.callerName}</strong>
            <span className={call.status === 'connected' ? 'is-live' : ''}>
              {call.status === 'connected' ? formatDuration(call.durationSeconds) : 'Connecting...'}
            </span>
          </div>

          <button
            type="button"
            className="call-pill__end"
            onClick={(e) => {
              e.stopPropagation();
              endCall();
            }}
            aria-label="End call"
            title="End call"
          >
            <Phone size={13} fill="currentColor" strokeWidth={1.75} className="call-hangup-icon" />
          </button>
        </div>
      )}

      {/* Render call UI in standalone mini window when available, otherwise in-app */}
      {overlayContent && (miniWindowContainer ? createPortal(overlayContent, miniWindowContainer) : overlayContent)}
    </>
  );
}
