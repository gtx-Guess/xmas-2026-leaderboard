import { useEffect } from 'react';
import { api, ApiError, type LeaderboardEntry } from '../api';
import { Ornament, toneForRank } from '../components/Ornament';
import { useParty } from '../useParty';

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Final screen: the guest's ornament with live rank and points. "Edit my photo" passes the current photo URL. */
export function YoureIn({
  player,
  onRemoved,
  onEdit,
}: {
  player: LeaderboardEntry;
  onRemoved: () => void;
  onEdit: (photoUrl: string) => void;
}) {
  const { state } = useParty();
  const live = state?.leaderboard.find((p) => p.id === player.id);
  const me = live ?? player;

  // If the admin removed this player, confirm with the server, then send them back to join again.
  const missing = state !== null && !live;
  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    api.player(player.id).catch((e) => {
      if (!cancelled && e instanceof ApiError && e.status === 404) onRemoved();
    });
    return () => {
      cancelled = true;
    };
  }, [missing, player.id, onRemoved]);
  const total = state?.leaderboard.length;

  return (
    <section className="join-step join-in">
      <h1 className="join-in-title">You're in!</h1>
      <div className="join-in-ornament">
        <Ornament src={me.photoUrl} alt={me.name} size={220} tone={toneForRank(me.rank, me.points)} />
      </div>
      <p className="join-in-name">{me.name}</p>
      <p key={me.title} className="join-in-title-text">
        {me.title}
      </p>

      <dl className="join-in-stats">
        <div>
          <dt>Place</dt>
          <dd>{me.points > 0 ? ordinal(me.rank) : '–'}</dd>
          {me.points > 0 && total ? <span className="join-in-sub">of {total}</span> : null}
        </div>
        <div>
          <dt>Points</dt>
          <dd className="join-in-wins">{me.points}</dd>
        </div>
      </dl>

      <button className="btn btn-quiet join-wide join-in-edit" onClick={() => onEdit(me.photoUrl)}>
        Edit my photo
      </button>

      <p className="join-in-line">
        {me.points === 0 ? 'Place in a game to climb the board. ' : ''}Watch the TV for your name.
      </p>
    </section>
  );
}
