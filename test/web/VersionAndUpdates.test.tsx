import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateJobState } from '../../src/shared/updates';
import { VersionAndUpdates } from '../../src/web/components/VersionAndUpdates';
import { reloadPage } from '../../src/web/reload';
import { mockApi, renderWithProviders, reply } from './helpers';

vi.mock('../../src/web/reload', () => ({ reloadPage: vi.fn() }));

const NEWER = { latest: '0.2.0', newer: true, notesUrl: 'https://github.com/x/y/releases/tag/v0.2.0' };
const job = (state: UpdateJobState) => ({ state, from: '0.1.0', target: '0.2.0' });
const check = (over: object = {}) => ({ current: '0.1.0', channel: 'stable', update: NEWER, checkedAt: '2026-12-28T20:00:00.000Z', helper: 'ready', job: null, ...over });

describe('VersionAndUpdates', () => {
  beforeEach(() => void vi.mocked(reloadPage).mockClear());
  afterEach(() => void vi.useRealTimers());

  const show = (updates: unknown, extra: Record<string, unknown> = {}) => {
    const calls = mockApi({ 'GET /api/updates': updates as object, 'GET /api/settings': { autoUpdate: false }, ...(extra as Record<string, object>) });
    renderWithProviders(<VersionAndUpdates />);
    return calls;
  };

  it('asks once, then follows the update through the restart and loads the new version', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    let now: unknown = check();
    const calls = show(() => now, { 'POST /api/updates/install': reply(202, { job: job('waiting') }) });
    await user.click(await screen.findByRole('button', { name: 'Update now' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
    expect(screen.getByText(/Update to 0\.2\.0\? The app will be unavailable/)).toBeInTheDocument();
    now = check({ job: job('downloading') });
    await user.click(screen.getByRole('button', { name: 'Yes, update' }));
    expect(await screen.findByText('Starting the update…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update now' })).not.toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(3100);
    expect(await screen.findByText(/Downloading version 0\.2\.0/)).toBeInTheDocument();
    now = check({ job: job('restarting') });
    await vi.advanceTimersByTimeAsync(3100);
    expect(await screen.findByText(/^Restarting/)).toBeInTheDocument();
    now = reply(503, { code: 'unavailable', error: 'x' }); // the app is down
    await vi.advanceTimersByTimeAsync(7000);
    expect(screen.getByText(/^Restarting/)).toBeInTheDocument();
    now = check({ current: '0.2.0', update: { ...NEWER, newer: false }, job: job('restarting') });
    await vi.advanceTimersByTimeAsync(3100);
    expect(reloadPage).not.toHaveBeenCalled(); // answering, but the helper is still making sure
    now = check({ current: '0.2.0', update: { ...NEWER, newer: false }, job: job('updated') });
    await vi.advanceTimersByTimeAsync(3100);
    await waitFor(() => expect(reloadPage).toHaveBeenCalled());
    expect(screen.getByText('Updated to 0.2.0.')).toBeInTheDocument();
  });

  it.each([
    ['download_failed', /Couldn’t download the update/, true],
    ['rolled_back', /Version 0\.2\.0 didn’t start, so the app went back to 0\.1\.0/, true],
    ['not_picked_up', /The update didn’t start/, true],
    ['stalled', /The update didn’t finish/, true],
  ] as const)('explains %s and lets you try again', async (state, text, retry) => {
    show(check({ job: job(state) }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(!!screen.queryByRole('button', { name: 'Update now' })).toBe(retry);
    expect(!!screen.queryByText(/docker compose pull/)).toBe(state === 'not_picked_up' || state === 'stalled');
    expect(reloadPage).not.toHaveBeenCalled();
  });

  it('without the helper shows the Terminal line and no button or overnight switch', async () => {
    show(check({ helper: 'missing' }));
    expect(await screen.findByText(/docker compose pull/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update now' })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'add an Update button here' })).toHaveAttribute('href', expect.stringContaining('install-mac.md'));
  });

  it('a pinned install says so', async () => {
    show(check({ helper: 'pinned' }));
    expect(await screen.findByText(/set to stay on 0\.1\.0/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update now' })).not.toBeInTheDocument();
  });

  it('says when nothing is newer', async () => {
    show(check({ update: { ...NEWER, newer: false } }));
    expect(await screen.findByText('You’re on the latest version.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update now' })).not.toBeInTheDocument();
  });

  it('checks right away when asked, and offers what it finds', async () => {
    const same = { ...NEWER, latest: '0.1.0', newer: false };
    const calls = show(check({ update: same }), { 'POST /api/updates/check': check() });
    expect(await screen.findByText(/^Last checked .*2026/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByRole('button', { name: 'Update now' })).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual(['/api/updates/check']);
  });

  it('drops the old "Updated to" message once something newer is out, or after checking again', async () => {
    const done = { ...job('updated'), target: '0.1.0' };
    const same = { ...NEWER, latest: '0.1.0', newer: false };
    show(check({ job: done }));
    expect(await screen.findByText(/0\.2\.0 is available/)).toBeInTheDocument();
    expect(screen.queryByText(/^Updated to/)).not.toBeInTheDocument();
    cleanup();
    show(check({ update: same, job: done }), { 'POST /api/updates/check': check({ update: same, job: done }) });
    expect(await screen.findByText('Updated to 0.1.0.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByText('You’re on the latest version.')).toBeInTheDocument();
    expect(screen.queryByText(/^Updated to/)).not.toBeInTheDocument();
  });

  it('never claims to be up to date when it could not check', async () => {
    show(check({ update: null, checkedAt: null }), { 'POST /api/updates/check': reply(502, { code: 'update_check_failed', error: 'x' }) });
    expect(await screen.findByText('Couldn’t check for updates.')).toBeInTheDocument();
    expect(screen.queryByText(/latest version/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t reach GitHub');
  });

  it('switches overnight updates on', async () => {
    const calls = show(check(), { 'PATCH /api/settings': { autoUpdate: true } });
    const box = await screen.findByRole('switch', { name: 'Update automatically overnight' });
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    await waitFor(() => expect(box).toBeChecked());
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ autoUpdate: true });
  });

  it('explains a refused request', async () => {
    show(check(), { 'POST /api/updates/install': reply(409, { code: 'update_in_progress', error: 'x' }) });
    await userEvent.click(await screen.findByRole('button', { name: 'Update now' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, update' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('An update is already in progress.');
  });
});
