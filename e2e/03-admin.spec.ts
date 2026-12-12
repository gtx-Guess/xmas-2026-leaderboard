import { expect, test } from '@playwright/test';
import { adminClient, getState, joinPlayer, makePhotos, tvRows, type Player } from './helpers';

/** Admin flow on a phone: PIN, start game, pick winner with confirm, undo, history, rename, remove, cancel. */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

let holly: Player;
let jack: Player;
let ivy: Player;

test.beforeAll(async ({ browser, request }) => {
  await (await adminClient(request)).cancelRunning();
  const photos = await makePhotos(browser, 3);
  holly = await joinPlayer(request, 'Admin Holly', photos[0]);
  jack = await joinPlayer(request, 'Admin Jack', photos[1]);
  ivy = await joinPlayer(request, 'Admin Ivy', photos[2]);
});

const pointsOf = async (request: import('@playwright/test').APIRequestContext, id: string) =>
  (await getState(request)).leaderboard.find((p) => p.id === id)?.points;

test('PIN screen rejects a wrong PIN, accepts the right one and remembers it', async ({ page }) => {
  await page.goto('/admin');
  await page.getByLabel('PIN').fill('0000');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wrong PIN. Try again.');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByLabel('Next game')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Next game')).toBeVisible();
});

test('start a game, pick the winner with confirm, undo it, set it again from History', async ({ page, browser, request }) => {
  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();

  // The TV follows along.
  const tvContext = await browser.newContext({ viewport: { width: 700, height: 2000 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv?celebrate=3');

  await page.getByLabel('Next game').fill('Reindeer games');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(page.getByRole('heading', { name: 'Reindeer games' })).toBeVisible();
  await expect(tv.locator('.tv-ribbon-game')).toHaveText('Reindeer games');
  expect((await getState(request)).currentGame?.name).toBe('Reindeer games');

  // End game -> pick 1st -> Show results -> confirm.
  await page.getByRole('button', { name: 'End game & pick results' }).click();
  await expect(page.getByText('Tap who came 1st.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show results', exact: true })).toBeDisabled();
  // Back leaves without saving.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: 'End game & pick results' })).toBeVisible();
  await page.getByRole('button', { name: 'End game & pick results' }).click();
  await page.getByLabel('Search players').fill('jack');
  await expect(page.locator('.adm-picker .adm-row')).toHaveCount(1);
  await page.getByRole('button', { name: 'Admin Jack came 1st' }).click();
  await expect(page.locator('.adm-slot-gold')).toContainText('Admin Jack');
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  const confirm = page.getByRole('dialog', { name: 'Show Reindeer games results?' });
  await expect(confirm).toContainText('+100');
  // Going back from the review saves nothing.
  await confirm.getByRole('button', { name: 'Add another place' }).click();
  await expect(confirm).toBeHidden();
  expect(await pointsOf(request, jack.id)).toBe(0);
  await page.getByRole('button', { name: 'Show results', exact: true }).click();
  await confirm.getByRole('button', { name: 'Show results on TV' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Admin Jack won Reindeer games' })).toBeVisible();
  expect(await pointsOf(request, jack.id)).toBe(100);
  expect((await getState(request)).currentGame).toBeNull();
  await expect(tv.getByRole('alert').locator('.tv-celebrate-name')).toHaveText('Admin Jack');

  // Replay the real results from the last-results card once the first celebration is over.
  await expect(tv.getByRole('alert')).toBeHidden({ timeout: 10_000 });
  await page.locator('.adm-last').getByRole('button', { name: 'Show results on TV again' }).click();
  await expect(tv.getByRole('alert').locator('.tv-celebrate-name')).toHaveText('Admin Jack');
  await expect(tv.getByRole('alert')).toContainText('Reindeer games');
  expect(await pointsOf(request, jack.id)).toBe(100);

  // Undo from the "last winner" card.
  await page.locator('.adm-last').getByRole('button', { name: 'Undo win' }).click();
  await page.getByRole('dialog', { name: "Undo Admin Jack's win?" }).getByRole('button', { name: 'Undo win' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Win taken back from Admin Jack' })).toBeVisible();
  expect(await pointsOf(request, jack.id)).toBe(0);
  await expect(tvRows(tv).filter({ hasText: 'Admin Jack' }).locator('.tv-wins')).toHaveText('0');

  // History lists it with no winner; set Holly as the winner instead.
  await page.getByRole('button', { name: 'History' }).click();
  const row = page.locator('.adm-game').filter({ hasText: 'Reindeer games' });
  await expect(row).toContainText('No winner');
  await row.getByRole('button', { name: 'Set winner' }).click();
  const sheet = page.getByRole('dialog', { name: 'Who won Reindeer games?' });
  await sheet.getByLabel('Search players').fill('Admin Holly');
  await sheet.locator('.adm-row').filter({ hasText: 'Admin Holly' }).click();
  await sheet.getByRole('button', { name: 'Show results', exact: true }).click();
  await page.getByRole('dialog', { name: 'Show Reindeer games results?' }).getByRole('button', { name: 'Show results on TV' }).click();
  await expect(row).toContainText('Won by Admin Holly');
  expect(await pointsOf(request, holly.id)).toBe(100);
  await tvContext.close();
});

test('cancel a running game: nobody gets points', async ({ page, request }) => {
  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByLabel('Next game').fill('Musical chairs');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Cancel game' }).click();
  await page.getByRole('dialog', { name: 'Cancel Musical chairs?' }).getByRole('button', { name: 'Cancel game' }).click();
  await expect(page.getByLabel('Next game')).toBeVisible();
  expect((await getState(request)).currentGame).toBeNull();
  await page.getByRole('button', { name: 'History' }).click();
  await expect(page.locator('.adm-game').filter({ hasText: 'Musical chairs' })).toContainText('Cancelled');
});

test('rename and remove players', async ({ page, request, browser }) => {
  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Players' }).click();

  const tvContext = await browser.newContext({ viewport: { width: 700, height: 2000 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv?celebrate=3');

  await page.locator('.adm-players .adm-row').filter({ hasText: 'Admin Ivy' }).getByRole('button', { name: 'Rename', exact: true }).click();
  const rename = page.getByRole('dialog', { name: 'Rename Admin Ivy' });
  await rename.getByLabel('New name').fill('Admin Ivy Rose');
  await rename.getByRole('button', { name: 'Save name' }).click();
  await expect(rename).toBeHidden();
  await expect(page.locator('.adm-players .adm-row').filter({ hasText: 'Admin Ivy Rose' })).toHaveCount(1);
  await expect(tvRows(tv).filter({ hasText: 'Admin Ivy Rose' })).toHaveCount(1);
  expect((await getState(request)).leaderboard.find((p) => p.id === ivy.id)?.name).toBe('Admin Ivy Rose');

  await page.locator('.adm-players .adm-row').filter({ hasText: 'Admin Ivy Rose' }).getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('dialog', { name: 'Remove Admin Ivy Rose?' }).getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator('.adm-players .adm-row').filter({ hasText: 'Admin Ivy Rose' })).toHaveCount(0);
  await expect(tvRows(tv).filter({ hasText: 'Admin Ivy Rose' })).toHaveCount(0);
  expect((await getState(request)).leaderboard.some((p) => p.id === ivy.id)).toBe(false);
  await tvContext.close();
});

test('adjust a player\'s points by hand in steps of 50, and the TV follows', async ({ page, request, browser }) => {
  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Players' }).click();

  const tvContext = await browser.newContext({ viewport: { width: 700, height: 2000 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv?celebrate=3');

  const start = (await pointsOf(request, jack.id))!;
  const give = page.getByRole('button', { name: 'Give Admin Jack 50 points' });
  const take = page.getByRole('button', { name: 'Take 50 points from Admin Jack' });
  await give.click();
  await expect.poll(() => pointsOf(request, jack.id)).toBe(start + 50);
  await expect(give).toBeEnabled();
  await give.click();
  await expect.poll(() => pointsOf(request, jack.id)).toBe(start + 100);
  await expect(take).toBeEnabled();
  await take.click();
  await expect.poll(() => pointsOf(request, jack.id)).toBe(start + 50);
  await expect(tvRows(tv).filter({ hasText: 'Admin Jack' }).locator('.tv-wins')).toHaveText(String(start + 50));

  // Back down to zero: the − button disables there.
  for (let pts = start + 50; pts > 0; pts -= 50) {
    await expect(take).toBeEnabled();
    await take.click();
    await expect.poll(() => pointsOf(request, jack.id)).toBe(pts - 50);
  }
  await expect(take).toBeDisabled();
  await tvContext.close();
});

test('pick 1st, 2nd and 3rd place: 150 / 100 / 50, shown on the TV celebration', async ({ page, request, browser }) => {
  const admin = await adminClient(request);
  await admin.cancelRunning();
  const photos = await makePhotos(browser, 3);
  const [p1, p2, p3] = await Promise.all(
    ['Podium Pine', 'Podium Fir', 'Podium Spruce'].map((n, i) => joinPlayer(request, n, photos[i])),
  );

  const tvContext = await browser.newContext({ viewport: { width: 700, height: 2000 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv?celebrate=3');

  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByLabel('Next game').fill('Relay race');
  await page.getByRole('button', { name: 'Start game' }).click();

  const pick = async (name: string) => {
    await page.getByLabel('Search players').fill(name);
    await page.locator('.adm-picker .adm-row-tap').filter({ hasText: name }).click();
  };
  await page.getByRole('button', { name: 'End game & pick results' }).click();
  await pick('Podium Pine');
  await expect(page.getByText('Tap who came 2nd, or show the results now.')).toBeVisible();
  await pick('Podium Fir');
  await expect(page.getByText('Tap who came 3rd, or show the results now.')).toBeVisible();
  await pick('Podium Spruce');
  const review = page.getByRole('dialog', { name: 'Show Relay race results?' });
  await expect(review).toContainText('+150');
  await expect(review).toContainText('+100');
  await expect(review).toContainText('+50');
  await review.getByRole('button', { name: 'Show results on TV' }).click();

  await expect.poll(() => pointsOf(request, p1.id)).toBe(150);
  expect(await pointsOf(request, p2.id)).toBe(100);
  expect(await pointsOf(request, p3.id)).toBe(50);

  const celebrate = tv.locator('.tv-celebrate');
  await expect(celebrate).toContainText('Podium Pine');
  await expect(celebrate).toContainText('+150 points');
  await expect(celebrate.locator('.tv-celebrate-others li').nth(0)).toContainText('Podium Fir');
  await expect(celebrate.locator('.tv-celebrate-others li').nth(0)).toContainText('2nd · +100');
  await expect(celebrate.locator('.tv-celebrate-others li').nth(1)).toContainText('Podium Spruce');
  await expect(celebrate.locator('.tv-celebrate-others li').nth(1)).toContainText('3rd · +50');

  // Undo takes back all three placings.
  await page.locator('.adm-last').getByRole('button', { name: 'Undo win' }).click();
  await page.getByRole('dialog', { name: 'Undo Relay race results?' }).getByRole('button', { name: 'Undo win' }).click();
  await expect.poll(() => pointsOf(request, p1.id)).toBe(0);
  expect(await pointsOf(request, p2.id)).toBe(0);
  expect(await pointsOf(request, p3.id)).toBe(0);
  await tvContext.close();
});

test('test tools: fly Santa now and preview a celebration on the TV, without changing points', async ({ page, request, browser }) => {
  await (await adminClient(request)).cancelRunning();
  const before = (await getState(request)).leaderboard.map((p) => [p.id, p.points]);

  const tvContext = await browser.newContext({ viewport: { width: 700, height: 1080 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv?celebrate=3');
  await expect(tv.locator('.tv-row').first()).toBeVisible();

  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();

  await page.getByRole('button', { name: 'Fly Santa now' }).click();
  await expect(tv.locator('.sleigh-sky')).toBeVisible();

  await page.getByRole('button', { name: 'Preview celebration' }).click();
  const celebrate = tv.locator('.tv-celebrate');
  await expect(celebrate).toContainText('Test celebration');
  await expect(celebrate).toBeHidden({ timeout: 12_000 });

  expect((await getState(request)).leaderboard.map((p) => [p.id, p.points])).toEqual(before);
  expect((await getState(request)).lastWinner?.gameName).not.toBe('Test celebration');

  // Shuffle titles: the message says how many changed, and a non-top-3 player's title visibly changes.
  const board = (await getState(request)).leaderboard;
  const regular = board.find((p) => !(p.points > 0 && p.rank <= 3))!;
  const shufflable = board.filter((p) => !(p.points > 0 && p.rank <= 3)).length;
  await page.getByRole('button', { name: 'Shuffle titles now' }).click();
  await expect(page.getByRole('status').filter({ hasText: `${shufflable} players got new titles. The top 3 keep their special ones` })).toBeVisible();
  await expect(tv.locator('.tv-row').filter({ hasText: regular.name }).locator('.tv-player-title')).not.toHaveText(regular.title);
  await page.getByRole('button', { name: 'Players' }).click();
  await expect(page.locator('.adm-players .adm-row').filter({ hasText: regular.name }).locator('.adm-row-title')).not.toHaveText(regular.title);
  await tvContext.close();
});

test('end of the night: show the final standings on the TV until the admin closes them', async ({ page, request, browser }) => {
  await (await adminClient(request)).cancelRunning();
  const top = (await getState(request)).leaderboard.filter((p) => p.points > 0 && p.rank <= 3);
  expect(top.length).toBeGreaterThan(0);

  const tvContext = await browser.newContext({ viewport: { width: 1280, height: 650 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv?celebrate=3');
  await expect(tv.locator('.tv-row').first()).toBeVisible();

  await page.goto('/admin');
  await page.getByLabel('PIN').fill('2204');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('button', { name: 'Show final standings on TV' }).click();

  const finale = tv.getByRole('alert', { name: "Tonight's champions" });
  await expect(finale).toBeVisible();
  for (const p of top) await expect(finale.locator('.tv-finale-name').filter({ hasText: p.name })).toBeVisible();
  // Everyone in the top 3 is on the podium, and it all fits the screen.
  await tv.waitForTimeout(3000);
  const box = (await finale.locator('.tv-finale-body').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(650);

  // A reloaded TV comes back to it.
  await tv.reload();
  await expect(finale).toBeVisible();

  await page.getByRole('button', { name: 'Back to the leaderboard' }).click();
  await expect(finale).toBeHidden();
  await expect(page.getByRole('button', { name: 'Show final standings on TV' })).toBeVisible();

  // Starting a new game also closes it.
  await page.getByRole('button', { name: 'Show final standings on TV' }).click();
  await expect(finale).toBeVisible();
  await page.getByLabel('Next game').fill('Encore');
  await page.getByRole('button', { name: 'Start game' }).click();
  await expect(finale).toBeHidden();
  await (await adminClient(request)).cancelRunning();
  await tvContext.close();
});
