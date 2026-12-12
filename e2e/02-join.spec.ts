import { expect, test, type Page } from '@playwright/test';
import { adminClient, getState, tvRows } from './helpers';

/** Guest join flow on a phone-sized touch screen with Chromium's fake camera (flags set in playwright.config.ts). */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

async function takeSelfieAndDecorate(page: Page) {
  await page.goto('/join');
  await expect(page.getByRole('heading', { name: 'Strike a pose' })).toBeVisible();
  const shutter = page.getByRole('button', { name: 'Take photo' });
  await expect(shutter).toBeEnabled(); // enabled once the (fake) camera stream is playing
  await shutter.click();
  await expect(page.getByRole('img', { name: 'Your selfie' })).toBeVisible();
  await page.getByRole('button', { name: 'Use this photo' }).click();

  await expect(page.getByRole('heading', { name: 'Deck yourself out' })).toBeVisible();
  await page.getByRole('button', { name: 'Add Santa hat' }).click();
  const hat = page.locator('.join-stage-edit [data-key]');
  await expect(hat).toHaveCount(1);
  await expect(hat.getByRole('img', { name: 'Santa hat' })).toBeVisible();
  // Drag the sticker a little (pointer events), then make it bigger with the slider.
  const box = (await hat.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 60, { steps: 5 });
  await page.mouse.up();
  expect((await hat.boundingBox())!.y).toBeLessThan(box.y - 30);
  await page.getByRole('slider', { name: 'Size' }).fill('90');
  await page.getByRole('button', { name: 'Next: your name' }).click();
  await expect(page.getByRole('heading', { name: "What's your name?" })).toBeVisible();
  // The composed (stickered) JPEG is what gets uploaded.
  await expect(page.getByRole('img', { name: 'Your decorated photo' })).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
}

const countNamed = async (request: import('@playwright/test').APIRequestContext, name: string) =>
  (await getState(request)).leaderboard.filter((p) => p.name === name).length;

test('guest takes a selfie, adds a sticker, joins, shows up on the TV; a rescan does not duplicate', async ({
  page,
  context,
  browser,
  request,
}) => {
  const name = 'Selfie Sam';
  await takeSelfieAndDecorate(page);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join the leaderboard' }).click();

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  // Every guest gets a festive title right away, and the TV shows the same one under their name.
  const myTitle = (await page.locator('.join-in-title-text').textContent())!.trim();
  expect(myTitle.length).toBeGreaterThan(3);
  await expect(page.locator('.join-in-name')).toHaveText(name);
  await expect(page.getByRole('img', { name })).toBeVisible();

  // Appears on the TV.
  const tvContext = await browser.newContext({ viewport: { width: 700, height: 2000 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv');
  await expect(tvRows(tv).filter({ hasText: name })).toHaveCount(1);
  await expect(tvRows(tv).filter({ hasText: name }).locator('.tv-player-title')).toHaveText(myTitle);
  // Its photo is a real image.
  await expect
    .poll(() => tvRows(tv).filter({ hasText: name }).locator('img').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBe(480);

  // Reload and "rescan" (new tab, same phone) both land on "You're in!" without a second player.
  await page.reload();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  const rescan = await context.newPage();
  await rescan.goto('/join');
  await expect(rescan.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect(rescan.locator('.join-in-name')).toHaveText(name);
  expect(await countNamed(request, name)).toBe(1);

  // "You're in" is live: a win shows up without reload.
  // (Use the API; the admin UI is covered in its own spec.)
  const admin = await adminClient(request);
  await admin.cancelRunning();
  const me = (await getState(request)).leaderboard.find((p) => p.name === name)!;
  const gameId = await admin.play('Selfie contest', me.id);
  await expect(page.locator('.join-in-wins')).toHaveText('100');
  await expect(tvRows(tv).filter({ hasText: name }).locator('.tv-wins')).toHaveText('100');
  await admin.undoWinner(gameId);
  await expect(page.locator('.join-in-wins')).toHaveText('0');
  await tvContext.close();
});

test('double-tapping Join creates only one player', async ({ page, request }) => {
  const name = 'Double Tap Dana';
  await takeSelfieAndDecorate(page);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join the leaderboard' }).dblclick();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  expect(await countNamed(request, name)).toBe(1);
});

test('submitting the name with the keyboard Go key joins too', async ({ page, request }) => {
  const name = 'Enter Key Erik';
  await takeSelfieAndDecorate(page);
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Your name').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  expect(await countNamed(request, name)).toBe(1);
});

test('guest edits their photo: saved stickers come back, a new one is added, the TV and "You\'re in!" update', async ({
  page,
  browser,
  request,
}) => {
  const name = 'Edit Eddie';
  const photoUrl = async () =>
    ((await getState(request)).leaderboard.find((p) => p.name === name) as unknown as { photoUrl: string }).photoUrl;
  await takeSelfieAndDecorate(page);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join the leaderboard' }).click();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  const before = await photoUrl();

  const tvContext = await browser.newContext({ viewport: { width: 700, height: 2000 } });
  const tv = await tvContext.newPage();
  await tv.goto('/tv');
  const tvPhoto = tvRows(tv).filter({ hasText: name }).locator('img');
  await expect(tvPhoto).toHaveAttribute('src', before);

  // The sticker editor reopens on the un-stickered photo with the Santa hat still placed (and movable).
  await page.getByRole('button', { name: 'Edit my photo' }).click();
  await expect(page.getByRole('heading', { name: 'Deck yourself out' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Your selfie' })).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  const stickers = page.locator('.join-stage-edit [data-key]');
  await expect(stickers).toHaveCount(1);
  await expect(stickers.getByRole('img', { name: 'Santa hat' })).toBeVisible();
  await expect(page.getByRole('slider', { name: 'Size' })).toHaveValue('90');
  await page.getByRole('button', { name: 'Add Red nose' }).click();
  await expect(stickers).toHaveCount(2);
  await page.getByRole('button', { name: 'Save my photo' }).click();

  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  await expect.poll(photoUrl).not.toBe(before);
  const after = await photoUrl();
  await expect(page.getByRole('img', { name })).toHaveAttribute('src', after);
  await expect(tvPhoto).toHaveAttribute('src', after);
  await expect.poll(() => tvPhoto.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(480);

  // Both stickers are remembered for next time; Cancel leaves the photo alone. Retake opens the camera.
  await page.reload();
  await page.getByRole('button', { name: 'Edit my photo' }).click();
  await expect(stickers).toHaveCount(2);
  await page.getByRole('button', { name: 'Retake photo' }).click();
  await expect(page.getByRole('heading', { name: 'Strike a pose' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(stickers).toHaveCount(2);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: "You're in!" })).toBeVisible();
  expect(await photoUrl()).toBe(after);
  expect(await countNamed(request, name)).toBe(1);
  await tvContext.close();
});
