import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createSettings } from '../../../src/server/settings/settings.js';
import { createUpdateInstaller, inUpdateWindow, mayAutoInstall, startAutoUpdater } from '../../../src/server/updates/install.js';
import { makeTempDir, makeTestDb } from '../../helpers/db.js';

const T0 = new Date('2026-12-09T08:30:00Z'); // Wednesday 2:30 AM in Chicago
const SYSTEM = { kind: 'system' } as const;

function setup(version = '0.1.0') {
  const { dir } = makeTempDir();
  const clock = { now: T0 };
  const at = (v: string) => createUpdateInstaller({ dataDir: dir, version: v, now: () => clock.now });
  mkdirSync(join(dir, 'update-status'), { recursive: true });
  const file = (name: string) => join(dir, 'update-status', name);
  return {
    dir,
    clock,
    at,
    installer: at(version),
    later: (ms: number) => (clock.now = new Date(clock.now.getTime() + ms)),
    file,
    request: join(dir, 'update', 'request'),
    checkIn: (tag = 'latest', when = clock.now) => writeFileSync(file('helper.json'), JSON.stringify({ helper: 1, at: Math.floor(when.getTime() / 1000), tag })),
    /** What the helper does: takes the request, then reports a step. */
    step(step: string) {
      rmSync(join(dir, 'update', 'request'), { force: true });
      writeFileSync(file('status.json'), JSON.stringify({ step }));
    },
  };
}

describe('helper()', () => {
  it('is ready after a recent check-in, pinned for an exact version, else missing', () => {
    const t = setup();
    expect(t.installer.helper()).toBe('missing');
    for (const tag of ['latest', 'beta', '0.2', '0']) {
      t.checkIn(tag);
      expect(t.installer.helper(), tag).toBe('ready');
    }
    for (const tag of ['0.1.0', '0.3.0-beta.4']) {
      t.checkIn(tag);
      expect(t.installer.helper(), tag).toBe('pinned');
    }
    t.checkIn('latest', new Date(T0.getTime() - 8 * 86_400_000));
    expect(t.installer.helper()).toBe('missing');
  });

  it.each([
    ['not JSON', 'hello'],
    ['the wrong shape', '{"helper":"x"}'],
    ['huge', JSON.stringify({ helper: 1, at: T0.getTime() / 1000, tag: 'latest', pad: 'x'.repeat(5000) })],
  ])('is missing when the file is %s', (_n, body) => {
    const t = setup();
    writeFileSync(t.file('helper.json'), body);
    expect(t.installer.helper()).toBe('missing');
  });
});

describe('job()', () => {
  it('follows a request through to the new version', () => {
    const t = setup();
    expect(t.installer.job()).toBeNull();
    t.installer.request({ target: '0.2.0', auto: false });
    const job = (state: string) => ({ state, from: '0.1.0', target: '0.2.0' });
    expect(t.installer.job()).toEqual(job('waiting'));
    expect(() => t.installer.request({ target: '0.2.0', auto: false })).toThrow(/in progress/);
    t.step('downloading');
    expect(t.installer.job()).toEqual(job('downloading'));
    t.step('restarting');
    expect(t.at('0.2.0').job()).toEqual(job('restarting'));
    t.step('done');
    expect(t.at('0.2.0').job()).toEqual(job('updated'));
    expect(t.installer.job()).toEqual(job('unchanged'));
    t.later(25 * 3_600_000);
    expect(t.at('0.2.0').job()).toBeNull();
  });

  it('withdraws a request nobody takes within a minute, and allows another', () => {
    const t = setup();
    t.installer.request({ target: '0.2.0', auto: false });
    t.later(61_000);
    expect(t.installer.job()?.state).toBe('not_picked_up');
    expect(existsSync(t.request)).toBe(false);
    expect(t.installer.job()?.state).toBe('not_picked_up');
    t.installer.request({ target: '0.2.0', auto: false });
    expect(t.installer.job()?.state).toBe('waiting');
  });

  it('a taken request is waiting until the first step, and an old status does not leak into it', () => {
    const t = setup();
    t.installer.request({ target: '0.2.0', auto: false });
    t.step('rolled_back');
    expect(t.installer.job()?.state).toBe('rolled_back');
    t.installer.request({ target: '0.3.0', auto: false });
    rmSync(t.request);
    t.later(90_000);
    expect(t.installer.job()).toEqual({ state: 'waiting', from: '0.1.0', target: '0.3.0' });
    t.later(2 * 3_600_000);
    expect(t.installer.job()?.state).toBe('stalled');
  });

  it.each(['download_failed', 'rolled_back', 'restarting'])('another version running means it worked, even after %s', (step) => {
    const t = setup();
    t.installer.request({ target: '0.2.0', auto: false });
    t.step(step);
    if (step === 'restarting') t.later(2 * 3_600_000);
    expect(t.at('0.2.0').lastJob()?.state).toBe('updated');
  });

  it('says "updated" for 10 minutes, but a failure for a day', () => {
    const t = setup();
    t.installer.request({ target: '0.2.0', auto: false });
    t.step('done');
    t.later(9 * 60_000);
    expect(t.at('0.2.0').job()?.state).toBe('updated');
    t.later(2 * 60_000);
    expect(t.at('0.2.0').job()).toBeNull();
    t.step('rolled_back');
    expect(t.installer.job()?.state).toBe('rolled_back');
  });

  it('a withdrawn request followed by the Terminal line counts as updated', () => {
    const t = setup();
    t.installer.request({ target: '0.2.0', auto: false });
    t.later(61_000);
    t.installer.job();
    expect(t.at('0.2.0').job()?.state).toBe('updated');
  });

  it('clears a request that is a link or a folder without following it', () => {
    const t = setup();
    t.installer.request({ target: '0.2.0', auto: false });
    const outside = join(t.dir, 'outside.txt');
    writeFileSync(outside, 'keep');
    rmSync(t.request);
    symlinkSync(outside, t.request);
    t.later(61_000);
    expect(t.installer.job()?.state).toBe('not_picked_up');
    expect(readFileSync(outside, 'utf8')).toBe('keep');
    expect(existsSync(t.request)).toBe(false);
  });
});

