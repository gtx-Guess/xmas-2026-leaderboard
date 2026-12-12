import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from './db.js';
import { createParty, type Party } from './party.js';
import { SPECIAL_TITLES, TITLES } from './titles.js';

export const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]);

let party: Party;
let dataDir: string;
let clock: number;

beforeEach(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-party-'));
  clock = 1000;
  party = createParty(openDb(dataDir), dataDir, () => ++clock);
});

describe('joining', () => {
  it('a joined player appears on the leaderboard with 0 wins and their photo saved', () => {
    const p = party.join('Ann', JPEG);
    const { leaderboard } = party.getState();
    expect(leaderboard).toEqual([
      { id: p.id, name: 'Ann', photoUrl: `/photos/${p.id}.jpg`, points: 0, wins: 0, rank: 1, title: expect.any(String) },
    ]);
    expect(fs.readFileSync(path.join(dataDir, 'photos', `${p.id}.jpg`))).toEqual(JPEG);
  });

  it('rejects an empty name and a non-JPEG photo', () => {
    expect(() => party.join('   ', JPEG)).toThrow(/name/i);
    expect(() => party.join('Ann', Buffer.from('not a jpeg'))).toThrow(/photo/i);
  });

  it('trims names and caps them at 24 characters', () => {
    const p = party.join('  Uncle Bartholomew the Magnificent  ', JPEG);
    expect(p.name).toBe('Uncle Bartholomew the Ma');
  });

  it('with no wins yet, players are listed in join order', () => {
    party.join('Zed', JPEG);
    party.join('Amy', JPEG);
    expect(party.getState().leaderboard.map((p) => p.name)).toEqual(['Zed', 'Amy']);
  });

  it('looks up a player by id, and returns null for an unknown id', () => {
    const p = party.join('Ann', JPEG);
    expect(party.getPlayer(p.id)?.name).toBe('Ann');
    expect(party.getPlayer('nope')).toBeNull();
  });

  it('starts with no current game and no last winner', () => {
    expect(party.getState()).toMatchObject({ currentGame: null, lastWinner: null });
  });
});

function names() {
  return party.getState().leaderboard.map((p) => `${p.name}:${p.points}:#${p.rank}`);
}

describe('games and scoring', () => {
  it('starting a game makes it the current game', () => {
    const g = party.startGame('Pass the Parcel');
    expect(party.getState().currentGame).toEqual({ id: g.id, name: 'Pass the Parcel', startedAt: expect.any(Number) });
  });

  it('picking a winner ends the game and gives that player 100 points', () => {
    const ann = party.join('Ann', JPEG);
    const bob = party.join('Bob', JPEG);
    const g = party.startGame('Charades');
    party.pickWinners(g.id, [bob.id]);
    const state = party.getState();
    expect(state.currentGame).toBeNull();
    expect(state.lastWinner).toMatchObject({ gameId: g.id, gameName: 'Charades', player: { id: bob.id, name: 'Bob' } });
    expect(names()).toEqual(['Bob:100:#1', 'Ann:0:#2']);
    expect(ann.id).toBeTruthy();
  });

  it('ranks by points, ties share a rank, ties keep join order', () => {
    const [a, b, c, d] = ['Ann', 'Bob', 'Cat', 'Dan'].map((n) => party.join(n, JPEG));
    for (const winner of [c, b, c, d]) party.pickWinners(party.startGame('Game').id, [winner.id]);
    expect(names()).toEqual(['Cat:200:#1', 'Bob:100:#2', 'Dan:100:#2', 'Ann:0:#4']);
    expect(a.id).toBeTruthy();
  });

  it('only one game can run at a time', () => {
    party.startGame('First');
    expect(() => party.startGame('Second')).toThrow(/already/i);
  });

  it('a game needs a name', () => {
    expect(() => party.startGame('  ')).toThrow(/name/i);
  });

  it('cancelling a game ends it with no winner, and a new game can start', () => {
    party.join('Ann', JPEG);
    const g = party.startGame('Oops');
    party.cancelGame(g.id);
    expect(party.getState().currentGame).toBeNull();
    expect(party.history()[0]).toMatchObject({ name: 'Oops', status: 'cancelled', winner: null });
    expect(names()).toEqual(['Ann:0:#1']);
    party.startGame('Next');
  });

  it('cannot pick a winner for a cancelled game, or pick an unknown player', () => {
    const ann = party.join('Ann', JPEG);
    const g = party.startGame('Game');
    expect(() => party.pickWinners(g.id, ['ghost'])).toThrow(/player/i);
    party.cancelGame(g.id);
    expect(() => party.pickWinners(g.id, [ann.id])).toThrow();
  });
});

