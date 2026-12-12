import { expect, test } from '@playwright/test';
import { adminClient, getState, joinPlayer, makePhotos, tvBoard, tvRows, type Player } from './helpers';

/**
 * PRD task 15: seed ~25 players, run games, undo one, check the leaderboard order on a 700x2000 TV panel.
 * This file runs first against the fresh DATA_DIR the config creates, so it asserts the exact full board.
 */
const NAMES = [
  'Grandma Rose', 'Uncle Bartholomew', 'Ani', 'Davit', 'Aunt Lucine', 'Narek', 'Sona', 'Grandpa Levon', 'Mariam',
  'Shushan', 'Arman', 'Lilit', 'Cousin Gor', 'Karine', 'Vahe', 'Nare', 'Hayk', 'Anush', 'Samvel', 'Elen', 'Ruben',
  'Gayane', 'Mher', 'Tatev', 'Aram',
];

test.describe.configure({ mode: 'serial' });
test.use({ viewport: { width: 700, height: 2000 } });

let players: Player[] = [];
const byName = (n: string) => players.find((p) => p.name === n)!;

test.beforeAll(async ({ browser, request }) => {
  const state = await getState(request);
  expect(state.leaderboard, 'this spec needs the fresh, empty party the e2e config creates').toHaveLength(0);
  const photos = await makePhotos(browser, NAMES.length);
  for (const [i, name] of NAMES.entries()) players.push(await joinPlayer(request, name, photos[i]));
});

test('ranks players by points after several games and an undo', async ({ page, request }) => {
  const admin = await adminClient(request);
  const [A, B, C, D] = ['Arman', 'Narek', 'Elen', 'Ani'].map(byName);
  // A: 3 lone wins (300 points), B: 2 (200), C: 1 (100). D wins one game but it is undone.
  await admin.play('Ugly sweater contest', A.id);
  await admin.play('Charades', B.id);
  await admin.play('Name that carol', C.id);
  await admin.play('Gift wrap race', A.id);
  await admin.play('Snowball toss', B.id);
  await admin.play('Cookie stacking', A.id);
  const undone = await admin.play('Pin the nose', D.id);
  await admin.undoWinner(undone);

  await page.goto('/tv?celebrate=3');
  await expect(tvRows(page)).toHaveCount(25);
  const board = await tvBoard(page);

  const zeroWinners = NAMES.filter((n) => ![A, B, C].some((p) => p.name === n));
  expect(board.map((r) => r.name)).toEqual([A.name, B.name, C.name, ...zeroWinners]);
  expect(board.map((r) => r.points)).toEqual([300, 200, 100, ...zeroWinners.map(() => 0)]);
  expect(board.slice(0, 4).map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  // Top-3 highlight (gold/silver/bronze); nobody else is highlighted.
  expect(board.map((r) => r.tone)).toEqual(['gold', 'silver', 'bronze', ...zeroWinners.map(() => 'plain')]);
  // D's undone win is gone and D is back in join order among the zero-win players.
  expect(board.find((r) => r.name === D.name)!.points).toBe(0);

  // QR code is on the TV panel.
  await expect(page.locator('.tv-qr img')).toBeVisible();
  // Photos actually load (not broken images).
  const firstPhoto = tvRows(page).first().locator('img');
  await expect.poll(() => firstPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test('TV updates live: game banner, winner celebration, then the new count, no reload', async ({ page, request }) => {
  const admin = await adminClient(request);
  const [A, B, C] = ['Arman', 'Narek', 'Elen'].map(byName);
  await page.goto('/tv?celebrate=3');
  await expect(tvRows(page)).toHaveCount(25);
  // Mark the document so we can prove there was no reload.
  await page.evaluate(() => ((window as unknown as { __noReload: boolean }).__noReload = true));

  const game = await admin.startGame('Final showdown');
  const banner = page.locator('.tv-now');
  await expect(banner.getByText('Now playing')).toBeVisible();
  await expect(banner.getByText('Final showdown')).toBeVisible();
  // Podium shows the current overall top 3.
  await expect(page.locator('.tv-podium-name')).toHaveText([B.name, A.name, C.name]); // podium order: 2nd, 1st, 3rd

  await admin.pickWinner(game.id, B.id);
  const celebration = page.getByRole('alert');
  await expect(celebration).toBeVisible();
  await expect(celebration.locator('.tv-celebrate-name')).toHaveText(B.name);
  await expect(celebration).toContainText('Final showdown');
  await expect(celebration).toContainText('300 tonight');

  // Celebration lasts ~6.5s, then the full board is back with the new count.
  await expect(celebration).toBeHidden({ timeout: 15_000 });
  await expect(banner).toBeHidden();
  await expect(tvRows(page).first().locator('.tv-name')).toHaveText(B.name);
  const board = await tvBoard(page);
  // B (300 points) ties A (300 points) and joined earlier, so B is listed first; both share rank 1 and gold.
  expect(board.slice(0, 3)).toEqual([
    { name: B.name, points: 300, rank: 1, tone: 'gold' },
    { name: A.name, points: 300, rank: 1, tone: 'gold' },
    { name: C.name, points: 100, rank: 3, tone: 'bronze' },
  ]);
  expect(await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload)).toBe(true);
});

test('TV survives a reload and shows the same board', async ({ page, request }) => {
  await page.goto('/tv?celebrate=3');
  await expect(tvRows(page)).toHaveCount(25);
  const before = await tvBoard(page);
  await page.reload();
  await expect(tvRows(page)).toHaveCount(25);
  expect(await tvBoard(page)).toEqual(before);
  // And it matches the server's ranking.
  const state = await getState(request);
  expect(before.map((r) => r.name)).toEqual(state.leaderboard.map((p) => p.name));
  // No "Reconnecting" hint once connected.
  await expect(page.locator('.tv-reconnecting')).toBeHidden();
});
