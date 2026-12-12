import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { composePhoto } from './image';
import { MAX_SIZE, MIN_SIZE, STICKERS, stickerDef, stickerSrc, type PlacedSticker } from './stickers';
import { StepHeader } from './StepHeader';

type Pt = { x: number; y: number };
interface Gesture {
  key: number;
  /** Pointer positions and sticker state when the current set of fingers went down. */
  start: Map<number, Pt>;
  base: PlacedSticker;
  width: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const normDeg = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

function pair(m: Map<number, Pt>) {
  const [a, b] = [...m.values()];
  return {
    cx: (a.x + b.x) / 2,
    cy: (a.y + b.y) / 2,
    dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
    angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
  };
}

/**
 * Step 2: decorate the photo. Drag to move, pinch to resize and turn, sliders for both, remove button.
 * With `edit`, it re-decorates a guest's saved photo: the main button saves (onDone may return a promise; if it
 * rejects, its message is shown and the guest can try again), plus Retake photo and Cancel.
 */
export function StickerStep({
  photo,
  stickers,
  setStickers,
  onBack,
  onDone,
  edit,
}: {
  photo: string;
  stickers: PlacedSticker[];
  setStickers: (fn: (s: PlacedSticker[]) => PlacedSticker[]) => void;
  onBack?: () => void;
  onDone: (composed: string) => void | Promise<void>;
  edit?: { onRetake: () => void; onCancel: () => void; emptyHint?: string };
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<Gesture | null>(null);
  const nextKey = useRef(stickers.reduce((m, s) => Math.max(m, s.key), 0) + 1);
  const [selected, setSelected] = useState<number | null>(stickers.at(-1)?.key ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [error]);

  const current = stickers.find((s) => s.key === selected) ?? null;
  const update = (key: number, patch: Partial<PlacedSticker>) =>
    setStickers((list) => list.map((s) => (s.key === key ? { ...s, ...patch } : s)));

  const add = (id: string) => {
    const key = nextKey.current++;
    setStickers((list) => [...list, { key, id, x: 0.5, y: 0.5, size: stickerDef(id).size, rotation: 0 }]);
    setSelected(key);
  };
  const remove = (key: number) => {
    setStickers((list) => list.filter((s) => s.key !== key));
    setSelected(null);
  };

  /** Re-anchor the gesture whenever a finger is added or lifted, so the sticker never jumps. */
  const rebase = (key: number) => {
    const s = stickers.find((x) => x.key === key);
    const rect = stageRef.current?.getBoundingClientRect();
    if (!s || !rect) return;
    gesture.current = { key, start: new Map(pointers.current), base: s, width: rect.width };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const hit = (e.target as Element).closest<HTMLElement>('[data-key]');
    const key = hit ? Number(hit.dataset.key) : null;
    if (pointers.current.size === 0) {
      if (key === null) {
        setSelected(null);
        return;
      }
      setSelected(key);
      // Bring the touched sticker to the front.
      setStickers((list) => [...list.filter((s) => s.key !== key), list.find((s) => s.key === key)!]);
    } else if (!gesture.current || pointers.current.size >= 2) {
      return;
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety; moves still arrive while over the stage */
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    rebase(gesture.current?.key ?? key!);
    e.preventDefault();
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { base, start, width } = g;
    if (pointers.current.size === 1 || start.size === 1) {
      const id = [...start.keys()][0];
      const p0 = start.get(id)!;
      const p1 = pointers.current.get(id);
      if (!p1) return;
      update(g.key, {
        x: clamp(base.x + (p1.x - p0.x) / width, 0, 1),
        y: clamp(base.y + (p1.y - p0.y) / width, 0, 1),
      });
    } else {
      const a = pair(start);
      const b = pair(pointers.current);
      update(g.key, {
        x: clamp(base.x + (b.cx - a.cx) / width, 0, 1),
        y: clamp(base.y + (b.cy - a.cy) / width, 0, 1),
        size: clamp(base.size * (b.dist / a.dist), MIN_SIZE, MAX_SIZE),
        rotation: normDeg(base.rotation + b.angle - a.angle),
      });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const g = gesture.current;
    if (pointers.current.size === 0 || !g) gesture.current = null;
    else rebase(g.key);
  };

  const done = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    let composed: string;
    try {
      composed = await composePhoto(photo, stickers);
    } catch {
      setError('Something went wrong saving your photo. Try again.');
      setBusy(false);
      return;
    }
    try {
      await onDone(composed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong saving your photo. Try again.');
      setBusy(false);
    }
  };

  return (
    <section className="join-step">
      {edit ? (
        <StepHeader
          tag="Edit your photo"
          title="Deck yourself out"
          hint="Drag to move. Pinch to resize and turn."
          onCancel={busy ? undefined : edit.onCancel}
        />
      ) : (
        <StepHeader step={2} title="Deck yourself out" hint="Drag to move. Pinch to resize and turn." onBack={onBack} />
      )}

      <div
        ref={stageRef}
        className="join-stage join-stage-edit"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img className="join-stage-photo" src={photo} alt="Your selfie" draggable={false} />
        {stickers.map((s) => {
          const def = stickerDef(s.id);
          return (
            <div
              key={s.key}
              data-key={s.key}
              className={`join-sticker${s.key === selected ? ' is-selected' : ''}`}
              style={{
                left: `${s.x * 100}%`,
                top: `${s.y * 100}%`,
                width: `${s.size * 100}%`,
                aspectRatio: `1 / ${def.aspect}`,
                transform: `translate(-50%, -50%) rotate(${s.rotation}deg)`,
              }}
            >
              <img src={stickerSrc(s.id)} alt={def.label} draggable={false} />
            </div>
          );
        })}
        <span className="join-stage-guide" aria-hidden />
      </div>

      <div className="join-controls">
        {current ? (
          <>
            <label className="join-slider">
              <span>Size</span>
              <input
                type="range"
                min={MIN_SIZE * 100}
                max={MAX_SIZE * 100}
                value={Math.round(current.size * 100)}
                onChange={(e) => update(current.key, { size: Number(e.target.value) / 100 })}
              />
            </label>
            <label className="join-slider">
              <span>Turn</span>
              <input
                type="range"
                min={-180}
                max={180}
                value={Math.round(current.rotation)}
                onChange={(e) => update(current.key, { rotation: Number(e.target.value) })}
              />
            </label>
            <button className="join-remove" onClick={() => remove(current.key)}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
                <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Remove
            </button>
          </>
        ) : (
          <p className="join-controls-hint">
            {stickers.length
              ? 'Tap a sticker on your photo to change or remove it.'
              : (edit?.emptyHint ?? 'Pick a sticker below to start.')}
          </p>
        )}
      </div>

      <div className="join-tray" role="group" aria-label="Stickers">
        {STICKERS.map((s) => (
          <button key={s.id} className="join-tray-item" onClick={() => add(s.id)} aria-label={`Add ${s.label}`} title={s.label}>
            <img src={stickerSrc(s.id)} alt="" draggable={false} />
          </button>
        ))}
      </div>

      {error && (
        <p ref={errorRef} className="error-text join-center" role="alert">
          {error}
        </p>
      )}
      <div className="join-actions">
        {edit ? (
          <>
            <button className="btn btn-gold join-wide" onClick={done} disabled={busy}>
              {busy ? 'Saving…' : 'Save my photo'}
            </button>
            <button className="btn btn-quiet join-wide" onClick={edit.onRetake} disabled={busy}>
              Retake photo
            </button>
          </>
        ) : (
          <button className="btn btn-gold join-wide" onClick={done} disabled={busy}>
            {busy ? 'Saving…' : stickers.length ? 'Next: your name' : 'Skip stickers'}
          </button>
        )}
      </div>
    </section>
  );
}