describe('undo, rename, remove', () => {
  it('undoing the most recent winner takes the win away and clears lastWinner', () => {
    const ann = party.join('Ann', JPEG);
    const g = party.startGame('Game');
    party.pickWinners(g.id, [ann.id]);
    party.undoWinner(g.id);
    expect(names()).toEqual(['Ann:0:#1']);
    expect(party.getState().lastWinner).toBeNull();
    expect(party.history()[0]).toMatchObject({ status: 'finished', winner: null });
  });

  it('undoing an older game only affects that game; lastWinner stays the latest', () => {
    const [ann, bob] = ['Ann', 'Bob'].map((n) => party.join(n, JPEG));
    const g1 = party.startGame('One');
    party.pickWinners(g1.id, [ann.id]);
    const g2 = party.startGame('Two');
    party.pickWinners(g2.id, [bob.id]);
    party.undoWinner(g1.id);
    expect(names()).toEqual(['Bob:100:#1', 'Ann:0:#2']);
    expect(party.getState().lastWinner?.gameName).toBe('Two');
  });

  it('after an undo, the right winner can be set on that game', () => {
    const [ann, bob] = ['Ann', 'Bob'].map((n) => party.join(n, JPEG));
    const g = party.startGame('Game');
    party.pickWinners(g.id, [ann.id]);
    party.undoWinner(g.id);
    expect(party.pickWinners(g.id, [bob.id])).toMatchObject({ gameId: g.id, player: { name: 'Bob' } });
    expect(names()).toEqual(['Bob:100:#1', 'Ann:0:#2']);
  });

  it('cannot undo a game that has no winner', () => {
    const g = party.startGame('Game');
    expect(() => party.undoWinner(g.id)).toThrow(/winner/i);
  });

  it('renaming a player changes their name everywhere', () => {
    const ann = party.join('Ann', JPEG);
    party.pickWinners(party.startGame('Game').id, [ann.id]);
    party.renamePlayer(ann.id, 'Annie');
    expect(names()).toEqual(['Annie:100:#1']);
    expect(party.history()[0].winner?.name).toBe('Annie');
    expect(() => party.renamePlayer(ann.id, ' ')).toThrow(/name/i);
  });

  it('a removed player disappears from the leaderboard and cannot win', () => {
    const [ann, dup] = ['Ann', 'Ann'].map((n) => party.join(n, JPEG));
    party.removePlayer(dup.id);
    expect(names()).toEqual(['Ann:0:#1']);
    expect(party.getPlayer(dup.id)).toBeNull();
    expect(() => party.pickWinners(party.startGame('G').id, [dup.id])).toThrow(/player/i);
    expect(ann.id).toBeTruthy();
  });

  it('removing a past winner keeps the game in history but drops them from lastWinner', () => {
    const ann = party.join('Ann', JPEG);
    party.pickWinners(party.startGame('Game').id, [ann.id]);
    party.removePlayer(ann.id);
    expect(party.getState().lastWinner).toBeNull();
    expect(party.history()[0].winner?.name).toBe('Ann');
  });
});

describe('manual points adjustments', () => {
  it('the admin can add and take away points in steps of 50, and the ranking follows', () => {
    const [ann, bob] = ['Ann', 'Bob'].map((n) => party.join(n, JPEG));
    party.adjustPoints(bob.id, 50);
    party.adjustPoints(bob.id, 50);
    expect(names()).toEqual(['Bob:100:#1', 'Ann:0:#2']);
    party.adjustPoints(bob.id, -50);
    expect(names()).toEqual(['Bob:50:#1', 'Ann:0:#2']);
    expect(ann.id).toBeTruthy();
  });

  it('adjustments stack on top of game points and leave history alone', () => {
    const ann = party.join('Ann', JPEG);
    party.pickWinners(party.startGame('Game').id, [ann.id]);
    party.adjustPoints(ann.id, 150);
    expect(names()).toEqual(['Ann:250:#1']);
    expect(party.history()).toHaveLength(1);
  });

  it('a total can never go below zero', () => {
    const ann = party.join('Ann', JPEG);
    expect(() => party.adjustPoints(ann.id, -50)).toThrow(/below zero/i);
    const g = party.startGame('Game');
    party.pickWinners(g.id, [ann.id]);
    party.adjustPoints(ann.id, -50);
    party.undoWinner(g.id);
    expect(names()).toEqual(['Ann:0:#1']);
  });

  it('after a take-away and an undo, the next real win still counts in full', () => {
    const ann = party.join('Ann', JPEG);
    const g = party.startGame('Game');
    party.pickWinners(g.id, [ann.id]);
    party.adjustPoints(ann.id, -100);
    party.undoWinner(g.id);
    party.pickWinners(party.startGame('Next').id, [ann.id]);
    expect(names()).toEqual(['Ann:100:#1']);
  });

  it('rejects unknown players and amounts that are not steps of 50', () => {
    const ann = party.join('Ann', JPEG);
    expect(() => party.adjustPoints('ghost', 50)).toThrow(/player/i);
    expect(() => party.adjustPoints(ann.id, 30)).toThrow(/50/);
    expect(() => party.adjustPoints(ann.id, 0)).toThrow(/50/);
  });
});

