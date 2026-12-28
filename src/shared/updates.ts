/** What the Version and updates card shows about installing updates (GET /api/updates). */

/**
 * ready: the Mac helper checked in lately, so the app can be updated from the page.
 * pinned: it did, but .env names one exact version, so there is nothing to update to.
 * missing: no helper (an older install, or not a Mac).
 */
export type UpdateHelperState = 'ready' | 'pinned' | 'missing';

export const ACTIVE_UPDATE_STATES = ['waiting', 'downloading', 'restarting'] as const;
export type UpdateJobState =
  | (typeof ACTIVE_UPDATE_STATES)[number]
  | 'updated'
  /** Finished, but the version is the same (nothing newer behind this install's tag). */
  | 'unchanged'
  | 'download_failed'
  /** The new version did not start; the old one is back. */
  | 'rolled_back'
  /** The helper never took the request; it was withdrawn. */
  | 'not_picked_up'
  /** The helper started and then went quiet. */
  | 'stalled';

export interface UpdateJob {
  state: UpdateJobState;
  from: string;
  target: string;
}

export const isUpdateActive = (job: UpdateJob | null | undefined): boolean => !!job && (ACTIVE_UPDATE_STATES as readonly string[]).includes(job.state);
