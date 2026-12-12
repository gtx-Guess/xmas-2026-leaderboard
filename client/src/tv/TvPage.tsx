import { useCallback, useEffect, useState } from 'react';
import { QR_SRC, type LastWinner } from '../api';
import { useParty } from '../useParty';
import { usePartyName } from '../usePartyName';
import { Celebration } from './Celebration';
import { Finale } from './Finale';
import { Leaderboard } from './Leaderboard';
import { NowPlaying } from './NowPlaying';
import { Sleigh } from './Sleigh';
import { Snowfall } from './Snowfall';
import './tv.css';

/** How long the winner celebration stays up. `/tv?celebrate=3` shortens it (seconds), used by the e2e tests. */
const CELEBRATE_MS = (Number(new URLSearchParams(window.location.search).get('celebrate')) || 10) * 1000;
/** When another result is already waiting, the one on screen gets at most this much longer. */
const CELEBRATE_QUEUED_MS = Math.min(6000, CELEBRATE_MS);
const MAX_QUEUE = 3;

export function TvPage() {
  const [queue, setQueue] = useState<LastWinner[]>([]);
  const onWinner = useCallback((w: LastWinner) => {
    setQueue((q) => {
      if (q.some((x) => x.gameId === w.gameId)) return q;
      // Never cut off the winner on screen; drop the oldest waiting one instead.
      return q.length < MAX_QUEUE ? [...q, w] : [q[0], ...q.slice(2), w];
    });
  }, []);
  const onWinnerUndone = useCallback((gameId: number) => {
    setQueue((q) => q.filter((x) => x.gameId !== gameId));
  }, []);
  const [flyNow, setFlyNow] = useState(0);
  const onSleigh = useCallback(() => setFlyNow((n) => n + 1), []);
  const { state, connected } = useParty(onWinner, onWinnerUndone, onSleigh);
  const partyName = usePartyName();

  const current = queue[0];
  const hasNext = queue.length > 1;
  useEffect(() => {
    if (!current) return;
    const t = setTimeout(() => setQueue((q) => q.slice(1)), hasNext ? CELEBRATE_QUEUED_MS : CELEBRATE_MS);
    return () => clearTimeout(t);
    // Restart the timer only when the shown winner changes (or a second winner arrives, to speed up).
  }, [current, hasNext]);

  const players = state?.leaderboard ?? [];
  const game = state?.currentGame ?? null;
  const empty = state !== null && players.length === 0;
  // A game's own celebration plays over the finale if one comes in.
  const finale = !!state?.finale && players.some((p) => p.points > 0);

  return (
    <div className="tv">
      <Snowfall />
      <Sleigh paused={!!current || finale} flyNow={flyNow} />
      <main className={`tv-panel${game ? ' is-playing' : ''}`} aria-hidden={current || finale ? true : undefined}>
        <header className="tv-head">
          {/* PARTY_NAME set: "A Smith / Christmas". Not set: "Christmas / Leaderboard". */}
          <h1 className="tv-title" style={partyName === undefined ? { visibility: 'hidden' } : undefined}>
            {partyName ? (
              <>
                A {partyName} <span>Christmas</span>
              </>
            ) : (
              <>
                Christmas <span>Leaderboard</span>
              </>
            )}
          </h1>
          {!empty && (
            <figure className="tv-qr">
              <img src={QR_SRC} alt="QR code to join" />
              <figcaption>Scan to join</figcaption>
            </figure>
          )}
        </header>

        {game && <NowPlaying game={game} players={players} />}

        {empty ? (
          <section className="tv-empty">
            <figure className="tv-qr tv-qr-big">
              <img src={QR_SRC} alt="QR code to join" />
            </figure>
            <h2>Scan to join!</h2>
            <p>Take a festive selfie, add your name, and get on the board.</p>
          </section>
        ) : (
          players.length > 0 && <Leaderboard players={players} compact={!!game} />
        )}
      </main>

      {finale && <Finale players={players} />}

      {current && (
        <Celebration
          key={current.gameId}
          winner={current}
          total={players.find((p) => p.id === current.player.id)?.points}
        />
      )}

      {!connected && (
        <div className="tv-reconnecting" role="status">
          <span className="tv-reconnecting-dot" />
          {state ? 'Reconnecting…' : 'Connecting…'}
        </div>
      )}
    </div>
  );
}
