import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { SharePlaylist } from '../../src/web/components/SharePlaylist';
import { mapping } from './fixtures';
import { mockApi, renderWithProviders, reply } from './helpers';

const ID = '37i9dQZF1DXcBWIGoYBM5M';

describe('SharePlaylist', () => {
  it('shows a public playlist’s link and QR code without a warning', () => {
    mockApi({});
    renderWithProviders(<SharePlaylist m={mapping({ spotifyPlaylistId: ID, public: true })} />);
    expect(screen.getByText(`https://open.spotify.com/playlist/${ID}`)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^QR code for/ })).toBeInTheDocument();
    expect(screen.queryByText(/is private/)).not.toBeInTheDocument();
  });

  it('warns about a private playlist and changes it only when asked', async () => {
    const m = mapping({ spotifyPlaylistId: ID, public: false });
    const calls = mockApi({ [`PATCH /api/mappings/${m.id}`]: { ...m, public: true } });
    renderWithProviders(<SharePlaylist m={m} />);
    expect(screen.getByText(/This playlist is private/)).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Make it public' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ public: true }));
  });

  it('says so when it can’t be made public', async () => {
    const m = mapping({ spotifyPlaylistId: ID, public: false });
    mockApi({ [`PATCH /api/mappings/${m.id}`]: reply(502, { code: 'spotify_error', error: 'x' }) });
    renderWithProviders(<SharePlaylist m={m} />);
    await userEvent.click(screen.getByRole('button', { name: 'Make it public' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
