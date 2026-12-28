import { E2E, expect, expectNothingUnsafe, fastSetup, test } from './fixtures.js';

test('playlist card: Songs opens its own page and back, and the trash icon asks before deleting', async ({ app, browser }) => {
  const seeded = await fastSetup(app);
  const context = await browser.newContext({ baseURL: app.url, storageState: seeded.storageState });
  const page = await context.newPage();

  await page.goto('/');
  const card = page.getByRole('article', { name: E2E.setlistName });
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: /^(More|Duplicate)/ })).toHaveCount(0);

  await card.getByRole('link', { name: `Songs on ${E2E.setlistName}` }).click();
  await expect(page).toHaveURL(/\/playlists\/[^/]+\/songs$/);
  await expect(page.getByRole('heading', { level: 1, name: E2E.setlistName })).toBeVisible();
  await expect(page.getByRole('list', { name: `Songs on ${E2E.setlistName}` }).getByRole('listitem').first()).toBeVisible();
  await page.getByRole('link', { name: 'Back to Playlists' }).click();
  await expect(page).toHaveURL(/\/#mapping-/);

  await card.getByRole('button', { name: `Share ${E2E.setlistName}` }).click();
  await expect(card.getByText(/open\.spotify\.com\/playlist\//)).toBeVisible();
  await card.getByRole('button', { name: 'Make it public' }).click();
  await expect(card.getByText(/This playlist is private/)).toHaveCount(0);
  const code = await card.getByRole('img', { name: /^QR code/ }).screenshot({ path: test.info().outputPath('qr.png') });
  expect(code.length).toBeGreaterThan(500);
  const saved = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Save QR code' }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toMatch(/ QR code\.png$/);
  await file.saveAs(test.info().outputPath('saved.png'));
  await card.screenshot({ path: test.info().outputPath('share.png') });
  await card.getByRole('button', { name: `Share ${E2E.setlistName}` }).click();

  await card.getByRole('button', { name: `Delete ${E2E.setlistName}` }).click();
  await expect(card.getByText('Stop syncing and delete this mapping? The playlist stays on Spotify.')).toBeVisible();
  await card.getByRole('button', { name: 'Cancel' }).click();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: `Delete ${E2E.setlistName}` }).click();
  await card.getByRole('button', { name: 'Yes, delete' }).click();
  await expect(page.getByRole('article', { name: E2E.setlistName })).toHaveCount(0);
  await expect(page.getByText('No playlists yet. Add one to start syncing.')).toBeVisible();

  await expectNothingUnsafe();
  await context.close();
});
