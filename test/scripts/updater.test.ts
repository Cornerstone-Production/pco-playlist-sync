import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeTempDir } from '../helpers/db.js';

const installer = readFileSync(new URL('../../scripts/install-mac.sh', import.meta.url), 'utf8');
const updater = /<<'UPDATER'[^\n]*\n([\s\S]*?)\nUPDATER\n/.exec(installer)![1]!;

/**
 * A stand-in for docker. "Images" are names: `ref-<tag>` is what a tag points at, `running` what the container runs.
 * `compose-ref` is the tag .env asks for. Pulling points that tag at "new". `broken` lists images that never answer.
 */
const FAKE_DOCKER = `#!/bin/bash
S="$FAKE_STATE"
echo "$*" >>"$S/calls"
want="$S/ref-$(cat "$S/compose-ref")"
[ ! -e "$S/docker-down" ] || exit 1
case "$*" in
  info) ;;
  "compose ps -q pco-playlist-sync") [ ! -s "$S/running" ] || echo cid ;;
  "compose config --images pco-playlist-sync") cat "$S/compose-ref" ;;
  "exec cid sh -c new="*)
    [ ! -e "$S/exec-fails" ] || exit 1
    rm -rf data/update/request
    [ ! -e "$S/old-request" ] || exit 3 ;;
  "exec cid node"*) ! grep -qx "$(cat "$S/running")" "$S/broken" 2>/dev/null ;;
  "exec -i cid sh"*) f="$S/$(basename "\${!#}").json"; cat >"$f"; cat "$f" >>"$S/reports"; echo >>"$S/reports" ;;
  "inspect -f {{.Image}} cid") cat "$S/running" ;;
  "tag old worship-playlist-sync-previous:latest") echo old >"$S/ref-worship-playlist-sync-previous:latest" ;;
  "tag worship-playlist-sync-previous:latest "*) cat "$S/ref-worship-playlist-sync-previous:latest" >"$S/ref-$3" ;;
  "compose pull -q") [ ! -e "$S/offline" ] && echo new >"$want" ;;
  "compose up -d")
    if [ -e "$S/dies-on-up" ]; then : >"$S/running"; mv "$S/dies-on-up" "$S/docker-down"; exit 1; fi
    if [ -e "$S/killed-on-up" ]; then : >"$S/running"; rm "$S/killed-on-up"; kill -9 "$(cat "$S/pid")"; exit 1; fi
    cat "$want" >"$S/running" ;;
  "rmi worship-playlist-sync-previous:latest") rm -f "$S/ref-worship-playlist-sync-previous:latest" ;;
  "compose logs"*) echo "boom" ;;
  *) echo "unexpected: $*" >>"$S/unexpected"; exit 1 ;;
esac
`;
const KEEP = 'ref-worship-playlist-sync-previous:latest';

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
  writeFileSync(join(state, 'compose-ref'), 'app:latest');
  writeFileSync(join(state, 'ref-app:latest'), 'old\n');
  const read = (f: string) => (existsSync(join(state, f)) ? readFileSync(join(state, f), 'utf8').trim() : null);
  return {
    root,
    state,
    read,
    request: join(root, 'data', 'update', 'request'),
    marker: join(root, '.updating'),
    clear: (name: string) => rmSync(join(state, name)),
    flag: (name: string, body = '') => writeFileSync(join(state, name), body),
    steps: () => (read('reports') ?? '').split('\n').flatMap((l) => (l ? [JSON.parse(l) as { step?: string }] : [])).flatMap((r) => r.step ?? []),
    run: () => {
      try {
        execFileSync('/bin/bash', ['-c', 'echo $$ >"$FAKE_STATE/pid"; exec /bin/bash "$0"', join(root, 'updater.sh')], {
          cwd: '/',
          env: { HOME: dir, FAKE_STATE: state, PPS_UPDATER_PATH: `${bin}:/usr/bin:/bin`, PPS_UPDATER_CHECKS: '4', PPS_UPDATER_PAUSE: '0.02', PPS_UPDATER_TICK: '0.01' },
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
    expect(t.read('calls')).not.toMatch(/pull|up -d|new=/);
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
    expect(t.read(KEEP)).toBeNull();
    expect(existsSync(t.marker)).toBe(false);
    expect(t.read('calls')!.indexOf('new=')).toBeLessThan(t.read('calls')!.indexOf('compose pull'));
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
    expect(t.read(KEEP)).toBe('old');
    // It keeps trying to go back on later runs, then stops and leaves the kept version for a person.
    for (let i = 0; i < 5; i++) t.run();
    expect(existsSync(t.marker)).toBe(false);
    expect(t.read(KEEP)).toBe('old');
    const calls = t.read('calls')!.length;
    t.run();
    expect(t.read('calls')!.slice(calls)).not.toContain('up -d');
  });

  it('goes back to the version that ran, even when .env was changed to another tag', () => {
    const t = setup('PPS_VERSION=latest\n');
    t.flag('compose-ref', 'app:other');
    t.flag('broken', 'new\n');
    writeFileSync(t.request, '1');
    t.run();
    expect(t.read('running')).toBe('old');
    expect(t.steps()).toEqual(['downloading', 'restarting', 'rolled_back']);
  });

  it.each([
    ['killed', 'killed-on-up', () => undefined],
    ['cut off from Docker', 'dies-on-up', (t: ReturnType<typeof setup>) => t.clear('docker-down')],
  ])('finishes on the next run when it is %s in the middle of the restart', (_n, flag, recover) => {
    const t = setup();
    t.flag(flag);
    writeFileSync(t.request, '1');
    expect(t.run()).not.toBe(0);
    expect(t.read('running')).toBe(''); // the app is down
    expect(existsSync(t.marker)).toBe(true);
    recover(t);
    expect(t.run()).toBe(0);
    expect(t.read('running')).toBe('new');
    expect(t.steps()).toEqual(['downloading', 'restarting', 'done']);
    expect(existsSync(t.marker)).toBe(false);
  });

  it('drops a request from before the Mac slept', () => {
    const t = setup();
    t.flag('old-request');
    writeFileSync(t.request, '1');
    expect(t.run()).toBe(0);
    expect(existsSync(t.request)).toBe(false);
    expect(t.read('calls')).not.toContain('pull');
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
    t.flag('running');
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
