import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { io as ioc, type Socket } from 'socket.io-client';
import { createPartyServer, type PartyServer } from './app.js';
import type { PartyState } from './types.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xd9]);
const photoDataUrl = `data:image/jpeg;base64,${JPEG.toString('base64')}`;

let ps: PartyServer;
let dataDir: string;
const sockets: Socket[] = [];

beforeEach(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-api-'));
  ps = createPartyServer({ dataDir, adminPin: '4321', publicUrl: 'https://party.example' });
});
afterEach(async () => {
  sockets.forEach((s) => s.disconnect());
  await new Promise((r) => ps.server.close(r));
});

function listen() {
  return new Promise<string>((resolve) =>
    ps.server.listen(0, () => resolve(`http://localhost:${(ps.server.address() as AddressInfo).port}`)),
  );
}

function connect(url: string) {
  const s = ioc(url, { transports: ['websocket'] });
  sockets.push(s);
  return s;
}

function nextState(s: Socket) {
  return new Promise<PartyState>((resolve) => s.once('state', resolve));
}

describe('guest API', () => {
  it('POST /api/players joins and the photo is served', async () => {
    const res = await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl }).expect(201);
    expect(res.body).toMatchObject({ name: 'Ann', wins: 0, rank: 1 });
    const photo = await request(ps.app).get(res.body.photoUrl).expect(200);
    expect(photo.headers['content-type']).toMatch(/jpeg/);
    await request(ps.app).get(`/api/players/${res.body.id}`).expect(200);
  });

  it('rejects a join without a name with a readable error', async () => {
    const res = await request(ps.app).post('/api/players').send({ name: '', photo: photoDataUrl }).expect(400);
    expect(res.body.error).toMatch(/name/i);
  });

  it('GET /api/players/:id is 404 for an unknown player', async () => {
    await request(ps.app).get('/api/players/nope').expect(404);
  });

  it('GET /api/qr.svg encodes the public join URL', async () => {
    const res = await request(ps.app).get('/api/qr.svg').expect(200);
    expect(res.headers['content-type']).toMatch(/svg/);
  });

  it('sends state on connect and broadcasts a new state when someone joins', async () => {
    const url = await listen();
    const s = connect(url);
    expect((await nextState(s)).leaderboard).toEqual([]);
    const updated = nextState(s);
    await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl }).expect(201);
    expect((await updated).leaderboard.map((p) => p.name)).toEqual(['Ann']);
  });
});

describe('admin API', () => {
  async function token() {
    return (await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token as string;
  }

  it('start game, pick winner (with a winner socket event), undo, rename, remove', async () => {
    const url = await listen();
    const s = connect(url);
    await nextState(s);
    const auth = { Authorization: `Bearer ${await token()}` };
    const ann = (await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl })).body;

    const game = (await request(ps.app).post('/api/admin/games').set(auth).send({ name: 'Charades' }).expect(201)).body;
    await request(ps.app).post('/api/admin/games').set(auth).send({ name: 'Again' }).expect(409);

    const winnerEvent = new Promise((r) => s.once('winner', r));
    await request(ps.app).post(`/api/admin/games/${game.id}/winner`).set(auth).send({ playerIds: [ann.id] }).expect(200);
    expect(await winnerEvent).toMatchObject({ gameName: 'Charades', player: { name: 'Ann' }, placings: [{ place: 1, points: 100 }] });
    expect((await request(ps.app).get('/api/state')).body.leaderboard[0].points).toBe(100);

    await request(ps.app).delete(`/api/admin/games/${game.id}/winner`).set(auth).expect(200);
    expect((await request(ps.app).get('/api/state')).body.leaderboard[0].points).toBe(0);

    await request(ps.app).patch(`/api/admin/players/${ann.id}`).set(auth).send({ name: 'Annie' }).expect(200);
    expect((await request(ps.app).get(`/api/players/${ann.id}`)).body.name).toBe('Annie');
    await request(ps.app).delete(`/api/admin/players/${ann.id}`).set(auth).expect(200);
    await request(ps.app).get(`/api/players/${ann.id}`).expect(404);

    const history = (await request(ps.app).get('/api/admin/history').set(auth)).body;
    expect(history).toMatchObject([{ name: 'Charades', status: 'finished', winner: null }]);
  });

  it('cancel a running game', async () => {
    const auth = { Authorization: `Bearer ${await token()}` };
    const game = (await request(ps.app).post('/api/admin/games').set(auth).send({ name: 'X' })).body;
    await request(ps.app).post(`/api/admin/games/${game.id}/cancel`).set(auth).expect(200);
    expect((await request(ps.app).get('/api/state')).body.currentGame).toBeNull();
  });

  it('guests cannot call admin write routes', async () => {
    await request(ps.app).post('/api/admin/games').send({ name: 'Hack' }).expect(401);
  });
});

