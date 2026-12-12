// Seed a running server with fake players (colored avatar photos) and optionally some games.
// Usage: node scripts/seed.mjs [baseUrl=http://localhost:3000] [count=25] [--games]
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:3000';
const count = Number(process.argv[3] ?? 25);
const withGames = process.argv.includes('--games');
const NAMES = ['Grandma Rose', 'Uncle Bartholomew', 'Ani', 'Davit', 'Aunt Lucine', 'Narek', 'Sona', 'Grandpa Levon',
  'Mariam', 'Lusine', 'Arman', 'Lilit', 'Cousin Gor', 'Karine', 'Vahe', 'Nare', 'Hayk', 'Anush', 'Samvel', 'Elen',
  'Ruben', 'Gayane', 'Mher', 'Tatev', 'Aram', 'Shushan', 'Edgar', 'Siranush', 'Raffi', 'Ani B'];

const browser = await chromium.launch();
const page = await browser.newPage();
const photos = await page.evaluate((n) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('canvas');
    c.width = c.height = 480;
    const g = c.getContext('2d');
    g.fillStyle = `hsl(${(i * 47) % 360} 55% 45%)`;
    g.fillRect(0, 0, 480, 480);
    g.fillStyle = '#f1d3b5';
    g.beginPath(); g.arc(240, 250, 130, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#222';
    g.beginPath(); g.arc(195, 225, 14, 0, 7); g.arc(285, 225, 14, 0, 7); g.fill();
    g.lineWidth = 8; g.beginPath(); g.arc(240, 280, 50, 0.2, Math.PI - 0.2); g.stroke();
    out.push(c.toDataURL('image/jpeg', 0.8));
  }
  return out;
}, count);
await browser.close();

const players = [];
for (let i = 0; i < count; i++) {
  const res = await fetch(`${base}/api/players`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: NAMES[i % NAMES.length], photo: photos[i] }),
  });
  players.push(await res.json());
}
console.log(`Seeded ${players.length} players`);

if (withGames) {
  const pin = process.env.ADMIN_PIN ?? '2204';
  const login = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
  if (!login.ok) throw new Error(`Admin login failed (${login.status}); set ADMIN_PIN to the server's PIN`);
  const { token } = await login.json();
  const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const winners = [0, 3, 0, 7, 3, 0, 12];
  for (const [i, w] of winners.entries()) {
    const game = await (await fetch(`${base}/api/admin/games`, { method: 'POST', headers: h, body: JSON.stringify({ name: `Game ${i + 1}` }) })).json();
    await fetch(`${base}/api/admin/games/${game.id}/winner`, { method: 'POST', headers: h, body: JSON.stringify({ playerId: players[w % players.length].id }) });
  }
  console.log(`Played ${winners.length} games`);
}
