import { E2E, expect, expectNothingUnsafe, expectPlaylistTracks, fastSetup, mockState, OWNER, RETURN_PAGE, signInOnSpotify, test } from './fixtures.js';

test('setup wizard: owner, Planning Center, Spotify through the return page, first setlist, Playlists page', async ({ page }) => {
  // A fresh install sends everyone to the wizard.
  await page.goto('/');
  await expect(page).toHaveURL(/\/setup$/);

  // 1. Owner account.
  await page.getByLabel('Email').fill(OWNER.email);
  await page.getByLabel('Password', { exact: true }).fill(OWNER.password);
  await page.getByLabel('Confirm password').fill(OWNER.password);
  await page.getByRole('button', { name: 'Create owner account' }).click();

  // 2. Planning Center (read-only token).
  await expect(page.getByRole('heading', { name: 'Planning Center' })).toBeVisible();
  await page.getByLabel('Client ID').fill('e2e-app');
  await page.getByLabel('Secret').fill('e2e-secret');
  await page.getByRole('button', { name: 'Test and save' }).click();

  // 3. Spotify app details.
  await expect(page.getByRole('heading', { name: 'Spotify app' })).toBeVisible();
  await page.getByLabel('Client ID').fill('e2e-client');
  await page.getByLabel('Client secret').fill('e2e-client-secret');
  await page.getByRole('button', { name: 'Save app details' }).click();

  // 4. Spotify sign-in: Spotify, then the return page, then back here by itself.
  await expect(page.getByRole('heading', { name: 'Spotify sign-in' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in to Spotify' }).click();

  // 5. First setlist playlist.
  await expect(page.getByRole('heading', { name: 'Playlists', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Build your first playlist' })).toBeVisible();
  await page.getByLabel('Service type in Planning Center').selectOption({ label: E2E.serviceTypeName });
  await page.getByText('Create a new playlist').click();
  await expect(page.getByLabel('Playlist name')).toHaveValue(E2E.setlistName);
  await page.getByRole('button', { name: 'Save playlist' }).click();
  await expect(page.getByRole('status').filter({ hasText: `Saved “${E2E.setlistName}”` })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Add another playlist' })).toBeVisible();

  // The last step offers anonymous usage counts, on by default, with a link to what is sent.
  await expect(page.getByLabel('Send anonymous usage counts to help improve the app')).toBeChecked();
  await expect(page.getByRole('link', { name: 'What’s sent?' })).toBeVisible();

  await page.getByRole('button', { name: 'Finish setup' }).click();
  await expect(page.getByRole('heading', { name: 'Setup is complete' })).toBeVisible();
  await page.getByRole('link', { name: 'Go to your playlists' }).click();

  // Playlists page: the playlist is up to date, and the ambiguous and explicit-only songs are flagged.
  await expect(page.getByRole('heading', { level: 1, name: 'Playlists' })).toBeVisible();
  // Choosing in the wizard counted as seeing the notice, so Playlists shows no reporting notice.
  await expect(page.getByText('This version sends anonymous usage counts')).toHaveCount(0);
  const card = page.getByRole('article', { name: E2E.setlistName });
  await expect(card).toBeVisible();
  await expect(card.getByText('Up to date')).toBeVisible();
  await expect(page.getByRole('link', { name: /2 songs need review/ })).toBeVisible();

  // On the mock: one private playlist holding exactly the clean song and the top guess for the ambiguous one,
  // never the explicit-only song, no explicit track anywhere.
  await expectPlaylistTracks(E2E.setlistName, [E2E.songs.clean, E2E.songs.ambiguous]);
  const state = await mockState();
  expect(state.playlists.map((p) => ({ name: p.name, public: p.public }))).toEqual([{ name: E2E.setlistName, public: false }]);
  await expectNothingUnsafe();
});

test('Spotify sign-in again: the older paste-back way, and pasting the return page’s address', async ({ app, browser }) => {
  const seeded = await fastSetup(app);
  const page = await (await browser.newContext({ storageState: seeded.storageState, baseURL: app.url })).newPage();
  const signedIn = page.getByText(`Signed in as ${E2E.spotifyUserName}.`);
  const requests = async () => (await mockState()).tokenRequests;
  await page.goto('/settings?tab=connections');
  await expect(signedIn).toBeVisible();

  // Stuck on the return page: its address, pasted into the app, finishes the sign-in.
  const start = (await (await seeded.api.post('/api/connections/spotify/start')).json()) as { authorizeUrl: string };
  const stuckAt = (await fetch(start.authorizeUrl, { redirect: 'manual' })).headers.get('location')!;
  expect(stuckAt).toContain(RETURN_PAGE);
  let before = await requests();
  await page.getByRole('button', { name: 'Sign in again' }).click();
  await page.getByText('Having trouble?').click();
  await page.getByLabel('Paste the address you landed on').fill(stuckAt);
  await page.getByRole('button', { name: 'Finish sign-in' }).click();
  await expect(signedIn).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish sign-in' })).toHaveCount(0);
  await expect.poll(requests).toBeGreaterThan(before);

  // The older way.
  before = await requests();
  await page.getByRole('button', { name: 'Sign in again' }).click();
  await page.getByText('Having trouble?').click();
  await page.getByRole('button', { name: 'Use the older sign-in' }).click();
  await expect(page.getByText('Use the easier sign-in')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in to Spotify' }).click();
  const landed = await signInOnSpotify(page);
  expect(landed).toMatch(/^http:\/\/127\.0\.0\.1:8888\/callback\?code=.+&state=.+/);
  await page.getByLabel('Paste the address you landed on').fill(landed);
  await page.getByRole('button', { name: 'Finish sign-in' }).click();
  await expect(page.getByRole('button', { name: 'Finish sign-in' })).toHaveCount(0);
  await expect.poll(requests).toBeGreaterThan(before);

  // And back to the easier one, which returns to Settings.
  before = await requests();
  await page.getByRole('button', { name: 'Sign in again' }).click();
  await page.getByText('Use the easier sign-in').click();
  await page.getByRole('button', { name: 'I’ve added it' }).click();
  await expect(page.getByText('Having trouble?')).toBeVisible();
  await page.getByRole('button', { name: 'Sign in to Spotify' }).click();
  await expect(page).toHaveURL(/\/settings\?tab=connections$/);
  await expect(signedIn).toBeVisible();
  await expect.poll(requests).toBeGreaterThan(before);
  await page.context().close();
});
