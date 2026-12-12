import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from './db.js';
import { photosDir } from './db.js';
import { SPECIAL_TITLES, TITLES } from './titles.js';
import type { CurrentGame, HistoryEntry, LastWinner, LeaderboardEntry, PartyState, Placing } from './types.js';

export class PartyError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const MAX_NAME = 24;
const MAX_GAME_NAME = 60;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

function cleanName(raw: unknown, max: number, what: string) {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, max).trim();
  if (!name) throw new PartyError(`Please enter a ${what}`);
  return name;
}

const photoUrl = (photoPath: string) => `/photos/${photoPath}`;
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export const POINTS_STEP = 50;
/** Points for each place: a lone winner gets 100; with a 2nd (and 3rd) place it's 150 / 100 / 50. */
export function pointsFor(place: 1 | 2 | 3, placesInGame: number) {
  if (place === 1) return placesInGame === 1 ? 100 : 150;
  return place === 2 ? 100 : 50;
}

/** One row per (player, points) earned in finished games. */
const AWARDS_SQL = `
  SELECT winner_player_id AS pid, CASE WHEN second_player_id IS NULL THEN 100 ELSE 150 END AS pts, 1 AS first
    FROM games WHERE status = 'finished' AND winner_player_id IS NOT NULL
  UNION ALL
  SELECT second_player_id, 100, 0 FROM games WHERE status = 'finished' AND second_player_id IS NOT NULL
  UNION ALL
  SELECT third_player_id, 50, 0 FROM games WHERE status = 'finished' AND third_player_id IS NOT NULL`;

/**
 * The whole party domain: players, games, scoring. Wins are computed from finished games,
 * so undoing a winner is just clearing it.
 */
