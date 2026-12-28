import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeTempDir } from '../helpers/db.js';

const installer = readFileSync(new URL('../../scripts/install-mac.sh', import.meta.url), 'utf8');
const updater = /<<'UPDATER'[^\n]*\n([\s\S]*?)\nUPDATER\n/.exec(installer)![1]!;

/**
 * A stand-in for docker. "Images" are names: `state/ref` is what the tag points at, `state/running` what the container
 * runs, `state/keep` the kept copy. Pulling points the tag at "new". `state/broken` lists images that never answer.
 */
const FAKE_DOCKER = `#!/bin/bash
S="$FAKE_STATE"
echo "$*" >>"$S/calls"
case "$*" in
  "compose ps -q pco-playlist-sync") [ -e "$S/stopped" ] || echo cid ;;
  "exec cid rm -rf /data/update/request") [ ! -e "$S/exec-fails" ] && rm -rf data/update/request ;;
  "exec cid node"*) ! grep -qx "$(cat "$S/running")" "$S/broken" 2>/dev/null ;;
  "exec -i cid sh"*) cat >"$S/$(basename "\${!#}").json"; cat "$S/$(basename "\${!#}").json" >>"$S/reports"; echo >>"$S/reports" ;;
  "inspect -f {{.Image}} cid") cat "$S/running" ;;
  "inspect -f {{.Config.Image}} cid") echo app:latest ;;
  "tag old worship-playlist-sync-previous:latest") echo old >"$S/keep" ;;
  "tag worship-playlist-sync-previous:latest app:latest") cat "$S/keep" >"$S/ref" ;;
  "compose pull -q") [ ! -e "$S/offline" ] && echo new >"$S/ref" ;;
  "compose up -d") cat "$S/ref" >"$S/running" ;;
  "rmi worship-playlist-sync-previous:latest") rm -f "$S/keep" ;;
  "compose logs"*) echo "boom" ;;
  *) echo "unexpected: $*" >>"$S/unexpected"; exit 1 ;;
esac
`;

function setup(env = 'PPS_VERSION=beta\n') {
  const { dir } = makeTempDir();
  const root = join(dir, 'my install');
  const state = join(dir, 'state');
  const bin = join(dir, 'bin');
  for (const d of [join(root, 'data', 'update'), state, bin]) mkdirSync(d, { recursive: true });
  writeFileSync(join(root, 'updater.sh'), updater);
  writeFileSync(join(root, '.env'), env);
  writeFileSync(join(bin, 'docker'), FAKE_DOCKER);
  chmodSync(join(bin, 'docker'), 0o755);
  writeFileSync(join(state, 'running'), 'old\n');
  writeFileSync(join(state, 'ref'), 'old\n');
  const read = (f: string) => (existsSync(join(state, f)) ? readFileSync(join(state, f), 'utf8').trim() : null);
  return {
    root,
    state,
    read,
    request: join(root, 'data', 'update', 'request'),
    flag: (name: string, body = '') => writeFileSync(join(state, name), body),
    steps: () => (read('reports') ?? '').split('\n').flatMap((l) => (l ? [JSON.parse(l) as { step?: string }] : [])).flatMap((r) => r.step ?? []),
    run: () => {
      try {
        execFileSync('/bin/bash', [join(root, 'updater.sh')], {
          cwd: '/',
          env: { HOME: dir, FAKE_STATE: state, PPS_UPDATER_PATH: `${bin}:/usr/bin:/bin`, PPS_UPDATER_START_WAIT: '2', PPS_UPDATER_PAUSE: '0.1' },
        });
        return 0;
      } catch (e) {
        return (e as { status: number }).status;
      }
    },
  };
}

describe('the Mac update helper', () => {
  it('only checks in when nothing was asked', () => {
    const t = setup();
    expect(t.run()).toBe(0);
    expect(JSON.parse(t.read('helper.json')!)).toEqual({ helper: 1, at: expect.any(Number) as number, tag: 'beta' });
    expect(t.read('calls')).not.toMatch(/pull|up -d|rm -rf/);
    expect(t.read('unexpected')).toBeNull();
  });

  it.each([
    ['', 'latest'],
    ['PPS_VERSION=0.1.0\n', '0.1.0'],
    ['PPS_VERSION="x\\"y"\n', 'xy'],
  ])('reports the version tag from .env (%j)', (env, tag) => {
    const t = setup(env);
    t.run();
    expect((JSON.parse(t.read('helper.json')!) as { tag: string }).tag).toBe(tag);
  });

  it('updates, and takes the request first', () => {
    const t = setup();
    writeFileSync(t.request, '$(touch /tmp/never)');
    expect(t.run()).toBe(0);
    expect(t.steps()).toEqual(['downloading', 'restarting', 'done']);
    expect(t.read('running')).toBe('new');
    expect(existsSync(t.request)).toBe(false);
    expect(t.read('keep')).toBeNull();
    expect(t.read('calls')!.indexOf('rm -rf')).toBeLessThan(t.read('calls')!.indexOf('compose pull'));
    expect(t.read('unexpected')).toBeNull();
  });

  it('leaves the app running when the download fails', () => {
    const t = setup();
    t.flag('offline');
    writeFileSync(t.request, '1');
    expect(t.run()).toBe(1);
    expect(t.steps()).toEqual(['downloading', 'download_failed']);
    expect(t.read('running')).toBe('old');
    expect(t.read('calls')).not.toContain('up -d');
  });

  it('goes back when the new version does not answer, and keeps its messages', () => {
    const t = setup();
    t.flag('broken', 'new\n');
    writeFileSync(t.request, '1');
    expect(t.run()).toBe(1);
    expect(t.steps()).toEqual(['downloading', 'restarting', 'rolled_back']);
    expect(t.read('running')).toBe('old');
    expect(readFileSync(join(t.root, 'updater.log'), 'utf8')).toContain('boom');
    expect(t.read('unexpected')).toBeNull();
  });

  it('claims nothing when neither version answers', () => {
    const t = setup();
    t.flag('broken', 'new\nold\n');
    writeFileSync(t.request, '1');
    expect(t.run()).toBe(1);
    expect(t.steps()).toEqual(['downloading', 'restarting']);
    expect(t.read('keep')).toBe('old'); // still there for a person to use
  });

  it('stops when the request cannot be taken, so it cannot loop', () => {
    const t = setup();
    t.flag('exec-fails');
    writeFileSync(t.request, '1');
    expect(t.run()).toBe(1);
    expect(t.read('calls')).not.toContain('compose pull');
  });

  it('does nothing while the app is stopped', () => {
    const t = setup();
    t.flag('stopped');
    writeFileSync(t.request, '1');
    expect(t.run()).toBe(0);
    expect(t.read('calls')).toBe('compose ps -q pco-playlist-sync');
  });

  it('never follows a request that is a link', () => {
    const t = setup();
    const secret = join(t.state, 'secret');
    writeFileSync(secret, 'keep me');
    symlinkSync(secret, t.request);
    expect(t.run()).toBe(0);
    expect(readFileSync(secret, 'utf8')).toBe('keep me');
    expect(t.steps()).toContain('done');
  });
});