describe('placings: 1st, 2nd and 3rd place', () => {
  it('a game with only a winner gives them 100 points', () => {
    const ann = party.join('Ann', JPEG);
    party.pickWinners(party.startGame('Game').id, [ann.id]);
    expect(names()).toEqual(['Ann:100:#1']);
  });

  it('a game with 1st, 2nd and 3rd gives 150, 100 and 50', () => {
    const [ann, bob, cat, dan] = ['Ann', 'Bob', 'Cat', 'Dan'].map((n) => party.join(n, JPEG));
    party.pickWinners(party.startGame('Relay').id, [cat.id, ann.id, dan.id]);
    expect(names()).toEqual(['Cat:150:#1', 'Ann:100:#2', 'Dan:50:#3', 'Bob:0:#4']);
    expect(bob.id).toBeTruthy();
  });

  it('a game with only 1st and 2nd gives 150 and 100', () => {
    const [ann, bob] = ['Ann', 'Bob'].map((n) => party.join(n, JPEG));
    party.pickWinners(party.startGame('Duel').id, [bob.id, ann.id]);
    expect(names()).toEqual(['Bob:150:#1', 'Ann:100:#2']);
  });

  it('wins counts only 1st places; points add up across games', () => {
    const [ann, bob] = ['Ann', 'Bob'].map((n) => party.join(n, JPEG));
    party.pickWinners(party.startGame('One').id, [ann.id, bob.id]);
    party.pickWinners(party.startGame('Two').id, [bob.id]);
    const board = party.getState().leaderboard.map((p) => [p.name, p.points, p.wins]);
    expect(board).toEqual([
      ['Bob', 200, 1],
      ['Ann', 150, 1],
    ]);
  });

  it('lastWinner and history list every placing with its points', () => {
    const [ann, bob, cat] = ['Ann', 'Bob', 'Cat'].map((n) => party.join(n, JPEG));
    const g = party.startGame('Relay');
    const result = party.pickWinners(g.id, [ann.id, bob.id, cat.id]);
    expect(result.placings.map((x) => [x.place, x.player.name, x.points])).toEqual([
      [1, 'Ann', 150],
      [2, 'Bob', 100],
      [3, 'Cat', 50],
    ]);
    expect(party.getState().lastWinner?.player.name).toBe('Ann');
    expect(party.history()[0].placings.map((x) => [x.place, x.name, x.points])).toEqual([
      [1, 'Ann', 150],
      [2, 'Bob', 100],
      [3, 'Cat', 50],
    ]);
  });

  it('undo takes back every placing of that game', () => {
    const [ann, bob, cat] = ['Ann', 'Bob', 'Cat'].map((n) => party.join(n, JPEG));
    const g = party.startGame('Relay');
    party.pickWinners(g.id, [ann.id, bob.id, cat.id]);
    party.undoWinner(g.id);
    expect(names()).toEqual(['Ann:0:#1', 'Bob:0:#1', 'Cat:0:#1']);
    expect(party.history()[0]).toMatchObject({ winner: null, placings: [] });
  });

  it('rejects the same player twice, more than 3 places, or none', () => {
    const [ann, bob, cat, dan] = ['Ann', 'Bob', 'Cat', 'Dan'].map((n) => party.join(n, JPEG));
    const g = party.startGame('Game');
    expect(() => party.pickWinners(g.id, [ann.id, ann.id])).toThrow(/twice/i);
    expect(() => party.pickWinners(g.id, [ann.id, bob.id, cat.id, dan.id])).toThrow(/3/);
    expect(() => party.pickWinners(g.id, [])).toThrow(/winner/i);
  });
});

