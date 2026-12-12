import { useState } from 'react';
import { adminApi, type PartyState } from '../api';
import { Ornament } from '../components/Ornament';
import { PlayerPicker } from './PlayerPicker';
import { Confirm, type Act } from './Sheet';

export function GameTab({ state, act, busy }: { state: PartyState; act: Act; busy: boolean }) {
  const game = state.currentGame;
  const [confirmCancel, setConfirmCancel] = useState(false);
  /** The game the admin pressed "End game & pick results" for (so a new game starts fresh). */
  const [pickingFor, setPickingFor] = useState<number | null>(null);

  if (game) {
    return (
      <section className="adm-section">
        <div className="adm-now">
          <p className="adm-now-label">Now playing</p>
          <h2 className="adm-now-name">{game.name}</h2>
        </div>
        {pickingFor === game.id ? (
          <PlayerPicker
            gameId={game.id}
            gameName={game.name}
            players={state.leaderboard}
            act={act}
            busy={busy}
            onDone={() => setPickingFor(null)}
            onBack={() => setPickingFor(null)}
          />
        ) : (
          <button
            className="btn btn-gold adm-wide adm-end-game"
            disabled={busy || state.leaderboard.length === 0}
            onClick={() => setPickingFor(game.id)}
          >
            End game &amp; pick results
          </button>
        )}
        <button className="btn btn-quiet adm-wide" disabled={busy} onClick={() => setConfirmCancel(true)}>
          Cancel game
        </button>
        {confirmCancel && (
          <Confirm
            title={`Cancel ${game.name}?`}
            body="The game ends and nobody gets points."
            action="Cancel game"
            busy={busy}
            onConfirm={async () => {
              if (await act(() => adminApi.cancelGame(game.id), `${game.name} cancelled`)) setConfirmCancel(false);
            }}
            onClose={() => setConfirmCancel(false)}
          />
        )}
        <TestTools act={act} busy={busy} players={state.leaderboard} />
      </section>
    );
  }

  return (
    <section className="adm-section">
      <StartGame act={act} busy={busy} />
      <LastWinner state={state} act={act} busy={busy} />
      <EndOfNight state={state} act={act} busy={busy} />
      <TestTools act={act} busy={busy} players={state.leaderboard} />
    </section>
  );
}

/** End-of-night final standings: the overall top 3 on the TV until the admin closes it. */
function EndOfNight({ state, act, busy }: { state: PartyState; act: Act; busy: boolean }) {
  const anyPoints = state.leaderboard.some((p) => p.points > 0);
  if (state.finale) {
    return (
      <div className="adm-card adm-finale is-on">
        <h2 className="adm-test-title">The final standings are on the TV</h2>
        <p className="adm-test-hint">They stay up until you close them. Starting a new game closes them too.</p>
        <button className="btn adm-wide" disabled={busy} onClick={() => act(() => adminApi.setFinale(false), 'Back to the leaderboard')}>
          Back to the leaderboard
        </button>
      </div>
    );
  }
  return (
    <div className="adm-card adm-finale">
      <h2 className="adm-test-title">End of the night</h2>
      <p className="adm-test-hint">
        {anyPoints
          ? "Show tonight's overall top 3 on a big podium on the TV. It stays up until you close it."
          : 'Once someone has points, you can show the final top 3 on the TV here.'}
      </p>
      <button
        className="btn btn-gold adm-wide"
        disabled={busy || !anyPoints}
        onClick={() => act(() => adminApi.setFinale(true), 'Final standings are on the TV')}
      >
        Show final standings on TV
      </button>
    </div>
  );
}