describe('overnight updates', () => {
  it.each([
    ['2026-12-09T08:00:00Z', 'America/Chicago', true], // Wed 2:00
    ['2026-12-09T09:59:00Z', 'America/Chicago', true], // Wed 3:59
    ['2026-12-09T10:00:00Z', 'America/Chicago', false], // Wed 4:00
    ['2026-12-09T07:59:00Z', 'America/Chicago', false], // Wed 1:59
    ['2026-12-13T08:30:00Z', 'America/Chicago', false], // Sun 2:30
    ['2026-12-12T13:30:00Z', 'Pacific/Auckland', false], // Sun 2:30, still Saturday in UTC
    ['2026-12-13T13:30:00Z', 'Pacific/Auckland', true], // Mon 2:30, still Sunday in UTC
    ['2026-12-09T06:30:00Z', 'America/Chicago', false], // Wed 0:30 (never hour 24)
  ])('%s in %s: %s', (iso, tz, want) => {
    expect(inUpdateWindow(new Date(iso), tz)).toBe(want);
  });

  it('tries each version once, but gives a failed download another night', () => {
    const last = { target: '0.2.0', at: T0.getTime() };
    const nextNight = T0.getTime() + 86_400_000;
    expect(mayAutoInstall('0.2.0', null, null, nextNight)).toBe(true);
    expect(mayAutoInstall('0.3.0', last, 'rolled_back', nextNight)).toBe(true);
    for (const s of ['rolled_back', 'stalled', null] as const) expect(mayAutoInstall('0.2.0', last, s, nextNight), String(s)).toBe(false);
    for (const s of ['download_failed', 'unchanged', 'not_picked_up'] as const) expect(mayAutoInstall('0.2.0', last, s, nextNight), s).toBe(true);
    expect(mayAutoInstall('0.2.0', last, 'download_failed', T0.getTime() + 600_000)).toBe(false);
  });

  const auto = (over: { on?: boolean; newer?: boolean; restarting?: boolean } = {}) => {
    const t = setup();
    t.checkIn();
    const { db } = makeTestDb();
    const settings = createSettings(db);
    settings.set('orgTimeZone', 'America/Chicago', SYSTEM);
    settings.set('autoUpdate', over.on ?? true, SYSTEM);
    const idle = vi.fn(async () => undefined);
    const u = startAutoUpdater({
      db,
      settings,
      installer: t.installer,
      check: async () => ({ latest: '0.2.0', newer: over.newer ?? true, notesUrl: '' }),
      idle,
      restarting: () => over.restarting ?? false,
      now: () => t.clock.now,
    });
    return { ...t, u, idle };
  };

  it('asks for the new version in the window, after any running sync', async () => {
    const t = auto();
    await t.u.runNow();
    expect(t.idle).toHaveBeenCalled();
    expect(t.installer.lastRequest()).toMatchObject({ target: '0.2.0', auto: true });
    t.u.stop();
  });

  it.each([
    ['it is switched off', { on: false }],
    ['nothing is newer', { newer: false }],
    ['the app is restarting', { restarting: true }],
  ])('does nothing when %s', async (_n, over) => {
    const t = auto(over);
    await t.u.runNow();
    expect(t.installer.lastRequest()).toBeNull();
    t.u.stop();
  });

  it('tries a failed download again two nights later (the night between was a Saturday)', async () => {
    const t = auto();
    await t.u.runNow();
    t.step('download_failed');
    t.later(2 * 86_400_000);
    await t.u.runNow();
    expect(existsSync(t.request)).toBe(true);
    t.u.stop();
  });

  it('withdraws a request nobody took, even outside the window', async () => {
    const t = auto();
    await t.u.runNow();
    t.later(3 * 3_600_000);
    await t.u.runNow();
    expect(existsSync(t.request)).toBe(false);
    expect(t.installer.job()?.state).toBe('not_picked_up');
    t.u.stop();
  });

  it('does not repeat a version that failed to start', async () => {
    const t = auto();
    await t.u.runNow();
    t.step('rolled_back');
    t.later(86_400_000);
    await t.u.runNow();
    expect(existsSync(t.request)).toBe(false);
    t.u.stop();
  });
});