describe('guests editing their photo', () => {
  const JPEG2 = Buffer.from([0xff, 0xd8, 0xff, 0xe1, 1, 2, 0xff, 0xd9]);

  it('joining returns a private edit token; with it the guest can replace their photo', () => {
    const p = party.join('Ann', JPEG);
    expect(p.editToken).toEqual(expect.any(String));
    const before = party.getPlayer(p.id)!.photoUrl;
    party.updatePhoto(p.id, p.editToken, JPEG2);
    const after = party.getPlayer(p.id)!.photoUrl;
    expect(after).not.toBe(before); // new URL, so browsers don't show a cached old photo
    expect(fs.readFileSync(path.join(dataDir, 'photos', path.basename(after)))).toEqual(JPEG2);
  });

  it('a wrong or missing token cannot change the photo', () => {
    const ann = party.join('Ann', JPEG);
    const bob = party.join('Bob', JPEG);
    expect(() => party.updatePhoto(ann.id, bob.editToken, JPEG2)).toThrow(/not allowed/i);
    expect(() => party.updatePhoto(ann.id, '', JPEG2)).toThrow(/not allowed/i);
  });

  it('the new photo must be a JPEG, and removed players cannot update', () => {
    const ann = party.join('Ann', JPEG);
    expect(() => party.updatePhoto(ann.id, ann.editToken, Buffer.from('nope'))).toThrow(/photo/i);
    party.removePlayer(ann.id);
    expect(() => party.updatePhoto(ann.id, ann.editToken, JPEG2)).toThrow(/player/i);
  });
});

describe('titles', () => {
  const titles = () => party.getState().leaderboard.map((p) => p.title);
  const special = (rank: 1 | 2 | 3) => SPECIAL_TITLES[rank] as readonly string[];

  it('every guest gets a random regular title when they join, and nobody shares one', () => {
    for (let i = 0; i < 60; i++) party.join(`Guest ${i}`, JPEG);
    const t = titles();
    expect(t.every((x) => TITLES.includes(x))).toBe(true);
    expect(new Set(t).size).toBe(60);
  });

  it('rotating gives everyone a new title, still unique', () => {
    for (let i = 0; i < 30; i++) party.join(`Guest ${i}`, JPEG);
    const before = new Map(party.getState().leaderboard.map((p) => [p.id, p.title]));
    party.rotateTitles();
    const after = party.getState().leaderboard;
    expect(new Set(after.map((p) => p.title)).size).toBe(30);
    expect(after.every((p) => p.title !== before.get(p.id))).toBe(true);
  });

  it('the top 3 (with points) show a special title for their rank', () => {
    const [ann, bob, cat, dan] = ['Ann', 'Bob', 'Cat', 'Dan'].map((n) => party.join(n, JPEG));
    party.pickWinners(party.startGame('Relay').id, [ann.id, bob.id, cat.id]);
    const byName = Object.fromEntries(party.getState().leaderboard.map((p) => [p.name, p.title]));
    expect(special(1)).toContain(byName.Ann);
    expect(special(2)).toContain(byName.Bob);
    expect(special(3)).toContain(byName.Cat);
    expect(TITLES).toContain(byName.Dan);
    expect(dan.id).toBeTruthy();
  });

  it('players tied for a top rank get different special titles', () => {
    const [ann, bob] = ['Ann', 'Bob'].map((n) => party.join(n, JPEG));
    party.pickWinners(party.startGame('One').id, [ann.id]);
    party.pickWinners(party.startGame('Two').id, [bob.id]);
    const [a, b] = party.getState().leaderboard;
    expect(a.rank).toBe(1);
    expect(b.rank).toBe(1);
    expect(special(1)).toContain(a.title);
    expect(special(1)).toContain(b.title);
    expect(a.title).not.toBe(b.title);
  });

  it('nobody has a special title before anyone scores', () => {
    for (const n of ['Ann', 'Bob', 'Cat']) party.join(n, JPEG);
    expect(titles().every((t) => TITLES.includes(t))).toBe(true);
  });

  it('titles survive a server restart', () => {
    const ann = party.join('Ann', JPEG);
    const title = party.getPlayer(ann.id)!.title;
    const reopened = createParty(openDb(dataDir), dataDir, () => ++clock);
    expect(reopened.getPlayer(ann.id)!.title).toBe(title);
  });
});

describe('end-of-night finale', () => {
  it('shows the final standings until turned off', () => {
    const ann = party.join('Ann', JPEG);
    party.pickWinners(party.startGame('Relay').id, [ann.id]);
    expect(party.getState().finale).toBe(false);
    party.setFinale(true);
    expect(party.getState().finale).toBe(true);
    party.setFinale(false);
    expect(party.getState().finale).toBe(false);
  });

  it('needs someone with points', () => {
    party.join('Ann', JPEG);
    expect(() => party.setFinale(true)).toThrow(/points/);
    expect(party.getState().finale).toBe(false);
  });

  it('cannot start while a game is running, and starting a game ends it', () => {
    const ann = party.join('Ann', JPEG);
    party.pickWinners(party.startGame('One').id, [ann.id]);
    party.setFinale(true);
    party.startGame('Encore');
    expect(party.getState().finale).toBe(false);
    expect(() => party.setFinale(true)).toThrow(/game/);
  });
});
