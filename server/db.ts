import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type DB = Database.Database;

const MIGRATIONS: string[] = [
  `CREATE TABLE players (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     photo_path TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     removed INTEGER NOT NULL DEFAULT 0
   );
   CREATE TABLE games (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('running', 'finished', 'cancelled')),
     winner_player_id TEXT REFERENCES players(id),
     started_at INTEGER NOT NULL,
     ended_at INTEGER
   );
   CREATE UNIQUE INDEX one_running_game ON games(status) WHERE status = 'running';`,
  // Manual win adjustments by the admin, added on top of wins from games.
  `ALTER TABLE players ADD COLUMN win_adjustment INTEGER NOT NULL DEFAULT 0;`,
  // Points: a game can have 2nd and 3rd places; manual adjustments are in points (1 old win = 100 points).
  `ALTER TABLE games ADD COLUMN second_player_id TEXT REFERENCES players(id);
   ALTER TABLE games ADD COLUMN third_player_id TEXT REFERENCES players(id);
   ALTER TABLE players RENAME COLUMN win_adjustment TO points_adjustment;
   UPDATE players SET points_adjustment = points_adjustment * 100;`,
  // Guests can replace their own photo; only a hash of their private edit token is kept.
  `ALTER TABLE players ADD COLUMN edit_token_hash TEXT;`,
  // Festive title shown under each name (see titles.ts); reshuffled every few minutes.
  `ALTER TABLE players ADD COLUMN title TEXT;`,
];

export function photosDir(dataDir: string) {
  return path.join(dataDir, 'photos');
}

/** Opens (creating if needed) the party database in dataDir and applies pending migrations. */
export function openDb(dataDir: string): DB {
  fs.mkdirSync(photosDir(dataDir), { recursive: true });
  const db = new Database(path.join(dataDir, 'party.db'));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  const version = db.pragma('user_version', { simple: true }) as number;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
  return db;
}
