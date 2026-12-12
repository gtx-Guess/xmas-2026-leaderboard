import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { Server as IOServer } from 'socket.io';
import { openDb, photosDir } from './db.js';
import { createParty, PartyError, pointsFor } from './party.js';
import { TITLE_ROTATION_MS } from './titles.js';
import { adminToken, checkPin, requireAdmin } from './auth.js';
import type { ServerToClientEvents } from './types.js';

export interface PartyServerOptions {
  dataDir: string;
  adminPin: string;
  publicUrl: string;
  /** Family or host name shown on the TV and QR sign, e.g. "Smith" gives "A Smith Christmas". */
  partyName?: string;
}

function decodePhoto(dataUrl: unknown): Buffer {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(String(dataUrl ?? ''));
  return m ? Buffer.from(m[1], 'base64') : Buffer.alloc(0);
}

export function createPartyServer(opts: PartyServerOptions) {
  const party = createParty(openDb(opts.dataDir), opts.dataDir);
  const app = express();
  const server = http.createServer(app);
  const io = new IOServer<Record<string, never>, ServerToClientEvents>(server);

  const broadcast = () => io.emit('state', party.getState());

  // Everyone gets a fresh title every few minutes.
  const rotation = setInterval(() => {
    party.rotateTitles();
    broadcast();
  }, TITLE_ROTATION_MS);
  rotation.unref();
  server.on('close', () => clearInterval(rotation));
  io.on('connection', (socket) => socket.emit('state', party.getState()));

  app.use(express.json({ limit: '3mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/state', (_req, res) => res.json(party.getState()));

  app.post('/api/players', (req, res) => {
    const player = party.join(req.body?.name, decodePhoto(req.body?.photo));
    broadcast();
    res.status(201).json(player);
  });

  app.put('/api/players/:id/photo', (req, res) => {
    const player = party.updatePhoto(req.params.id, req.body?.token, decodePhoto(req.body?.photo));
    broadcast();
    res.json(player);
  });

  app.get('/api/players/:id', (req, res) => {
    const player = party.getPlayer(req.params.id);
    if (!player) return res.status(404).json({ error: 'Player not found' });
    res.json(player);
  });

  const joinUrl = new URL('/join', opts.publicUrl).toString();
  app.get('/api/qr.svg', async (_req, res) => {
    const svg = await QRCode.toString(joinUrl, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.type('image/svg+xml').set('Cache-Control', 'public, max-age=300').send(svg);
  });
  const partyName = opts.partyName?.trim() || null;
  app.get('/api/config', (_req, res) => res.json({ joinUrl, partyName }));

  app.post('/api/admin/login', (req, res) => {
    if (!checkPin(opts.adminPin, req.body?.pin)) return res.status(401).json({ error: 'Wrong PIN' });
    res.json({ token: adminToken(opts.adminPin) });
  });

  const admin = express.Router();
  admin.use(requireAdmin(opts.adminPin));
  admin.get('/history', (_req, res) => res.json(party.history()));
  admin.post('/games', (req, res) => {
    const game = party.startGame(req.body?.name);
    broadcast();
    res.status(201).json(game);
  });
  admin.post('/games/:id/winner', (req, res) => {
    const ids = req.body?.playerIds ?? (req.body?.playerId ? [req.body.playerId] : []);
    const winner = party.pickWinners(req.params.id, ids);
    broadcast();
    io.emit('winner', winner);
    res.json(winner);
  });
  admin.post('/games/:id/cancel', (req, res) => {
    party.cancelGame(req.params.id);
    broadcast();
    res.json({ ok: true });
  });
  admin.delete('/games/:id/winner', (req, res) => {
    party.undoWinner(req.params.id);
    broadcast();
    io.emit('winnerUndone', { gameId: Number(req.params.id) });
    res.json({ ok: true });
  });
  admin.patch('/players/:id', (req, res) => {
    party.renamePlayer(req.params.id, req.body?.name);
    broadcast();
    res.json({ ok: true });
  });
  admin.post('/players/:id/adjust', (req, res) => {
    party.adjustPoints(req.params.id, req.body?.delta);
    broadcast();
    res.json(party.getPlayer(req.params.id));
  });
  admin.delete('/players/:id', (req, res) => {
    party.removePlayer(req.params.id);
    broadcast();
    res.json({ ok: true });
  });
  // Test tools for the admin: preview TV effects without touching scores.
  admin.post('/test/sleigh', (_req, res) => {
    io.emit('sleigh');
    res.json({ ok: true });
  });
  admin.post('/finale', (req, res) => {
    party.setFinale(req.body?.show === true);
    broadcast();
    res.json({ ok: true });
  });
  // Show a finished game's real results on the TV again (nobody's points change).
  admin.post('/games/:id/replay', (req, res) => {
    io.emit('winner', party.gameResults(req.params.id));
    res.json({ ok: true });
  });
  admin.post('/test/titles', (_req, res) => {
    party.rotateTitles();
    broadcast();
    res.json({ ok: true });
  });
  admin.post('/test/celebration', (_req, res) => {
    const board = party.getState().leaderboard;
    if (board.length === 0) throw new PartyError('Someone needs to join before you can preview a celebration');
    const picks = [...board].sort(() => Math.random() - 0.5).slice(0, 3);
    const placings = picks.map((p, i) => {
      const place = (i + 1) as 1 | 2 | 3;
      return { place, points: pointsFor(place, picks.length), player: { id: p.id, name: p.name, photoUrl: p.photoUrl } };
    });
    // Negative id: never matches a real game, so it can't be confused with (or undone as) one.
    io.emit('winner', { gameId: -Date.now(), gameName: 'Test celebration', endedAt: Date.now(), player: placings[0].player, placings });
    res.json({ ok: true });
  });
  app.use('/api/admin', admin);

  app.use('/photos', express.static(photosDir(opts.dataDir), { maxAge: '1d', immutable: true }));

  const clientDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client');
  if (fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    app.get(/^\/(?!api\/|photos\/|socket\.io\/).*/, (_req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof PartyError) return res.status(err.status).json({ error: err.message });
    const type = (err as { type?: string })?.type;
    if (type === 'entity.too.large') return res.status(413).json({ error: 'That upload is too large' });
    if (type === 'entity.parse.failed') return res.status(400).json({ error: 'That request was not valid' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return { app, server, io, party, broadcast };
}

export type PartyServer = ReturnType<typeof createPartyServer>;

export function startServer() {
  // The PIN only keeps guests from changing scores. 2204 is a local-dev default: set ADMIN_PIN for a real party.
  const adminPin = process.env.ADMIN_PIN || '2204';
  if (!process.env.ADMIN_PIN && process.env.NODE_ENV === 'production') {
    console.warn('WARNING: ADMIN_PIN is not set, so /admin uses the public default PIN 2204. Set ADMIN_PIN.');
  }
  const port = Number(process.env.PORT ?? 3000);
  const ps = createPartyServer({
    dataDir: path.resolve(process.env.DATA_DIR ?? './data'),
    adminPin,
    partyName: process.env.PARTY_NAME,
    publicUrl:
      process.env.PUBLIC_URL ??
      (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : `http://localhost:${port}`),
  });
  ps.server.listen(port, () => console.log(`Christmas leaderboard listening on :${port}`));
  return ps;
}
