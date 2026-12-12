import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { SleighArt } from './SleighArt';
import { audioAllowedWithoutGesture, audioUnlocked, playSleighBells, unlockAudio, type BellsHandle } from './sleighBells';
import './sleigh.css';

/**
 * Easter egg: every so often Santa's sleigh flies across the TV with jingling sleigh bells.
 *
 * - First flight 60-120 s after load, then every 4-10 min. If `paused` (a winner celebration is
 *   showing) when a flight is due, it is skipped and retried shortly after.
 * - Renders nothing between flights; each flight is removed from the DOM when it's done.
 * - prefers-reduced-motion: no flights at all (and no audio hint).
 * - Audio needs one user gesture: until then a small pill invites a click; without it the sleigh
 *   still flies silently.
 *
 * Testing hook: open the TV with `?sleigh=now` (e.g. /tv?sleigh=now) and the first flight starts
 * after ~2 s and repeats every ~20 s.
 */

const FLIGHT_MS_MIN = 7200;
const FLIGHT_MS_MAX = 8800;
const TRAIL_FADE_MS = 2600; // keep the layer a bit longer so the last sparkles can fade out
const SPARKLES = 56;

interface Sparkle {
  x: number; // px from the left of the viewport
  y: number; // px offset from the flight's top
  delay: number; // ms after flight start
  size: number;
  kind: 'gold' | 'snow' | 'puff';
  drift: number;
}

interface Flight {
  id: number;
  rtl: boolean;
  top: number; // px
  art: number; // craft width, px
  ms: number;
  sparkles: Sparkle[];
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const MIN = 60_000;

function reducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function testMode() {
  return new URLSearchParams(window.location.search).get('sleigh') === 'now';
}

/** Plan a flight: direction, height, duration, and sparkles timed to when the sleigh passes them. */
function planFlight(id: number): Flight {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const art = Math.min(w * 0.78, 580);
  const artH = art * (230 / 680);
  const rtl = Math.random() < 0.5;
  const top = rand(h * 0.08, h * 0.52);
  const ms = rand(FLIGHT_MS_MIN, FLIGHT_MS_MAX);
  const span = w + art * 1.1; // the craft travels from fully off one side to fully off the other
  const sparkles: Sparkle[] = [];
  for (let i = 0; i < SPARKLES; i++) {
    const x = ((i + Math.random() * 0.8) / SPARKLES) * w;
    // Sparkles pop out where the back of the runners (~4% in from the craft's back edge) passes x.
    const back = art * 0.04;
    const t = rtl ? (w + art - back - x) / span : (x + art * 1.1 - back) / span;
    sparkles.push({
      x,
      y: artH * rand(0.55, 0.85),
      delay: Math.max(0, t * ms + rand(-60, 60)),
      size: rand(22, 42),
      kind: Math.random() < 0.25 ? 'puff' : Math.random() < 0.6 ? 'gold' : 'snow',
      drift: rand(40, 110),
    });
  }
  return { id, rtl, top, art, ms, sparkles };
}

/**
 * `flyNow` is a counter from the admin's "Fly Santa now" test button: each increase starts a flight
 * right away (ignored if one is already in the air or a celebration is showing).
 */
export function Sleigh({ paused, flyNow = 0 }: { paused: boolean; flyNow?: number }) {
  const [flight, setFlight] = useState<Flight | null>(null);
  const flightIds = useRef(1);
  const flying = useRef(false);
  flying.current = flight !== null;
  const [needsUnlock, setNeedsUnlock] = useState(() => !reducedMotion());
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const bells = useRef<BellsHandle | null>(null);

  // Unlock audio on the first gesture anywhere on the page.
  useEffect(() => {
    if (reducedMotion()) return;
    let active = true;
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    const off = () => events.forEach((e) => window.removeEventListener(e, onGesture, true));
    const onGesture = () => {
      void unlockAudio().then((ok) => {
        if (!active || !ok) return;
        setNeedsUnlock(false);
        off();
      });
    };
    events.forEach((e) => window.addEventListener(e, onGesture, true));
    if (audioUnlocked()) setNeedsUnlock(false);
    else if (audioAllowedWithoutGesture()) onGesture();
    return () => {
      active = false;
      off();
    };
  }, []);

  // Scheduler: one timer chain for the whole evening.
  useEffect(() => {
    const test = testMode();
    let timer = 0;
    const schedule = (ms: number) => {
      timer = window.setTimeout(tryFly, ms);
    };
    const tryFly = () => {
      if (reducedMotion()) return schedule(10 * MIN);
      if (pausedRef.current || document.hidden) return schedule(test ? 3000 : rand(20_000, 40_000));
      if (!flying.current) setFlight(planFlight(flightIds.current++));
      schedule(test ? 20_000 : rand(4 * MIN, 10 * MIN));
    };
    schedule(test ? 2000 : rand(1 * MIN, 2 * MIN));
    return () => window.clearTimeout(timer);
  }, []);

  // Admin test button.
  useEffect(() => {
    if (flyNow === 0 || flying.current || pausedRef.current) return;
    setFlight(planFlight(flightIds.current++));
  }, [flyNow]);

  // Each flight: start the bells, and remove everything once it's across.
  useEffect(() => {
    if (!flight) return;
    bells.current = playSleighBells(flight.ms / 1000, flight.rtl);
    const t = window.setTimeout(() => setFlight(null), flight.ms + TRAIL_FADE_MS);
    return () => {
      window.clearTimeout(t);
      bells.current?.stop(0.3);
      bells.current = null;
    };
  }, [flight]);

  // A winner celebration covers the sky: hush the bells right away.
  useEffect(() => {
    if (paused) {
      bells.current?.stop(0.4);
      bells.current = null;
    }
  }, [paused]);

  return (
    <>
      {flight && (
        <div className="sleigh-sky" aria-hidden key={flight.id}>
          <div className="sleigh-trail" style={{ top: flight.top }}>
            {flight.sparkles.map((s, i) => (
              <span
                key={i}
                className={`sleigh-sparkle is-${s.kind}`}
                style={
                  {
                    left: s.x,
                    top: s.y,
                    width: s.size,
                    height: s.size,
                    animationDelay: `${s.delay}ms`,
                    '--drift': `${s.drift}px`,
                  } as CSSProperties
                }
              />
            ))}
          </div>
          <div
            className={`sleigh-flight ${flight.rtl ? 'is-rtl' : 'is-ltr'}`}
            style={{ top: flight.top, width: flight.art, animationDuration: `${flight.ms}ms` } as CSSProperties}
          >
            <div className="sleigh-bob">
              <div className="sleigh-craft">
                <SleighArt />
              </div>
            </div>
          </div>
        </div>
      )}

      {needsUnlock && (
        <div className="sleigh-unlock" role="note">
          <svg className="sleigh-unlock-bell" viewBox="0 0 24 24" aria-hidden>
            <path d="M12 3a1.6 1.6 0 0 1 1.6 1.6v.5A6 6 0 0 1 18 11v4l2 2.5H4L6 15v-4a6 6 0 0 1 4.4-5.9v-.5A1.6 1.6 0 0 1 12 3Z" />
            <circle cx="12" cy="20" r="2.2" />
          </svg>
          Click anywhere to turn on sleigh bells
        </div>
      )}
    </>
  );
}
