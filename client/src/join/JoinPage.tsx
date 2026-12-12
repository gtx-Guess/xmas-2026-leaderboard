import { useEffect, useRef, useState } from 'react';
import { ApiError, api, type LeaderboardEntry } from '../api';
import { CameraStep } from './CameraStep';
import { NameStep } from './NameStep';
import { StickerStep } from './StickerStep';
import { YoureIn } from './YoureIn';
import { STICKERS, type PlacedSticker } from './stickers';
import { editToken, forgetPlayer, getPlayerId, loadEditState, saveEditState, saveJoin } from './storage';
import './join.css';

type Step =
  | 'checking'
  | 'offline'
  | 'camera'
  | 'stickers'
  | 'name'
  | 'in'
  | 'edit-loading'
  | 'edit-failed'
  | 'edit-camera'
  | 'edit-stickers';

/** The photo being edited after joining: an un-stickered base photo plus the stickers on it. */
interface EditDraft {
  photo: string;
  stickers: PlacedSticker[];
  /** True when the base is the already-composed photo from the server (this phone had no raw copy). */
  flattened: boolean;
}

const STICKER_IDS = new Set(STICKERS.map((s) => s.id));
const OFFLINE = "Couldn't reach the party. Check your Wi-Fi and try again.";

/** Same-origin photo URL -> data URL, so the sticker editor and canvas export treat it like a fresh selfie. */
async function fetchAsDataUrl(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Photo request failed (${res.status})`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Guest join flow: selfie -> stickers -> name -> "You're in!". Remembers the player id so a rescan doesn't duplicate.
 * From "You're in!", "Edit my photo" reopens the sticker step (or the camera to retake) and saves a new photo.
 */
export function JoinPage() {
  const [step, setStep] = useState<Step>(() => (getPlayerId() ? 'checking' : 'camera'));
  const [photo, setPhoto] = useState<string | null>(null);
  const [stickers, setStickers] = useState<PlacedSticker[]>([]);
  const [composed, setComposed] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [player, setPlayer] = useState<LeaderboardEntry | null>(null);
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [retake, setRetake] = useState<string | null>(null);
  const editPhotoUrl = useRef('');

  useEffect(() => {
    if (step !== 'checking') return;
    const id = getPlayerId();
    if (!id) return setStep('camera');
    let cancelled = false;
    api.player(id).then(
      (p) => {
        if (cancelled) return;
        setPlayer(p);
        setStep('in');
      },
      (err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          forgetPlayer();
          setStep('camera');
        } else {
          setStep('offline');
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [step]);

  // No raw photo on this phone: start editing from the current (already stickered) photo.
  useEffect(() => {
    if (step !== 'edit-loading') return;
    let cancelled = false;
    fetchAsDataUrl(editPhotoUrl.current).then(
      (p) => {
        if (cancelled) return;
        setDraft({ photo: p, stickers: [], flattened: true });
        setStep('edit-stickers');
      },
      () => {
        if (!cancelled) setStep('edit-failed');
      },
    );
    return () => {
      cancelled = true;
    };
  }, [step]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const removed = () => {
    forgetPlayer();
    setDraft(null);
    setStep('camera');
  };

  const startEdit = (photoUrl: string) => {
    if (!player) return;
    const saved = loadEditState(player.id, STICKER_IDS);
    setRetake(null);
    if (saved) {
      setDraft({ ...saved, flattened: false });
      setStep('edit-stickers');
    } else {
      editPhotoUrl.current = photoUrl;
      setStep('edit-loading');
    }
  };

  const cancelEdit = () => {
    setDraft(null);
    setRetake(null);
    setStep('in');
  };

  const saveEdit = async (composedPhoto: string) => {
    if (!player || !draft) return;
    try {
      const updated = await api.updatePhoto(player.id, editToken(), composedPhoto);
      saveEditState(player.id, draft.photo, draft.stickers);
      setPlayer(updated);
      setDraft(null);
      setStep('in');
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) throw new Error('This photo can only be changed from the phone that took it.');
      if (err instanceof ApiError && err.status === 404) return removed();
      if (err instanceof ApiError) throw new Error(`${err.message.replace(/[.!]?$/, '.')} Tap Save my photo to try again.`);
      throw new Error(OFFLINE);
    }
  };

  return (
    <main className="join">
      {(step === 'checking' || step === 'edit-loading') && (
        <p className="join-loading">{step === 'checking' ? 'Finding your spot…' : 'Getting your photo…'}</p>
      )}
      {step === 'offline' && (
        <section className="join-step join-center">
          <h1>Can't reach the party</h1>
          <p className="join-hint">Check your Wi-Fi, then try again.</p>
          <button className="btn btn-gold join-wide" onClick={() => setStep('checking')}>
            Try again
          </button>
        </section>
      )}
      {step === 'edit-failed' && (
        <section className="join-step join-center">
          <h1>Couldn't load your photo</h1>
          <p className="join-in-line">Check your Wi-Fi and try again, or take a new photo.</p>
          <button className="btn btn-gold join-wide" onClick={() => setStep('edit-loading')}>
            Try again
          </button>
          <button className="btn btn-quiet join-wide" onClick={cancelEdit}>
            Cancel
          </button>
        </section>
      )}
      {step === 'camera' && (
        <CameraStep
          photo={photo}
          onPhoto={(p) => {
            setPhoto(p);
            if (!p) setStickers([]);
          }}
          onNext={() => setStep('stickers')}
        />
      )}
      {step === 'stickers' && photo && (
        <StickerStep
          photo={photo}
          stickers={stickers}
          setStickers={setStickers}
          onBack={() => setStep('camera')}
          onDone={(c) => {
            setComposed(c);
            setStep('name');
          }}
        />
      )}
      {step === 'name' && composed && photo && (
        <NameStep
          photo={composed}
          name={name}
          setName={setName}
          onBack={() => setStep('stickers')}
          onJoined={({ editToken: token, ...p }) => {
            saveJoin(p.id, token, photo, stickers);
            setPlayer(p);
            setStep('in');
          }}
        />
      )}
      {step === 'in' && player && <YoureIn player={player} onRemoved={removed} onEdit={startEdit} />}
      {step === 'edit-camera' && draft && (
        <CameraStep
          photo={retake}
          onPhoto={setRetake}
          onNext={() => {
            // Keep the stickers so they can be nudged onto the new photo; the old composed photo's baked-in ones go.
            setDraft({ ...draft, photo: retake!, flattened: false });
            setRetake(null);
            setStep('edit-stickers');
          }}
          edit={{
            onBack: () => {
              setRetake(null);
              setStep('edit-stickers');
            },
            onCancel: cancelEdit,
          }}
        />
      )}
      {step === 'edit-stickers' && draft && (
        <StickerStep
          photo={draft.photo}
          stickers={draft.stickers}
          setStickers={(fn) => setDraft((d) => d && { ...d, stickers: fn(d.stickers) })}
          onDone={saveEdit}
          edit={{
            onCancel: cancelEdit,
            onRetake: () => setStep('edit-camera'),
            emptyHint: draft.flattened
              ? 'Your stickers are part of this photo now. Add more, or retake it for a fresh start.'
              : undefined,
          }}
        />
      )}
    </main>
  );
}
