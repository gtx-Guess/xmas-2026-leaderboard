import { useState } from 'react';
import { adminApi, type LeaderboardEntry } from '../api';
import { Ornament, toneForRank } from '../components/Ornament';
import { pointsLabel } from './PlayerPicker';

const STEP = 50;
import { Confirm, Sheet, type Act } from './Sheet';

export function PlayersTab({ players, act, busy }: { players: LeaderboardEntry[]; act: Act; busy: boolean }) {
  const [renaming, setRenaming] = useState<LeaderboardEntry | null>(null);
  const [removing, setRemoving] = useState<LeaderboardEntry | null>(null);
  // Alphabetical so duplicate joins sit next to each other.
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section className="adm-section">
      <p className="adm-count">{players.length === 1 ? '1 player' : `${players.length} players`}</p>
      {players.length === 0 && <p className="adm-empty">No one has joined yet.</p>}
      <ul className="adm-list adm-players">
        {sorted.map((p) => (
          <li key={p.id} className="adm-row">
            <Ornament src={p.photoUrl} alt="" size={48} tone={toneForRank(p.rank, p.points)} />
            <span className="adm-row-text">
              <span className="adm-row-name">{p.name}</span>
            </span>
            <span key={p.title} className="adm-row-title">
              {p.title}
            </span>
            <span className="adm-stepper">
              <button
                className="adm-step"
                disabled={busy || p.points < STEP}
                aria-label={`Take ${STEP} points from ${p.name}`}
                onClick={() => act(() => adminApi.adjustPoints(p.id, -STEP), `${p.name}: ${pointsLabel(p.points - STEP)}`)}
              >
                −{STEP}
              </button>
              <span className="adm-row-meta adm-step-count">{pointsLabel(p.points)}</span>
              <button
                className="adm-step"
                disabled={busy}
                aria-label={`Give ${p.name} ${STEP} points`}
                onClick={() => act(() => adminApi.adjustPoints(p.id, STEP), `${p.name}: ${pointsLabel(p.points + STEP)}`)}
              >
                +{STEP}
              </button>
            </span>
            <span className="adm-row-actions">
              <button className="btn btn-quiet adm-small" disabled={busy} onClick={() => setRenaming(p)}>
                Rename
              </button>
              <button className="btn btn-quiet adm-small adm-danger" disabled={busy} onClick={() => setRemoving(p)}>
                Remove
              </button>
            </span>
          </li>
        ))}
      </ul>

      {renaming && <RenameSheet player={renaming} act={act} busy={busy} onClose={() => setRenaming(null)} />}
      {removing && (
        <Confirm
          title={`Remove ${removing.name}?`}
          body="Their points are removed too. Past games still show their name in History."
          action="Remove"
          busy={busy}
          onConfirm={async () => {
            if (await act(() => adminApi.removePlayer(removing.id), `${removing.name} removed`)) setRemoving(null);
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}

function RenameSheet({ player, act, busy, onClose }: { player: LeaderboardEntry; act: Act; busy: boolean; onClose: () => void }) {
  const [name, setName] = useState(player.name);
  const trimmed = name.trim();
  return (
    <Sheet title={`Rename ${player.name}`} onClose={onClose} busy={busy} top>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!trimmed || trimmed === player.name) return onClose();
          if (await act(() => adminApi.renamePlayer(player.id, trimmed), `Renamed to ${trimmed}`)) onClose();
        }}
      >
        <input
          className="input"
          aria-label="New name"
          value={name}
          maxLength={24}
          autoFocus
          autoComplete="off"
          enterKeyHint="done"
          onFocus={(e) => e.target.select()}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="adm-sheet-actions">
          <button className="btn btn-gold" type="submit" disabled={busy || !trimmed}>
            {busy ? 'Working…' : 'Save name'}
          </button>
          <button className="btn btn-quiet" type="button" disabled={busy} onClick={onClose}>
            Back
          </button>
        </div>
      </form>
    </Sheet>
  );
}
