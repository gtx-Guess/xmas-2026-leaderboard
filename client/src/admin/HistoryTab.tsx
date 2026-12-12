import { useState } from 'react';
import { adminApi, type HistoryEntry, type LeaderboardEntry } from '../api';
import { PlayerPicker } from './PlayerPicker';
import { Confirm, Sheet, type Act } from './Sheet';

const time = (ts: number | null) =>
  ts ? new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';

export function HistoryTab({
  history,
  players,
  act,
  busy,
}: {
  history: HistoryEntry[] | null;
  players: LeaderboardEntry[];
  act: Act;
  busy: boolean;
}) {
  const [undoing, setUndoing] = useState<HistoryEntry | null>(null);
  const [settingFor, setSettingFor] = useState<HistoryEntry | null>(null);

  if (!history) return <p className="adm-empty">Loading games…</p>;
  // Newest first (server order); the running game lives on the Game tab.
  const done = history.filter((g) => g.status !== 'running');
  if (done.length === 0) return <p className="adm-empty">No finished games yet.</p>;

  return (
    <section className="adm-section">
      <ul className="adm-list">
        {done.map((g) => (
          <li key={g.id} className={`adm-row adm-game adm-game-${g.status}`}>
            <span className="adm-row-text">
              <span className="adm-row-name">{g.name}</span>
              <span className="adm-row-meta">
                {g.status === 'cancelled' ? (
                  'Cancelled'
                ) : g.placings.length === 1 ? (
                  <>
                    Won by <span className="adm-winner">{g.placings[0].name}</span> (+{g.placings[0].points})
                  </>
                ) : g.placings.length > 1 ? (
                  g.placings.map((x, i) => (
                    <span key={x.place} className="adm-nowrap">
                      {i > 0 && ', '}
                      {['1st', '2nd', '3rd'][x.place - 1]} <span className={x.place === 1 ? 'adm-winner' : undefined}>{x.name}</span>
                    </span>
                  ))
                ) : (
                  'No winner'
                )}
                {g.endedAt ? <span className="adm-nowrap"> · {time(g.endedAt)}</span> : null}
              </span>
            </span>
            {g.status === 'finished' &&
              (g.winner ? (
                <button className="btn btn-quiet adm-small" disabled={busy} onClick={() => setUndoing(g)}>
                  Undo win
                </button>
              ) : (
                <button className="btn btn-gold adm-small" disabled={busy} onClick={() => setSettingFor(g)}>
                  Set winner
                </button>
              ))}
          </li>
        ))}
      </ul>

      {undoing?.winner && (
        <Confirm
          title={undoing.placings.length > 1 ? `Undo ${undoing.name} results?` : `Undo ${undoing.winner.name}'s win?`}
          body={
            <>
              {undoing.placings.map((x) => `${x.name} loses ${x.points}`).join(', ')} points from <strong>{undoing.name}</strong>.
              You can set the results again afterwards.
            </>
          }
          action="Undo win"
          busy={busy}
          onConfirm={async () => {
            const g = undoing;
            if (await act(() => adminApi.undoWinner(g.id), g.placings.length > 1 ? `Results of ${g.name} taken back` : `Win taken back from ${g.winner!.name}`)) setUndoing(null);
          }}
          onClose={() => setUndoing(null)}
        />
      )}

      {settingFor && (
        <Sheet title={`Who won ${settingFor.name}?`} onClose={() => setSettingFor(null)} busy={busy}>
          <div className="adm-sheet-scroll">
            <PlayerPicker
              gameId={settingFor.id}
              gameName={settingFor.name}
              players={players}
              act={act}
              busy={busy}
              onDone={() => setSettingFor(null)}
            />
          </div>
          <div className="adm-sheet-actions">
            <button className="btn btn-quiet" disabled={busy} onClick={() => setSettingFor(null)}>
              Back
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