export function createParty(db: DB, dataDir: string, now: () => number = Date.now) {
  const photos = photosDir(dataDir);

  function getPlayer(id: string): LeaderboardEntry | null {
    return getState().leaderboard.find((p) => p.id === id) ?? null;
  }

  function leaderboard(): LeaderboardEntry[] {
    const rows = db
      .prepare(
        `WITH awards AS (${AWARDS_SQL})
         SELECT p.id, p.name, p.photo_path, p.title,
                MAX(0, COALESCE(SUM(a.pts), 0) + p.points_adjustment) AS points,
                COALESCE(SUM(a.first), 0) AS wins
           FROM players p
           LEFT JOIN awards a ON a.pid = p.id
          WHERE p.removed = 0
          GROUP BY p.id
          ORDER BY points DESC, p.created_at ASC, p.rowid ASC`,
      )
      .all() as { id: string; name: string; photo_path: string; title: string | null; points: number; wins: number }[];
    let rank = 0;
    const specialUsed: Record<number, number> = {};
    return rows.map((r, i) => {
      if (i === 0 || r.points !== rows[i - 1].points) rank = i + 1;
      let title = r.title ?? '';
      // Top 3 with points get a special title; tied players take the next one from their rank's list.
      if (r.points > 0 && rank <= 3) {
        const pool = SPECIAL_TITLES[rank as 1 | 2 | 3];
        const k = specialUsed[rank] ?? 0;
        if (k < pool.length) title = pool[k];
        specialUsed[rank] = k + 1;
      }
      return { id: r.id, name: r.name, photoUrl: photoUrl(r.photo_path), points: r.points, wins: r.wins, rank, title };
    });
  }

  function activeTitles(): { id: string; title: string | null }[] {
    return db.prepare('SELECT id, title FROM players WHERE removed = 0 ORDER BY created_at').all() as {
      id: string;
      title: string | null;
    }[];
  }

  const shuffled = <T,>(xs: readonly T[]) => {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  /** A random regular title nobody else has right now (and not `avoid`). */
  function freeTitle(taken: Set<string>, avoid?: string | null): string {
    const free = shuffled(TITLES).find((t) => !taken.has(t) && t !== avoid);
    if (free) return free;
    // More than ~120 players: reuse titles with a numeral so they stay unique.
    for (let n = 2; ; n++) {
      const t = shuffled(TITLES).map((x) => `${x} ${n}`).find((x) => !taken.has(x) && x !== avoid);
      if (t) return t;
    }
  }

  /** Gives everyone a new random title: all different, and nobody keeps their previous one. */
  function rotateTitles() {
    const taken = new Set<string>();
    const set = db.prepare('UPDATE players SET title = ? WHERE id = ?');
    db.transaction(() => {
      for (const p of shuffled(activeTitles())) {
        const t = freeTitle(taken, p.title);
        taken.add(t);
        set.run(t, p.id);
      }
    })();
  }

  // Players from before titles existed get one now.
  {
    const all = activeTitles();
    const taken = new Set(all.map((p) => p.title).filter((t): t is string => !!t));
    for (const p of all.filter((x) => !x.title)) {
      const t = freeTitle(taken);
      taken.add(t);
      db.prepare('UPDATE players SET title = ? WHERE id = ?').run(t, p.id);
    }
  }

  /** Points a player has earned from games alone (before manual adjustments). */
  function gamePoints(playerId: string): number {
    const r = db.prepare(`WITH awards AS (${AWARDS_SQL}) SELECT COALESCE(SUM(pts), 0) AS n FROM awards WHERE pid = ?`).get(playerId) as {
      n: number;
    };
    return r.n;
  }

  function currentGame(): CurrentGame | null {
    const g = db.prepare(`SELECT id, name, started_at FROM games WHERE status = 'running'`).get() as
      | { id: number; name: string; started_at: number }
      | undefined;
    return g ? { id: g.id, name: g.name, startedAt: g.started_at } : null;
  }

  type PlacedGame = {
    id: number;
    name: string;
    ended_at: number;
    winner_player_id: string | null;
    second_player_id: string | null;
    third_player_id: string | null;
  };

  function placingsOf(g: PlacedGame, includeRemoved: boolean) {
    const ids = [g.winner_player_id, g.second_player_id, g.third_player_id];
    const count = ids.filter(Boolean).length;
    const out: (Placing & { removed: boolean })[] = [];
    ids.forEach((id, i) => {
      if (!id) return;
      const p = db.prepare('SELECT id, name, photo_path, removed FROM players WHERE id = ?').get(id) as
        | { id: string; name: string; photo_path: string; removed: number }
        | undefined;
      if (!p || (p.removed && !includeRemoved)) return;
      const place = (i + 1) as 1 | 2 | 3;
      out.push({ place, points: pointsFor(place, count), player: { id: p.id, name: p.name, photoUrl: photoUrl(p.photo_path) }, removed: !!p.removed });
    });
    return out;
  }

  function winnerQuery(where: string, ...params: unknown[]): LastWinner | null {
    const g = db
      .prepare(
        `SELECT g.id, g.name, g.ended_at, g.winner_player_id, g.second_player_id, g.third_player_id
           FROM games g JOIN players p ON p.id = g.winner_player_id AND p.removed = 0
          WHERE g.status = 'finished' ${where}
          ORDER BY g.ended_at DESC, g.id DESC LIMIT 1`,
      )
      .get(...params) as PlacedGame | undefined;
    if (!g) return null;
    const placings = placingsOf(g, false).map(({ removed: _removed, ...rest }) => rest);
    return { gameId: g.id, gameName: g.name, endedAt: g.ended_at, player: placings[0].player, placings };
  }

  const lastWinner = () => winnerQuery('');

  /** A finished game's results, for showing them on the TV again. */
  function gameResults(gameId: number | string): LastWinner {
    const r = winnerQuery('AND g.id = ?', Number(gameId));
    if (!r) throw new PartyError('That game has no results to show', 404);
    return r;
  }

  /** End-of-night final standings on the TV. Kept in memory: a server restart turns it off. */
  let finale = false;

  function getState(): PartyState {
    return { currentGame: currentGame(), leaderboard: leaderboard(), lastWinner: lastWinner(), finale };
  }

  function setFinale(show: boolean) {
    if (show) {
      if (currentGame()) throw new PartyError('Finish or cancel the running game first', 409);
      if (!leaderboard().some((p) => p.points > 0)) throw new PartyError('Nobody has points yet. Play a game first.');
    }
    finale = show;
  }

  function checkPhoto(photo: Buffer) {
    const isJpeg = photo.length > 4 && photo[0] === 0xff && photo[1] === 0xd8 && photo[2] === 0xff;
    if (!isJpeg || photo.length > MAX_PHOTO_BYTES) throw new PartyError('That photo did not upload properly');
  }

  /** Adds a player. editToken is returned only here: the guest's phone keeps it to edit their photo later. */
  function join(rawName: unknown, photo: Buffer): LeaderboardEntry & { editToken: string } {
    const name = cleanName(rawName, MAX_NAME, 'name');
    checkPhoto(photo);
    const id = crypto.randomUUID();
    const editToken = crypto.randomBytes(18).toString('base64url');
    fs.writeFileSync(path.join(photos, `${id}.jpg`), photo);
    const taken = new Set(activeTitles().map((p) => p.title).filter((t): t is string => !!t));
    db.prepare(
      'INSERT INTO players (id, name, photo_path, created_at, edit_token_hash, title) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(id, name, `${id}.jpg`, now(), hashToken(editToken), freeTitle(taken));
    return { ...getPlayer(id)!, editToken };
  }

  /**
   * Replaces a guest's photo. Needs the edit token from joining. Players who joined before edit tokens
   * existed have none yet: their first edit sets it.
   */
  function updatePhoto(playerId: unknown, token: unknown, photo: Buffer): LeaderboardEntry {
    const id = String(playerId ?? '');
    const row = db.prepare('SELECT edit_token_hash FROM players WHERE id = ? AND removed = 0').get(id) as
      | { edit_token_hash: string | null }
      | undefined;
    if (!row) throw new PartyError('Player not found', 404);
    const t = String(token ?? '');
    if (!t || (row.edit_token_hash !== null && row.edit_token_hash !== hashToken(t))) {
      throw new PartyError('Not allowed to change this photo', 403);
    }
    checkPhoto(photo);
    // A new file name each time, so phones and the TV never show a cached old photo.
    const file = `${id}-${now()}.jpg`;
    fs.writeFileSync(path.join(photos, file), photo);
    db.prepare('UPDATE players SET photo_path = ?, edit_token_hash = ? WHERE id = ?').run(file, hashToken(t), id);
    return getPlayer(id)!;
  }

  type GameRow = { id: number; name: string; status: HistoryEntry['status']; winner_player_id: string | null };

  function game(id: unknown): GameRow {
    const g = db.prepare('SELECT id, name, status, winner_player_id FROM games WHERE id = ?').get(Number(id)) as
      | GameRow
      | undefined;
    if (!g) throw new PartyError('Game not found', 404);
    return g;
  }

  function activePlayer(id: unknown) {
    const p = db.prepare('SELECT id FROM players WHERE id = ? AND removed = 0').get(String(id ?? ''));
    if (!p) throw new PartyError('Player not found', 404);
  }

  function startGame(rawName: unknown): CurrentGame {
    const name = cleanName(rawName, MAX_GAME_NAME, 'game name');
    if (currentGame()) throw new PartyError('A game is already running. End or cancel it first.', 409);
    db.prepare(`INSERT INTO games (name, status, started_at) VALUES (?, 'running', ?)`).run(name, now());
    finale = false;
    return currentGame()!;
  }

  /**
   * Ends a running game with its placings: [1st] or [1st, 2nd] or [1st, 2nd, 3rd].
   * Also sets the placings of a finished game whose winner was undone.
   */
  function pickWinners(gameId: unknown, playerIds: unknown) {
    const g = game(gameId);
    const ids = Array.isArray(playerIds) ? playerIds.map((x) => String(x ?? '')) : [];
    if (ids.length === 0) throw new PartyError('Pick a winner');
    if (ids.length > 3) throw new PartyError('Only 1st, 2nd and 3rd place (3 players) can score');
    if (new Set(ids).size !== ids.length) throw new PartyError("The same player can't be placed twice");
    ids.forEach(activePlayer);
    if (g.status === 'cancelled') throw new PartyError('That game was cancelled', 409);
    if (g.status === 'finished' && g.winner_player_id) throw new PartyError('That game already has a winner', 409);
    db.prepare(
      `UPDATE games SET status = 'finished', winner_player_id = ?, second_player_id = ?, third_player_id = ?,
                        ended_at = COALESCE(ended_at, ?)
        WHERE id = ?`,
    ).run(ids[0], ids[1] ?? null, ids[2] ?? null, now(), g.id);
    return winnerQuery('AND g.id = ?', g.id)!;
  }

  function cancelGame(gameId: unknown) {
    const g = game(gameId);
    if (g.status !== 'running') throw new PartyError('That game is not running', 409);
    db.prepare(`UPDATE games SET status = 'cancelled', ended_at = ? WHERE id = ?`).run(now(), g.id);
  }

  function undoWinner(gameId: unknown) {
    const g = game(gameId);
    if (g.status !== 'finished' || !g.winner_player_id) throw new PartyError('That game has no winner to undo', 409);
    const placed = db
      .prepare('SELECT winner_player_id, second_player_id, third_player_id FROM games WHERE id = ?')
      .get(g.id) as Record<string, string | null>;
    db.transaction(() => {
      db.prepare('UPDATE games SET winner_player_id = NULL, second_player_id = NULL, third_player_id = NULL WHERE id = ?').run(g.id);
      // Don't leave a negative manual adjustment that would silently eat a player's next points.
      for (const id of Object.values(placed)) {
        if (!id) continue;
        db.prepare('UPDATE players SET points_adjustment = MAX(points_adjustment, ?) WHERE id = ?').run(-gamePoints(id), id);
      }
    })();
  }

  function renamePlayer(playerId: unknown, rawName: unknown) {
    activePlayer(playerId);
    db.prepare('UPDATE players SET name = ? WHERE id = ?').run(cleanName(rawName, MAX_NAME, 'name'), String(playerId));
  }

  /** Admin adds (delta > 0) or takes away (delta < 0) points by hand, in steps of 50, on top of game points. */
  function adjustPoints(playerId: unknown, delta: unknown) {
    activePlayer(playerId);
    const id = String(playerId);
    const d = Number(delta);
    if (!Number.isInteger(d) || d === 0 || d % POINTS_STEP !== 0) throw new PartyError(`Adjust in steps of ${POINTS_STEP} points`);
    const current = getPlayer(id)!.points;
    if (current + d < 0) throw new PartyError("Points can't go below zero");
    // Re-base on the displayed total so an earlier clamp at zero never leaves hidden negative credit.
    db.prepare('UPDATE players SET points_adjustment = ? WHERE id = ?').run(current + d - gamePoints(id), id);
  }

  function removePlayer(playerId: unknown) {
    activePlayer(playerId);
    db.prepare('UPDATE players SET removed = 1 WHERE id = ?').run(String(playerId));
  }

  function history(): HistoryEntry[] {
    const rows = db
      .prepare(
        `SELECT id, name, status, started_at, ended_at, winner_player_id, second_player_id, third_player_id
           FROM games ORDER BY started_at DESC, id DESC`,
      )
      .all() as (PlacedGame & { status: HistoryEntry['status']; started_at: number })[];
    return rows.map((r) => {
      const placings = placingsOf(r, true).map((x) => ({ place: x.place, id: x.player.id, name: x.player.name, points: x.points }));
      const first = placings.find((x) => x.place === 1);
      return {
        id: r.id,
        name: r.name,
        status: r.status,
        startedAt: r.started_at,
        endedAt: r.ended_at,
        winner: first ? { id: first.id, name: first.name } : null,
        placings,
      };
    });
  }

  return {
    getState,
    getPlayer,
    join,
    updatePhoto,
    rotateTitles,
    gameResults,
    setFinale,
    history,
    startGame,
    pickWinners,
    cancelGame,
    undoWinner,
    renamePlayer,
    adjustPoints,
    removePlayer,
  };
}

export type Party = ReturnType<typeof createParty>;
export { MAX_GAME_NAME, cleanName };
export type { HistoryEntry };