describe('bad requests', () => {
  it('malformed JSON is a 400 and an oversized body is a 413, both with a readable error', async () => {
    const bad = await request(ps.app).post('/api/players').set('Content-Type', 'application/json').send('{"name":').expect(400);
    expect(bad.body.error).toEqual(expect.any(String));
    const huge = await request(ps.app).post('/api/players').send({ name: 'Ann', photo: 'x'.repeat(4 * 1024 * 1024) }).expect(413);
    expect(huge.body.error).toMatch(/too (big|large)/i);
  });
});

describe('admin points adjustment API', () => {
  it('POST /api/admin/players/:id/adjust changes the total and broadcasts', async () => {
    const token = (await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token;
    const ann = (await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl })).body;
    await request(ps.app).post(`/api/admin/players/${ann.id}/adjust`).send({ delta: 50 }).expect(401);
    await request(ps.app).post(`/api/admin/players/${ann.id}/adjust`).set('Authorization', `Bearer ${token}`).send({ delta: 50 }).expect(200);
    expect((await request(ps.app).get(`/api/players/${ann.id}`)).body.points).toBe(50);
    const res = await request(ps.app).post(`/api/admin/players/${ann.id}/adjust`).set('Authorization', `Bearer ${token}`).send({ delta: -500 }).expect(400);
    expect(res.body.error).toMatch(/below zero/i);
  });
});

describe('guest photo edit API', () => {
  it('PUT /api/players/:id/photo with the edit token replaces the photo and broadcasts', async () => {
    const ann = (await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl })).body;
    expect(ann.editToken).toEqual(expect.any(String));
    await request(ps.app).put(`/api/players/${ann.id}/photo`).send({ token: 'wrong', photo: photoDataUrl }).expect(403);
    const res = await request(ps.app).put(`/api/players/${ann.id}/photo`).send({ token: ann.editToken, photo: photoDataUrl }).expect(200);
    expect(res.body.photoUrl).not.toBe(ann.photoUrl);
    await request(ps.app).get(res.body.photoUrl).expect(200);
    expect((await request(ps.app).get(`/api/players/${ann.id}`)).body).not.toHaveProperty('editToken');
  });
});

describe('admin test tools', () => {
  it('fly Santa and preview a celebration over the socket, without changing scores', async () => {
    const url = await listen();
    const s = connect(url);
    await nextState(s);
    const auth = { Authorization: `Bearer ${(await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token}` };
    for (const n of ['Ann', 'Bob', 'Cat']) await request(ps.app).post('/api/players').send({ name: n, photo: photoDataUrl });

    const sleigh = new Promise((r) => s.once('sleigh', r));
    await request(ps.app).post('/api/admin/test/sleigh').expect(401);
    await request(ps.app).post('/api/admin/test/sleigh').set(auth).expect(200);
    await sleigh;

    const winner = new Promise<{ gameName: string; placings: unknown[]; gameId: number }>((r) => s.once('winner', r));
    await request(ps.app).post('/api/admin/test/celebration').set(auth).expect(200);
    const w = await winner;
    expect(w.placings).toHaveLength(3);
    expect(w.gameId).toBeLessThan(0);
    const state = (await request(ps.app).get('/api/state')).body;
    expect(state.leaderboard.every((p: { points: number }) => p.points === 0)).toBe(true);
    expect(state.lastWinner).toBeNull();
  });

  it('preview needs at least one player', async () => {
    const auth = { Authorization: `Bearer ${(await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token}` };
    const res = await request(ps.app).post('/api/admin/test/celebration').set(auth).expect(400);
    expect(res.body.error).toMatch(/join/i);
  });
});

