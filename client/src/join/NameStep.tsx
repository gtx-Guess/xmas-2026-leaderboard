import { useState, type FormEvent } from 'react';
import { api, type LeaderboardEntry } from '../api';
import { StepHeader } from './StepHeader';

export const NAME_MAX = 24;

/** Step 3: name entry and join. */
export function NameStep({
  photo,
  name,
  setName,
  onBack,
  onJoined,
}: {
  photo: string;
  name: string;
  setName: (n: string) => void;
  onBack: () => void;
  onJoined: (p: LeaderboardEntry & { editToken: string }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const trimmed = name.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || busy) return;
    setBusy(true);
    setError('');
    try {
      onJoined(await api.join(trimmed, photo));
    } catch (err) {
      setError(err instanceof Error && err.message !== 'Failed to fetch' ? err.message : "Couldn't reach the party. Check your Wi-Fi.");
      setBusy(false);
    }
  };

  return (
    <section className="join-step">
      <StepHeader step={3} title="What's your name?" hint="This is how you'll show up on the leaderboard." onBack={busy ? undefined : onBack} />

      <img className="join-name-photo" src={photo} alt="Your decorated photo" />

      <form className="join-name-form" onSubmit={submit}>
        <label className="join-label" htmlFor="join-name">
          Your name
        </label>
        <input
          id="join-name"
          className="input join-name-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={NAME_MAX}
          autoFocus
          autoComplete="given-name"
          autoCapitalize="words"
          enterKeyHint="go"
          placeholder="e.g. Aunt Lilit"
          required
        />
        <p className="join-count" aria-hidden>
          {name.length}/{NAME_MAX}
        </p>
        {error && (
          <p className="error-text" role="alert">
            {error.replace(/[.!]?$/, '.')} Tap the button to try again.
          </p>
        )}
        <button className="btn btn-gold join-wide" type="submit" disabled={!trimmed || busy}>
          {busy ? 'Joining…' : error ? 'Try again' : 'Join the leaderboard'}
        </button>
      </form>
    </section>
  );
}
