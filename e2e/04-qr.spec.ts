import { expect, test } from '@playwright/test';

test('/qr renders a QR code image for the public /join URL', async ({ page, request }) => {
  await page.goto('/qr');
  await expect(page.getByRole('heading', { name: 'Scan to join the Christmas leaderboard' })).toBeVisible();
  const qr = page.getByRole('img', { name: /QR code for/ });
  await expect(qr).toBeVisible();
  await expect.poll(() => qr.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  await expect(qr).toHaveAttribute('alt', 'QR code for http://localhost:3210/join');
  await expect(page.getByText('localhost:3210/join')).toBeVisible();

  const svg = await request.get('/api/qr.svg');
  expect(svg.headers()['content-type']).toContain('image/svg+xml');
  expect(await svg.text()).toContain('<svg');
});
