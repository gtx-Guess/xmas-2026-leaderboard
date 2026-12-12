import type { CurrentGame, LeaderboardEntry } from '../api';
import { Ornament, toneForRank } from '../components/Ornament';

/** Game-in-progress banner plus the current overall top 3 on a little podium. */
export function NowPlaying({ game, players }: { game: CurrentGame; players: LeaderboardEntry[] }) {
  const top = players.filter((p) => p.points > 0 && p.rank <= 3).slice(0, 3);
  // Podium order: 2nd, 1st, 3rd.
  const podium = top.length === 3 ? [top[1], top[0], top[2]] : top.length === 2 ? [top[1], top[0]] : top;

  return (
    <section className="tv-now">
      <div className="tv-ribbon">
        <h2 className="tv-ribbon-label">Now playing</h2>
        <p className="tv-ribbon-game">{game.name}</p>
      </div>
      {podium.length > 0 && (
        <ol className="tv-podium" aria-label="Top 3">
          {podium.map((p) => {
            const tone = toneForRank(p.rank, p.points);
            const first = p === top[0];
            return (
              <li key={p.id} className={`tv-podium-spot tv-podium-${tone}${first ? ' is-first' : ''}`}>
                <Ornament src={p.photoUrl} alt="" size={first ? 150 : 112} tone={tone} />
                <span className="tv-podium-name">{p.name}</span>
                <span key={p.title} className="tv-player-title tv-podium-title">
                  {p.title}
                </span>
                <span className="tv-podium-wins">
                  <b>{p.points}</b> points
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
