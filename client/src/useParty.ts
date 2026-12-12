import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { LastWinner, PartyState } from './api';

let socket: Socket | null = null;
function getSocket() {
  // Socket.IO reconnects automatically (with backoff) after Wi-Fi blips; the server re-sends state on each connect.
  socket ??= io();
  return socket;
}

/**
 * Live party state. `connected` is false while the socket is down (show a small "reconnecting" hint).
 * `onWinner` fires once each time the admin picks a winner.
 */
export function useParty(
  onWinner?: (w: LastWinner) => void,
  onWinnerUndone?: (gameId: number) => void,
  onSleigh?: () => void,
) {
  const [state, setState] = useState<PartyState | null>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = getSocket();
    const onState = (st: PartyState) => setState(st);
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    s.on('state', onState);
    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    setConnected(s.connected);
    if (s.connected) fetch('/api/state').then((r) => r.json()).then(onState, () => {});
    return () => {
      s.off('state', onState);
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
    };
  }, []);

  useEffect(() => {
    if (!onWinner) return;
    const s = getSocket();
    s.on('winner', onWinner);
    return () => {
      s.off('winner', onWinner);
    };
  }, [onWinner]);

  useEffect(() => {
    if (!onWinnerUndone) return;
    const s = getSocket();
    const handler = ({ gameId }: { gameId: number }) => onWinnerUndone(gameId);
    s.on('winnerUndone', handler);
    return () => {
      s.off('winnerUndone', handler);
    };
  }, [onWinnerUndone]);

  useEffect(() => {
    if (!onSleigh) return;
    const s = getSocket();
    s.on('sleigh', onSleigh);
    return () => {
      s.off('sleigh', onSleigh);
    };
  }, [onSleigh]);

  return { state, connected };
}
