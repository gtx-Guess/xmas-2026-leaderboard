import { useEffect, useState } from 'react';
import { api } from './api';

let cached: Promise<string | null> | null = null;
/** The PARTY_NAME setting from the server (e.g. "Smith"), or null when it isn't set. Fetched once. */
export function getPartyName() {
  cached ??= api.config().then(
    (c) => c.partyName,
    () => null,
  );
  return cached;
}

/**
 * The party name, `null` when there isn't one, or `undefined` while loading (render nothing yet, so the
 * generic heading never flashes before the real one).
 */
export function usePartyName() {
  const [name, setName] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    getPartyName().then((n) => {
      if (!live) return;
      setName(n);
      document.title = n ? `A ${n} Christmas` : 'Christmas Leaderboard';
    });
    return () => {
      live = false;
    };
  }, []);
  return name;
}
