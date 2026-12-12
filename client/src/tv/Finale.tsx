import { useMemo, type CSSProperties } from 'react';
import type { LeaderboardEntry } from '../api';
import { Ornament, type OrnamentTone } from '../components/Ornament';
import { makeConfetti, useFitToScreen } from './Celebration';

const PLACE = ['1st', '2nd', '3rd'];
const TONE: OrnamentTone[] = ['gold', 'silver', 'bronze'];

/**
 * End-of-night final standings: the overall top 3 on a podium. Stays up until the admin turns it off.
 * Tied players share a step (e.g. two people tied for 3rd both stand on the 3rd-place plinth).
 */
export function Finale({ players }: { players: LeaderboardEntry[] }) {
  const steps = new Map<number, LeaderboardEntry[]>();
  for (const p of players) {
    if (p.points > 0 && p.rank <= 3) steps.set(p.rank, [...(steps.get(p.rank) ?? []), p]);
  }
  // Podium order on screen: 2nd, 1st, 3rd (whichever exist; ties can skip a place).
  const ranks = [...steps.keys()].sort((a, b) => a - b);
  const order = ranks.length === 3 ? [ranks[1], ranks[0], ranks[2]] : ranks.length === 2 ? [ranks[1], ranks[0]] : ranks;
  const confetti = useMemo(makeConfetti, []);
  const fitRef = useFitToScreen();

  return (
    <section className="tv-finale" role="alert" aria-label="Tonight's champions">
      <div className="tv-confetti" aria-hidden>
        {confetti.map((c, i) => (
          <span key={i} className={c.flake ? 'tv-confetto is-flake' : 'tv-confetto'} style={c.style}>
            {c.flake ? '❄' : null}
          </span>
        ))}
      </div>
      <div className="tv-finale-body" ref={fitRef}>
        <h2 className="tv-finale-title">Tonight's champions</h2>
        <ol className="tv-finale-podium">
          {order.map((rank) => {
            const group = steps.get(rank)!;
            const i = rank - 1;
            const first = rank === ranks[0];
            const tied = group.length > 1;
            return (
              <li
                key={rank}
                className={`tv-finale-spot tv-finale-${TONE[i]}${first ? ' is-first' : ''}${tied ? ' is-tied' : ''}`}
                style={{ '--n': group.length } as CSSProperties}
              >
                <span className="tv-finale-faces">
                  {group.map((p) => (
                    <Ornament key={p.id} src={p.photoUrl} alt={p.name} size={first ? 300 : 200} tone={TONE[i]} />
                  ))}
                </span>
                <span className="tv-finale-name">{group.map((p) => p.name).join(' & ')}</span>
                {!tied && <span className="tv-finale-player-title">{group[0].title}</span>}
                <span className="tv-finale-points">
                  <b>{group[0].points}</b> points{tied && ' each'}
                </span>
                <span className="tv-finale-plinth" aria-hidden>
                  {PLACE[i]}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="tv-finale-thanks">Merry Christmas, everyone!</p>
      </div>
    </section>
  );
}
