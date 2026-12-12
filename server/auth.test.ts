import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createPartyServer, type PartyServer } from './app.js';

let ps: PartyServer;
beforeEach(() => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-auth-'));
  ps = createPartyServer({ dataDir, adminPin: '4321', publicUrl: 'https://party.example' });
});
afterEach(() => ps.server.close());

describe('admin auth', () => {
  it('a wrong PIN is rejected', async () => {
    await request(ps.app).post('/api/admin/login').send({ pin: '0000' }).expect(401);
  });

  it('the right PIN returns a token that unlocks admin routes', async () => {
    const { body } = await request(ps.app).post('/api/admin/login').send({ pin: '4321' }).expect(200);
    expect(body.token).toEqual(expect.any(String));
    await request(ps.app).get('/api/admin/history').set('Authorization', `Bearer ${body.token}`).expect(200);
  });

  it('admin routes reject missing or bogus tokens', async () => {
    await request(ps.app).get('/api/admin/history').expect(401);
    await request(ps.app).get('/api/admin/history').set('Authorization', 'Bearer 4321').expect(401);
  });

  it('login is impossible when no PIN is configured', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xmas-auth-'));
    const noPin = createPartyServer({ dataDir, adminPin: '', publicUrl: 'https://party.example' });
    await request(noPin.app).post('/api/admin/login').send({ pin: '' }).expect(401);
    await request(noPin.app).get('/api/admin/history').set('Authorization', 'Bearer ').expect(401);
  });
});