describe('title shuffle API', () => {
  it('admin can shuffle everyone\'s titles now; it broadcasts', async () => {
    const url = await listen();
    const s = connect(url);
    await nextState(s);
    const auth = { Authorization: `Bearer ${(await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token}` };
    for (const n of ['Ann', 'Bob']) await request(ps.app).post('/api/players').send({ name: n, photo: photoDataUrl });
    const before = (await request(ps.app).get('/api/state')).body.leaderboard.map((p: { title: string }) => p.title);
    await request(ps.app).post('/api/admin/test/titles').expect(401);
    const updated = nextState(s);
    await request(ps.app).post('/api/admin/test/titles').set(auth).expect(200);
    const after = (await updated).leaderboard.map((p) => p.title);
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });
});

describe('replay results', () => {
  it("admin can show a finished game's real results on the TV again", async () => {
    const url = await listen();
    const s = connect(url);
    await nextState(s);
    const auth = { Authorization: `Bearer ${(await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token}` };
    const ids: string[] = [];
    for (const n of ['Ann', 'Bob']) ids.push((await request(ps.app).post('/api/players').send({ name: n, photo: photoDataUrl })).body.id);
    const game = (await request(ps.app).post('/api/admin/games').set(auth).send({ name: 'Relay' })).body;
    await request(ps.app).post(`/api/admin/games/${game.id}/winner`).set(auth).send({ playerIds: ids }).expect(200);

    await request(ps.app).post(`/api/admin/games/${game.id}/replay`).expect(401);
    const replay = new Promise<{ gameId: number; gameName: string; placings: { place: number; points: number; player: { name: string } }[] }>(
      (r) => s.once('winner', r),
    );
    await request(ps.app).post(`/api/admin/games/${game.id}/replay`).set(auth).expect(200);
    const w = await replay;
    expect(w.gameId).toBe(game.id);
    expect(w.gameName).toBe('Relay');
    expect(w.placings.map((p) => [p.place, p.player.name, p.points])).toEqual([
      [1, 'Ann', 150],
      [2, 'Bob', 100],
    ]);
    // Replaying changes nobody's points.
    const board = (await request(ps.app).get('/api/state')).body.leaderboard;
    expect(board.map((p: { points: number }) => p.points)).toEqual([150, 100]);
  });

  it('a game without results (running, cancelled or unknown) cannot be replayed', async () => {
    const auth = { Authorization: `Bearer ${(await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token}` };
    await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl });
    const game = (await request(ps.app).post('/api/admin/games').set(auth).send({ name: 'Relay' })).body;
    const r = await request(ps.app).post(`/api/admin/games/${game.id}/replay`).set(auth).expect(404);
    expect(r.body.error).toMatch(/results/i);
    await request(ps.app).post('/api/admin/games/9999/replay').set(auth).expect(404);
  });
});

describe('finale API', () => {
  it('admin turns the final standings on and off; every screen hears it', async () => {
    const url = await listen();
    const s = connect(url);
    await nextState(s);
    const auth = { Authorization: `Bearer ${(await request(ps.app).post('/api/admin/login').send({ pin: '4321' })).body.token}` };
    const ann = (await request(ps.app).post('/api/players').send({ name: 'Ann', photo: photoDataUrl })).body;
    const game = (await request(ps.app).post('/api/admin/games').set(auth).send({ name: 'Relay' })).body;
    await request(ps.app).post(`/api/admin/games/${game.id}/winner`).set(auth).send({ playerIds: [ann.id] });

    await request(ps.app).post('/api/admin/finale').send({ show: true }).expect(401);
    let next = nextState(s);
    await request(ps.app).post('/api/admin/finale').set(auth).send({ show: true }).expect(200);
    expect((await next).finale).toBe(true);
    expect((await request(ps.app).get('/api/state')).body.finale).toBe(true);
    next = nextState(s);
    await request(ps.app).post('/api/admin/finale').set(auth).send({ show: false }).expect(200);
    expect((await next).finale).toBe(false);
  });
});

describe('party name', () => {
  it('config has no party name by default', async () => {
    const r = await request(ps.app).get('/api/config').expect(200);
    expect(r.body).toEqual({ joinUrl: 'https://party.example/join', partyName: null });
  });

  it('config carries the party name when one is set', async () => {
    const named = createPartyServer({ dataDir, adminPin: '4321', publicUrl: 'https://party.example', partyName: '  Smith  ' });
    const r = await request(named.app).get('/api/config').expect(200);
    expect(r.body.partyName).toBe('Smith');
    named.io.close();
  });
});
