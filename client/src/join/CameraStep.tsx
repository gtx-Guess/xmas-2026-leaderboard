import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { cropFile, cropSquare } from './image';
import { StepHeader } from './StepHeader';

type Mode = 'starting' | 'live' | 'fallback';

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((t) => t.stop());
}

/**
 * Step 1: selfie from the front camera, or from the phone's camera app via a file input when getUserMedia is unavailable.
 * With `edit`, it retakes the photo of a guest who already joined: Back returns to their stickers, Cancel to "You're in!".
 */
export function CameraStep({
  photo,
  onPhoto,
  onNext,
  edit,
}: {
  photo: string | null;
  onPhoto: (photo: string | null) => void;
  onNext: () => void;
  edit?: { onBack: () => void; onCancel: () => void };
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<Mode>('starting');
  const [cameraFailed, setCameraFailed] = useState(false);
  const [error, setError] = useState('');
  const wantCamera = !photo && mode !== 'fallback';

  useEffect(() => {
    if (!wantCamera) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraFailed(true);
      setMode('fallback');
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    setMode('starting');
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
      .then((s) => {
        stream = s;
        if (cancelled) return stopStream(s);
        const v = videoRef.current;
        if (!v) return;
        v.srcObject = s;
        v.play().catch(() => {});
      })
      .catch(() => {
        if (cancelled) return;
        setCameraFailed(true);
        setMode('fallback');
      });
    return () => {
      cancelled = true;
      stopStream(stream);
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [wantCamera]);

  const takePhoto = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    onPhoto(cropSquare(v, v.videoWidth, v.videoHeight, true));
  };

  const pickFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      onPhoto(await cropFile(file));
    } catch {
      setError("That photo didn't load. Try another one.");
    }
  };

  const filePicker = (label: string, className: string) => (
    <label className={className}>
      {label}
      <input className="join-file" type="file" accept="image/*" capture="user" onChange={pickFile} />
    </label>
  );

  return (
    <section className="join-step">
      {edit ? (
        <StepHeader tag="Edit your photo" title="Strike a pose" hint="This photo goes on the big TV." onBack={edit.onBack} onCancel={edit.onCancel} />
      ) : (
        <StepHeader step={1} title="Strike a pose" hint="This photo goes on the big TV." />
      )}

      <div className="join-stage">
        {photo ? (
          <img className="join-stage-photo" src={photo} alt="Your selfie" />
        ) : mode === 'fallback' ? (
          <div className="join-stage-empty">
            <span className="join-stage-empty-icon" aria-hidden />
            <p>
              {cameraFailed
                ? "The camera preview isn't available here, so use your phone's camera instead."
                : 'Take a selfie with your camera app.'}
            </p>
          </div>
        ) : (
          <video
            ref={videoRef}
            className="join-video"
            playsInline
            muted
            autoPlay
            onPlaying={() => setMode('live')}
          />
        )}
        {!photo && mode === 'starting' && <p className="join-stage-note">Starting the camera…</p>}
        <span className="join-stage-guide" aria-hidden />
      </div>

      {error && <p className="error-text join-center">{error}</p>}

      <div className="join-actions">
        {photo ? (
          <>
            <button className="btn btn-gold join-wide" onClick={onNext}>
              Use this photo
            </button>
            <button className="btn btn-quiet join-wide" onClick={() => onPhoto(null)}>
              Retake
            </button>
          </>
        ) : mode === 'fallback' ? (
          filePicker('Take photo', 'btn btn-gold join-wide')
        ) : (
          <>
            <button className="btn btn-gold join-wide" onClick={takePhoto} disabled={mode !== 'live'}>
              Take photo
            </button>
            <button className="btn btn-quiet join-wide" onClick={() => setMode('fallback')}>
              Use the camera app instead
            </button>
          </>
        )}
      </div>
    </section>
  );
}
