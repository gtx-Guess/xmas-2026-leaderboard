import { expect, test } from '@playwright/test';
import { adminClient, getState, joinPlayer, makePhotos } from './helpers';

/**
 * Regression tests for bugs found in the QA pass (all fixed).
 */

// BUG: TV keeps celebrating a winner that the admin undid (wrong person celebrated for up to 6.5s).
// Fix: TvPage drops queued/shown celebrations whose game no longer has that winner in state.lastWinner/history,
// e.g. filter the queue when `state` changes, or emit a 'winnerUndone' event from DELETE /games/:id/winner.
test('TV stops celebrating when the win is undone', async ({ page, browser, request }) => {
  const admin = await adminClient(request);
  await admin.cancelRunning();
  const [photo] = await makePhotos(browser, 1);
  const p = await joinPlayer(request, 'Bug Undo Ursula', photo);
  await page.setViewportSize({ width: 700, height: 2000 });
  await page.goto('/tv?celebrate=3');
  await expect(page.locator('.tv-row').first()).toBeVisible();
  const gameId = await admin.play('Bug undo game', p.id);
  await expect(page.locator('.tv-celebrate-name')).toHaveText('Bug Undo Ursula');
  await admin.undoWinner(gameId);
  await expect(page.locator('.tv-celebrate')).toBeHidden({ timeout: 2000 });
});

// BUG: a guest removed by the admin keeps seeing "You're in!" (stale entry; YoureIn falls back to the joined player).
// Fix: in YoureIn, when state has loaded and the id is not in state.leaderboard, clear localStorage and go back to /join.
test('removed guest is sent back to join', async ({ browser, request }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const [photo] = await makePhotos(browser, 1);
  const p = await joinPlayer(request, 'Bug Removed Rita', photo);
  await page.goto('/join');
  await page.evaluate((id) => localStorage.setItem('xmas.playerId', id), p.id);
  await page.reload();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  const login = await request.post('/api/admin/login', { data: { pin: '2204' } });
  await request.delete(`/api/admin/players/${p.id}`, { headers: { Authorization: `Bearer ${(await login.json()).token}` } });
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeHidden();
  await ctx.close();
});

// BUG: admin Rename allows 40 characters but the server silently cuts names to 24; the toast shows the long name.
// Fix: PlayersTab RenameSheet maxLength={24} (same as NAME_MAX on the join page / MAX_NAME on the server).
test('rename field is limited to the 24 characters the server keeps', async ({ page, browser, request }) => {
  const [photo] = await makePhotos(browser, 1);
  const p = await joinPlayer(request, 'Bug Rename Ray', photo);
  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Players' }).click();
  await page.locator('.adm-players .adm-row').filter({ hasText: 'Bug Rename Ray' }).getByRole('button', { name: 'Rename', exact: true }).click();
  const typed = 'Great-Grandmother Anahit Petrosyan';
  await page.getByLabel('New name').pressSequentially(typed);
  await page.getByRole('button', { name: 'Save name' }).click();
  const stored = (await getState(request)).leaderboard.find((x) => x.id === p.id)!.name;
  await expect(page.locator('.adm-toast')).toHaveText(`Renamed to ${stored}`);
});

// BUG: malformed JSON / oversized bodies answer 500 "Something went wrong" and log a stack trace,
// instead of 400 / 413 with a useful message. Not a crash, but noisy and misleading.
// Fix: in the app.ts error handler, pass through body-parser errors: if (err.status >= 400 && err.status < 500) res.status(err.status).
test('malformed JSON is a 400, not a 500', async ({ request }) => {
  const res = await request.post('/api/players', { headers: { 'Content-Type': 'application/json' }, data: Buffer.from('{bad') });
  expect(res.status()).toBe(400);
  const big = await request.post('/api/players', { data: { name: 'x', photo: 'a'.repeat(4_000_000) } });
  expect(big.status()).toBe(413);
});

// BUG: on a landscape screen (laptop, TV in a normal browser window) the celebration was taller than the
// screen: the game name and 2nd/3rd place were cut off. Fix: Celebration scales itself to fit.
test('the whole celebration fits on a short landscape screen', async ({ page, browser, request }) => {
  const admin = await adminClient(request);
  await admin.cancelRunning();
  const photos = await makePhotos(browser, 3);
  const [a, b, c] = await Promise.all(
    ['Fit Winner Wendy', 'Fit Second Sam', 'Fit Third Theodora'].map((n, i) => joinPlayer(request, n, photos[i])),
  );
  await page.setViewportSize({ width: 1280, height: 650 });
  await page.goto('/tv?celebrate=8');
  // Wait until the TV is connected (it shows the board), or it can miss the winner event on a slow machine.
  await expect(page.locator('.tv-row').first()).toBeVisible();
  const game = await admin.startGame('Landscape fit');
  const login = await request.post('/api/admin/login', { data: { pin: '2204' } });
  const { token } = await login.json();
  await request.post(`/api/admin/games/${game.id}/winner`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { playerIds: [a.id, b.id, c.id] },
  });
  const celebrate = page.locator('.tv-celebrate');
  await expect(celebrate.locator('.tv-celebrate-others li')).toHaveCount(2);
  await page.waitForTimeout(1500); // let the entrance animations settle
  for (const sel of ['.tv-celebrate-game', '.tv-celebrate-name', '.tv-celebrate-others']) {
    const box = (await celebrate.locator(sel).boundingBox())!;
    expect(box.y, `${sel} top`).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, `${sel} bottom`).toBeLessThanOrEqual(650);
  }
});

// BUG: with only 1st and 2nd place, the runner-up's column collapsed: "Sona" wrapped to "Son / a" and
// "2nd · +100" broke over two lines. Fix: the runner-up row takes the full width.
test('a lone runner-up keeps their name and place on one line', async ({ page, browser, request }) => {
  const admin = await adminClient(request);
  await admin.cancelRunning();
  const photos = await makePhotos(browser, 2);
  const [a, b] = await Promise.all(['Lone First Liz', 'Sona'].map((n, i) => joinPlayer(request, `${n} ${Date.now() % 1000}`, photos[i])));
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/tv?celebrate=8');
  // Wait until the TV is connected (it shows the board), or it can miss the winner event on a slow machine.
  await expect(page.locator('.tv-row').first()).toBeVisible();
  const game = await admin.startGame('Two places');
  const { token } = await (await request.post('/api/admin/login', { data: { pin: '2204' } })).json();
  await request.post(`/api/admin/games/${game.id}/winner`, { headers: { Authorization: `Bearer ${token}` }, data: { playerIds: [a.id, b.id] } });
  const runnerUp = page.locator('.tv-celebrate-others li');
  await expect(runnerUp).toHaveCount(1);
  await page.waitForTimeout(1500);
  for (const sel of ['.tv-celebrate-other-name', '.tv-celebrate-other-points']) {
    const box = (await runnerUp.locator(sel).boundingBox())!;
    expect(box.height, `${sel} fits on one line`).toBeLessThan(45);
  }
});
