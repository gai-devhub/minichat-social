import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { useToast } from '../../common/Toast';

export function CameraCaptureView({
  onClose,
  onSelectMedia,
}: {
  onClose: () => void;
  onSelectMedia: (files?: FileList | File | null) => void;
}) {
  const { notifyError } = useToast();
  const [cameraMode, setCameraMode] = useState<'photo' | 'video'>('photo');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [videoRecording, setVideoRecording] = useState(false);

  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraRecorderRef = useRef<MediaRecorder | null>(null);
  const cameraChunksRef = useRef<Blob[]>([]);

  const stopCameraStream = () => {
    if (cameraRecorderRef.current && cameraRecorderRef.current.state !== 'inactive') {
      try { cameraRecorderRef.current.stop(); } catch { /* ignore */ }
    }
    cameraRecorderRef.current = null;
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setVideoRecording(false);
  };

  useEffect(() => {
    let cancelled = false;
    setCameraError(null);
    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          if (!cancelled) setCameraError('Camera is not supported in this browser. Choose a file from gallery.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: cameraMode === 'video',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play().catch(() => undefined);
        }
      } catch {
        if (!cancelled) setCameraError('Camera permission denied or unavailable. Choose a file from gallery.');
      }
    };
    void startCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraMode]);

  const handleCapturePhoto = () => {
    const video = cameraVideoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `status-${Date.now()}.jpg`, { type: 'image/jpeg' });
        onSelectMedia(file);
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleToggleVideoCapture = () => {
    const stream = cameraStreamRef.current;
    if (!stream) return;
    if (videoRecording && cameraRecorderRef.current) {
      cameraRecorderRef.current.stop();
      setVideoRecording(false);
      return;
    }
    try {
      cameraChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      cameraRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) cameraChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'video/webm';
        const blob = new Blob(cameraChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          const file = new File([blob], `status-${Date.now()}.webm`, { type: mimeType });
          onSelectMedia(file);
        }
      };
      recorder.start();
      setVideoRecording(true);
    } catch {
      notifyError('Could not start video recording.');
    }
  };

  return (
    <div
      className="status-creator status-creator--camera"
      role="dialog"
      aria-modal="true"
      aria-label="Camera status"
    >
      <div className="status-camera__top">
        <button
          type="button"
          className="media-modal__icon-btn"
          onClick={() => {
            stopCameraStream();
            onClose();
          }}
          aria-label="Close camera"
        >
          <X size={18} />
        </button>
      </div>

      <div className="status-camera__stage">
        {cameraError ? (
          <div className="status-camera__fallback">
            <p>{cameraError}</p>
          </div>
        ) : (
          <video
            ref={cameraVideoRef}
            className="status-camera__video"
            autoPlay
            muted
            playsInline
          />
        )}
      </div>

      <div className="status-camera__bottom">
        <div className="status-camera__controls">
          <label className="status-camera__gallery" title="Choose from gallery" aria-label="Choose from gallery">
            <ImageIcon size={20} />
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              hidden
              onChange={(e) => {
                onSelectMedia(e.target.files);
                e.currentTarget.value = '';
              }}
            />
          </label>

          <button
            type="button"
            className={`status-camera__shutter${videoRecording ? ' is-recording' : ''}`}
            disabled={Boolean(cameraError)}
            onClick={cameraMode === 'photo' ? handleCapturePhoto : handleToggleVideoCapture}
            aria-label={cameraMode === 'photo' ? 'Take photo' : videoRecording ? 'Stop recording' : 'Record video'}
          >
            <span className="status-camera__shutter-inner" />
          </button>

          <span style={{ width: 44 }} />
        </div>

        <div className="status-camera__modes">
          <button
            type="button"
            className={`status-camera__mode${cameraMode === 'video' ? ' is-active' : ''}`}
            onClick={() => setCameraMode('video')}
            disabled={videoRecording}
          >
            VIDEO
          </button>
          <button
            type="button"
            className={`status-camera__mode${cameraMode === 'photo' ? ' is-active' : ''}`}
            onClick={() => setCameraMode('photo')}
            disabled={videoRecording}
          >
            PHOTO
          </button>
        </div>
      </div>
    </div>
  );
}
