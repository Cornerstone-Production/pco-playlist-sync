import { closeSync, fstatSync, lstatSync, mkdirSync, openSync, readSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { isUpdateActive, type UpdateHelperState, type UpdateJob } from '../../shared/updates.js';
import { audit, type Actor } from '../audit/audit.js';
import type { Db } from '../db/client.js';
import type { Settings } from '../settings/settings.js';
import { parseSemver, type UpdateInfo } from './check.js';

/**
 * Installing updates. The app cannot replace its own container, so it leaves a request file and a small helper on
 * the host (updater.sh, see scripts/install-mac.sh) runs one fixed update. The helper never reads the request, only
 * notices it, and reports back by writing status files from inside the container.
 *
 *   update/request                the request. The host watches this folder: write nothing else in it.
 *   update-status/requested.json  what was asked for (ours)
 *   update-status/status.json     the current step (the helper's; deleted before each request)
 *   update-status/helper.json     the helper's last check-in
 */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** The helper starts within a second or two of a request; after this long nobody is listening. */
export const PICKUP_MS = MINUTE;
/** Longer than the helper's own limits for a slow download, starting, and going back. */
const STALLED_MS = 2 * HOUR;
const HELPER_FRESH_MS = 7 * DAY;
/** Counted from the request. After a slower update the page just says it's on the latest version. */
const SHOW_UPDATED_MS = 10 * MINUTE;
const SHOW_RESULT_MS = DAY;
const MAX_FILE_BYTES = 4096;

const requestedSchema = z.object({
  at: z.number(),
  from: z.string().max(100),
  target: z.string().max(100),
  auto: z.boolean(),
  withdrawn: z.boolean().optional(),
});
type Requested = z.infer<typeof requestedSchema>;
const statusSchema = z.object({ step: z.enum(['downloading', 'restarting', 'done', 'download_failed', 'rolled_back']) });
const helperSchema = z.object({ helper: z.number(), at: z.number(), tag: z.string().max(128) });

/** A small JSON file that matches the schema, else null (missing, huge, half-written, not JSON). */
function readJson<T>(path: string, schema: z.ZodType<T>): T | null {
  let fd: number | undefined;
  try {
    fd = openSync(path, 'r');
    const { size } = fstatSync(fd);
    if (size > MAX_FILE_BYTES) return null;
    const buf = Buffer.alloc(size);
    const n = readSync(fd, buf, 0, size, 0);
    const parsed = schema.safeParse(JSON.parse(buf.toString('utf8', 0, n)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

const present = (path: string): boolean => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

export interface UpdateInstaller {
  helper(): UpdateHelperState;
  /** The update in progress, or the last one's result for a while. Withdraws a request nobody took. */
  job(): UpdateJob | null;
  /** The same, however long ago. */
  lastJob(): UpdateJob | null;
  lastRequest(): Requested | null;
  /** Asks the helper to update. Throws if one is in progress. */
  request(r: { target: string; auto: boolean }): void;
}

export function createUpdateInstaller(o: { dataDir: string; version: string; now?: () => Date }): UpdateInstaller {
  const now = () => (o.now ?? (() => new Date()))().getTime();
  const requestDir = join(o.dataDir, 'update');
  const statusDir = join(o.dataDir, 'update-status');
  const requestFile = join(requestDir, 'request');
  const requestedFile = join(statusDir, 'requested.json');
  const statusFile = join(statusDir, 'status.json');

  const saveRequested = (r: Requested) => {
    const tmp = `${requestedFile}.tmp`;
    writeFileSync(tmp, JSON.stringify(r));
    renameSync(tmp, requestedFile);
  };
  const lastRequest = () => readJson(requestedFile, requestedSchema);

  const lastJob = (): UpdateJob | null => {
    const r = lastRequest();
    if (!r) return null;
    const age = now() - r.at;
    const as = (state: UpdateJob['state']): UpdateJob => ({ state, from: r.from, target: r.target });
    // Another version running means the update happened, whatever was reported (or someone used the Terminal line).
    const result = (state: UpdateJob['state']) => as(o.version === r.from ? state : 'updated');
    if (r.withdrawn) return result('not_picked_up');
    if (present(requestFile)) {
      if (age < PICKUP_MS) return as('waiting');
      rmSync(requestFile, { recursive: true, force: true });
      saveRequested({ ...r, withdrawn: true });
      return result('not_picked_up');
    }
    const step = readJson(statusFile, statusSchema)?.step;
    if (step === 'done') return result('unchanged');
    if (step === 'download_failed' || step === 'rolled_back') return result(step);
    if (age >= STALLED_MS) return result('stalled');
    return as(step ?? 'waiting');
  };
  const job = () => {
    const j = lastJob();
    const at = lastRequest()?.at ?? 0;
    const showFor = j?.state === 'updated' ? SHOW_UPDATED_MS : SHOW_RESULT_MS;
    return j && (isUpdateActive(j) || now() - at < showFor) ? j : null;
  };

  return {
    helper() {
      const h = readJson(join(statusDir, 'helper.json'), helperSchema);
      if (!h || Math.abs(now() - h.at * 1000) > HELPER_FRESH_MS) return 'missing';
      return parseSemver(h.tag) ? 'pinned' : 'ready';
    },
    job,
    lastJob,
    lastRequest,
    request({ target, auto }) {
      if (isUpdateActive(job())) throw new Error('An update is already in progress');
      mkdirSync(requestDir, { recursive: true });
      mkdirSync(statusDir, { recursive: true });
      rmSync(statusFile, { force: true });
      saveRequested({ at: now(), from: o.version, target, auto });
      writeFileSync(requestFile, '1');
    },
  };
}

/** Hour (0-23) and weekday (0 = Sunday) in a time zone. */
function localTime(at: Date, timeZone: string): { hour: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23', weekday: 'short' }).formatToParts(at);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { hour: Number(part('hour')), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(part('weekday')) };
}

/** The overnight window: 2:00 to 3:59 local time, never on a Sunday (services follow within hours). */
export function inUpdateWindow(at: Date, timeZone: string): boolean {
  const { hour, weekday } = localTime(at, timeZone);
  return (hour === 2 || hour === 3) && weekday !== 0;
}

/** Whether to try this version by itself: once each, or again another night if the last try never got to restart the app. */
export function mayAutoInstall(target: string, last: { target: string; at: number } | null, lastState: UpdateJob['state'] | null, now: number): boolean {
  if (!last || last.target !== target) return true;
  return (lastState === 'download_failed' || lastState === 'unchanged' || lastState === 'not_picked_up') && now - last.at > 12 * HOUR;
}

const CHECK_EVERY_MS = 10 * MINUTE;

export interface AutoUpdaterOptions {
  db: Db;
  settings: Settings;
  installer: UpdateInstaller;
  check: () => Promise<UpdateInfo | null>;
  /** Resolves when no sync is running. */
  idle: () => Promise<void>;
  /** True while the app is restarting to restore a backup. */
  restarting: () => boolean;
  now?: () => Date;
  onError?: (e: unknown) => void;
}

/** Looks every 10 minutes whether an overnight update is due, and asks the helper for it. */
export function startAutoUpdater(o: AutoUpdaterOptions): { stop(): void; runNow(): Promise<void> } {
  const now = o.now ?? (() => new Date());
  let stopped = false;
  const due = () =>
    !stopped && !o.restarting() && o.settings.get('autoUpdate') && inUpdateWindow(now(), o.settings.get('orgTimeZone')) && o.installer.helper() === 'ready';
  const runNow = async () => {
    try {
      o.installer.lastJob(); // withdraws an unanswered request even when no page is open
      if (!due()) return;
      const info = await o.check();
      if (!info?.newer) return;
      await o.idle();
      const job = o.installer.lastJob();
      // Checked again: waiting for a sync can take a while.
      if (!due() || isUpdateActive(job) || !mayAutoInstall(info.latest, o.installer.lastRequest(), job?.state ?? null, now().getTime())) return;
      requestUpdate(o.db, o.installer, { target: info.latest, auto: true }, { kind: 'system' });
    } catch (e) {
      o.onError?.(e);
    }
  };
  const timer = setInterval(() => void runNow(), CHECK_EVERY_MS);
  timer.unref();
  return {
    runNow,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}

/** Asks the helper to update and records who did. */
export function requestUpdate(db: Db, installer: UpdateInstaller, r: { target: string; auto: boolean }, actor: Actor): void {
  installer.request(r);
  audit(db, { actor, action: 'update.requested', targetType: 'app', targetId: r.target, after: { auto: r.auto } });
}
