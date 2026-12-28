import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { queryAudit } from '../../../src/server/audit/audit.js';
import type { Db } from '../../../src/server/db/client.js';
import { users } from '../../../src/server/db/schema.js';
import type { RestartRequest } from '../../../src/server/services.js';
import { clearUpdateCache } from '../../../src/server/updates/check.js';
import * as runner from '../../../src/server/sync/runner.js';
import { buildRouteTestApp, connectPco, sessionCookieOf, setupOwner, useMockServers } from '../../helpers/app.js';

useMockServers();

vi.mock('../../../src/server/sync/runner.js', async (orig) => {
  const actual = await orig<typeof import('../../../src/server/sync/runner.js')>();
  return { ...actual, syncAll: vi.fn(actual.syncAll) };
});

let app: FastifyInstance;
let db: Db;
let cookie: string;
let backupDir: string;
let restarts: RestartRequest[];

beforeEach(async () => {
  clearUpdateCache();
  ({ app, db, backupDir, restarts } = await buildRouteTestApp());
  cookie = await setupOwner(app);
});

const req = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object, c = cookie) =>
  app.inject({ method, url, headers: { cookie: c }, ...(payload ? { payload } : {}) });

describe('settings', () => {
  it('GET returns settings and no secrets', async () => {
    await connectPco(app, cookie);
    const res = await req('GET', '/api/settings');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      syncIntervalMinutes: 60,
      matchThreshold: 0.75,
      closeCallMargin: 0.05,
      logRetentionDays: 365,
      orgTimeZone: expect.any(String),
      updateChannel: 'stable',
      autoUpdate: false,
      skipWords: [],
      setupComplete: false,
    });
    expect(res.body).not.toContain('pco-secret');
    expect(res.body).not.toMatch(/secret|token|clientId/i);
  });

  it('PATCH validates the whole body, stores and audits each change', async () => {
    const res = await req('PATCH', '/api/settings', { syncIntervalMinutes: 30, updateChannel: 'beta' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ syncIntervalMinutes: 30, updateChannel: 'beta' });
    expect(queryAudit(db, { action: 'settings.changed', limit: 10 }).items.map((e) => e.targetId).sort()).toEqual([
      'syncIntervalMinutes',
      'updateChannel',
    ]);

    for (const bad of [
      { syncIntervalMinutes: 5 },
      { matchThreshold: 2 },
      { orgTimeZone: 'Mars/Base' },
      { updateChannel: 'nightly' },
      { unknownKey: 1 },
      { setupComplete: true },
      {},
      { syncIntervalMinutes: 45, matchThreshold: 'high' },
    ]) {
      expect((await req('PATCH', '/api/settings', bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect((await req('GET', '/api/settings')).json().syncIntervalMinutes).toBe(30); // nothing partially applied
  });

  it('PATCH skipWords normalizes the list and rejects too many', async () => {
    expect((await req('GET', '/api/settings')).json().skipWords).toEqual([]);
    const res = await req('PATCH', '/api/settings', { skipWords: ['  Funeral ', 'funeral'] });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().skipWords).toEqual(['Funeral']);
    const many = Array.from({ length: 21 }, (_, i) => `word${i}`);
    const bad = await req('PATCH', '/api/settings', { skipWords: many });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().code).toBe('skip_words_invalid');
    expect((await req('GET', '/api/settings')).json().skipWords).toEqual(['Funeral']);
  });

  it('requires a session', async () => {
    expect((await app.inject({ method: 'GET', url: '/api/settings' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PATCH', url: '/api/settings', payload: { syncIntervalMinutes: 30 } })).statusCode).toBe(401);
  });
});

describe('backups', () => {
  const FILE = 'app-0.1.0-s3-2026-12-01T10-00-00-000Z.db';

  function seedBackup(file = FILE) {
    writeFileSync(join(backupDir, file), 'sqlite');
  }

  async function adminCookie(): Promise<string> {
    const inv = await req('POST', '/api/users/invites');
    const token = inv.json<{ url: string }>().url.split('/invite/')[1]!;
    const acc = await app.inject({
      method: 'POST',
      url: `/api/invites/${token}/accept`,
      payload: { email: 'admin@example.org', password: 'another long password' },
    });
    return sessionCookieOf(acc);
  }

  it('the owner can delete one listed backup, and it is recorded', async () => {
    seedBackup();
    writeFileSync(join(backupDir, 'notes.txt'), 'x');
    const admin = await adminCookie();
    expect((await req('DELETE', `/api/backups/${FILE}`, undefined, admin)).statusCode).toBe(403);
    for (const bad of ['notes.txt', '..%2Fapp.db', 'nope.db']) expect((await req('DELETE', `/api/backups/${bad}`)).statusCode, bad).toBe(404);
    expect(existsSync(join(backupDir, FILE))).toBe(true);
    expect((await req('DELETE', `/api/backups/${FILE}`)).statusCode).toBe(204);
    expect((await req('GET', '/api/backups')).json()).toEqual([]);
    expect(existsSync(join(backupDir, 'notes.txt'))).toBe(true);
    expect(queryAudit(db, { action: 'backup.deleted', limit: 5 }).items).toMatchObject([{ targetId: FILE }]);
    expect((await req('DELETE', `/api/backups/${FILE}`)).statusCode).toBe(404);
  });

  it('lists backups without server paths', async () => {
    seedBackup();
    writeFileSync(join(backupDir, 'notes.txt'), 'x');
    const res = await req('GET', '/api/backups');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { file: FILE, appVersion: '0.1.0', schemaVersion: 3, createdAt: '2026-12-01T10:00:00.000Z', sizeBytes: 6 },
    ]);
    expect(res.body).not.toContain(backupDir);
  });

  it('restore: owner only, listed files only, needs confirm; then 202 and a restart that restores the file', async () => {
    seedBackup();
    const admin = await adminCookie();
    expect((await req('POST', `/api/backups/${FILE}/restore`, { confirm: true }, admin)).statusCode).toBe(403);

    for (const bad of ['..%2F..%2Fetc%2Fpasswd', '..%2Fapp.db', 'notes.txt', 'app-0.1.0-s3-2026-12-01T10-00-00-000Z.db.bak']) {
      expect((await req('POST', `/api/backups/${bad}/restore`, { confirm: true })).statusCode, bad).toBe(404);
    }
    const noConfirm = await req('POST', `/api/backups/${FILE}/restore`);
    expect(noConfirm.statusCode).toBe(400);
    expect(noConfirm.json().code).toBe('confirm_required');
    expect((await req('POST', `/api/backups/${FILE}/restore`, { confirm: false })).statusCode).toBe(400);
    expect(restarts).toEqual([]);

    const ok = await req('POST', `/api/backups/${FILE}/restore`, { confirm: true });
    expect(ok.statusCode, ok.body).toBe(202);
    expect(ok.json()).toEqual({ restoring: FILE, restarting: true });
    const ownerId = db.select().from(users).get()!.id;
    expect(restarts).toEqual([{ restoreFrom: join(backupDir, FILE), actor: { kind: 'user', userId: ownerId } }]);
    // Recorded only in the restored DB (by restartApp), never in the live one that is about to be replaced.
    expect(queryAudit(db, { action: 'backup.restored', limit: 5 }).items).toEqual([]);
  });

  it('once a restore starts, /api answers 503 restarting and a second restore is refused', async () => {
    seedBackup();
    expect((await req('POST', `/api/backups/${FILE}/restore`, { confirm: true })).statusCode).toBe(202);
    const again = await req('POST', `/api/backups/${FILE}/restore`, { confirm: true });
    expect(again.statusCode).toBe(503);
    expect(again.json().code).toBe('restarting');
    const status = await req('GET', '/api/settings');
    expect(status.statusCode).toBe(503);
    expect(status.json()).toMatchObject({ code: 'restarting' });
    expect(restarts).toHaveLength(1);
  });

  it('if the restart cannot start, 500 with no audit claiming success, and the app keeps serving', async () => {
    ({ app, db, backupDir } = await buildRouteTestApp({
      restartApp: () => {
        throw new Error('restartApp needs dbPath');
      },
    }));
    cookie = await setupOwner(app);
    seedBackup();
    const res = await req('POST', `/api/backups/${FILE}/restore`, { confirm: true });
    expect(res.statusCode).toBe(500);
    expect(res.json().code).toBe('restore_failed');
    expect(queryAudit(db, { action: 'backup.restored', limit: 5 }).items).toEqual([]);
    expect((await req('GET', '/api/settings')).statusCode).toBe(200);
  });

  it('in "schema too new" mode the owner can restore without confirm', async () => {
    ({ app, db, backupDir, restarts } = await buildRouteTestApp({ schemaTooNew: true }));
    cookie = await setupOwner(app);
    seedBackup();
    expect((await req('POST', `/api/backups/${FILE}/restore`)).statusCode).toBe(202);
    expect(restarts).toHaveLength(1);
  });
});

describe('GET /api/updates', () => {
  it('reports the current version and channel, checking the published repo by default', async () => {
    const f = vi.fn<typeof fetch>(async () => Response.json([]));
    ({ app } = await buildRouteTestApp({ fetch: f, version: '0.1.0' }));
    cookie = await setupOwner(app);
    const res = await req('GET', '/api/updates');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ current: '0.1.0', channel: 'stable', update: null, checkedAt: expect.any(String), helper: 'missing', job: null });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0]![0])).toBe('https://api.github.com/repos/Cornerstone-Production/pco-playlist-sync/releases?per_page=50');
    expect((await app.inject({ method: 'GET', url: '/api/updates' })).statusCode).toBe(401);
  });
});

