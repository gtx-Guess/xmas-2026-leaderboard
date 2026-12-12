import type { PlacedSticker } from './stickers';

/**
 * What this phone remembers about its guest (localStorage):
 * - xmas.playerId   the joined player
 * - xmas.editToken  private token the server wants before it lets this phone change the photo
 * - xmas.rawPhoto   the un-stickered 480px selfie (JPEG data URL), so stickers can be moved later
 * - xmas.stickers   { playerId, stickers } placed on that raw photo
 * Every write is best-effort: private mode or a full quota must never break joining or editing.
 */
export const PLAYER_KEY = 'xmas.playerId';
const TOKEN_KEY = 'xmas.editToken';
const RAW_KEY = 'xmas.rawPhoto';
const STICKERS_KEY = 'xmas.stickers';

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
function remove(...keys: string[]) {
  for (const k of keys) {
    try {
      localStorage.removeItem(k);
    } catch {
      /* nothing to clean up */
    }
  }
}

export const getPlayerId = () => get(PLAYER_KEY);

/** Remember a fresh join: id, edit token and what's needed to re-edit the photo. */
export function saveJoin(playerId: string, editToken: string, raw: string, stickers: PlacedSticker[]) {
  set(PLAYER_KEY, playerId);
  set(TOKEN_KEY, editToken);
  saveEditState(playerId, raw, stickers);
}

/** Forget everything about this guest (the admin removed them). */
export function forgetPlayer() {
  remove(PLAYER_KEY, TOKEN_KEY, RAW_KEY, STICKERS_KEY);
}

export function saveEditState(playerId: string, raw: string, stickers: PlacedSticker[]) {
  // Never leave a raw photo from an older edit paired with new stickers (or the other way round).
  if (!set(RAW_KEY, raw) || !set(STICKERS_KEY, JSON.stringify({ playerId, stickers }))) remove(RAW_KEY, STICKERS_KEY);
}

const isSticker = (s: unknown): s is PlacedSticker => {
  const o = s as PlacedSticker;
  return (
    !!o &&
    typeof o.key === 'number' &&
    typeof o.id === 'string' &&
    [o.x, o.y, o.size, o.rotation].every((n) => typeof n === 'number' && Number.isFinite(n))
  );
};

/** The saved raw photo + stickers for this player, or null if this phone doesn't have them. */
export function loadEditState(playerId: string, knownIds: Set<string>): { photo: string; stickers: PlacedSticker[] } | null {
  const photo = get(RAW_KEY);
  const json = get(STICKERS_KEY);
  if (!photo?.startsWith('data:image/') || !json) return null;
  try {
    const data = JSON.parse(json) as { playerId?: unknown; stickers?: unknown };
    if (data.playerId !== playerId || !Array.isArray(data.stickers)) return null;
    return { photo, stickers: data.stickers.filter((s): s is PlacedSticker => isSticker(s) && knownIds.has(s.id)) };
  } catch {
    return null;
  }
}

function randomToken(): string {
  // randomUUID needs a secure context; getRandomValues works on plain http too (e.g. a LAN address).
  if (typeof crypto.randomUUID === 'function') {
    try {
      return crypto.randomUUID();
    } catch {
      /* fall through */
    }
  }
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * The token to send with a photo edit. Guests who joined before tokens existed have none:
 * make one up and keep it; the server accepts the first token it sees for them.
 */
export function editToken(): string {
  const saved = get(TOKEN_KEY);
  if (saved) return saved;
  const fresh = randomToken();
  set(TOKEN_KEY, fresh);
  return fresh;
}
