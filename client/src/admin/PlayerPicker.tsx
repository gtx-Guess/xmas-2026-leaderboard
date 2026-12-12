import { useMemo, useState } from 'react';
import { adminApi, type LeaderboardEntry } from '../api';
import { Ornament, type OrnamentTone } from '../components/Ornament';
import { Sheet, type Act } from './Sheet';

const byName = (a: LeaderboardEntry, b: LeaderboardEntry) => a.name.localeCompare(b.name);

const PLACE_NAMES = ['1st', '2nd', '3rd'] as const;
const PLACE_TONES: OrnamentTone[] = ['gold', 'silver', 'bronze'];
/** Mirrors the server: a lone winner gets 100; with 2nd (and 3rd) place it's 150 / 100 / 50. */
const pointsFor = (index: number, count: number) => (index === 0 ? (count === 1 ? 100 : 150) : index === 1 ? 100 : 50);

/**
 * Pick a game's results: tap who came 1st, then optionally 2nd and 3rd, then "Show results".
 * Saving ends the game and plays the podium on the TV. A lone winner gets 100; with 2nd/3rd it's 150 / 100 / 50.
 */
export function PlayerPicker({
  gameId,
  gameName,
  players,
  act,
  busy,
  onDone,
  onBack,
}: {
  gameId: number;
  gameName: string;
  players: LeaderboardEntry[];
  act: Act;
  busy: boolean;
  onDone?: () => void;
  /** Shows a "Back" button that leaves results without saving. */
  onBack?: () => void;
}) {
  const [query, setQuery] = useState('');
  /** Players placed so far, 1st first. */
  const [placed, setPlaced] = useState<LeaderboardEntry[]>([]);
  const [reviewing, setReviewing] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return players
      .filter((p) => !placed.some((x) => x.id === p.id))
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .sort(byName);
  }, [players, query, placed]);

  const reset = () => {
    setPlaced([]);
    setReviewing(false);
    setQuery('');
  };

  const tap = (p: LeaderboardEntry) => {
    const next = [...placed, p];
    setPlaced(next);
    setQuery('');
    if (next.length === 3) setReviewing(true);
  };

  const save = async () => {
    const summary =
      placed.length === 1
        ? `${placed[0].name} won ${gameName}`
        : `Saved ${gameName}: ${placed.map((p, i) => `${PLACE_NAMES[i]} ${p.name}`).join(', ')}`;
    const ok = await act(() => adminApi.pickWinners(gameId, placed.map((p) => p.id)), summary);
    if (ok) {
      reset();
      onDone?.();
    }
  };

  const nextPlace = placed.length; // 0 = picking 1st, 1 = 2nd, 2 = 3rd, 3 = done
  const prompt =
    nextPlace === 0
      ? 'Tap who came 1st.'
      : nextPlace < 3
        ? `Tap who came ${PLACE_NAMES[nextPlace]}, or show the results now.`
        : 'All three places picked.';

  return (
    <div className="adm-picker">
      <div className="adm-podium-bar" role="status">
        <ol className="adm-podium-slots" aria-label="Results so far">
          {PLACE_NAMES.map((place, i) => (
            <li key={place} className={`adm-slot adm-slot-${PLACE_TONES[i]}${placed[i] ? ' is-filled' : ''}`}>
              <span className="adm-slot-place">{place}</span>
              <span className="adm-slot-name">{placed[i]?.name ?? (i === nextPlace ? 'Tap a player' : '—')}</span>
            </li>
          ))}
        </ol>
        <p className="adm-podium-prompt">{prompt}</p>
        <div className="adm-podium-actions">
          <button className="btn btn-gold" disabled={busy || placed.length === 0} onClick={() => setReviewing(true)}>
            Show results
          </button>
          {placed.length > 0 ? (
            <button className="btn btn-quiet adm-small" disabled={busy} onClick={reset}>
              Start over
            </button>
          ) : (
            onBack && (
              <button className="btn btn-quiet adm-small" disabled={busy} onClick={onBack}>
                Back
              </button>
            )
          )}
        </div>
      </div>
      <input
        className="input adm-search"
        type="search"
        placeholder="Search players"
        aria-label="Search players"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        enterKeyHint="search"
      />
      {players.length === 0 ? (
        <p className="adm-empty">No one has joined yet.</p>
      ) : shown.length === 0 ? (
        <p className="adm-empty">{query.trim() ? `No one called “${query.trim()}”.` : 'Everyone is placed.'}</p>
      ) : (
        <ul className="adm-list">
          {shown.map((p) => (
            <li key={p.id}>
              <button
                className="adm-row adm-row-tap"
                disabled={busy || nextPlace >= 3}
                onClick={() => tap(p)}
                aria-label={nextPlace < 3 ? `${p.name} came ${PLACE_NAMES[nextPlace]}` : p.name}
              >
                <Ornament src={p.photoUrl} alt="" size={48} />
                <span className="adm-row-name">{p.name}</span>
                <span className="adm-row-meta">{pointsLabel(p.points)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {reviewing && placed.length > 0 && (
        <Sheet title={`Show ${gameName} results?`} onClose={() => setReviewing(false)} busy={busy}>
          <ol className="adm-review">
            {placed.map((p, i) => (
              <li key={p.id}>
                <Ornament src={p.photoUrl} alt="" size={48} tone={PLACE_TONES[i]} />
                <span className="adm-review-place">{PLACE_NAMES[i]}</span>
                <span className="adm-row-name">{p.name}</span>
                <span className="adm-review-points">+{pointsFor(i, placed.length)}</span>
              </li>
            ))}
          </ol>
          <p className="adm-sheet-body">This ends {gameName} and plays the podium on the TV.</p>
          <div className="adm-sheet-actions">
            <button className="btn btn-gold" disabled={busy} onClick={save} autoFocus>
              {busy ? 'Working…' : 'Show results on TV'}
            </button>
            <button className="btn btn-quiet" disabled={busy} onClick={() => setReviewing(false)}>
              {placed.length < 3 ? 'Add another place' : 'Back'}
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

export function pointsLabel(n: number) {
  return n === 1 ? '1 point' : `${n} points`;
}
