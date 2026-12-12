/**
 * Sleigh bells for Santa's flyover: a real recording (public/sounds/sleigh-bells.m4a, CC0, see
 * public/sounds/CREDITS.txt) played through the Web Audio API so it can fade in and out and pan
 * across the speakers with the sleigh. The file ships with the app: no outside network calls.
 *
 * Browsers block audio until a user gesture: call `unlockAudio()` from a click/keydown/touch handler.
 */

const SOUND_URL = '/sounds/sleigh-bells.m4a';
const PEAK_GAIN = 0.9; // the level picked in the preview; music is playing on the TV too

let ctx: AudioContext | null = null;
let buffer: AudioBuffer | null = null;
let loading: Promise<void> | null = null;

/** True once the AudioContext exists and is allowed to play. */
export function audioUnlocked(): boolean {
  return ctx?.state === 'running';
}

/** True when the browser says audio may start without a gesture (only Firefox can tell us today). */
export function audioAllowedWithoutGesture(): boolean {
  const nav = navigator as Navigator & { getAutoplayPolicy?: (type: 'audiocontext') => string };
  try {
    return nav.getAutoplayPolicy?.('audiocontext') === 'allowed';
  } catch {
    return false;
  }
}

function loadRecording(c: AudioContext) {
  loading ??= fetch(SOUND_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`sleigh bells: ${r.status}`);
      return r.arrayBuffer();
    })
    // Callback form too: older Safari only supports decodeAudioData with callbacks.
    .then((data) => new Promise<AudioBuffer>((resolve, reject) => c.decodeAudioData(data, resolve, reject)))
    .then((b) => {
      buffer = b;
    })
    .catch((e) => {
      loading = null; // try again on the next unlock
      console.warn(e);
    });
  return loading;
}

/** Create/resume the shared AudioContext and load the recording. Call from a user-gesture handler. */
export async function unlockAudio(): Promise<boolean> {
  try {
    if (!ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
    }
    if (ctx.state !== 'running') await ctx.resume();
    void loadRecording(ctx);
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export interface BellsHandle {
  /** Fade out early (e.g. a winner celebration started) and release everything. */
  stop(fadeS?: number): void;
}

/**
 * Jingle for `durationS` seconds, fading in as the sleigh enters and out as it leaves, panned from
 * the side it enters on to the other. Returns null (silently) when audio isn't unlocked or the
 * recording hasn't loaded yet.
 */
export function playSleighBells(durationS: number, fromRight: boolean, fadeS = 1.4): BellsHandle | null {
  const c = ctx;
  if (!c || c.state !== 'running' || !buffer) return null;

  const t0 = c.currentTime + 0.05;
  const end = t0 + durationS;

  const src = c.createBufferSource();
  src.buffer = buffer;
  src.loop = durationS > buffer.duration; // flights are shorter than the recording, but just in case

  const out = c.createGain();
  out.gain.setValueAtTime(0.0001, t0);
  out.gain.exponentialRampToValueAtTime(PEAK_GAIN, t0 + fadeS);
  out.gain.setValueAtTime(PEAK_GAIN, end - fadeS);
  out.gain.exponentialRampToValueAtTime(0.0001, end);
  src.connect(out);

  let last: AudioNode = out;
  if (typeof c.createStereoPanner === 'function') {
    const pan = c.createStereoPanner();
    pan.pan.setValueAtTime(fromRight ? 0.7 : -0.7, t0);
    pan.pan.linearRampToValueAtTime(fromRight ? -0.7 : 0.7, end);
    out.connect(pan);
    last = pan;
  }
  last.connect(c.destination);
  src.start(t0);
  src.stop(end + 0.05);

  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    window.setTimeout(() => last.disconnect(), 300);
  };
  src.onended = release;

  return {
    stop(fade = 0.4) {
      if (done) return;
      const now = c.currentTime;
      const g = out.gain;
      if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(now);
      else {
        g.cancelScheduledValues(now);
        g.setValueAtTime(Math.max(g.value, 0.0001), now);
      }
      g.exponentialRampToValueAtTime(0.0001, now + fade);
      try {
        src.stop(now + fade + 0.05);
      } catch {
        /* already stopped */
      }
    },
  };
}