describe('POST /api/updates/check', () => {
  it('asks GitHub again right away, and keeps the last answer when it can’t be reached', async () => {
    let latest = '0.1.0';
    let down = false;
    const f = vi.fn<typeof fetch>(async () => (down ? new Response('no', { status: 503 }) : Response.json([{ tag_name: `v${latest}` }])));
    const built = await buildRouteTestApp({ fetch: f, version: '0.1.0' });
    ({ app } = built);
    cookie = await setupOwner(app);
    expect((await req('GET', '/api/updates')).json().update.newer).toBe(false);
    latest = '0.2.0';
    built.clock.now = new Date(built.clock.now.getTime() + 60_000);
    expect((await req('GET', '/api/updates')).json().update.newer).toBe(false); // the day's saved answer
    const now = await req('POST', '/api/updates/check');
    expect(now.json()).toMatchObject({ update: { latest: '0.2.0', newer: true }, checkedAt: built.clock.now.toISOString() });
    down = true;
    const failed = await req('POST', '/api/updates/check');
    expect([failed.statusCode, failed.json().code]).toEqual([502, 'update_check_failed']);
    expect((await req('GET', '/api/updates')).json()).toMatchObject({ update: { latest: '0.2.0' }, checkedAt: built.clock.now.toISOString() });
    expect((await app.inject({ method: 'POST', url: '/api/updates/check' })).statusCode).toBe(401);
  });

  it('says it never checked when GitHub has not answered', async () => {
    ({ app } = await buildRouteTestApp({ fetch: vi.fn<typeof fetch>(async () => new Response('no', { status: 503 })), version: '0.1.0' }));
    cookie = await setupOwner(app);
    expect((await req('GET', '/api/updates')).json()).toMatchObject({ update: null, checkedAt: null });
  });
});

