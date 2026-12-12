import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { LastWinner } from '../api';
import { Ornament } from '../components/Ornament';

const COLORS = ['var(--gold)', 'var(--cranberry)', 'var(--snow)', '#3f9b6b', '#f3d27a', '#e04a58'];
const PIECES = 70;

/**
 * Shrinks the celebration to fit the screen. It is laid out for a tall portrait TV; on a wide laptop
 * or TV window it would be taller than the screen and the game name and 2nd/3rd place would be cut off.
 */
export function useFitToScreen() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      // offsetHeight ignores transforms, so this is always the natural (unscaled) height.
      const room = window.innerHeight * 0.94;
      const scale = Math.min(1, room / el.offsetHeight);
      el.style.setProperty('--fit', String(scale));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    document.fonts?.ready.then(fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);
  return ref;
}

export function makeConfetti() {
  return Array.from({ length: PIECES }, (_, i) => {
    const flake = i % 5 === 0;
    return {
      flake,
      style: {
        left: `${Math.random() * 100}%`,
        background: flake ? undefined : COLORS[i % COLORS.length],
        // Staggered start, then each piece loops, so confetti keeps falling for the whole celebration.
        animationDelay: `${Math.random() * 4}s`,
        animationDuration: `${3.2 + Math.random() * 2.4}s`,
        '--drift': `${(Math.random() - 0.5) * 160}px`,
        '--spin': `${(Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720)}deg`,
        '--scale': `${0.7 + Math.random() * 0.7}`,
      } as CSSProperties,
    };
  });
}

/** Full-panel winner moment: big ornament, name, game, confetti and snow. */
export function Celebration({ winner, total }: { winner: LastWinner; total: number | undefined }) {
  const first = winner.placings[0];
  const others = winner.placings.slice(1);
  const confetti = useMemo(makeConfetti, [winner.gameId]);
  const fitRef = useFitToScreen();
  return (
    <section className="tv-celebrate" role="alert" aria-live="assertive">
      <div className="tv-confetti" aria-hidden>
        {confetti.map((c, i) => (
          <span key={i} className={c.flake ? 'tv-confetto is-flake' : 'tv-confetto'} style={c.style}>
            {c.flake ? '❄' : null}
          </span>
        ))}
      </div>
      <div className="tv-celebrate-body" ref={fitRef}>
        <p className="tv-celebrate-game">{winner.gameName}</p>
        <div className="tv-celebrate-glow">
          <Ornament src={winner.player.photoUrl} alt={winner.player.name} size={340} tone="gold" />
        </div>
        <h2 className="tv-celebrate-name">{winner.player.name}</h2>
        <p className="tv-celebrate-wins">
          wins!
          <span className="tv-celebrate-total">
            +{first?.points ?? 100} points
            {total !== undefined && first && total > first.points && ` · ${total} tonight`}
          </span>
        </p>
        {others.length > 0 && (
          <ol className="tv-celebrate-others">
            {others.map((x) => (
              <li key={x.place}>
                <Ornament src={x.player.photoUrl} alt="" size={96} tone={x.place === 2 ? 'silver' : 'bronze'} />
                <span className="tv-celebrate-other-name">{x.player.name}</span>
                <span className="tv-celebrate-other-points">
                  {x.place === 2 ? '2nd' : '3rd'} · +{x.points}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
