import type { CurrentGame, HistoryEntry, LastWinner, LeaderboardEntry, PartyState, Placing } from '../../server/types';

export type { CurrentGame, HistoryEntry, LastWinner, LeaderboardEntry, PartyState, Placing };

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

const ADMIN_TOKEN_KEY = 'xmas.adminToken';
export const adminToken = {
  get: () => localStorage.getItem(ADMIN_TOKEN_KEY),
  set: (t: string) => localStorage.setItem(ADMIN_TOKEN_KEY, t),
  clear: () => localStorage.removeItem(ADMIN_TOKEN_KEY),
};

async function call<T>(method: string, url: string, body?: unknown, admin = false): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (admin) headers.Authorization = `Bearer ${adminToken.get() ?? ''}`;
  const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
  return data as T;
}

/** Guest-facing calls. */
export const api = {
  state: () => call<PartyState>('GET', '/api/state'),
  /** photo is a `data:image/jpeg;base64,...` URL. editToken is private: keep it on this phone to edit the photo later. */
  join: (name: string, photo: string) =>
    call<LeaderboardEntry & { editToken: string }>('POST', '/api/players', { name, photo }),
  /** Replace this guest's photo. 403 ApiError if the token is wrong. */
  updatePhoto: (id: string, token: string, photo: string) =>
    call<LeaderboardEntry>('PUT', `/api/players/${encodeURIComponent(id)}/photo`, { token, photo }),
  player: (id: string) => call<LeaderboardEntry>('GET', `/api/players/${encodeURIComponent(id)}`),
  config: () => call<{ joinUrl: string; partyName: string | null }>('GET', '/api/config'),
};

/** Admin calls; a 401 ApiError means the saved token is wrong (send them back to the PIN screen). */
export const adminApi = {
  login: async (pin: string) => adminToken.set((await call<{ token: string }>('POST', '/api/admin/login', { pin })).token),
  history: () => call<HistoryEntry[]>('GET', '/api/admin/history', undefined, true),
  startGame: (name: string) => call<CurrentGame>('POST', '/api/admin/games', { name }, true),
  /** playerIds = [1st] or [1st, 2nd] or [1st, 2nd, 3rd]. */
  pickWinners: (gameId: number, playerIds: string[]) =>
    call<LastWinner>('POST', `/api/admin/games/${gameId}/winner`, { playerIds }, true),
  cancelGame: (gameId: number) => call('POST', `/api/admin/games/${gameId}/cancel`, {}, true),
  undoWinner: (gameId: number) => call('DELETE', `/api/admin/games/${gameId}/winner`, undefined, true),
  renamePlayer: (id: string, name: string) => call('PATCH', `/api/admin/players/${id}`, { name }, true),
  /** delta in steps of 50 points. */
  adjustPoints: (id: string, delta: number) =>
    call<LeaderboardEntry>('POST', `/api/admin/players/${id}/adjust`, { delta }, true),
  /** Test tools: fly Santa across the TV now / show a sample winner celebration (no score changes). */
  testSleigh: () => call('POST', '/api/admin/test/sleigh', {}, true),
  testCelebration: () => call('POST', '/api/admin/test/celebration', {}, true),
  shuffleTitles: () => call('POST', '/api/admin/test/titles', {}, true),
  setFinale: (show: boolean) => call('POST', '/api/admin/finale', { show }, true),
  replayResults: (gameId: number) => call('POST', `/api/admin/games/${gameId}/replay`, {}, true),
  removePlayer: (id: string) => call('DELETE', `/api/admin/players/${id}`, undefined, true),
};

/** QR code image (SVG) for the public /join URL. */
export const QR_SRC = '/api/qr.svg';
