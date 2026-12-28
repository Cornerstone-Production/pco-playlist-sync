import { expect, fastSetup, test } from './fixtures.js';

test('the update notice on the home page opens the update section in Settings', async ({ app, browser }) => {
  const seeded = await fastSetup(app);
  const context = await browser.newContext({ baseURL: app.url, storageState: seeded.storageState, viewport: { width: 1000, height: 600 } });
  const page = await context.newPage();
  await page.route('**/api/updates', (r) =>
    r.fulfill({
      json: {
        current: '0.1.0',
        channel: 'stable',
        update: { latest: '0.2.0', newer: true, notesUrl: 'https://github.com/x/y/releases/tag/v0.2.0' },
        checkedAt: new Date().toISOString(),
        helper: 'ready',
        job: null,
      },
    }),
  );
  await page.goto('/');
  const update = page.getByRole('link', { name: 'Update', exact: true });
  await expect(update).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('home.png') });
  await update.click();
  await expect(page.getByRole('button', { name: 'Update now' })).toBeInViewport();
  await page.screenshot({ path: test.info().outputPath('settings.png') });
  await context.close();
});
