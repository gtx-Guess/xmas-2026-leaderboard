import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi, adminToken, ApiError, type HistoryEntry } from '../api';
import { useParty } from '../useParty';
import { GameTab } from './GameTab';
import { HistoryTab } from './HistoryTab';
import { PlayersTab } from './PlayersTab';
import type { Act } from './Sheet';
import './admin.css';

type Tab = 'game' | 'players' | 'history';
type Toast = { kind: 'ok' | 'error'; text: string; id: number };

export function AdminPage() {
  const [authed, setAuthed] = useState(() => !!adminToken.get());
  if (!authed) return <PinScreen onUnlocked={() => setAuthed(true)} />;
  return <AdminMain onLoggedOut={() => setAuthed(false)} />;
}

function PinScreen({ onUnlocked }: { onUnlocked: () => void }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <main className="adm-pin">
      <h1 className="adm-pin-title">Party admin</h1>
      <p className="adm-pin-sub">Enter the PIN to run the games. This phone will remember it.</p>
      <form
        className="adm-pin-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!pin || busy) return;
          setBusy(true);
          setError('');
          try {
            await adminApi.login(pin);
            onUnlocked();
          } catch (err) {
            setError(err instanceof ApiError && err.status === 401 ? 'Wrong PIN. Try again.' : messageOf(err));
            setPin('');
            setBusy(false);
          }
        }}
      >
        <input
          className="input adm-pin-input"
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="current-password"
          aria-label="PIN"
          placeholder="PIN"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-gold adm-wide" type="submit" disabled={busy || !pin}>
          {busy ? 'Checking…' : 'Unlock'}
        </button>
      </form>
    </main>
  );
}

function messageOf(err: unknown) {
  if (err instanceof ApiError) return err.message;
  return 'Could not reach the server. Check the Wi-Fi and try again.';
}

function AdminMain({ onLoggedOut }: { onLoggedOut: () => void }) {
  const { state, connected } = useParty();
  const [tab, setTab] = useState<Tab>('game');
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number>(undefined);

  const showToast = useCallback((kind: Toast['kind'], text: string) => {
    window.clearTimeout(toastTimer.current);
    setToast({ kind, text, id: Date.now() });
    toastTimer.current = window.setTimeout(() => setToast(null), kind === 'error' ? 6000 : 2800);
  }, []);

  const logout = useCallback(() => {
    adminToken.clear();
    onLoggedOut();
  }, [onLoggedOut]);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await adminApi.history());
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) logout();
    }
  }, [logout]);

  // Refetch history on load and whenever the live state changes (covers our own actions too).
  useEffect(() => {
    loadHistory();
  }, [state, loadHistory]);

  const act: Act = useCallback(
    async (fn, success) => {
      setBusy(true);
      try {
        await fn();
        if (success) showToast('ok', success);
        loadHistory();
        return true;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          logout();
          return false;
        }
        showToast('error', messageOf(err));
        loadHistory();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [showToast, loadHistory, logout],
  );

  const running = !!state?.currentGame;

  return (
    <div className="adm">
      <header className="adm-top">
        <h1 className="adm-title">Party admin</h1>
        {!connected && <span className="adm-reconnect">Reconnecting…</span>}
      </header>

      <main className="adm-body">
        {!state ? (
          <p className="adm-empty">Loading…</p>
        ) : tab === 'game' ? (
          <GameTab state={state} act={act} busy={busy} />
        ) : tab === 'players' ? (
          <PlayersTab players={state.leaderboard} act={act} busy={busy} />
        ) : (
          <HistoryTab history={history} players={state.leaderboard} act={act} busy={busy} />
        )}
      </main>

      {toast && (
        <div
          key={toast.id}
          className={`adm-toast adm-toast-${toast.kind}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          onClick={() => setToast(null)}
        >
          {toast.text}
        </div>
      )}

      <nav className="adm-tabs" aria-label="Sections">
        {(
          [
            ['game', 'Game'],
            ['players', 'Players'],
            ['history', 'History'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            className={`adm-tab${tab === id ? ' is-active' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => {
              setTab(id);
              window.scrollTo(0, 0);
            }}
          >
            {id === 'game' && running && <span className="adm-live-dot" title="Game running" />}
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