describe('POST /api/updates/install', () => {
  const NEWER = [{ tag_name: 'v0.2.0', html_url: 'https://github.com/x/y/releases/tag/v0.2.0' }];
  const start = async (releases: object[], tag: string | null) => {
    const built = await buildRouteTestApp({ fetch: vi.fn<typeof fetch>(async () => Response.json(releases)), version: '0.1.0' });
    ({ app, db } = built);
    cookie = await setupOwner(app);
    if (tag) {
      mkdirSync(join(built.dataDir, 'update-status'), { recursive: true });
      writeFileSync(join(built.dataDir, 'update-status', 'helper.json'), JSON.stringify({ helper: 1, at: built.clock.now.getTime() / 1000, tag }));
    }
    return built;
  };

  it('leaves a request for the helper, once, and records who asked', async () => {
    const { dataDir } = await start(NEWER, 'latest');
    expect((await req('GET', '/api/updates')).json()).toMatchObject({ helper: 'ready', job: null });
    const both = await Promise.all([req('POST', '/api/updates/install'), req('POST', '/api/updates/install')]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([202, 409]);
    expect(both.find((r) => r.statusCode === 409)!.json().code).toBe('update_in_progress');
    expect(existsSync(join(dataDir, 'update', 'request'))).toBe(true);
    expect((await req('GET', '/api/updates')).json().job).toEqual({ state: 'waiting', from: '0.1.0', target: '0.2.0' });
    const rows = queryAudit(db, { limit: 50 }).items.filter((e) => e.action === 'update.requested');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ targetId: '0.2.0', after: { auto: false } });
  });

  it.each([
    ['there is no helper', NEWER, null, 'update_helper_missing'],
    ['the install is pinned', NEWER, '0.1.0', 'update_helper_missing'],
    ['nothing is newer', [], 'latest', 'no_update'],
  ] as const)('refuses when %s', async (_n, releases, tag, code) => {
    const { dataDir } = await start([...releases], tag);
    const res = await req('POST', '/api/updates/install');
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe(code);
    expect(existsSync(join(dataDir, 'update'))).toBe(false);
  });

  it('needs a signed-in user', async () => {
    await start(NEWER, 'latest');
    expect((await app.inject({ method: 'POST', url: '/api/updates/install' })).statusCode).toBe(401);
  });
});

describe('skip words and background sync', () => {
  beforeEach(async () => {
    await connectPco(app, cookie);
  });

  it('starts a sync when skipWords change, without waiting for it, and only then', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let finished = false;
    const syncAll = vi.mocked(runner.syncAll);
    syncAll.mockImplementationOnce(async () => {
      await gate;
      finished = true;
      return {} as never;
    });
    const res = await req('PATCH', '/api/settings', { skipWords: ['Rehearsal'] });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().skipWords).toEqual(['Rehearsal']);
    expect(syncAll).toHaveBeenCalledTimes(1);
    expect(finished).toBe(false); // the response came back while the sync was still waiting
    release();
    await gate;
    await new Promise((r) => setImmediate(r));
    expect(finished).toBe(true);

    syncAll.mockClear();
    await req('PATCH', '/api/settings', { skipWords: ['Rehearsal'] }); // unchanged
    await req('PATCH', '/api/settings', { syncIntervalMinutes: 30 });
    expect(syncAll).not.toHaveBeenCalled();
  });

  it('logs a failing background sync instead of failing the request', async () => {
    vi.mocked(runner.syncAll).mockImplementationOnce(() => Promise.reject(new Error('boom')));
    const res = await req('PATCH', '/api/settings', { skipWords: ['Practice'] });
    expect(res.statusCode).toBe(200);
  });
});