/** Try out the TV effects before the party. Nothing here changes anyone's points. */
function TestTools({ act, busy, players }: { act: Act; busy: boolean; players: PartyState['leaderboard'] }) {
  const hasPlayers = players.length > 0;
  // Top 3 with points keep their special titles; only everyone else gets reshuffled.
  const shufflable = players.filter((p) => !(p.points > 0 && p.rank <= 3)).length;
  const shuffleMessage =
    shufflable === 0
      ? 'Nobody to shuffle yet: everyone is in the top 3, and they keep their special titles'
      : `${shufflable} ${shufflable === 1 ? 'player got a new title' : 'players got new titles'}${shufflable < players.length ? '. The top 3 keep their special ones' : ''}`;
  return (
    <div className="adm-card adm-test">
      <h2 className="adm-test-title">Test the TV</h2>
      <p className="adm-test-hint">These play on the TV right away. Nobody's points change.</p>
      <div className="adm-test-actions">
        <button className="btn btn-quiet" disabled={busy} onClick={() => act(() => adminApi.testSleigh(), 'Santa is on his way')}>
          Fly Santa now
        </button>
        <button
          className="btn btn-quiet"
          disabled={busy || !hasPlayers}
          onClick={() => act(() => adminApi.testCelebration(), 'Celebration playing on the TV')}
        >
          Preview celebration
        </button>
        <button className="btn btn-quiet" disabled={busy || !hasPlayers} onClick={() => act(() => adminApi.shuffleTitles(), shuffleMessage)}>
          Shuffle titles now
        </button>
      </div>
      {!hasPlayers && <p className="adm-test-hint">The celebration preview needs at least one player.</p>}
    </div>
  );
}

function StartGame({ act, busy }: { act: Act; busy: boolean }) {
  const [name, setName] = useState('');
  const trimmed = name.trim();
  return (
    <form
      className="adm-card adm-start"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!trimmed) return;
        if (await act(() => adminApi.startGame(trimmed), `${trimmed} started`)) setName('');
      }}
    >
      <label className="adm-label" htmlFor="game-name">
        Next game
      </label>
      <input
        id="game-name"
        className="input"
        placeholder="e.g. Ugly sweater contest"
        value={name}
        maxLength={60}
        autoComplete="off"
        enterKeyHint="go"
        onChange={(e) => setName(e.target.value)}
      />
      <button className="btn adm-wide" type="submit" disabled={busy || !trimmed}>
        Start game
      </button>
    </form>
  );
}

function LastWinner({ state, act, busy }: { state: PartyState; act: Act; busy: boolean }) {
  const [confirm, setConfirm] = useState(false);
  const w = state.lastWinner;
  if (!w) return <p className="adm-empty">No winners yet. Start the first game above.</p>;
  return (
    <div className="adm-card adm-last">
      <Ornament src={w.player.photoUrl} alt="" size={52} tone="gold" />
      <div className="adm-last-text">
        <span className="adm-row-name">{w.player.name}</span>
        <span className="adm-row-meta">
          Won the last game, {w.gameName}
          {w.placings.length > 1 && ` (with ${w.placings.slice(1).map((x) => x.player.name).join(' and ')} placing)`}
        </span>
      </div>
      <div className="adm-last-actions">
        <button
          className="btn btn-gold adm-small"
          disabled={busy}
          onClick={() => act(() => adminApi.replayResults(w.gameId), `${w.gameName} results playing on the TV`)}
        >
          Show results on TV again
        </button>
        <button className="btn btn-quiet adm-small" disabled={busy} onClick={() => setConfirm(true)}>
          Undo win
        </button>
      </div>
      {confirm && (
        <Confirm
          title={w.placings.length > 1 ? `Undo ${w.gameName} results?` : `Undo ${w.player.name}'s win?`}
          body={
            <>
              {w.placings.map((x) => `${x.player.name} loses ${x.points}`).join(', ')} points from <strong>{w.gameName}</strong>.
              You can set the results again in History.
            </>
          }
          action="Undo win"
          busy={busy}
          onConfirm={async () => {
            if (await act(() => adminApi.undoWinner(w.gameId), w.placings.length > 1 ? `Results of ${w.gameName} taken back` : `Win taken back from ${w.player.name}`)) setConfirm(false);
          }}
          onClose={() => setConfirm(false)}
        />
      )}
    </div>
  );
}
