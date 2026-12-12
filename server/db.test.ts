import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from './db.js';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-db-'));
}

describe('openDb', () => {
  it('creates the database file and photos dir inside the data dir', () => {
    const dir = tmpDir();
    const db = openDb(dir);
    expect(fs.existsSync(path.join(dir, 'party.db'))).toBe(true);
    expect(fs.existsSync(path.join(dir, 'photos'))).toBe(true);
    db.close();
  });

  it('keeps data across reopen (migrations are idempotent)', () => {
    const dir = tmpDir();
    const db1 = openDb(dir);
    db1.prepare("INSERT INTO players (id, name, photo_path, created_at) VALUES ('p1', 'Ann', 'p1.jpg', 1)").run();
    db1.close();
    const db2 = openDb(dir);
    expect(db2.prepare('SELECT name FROM players').all()).toEqual([{ name: 'Ann' }]);
    db2.close();
  });
});
