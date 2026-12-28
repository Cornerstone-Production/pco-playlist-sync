import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { isUpdateActive, type UpdateJob } from '../../shared/updates';
import { api, friendlyError, type UpdateCheck } from '../api';
import { formatDateTime, httpUrl } from '../format';
import { reloadPage } from '../reload';
import { ConfirmAction } from './ConfirmAction';
import { CopyText } from './CopyText';

const GUIDE_URL = 'https://github.com/Cornerstone-Production/pco-playlist-sync/blob/dev/docs/install-mac.md#update-the-app';
/** Joined with ; because Windows PowerShell 5 doesn't know &&. */
const TERMINAL_LINE = 'cd ~/pco-playlist-sync; docker compose pull; docker compose up -d';
const POLL_MS = 3000;

/** What is happening, or how the last update ended. */
function JobMessage({ job, current }: { job: UpdateJob; current: string }) {
  switch (job.state) {
    case 'waiting':
      return <p role="status">Starting the update…</p>;
    case 'downloading':
      return <p role="status">Downloading version {job.target}. The app keeps working while it downloads.</p>;
    case 'restarting':
      return <p role="status">Restarting. This page comes back by itself in a few minutes.</p>;
    case 'updated':
      return (
        <p role="status" className="ok">
          Updated to {current}.
        </p>
      );
    case 'unchanged':
      return <p role="status">The update finished, but this install is still on {current}. The new version may not be ready to download yet. Try again later.</p>;
    case 'download_failed':
      return (
        <p role="alert" className="error">
          Couldn’t download the update. Check that the Mac is online, then try again.
        </p>
      );
    case 'rolled_back':
      return (
        <p role="alert" className="error">
          Version {job.target} didn’t start, so the app went back to {current}. Nothing was lost. To report it, use <Link to="/settings?tab=logs">Copy diagnostics</Link>.
        </p>
      );
    case 'not_picked_up':
      return (
        <p role="alert" className="error">
          The update didn’t start. Use the Terminal line below instead.
        </p>
      );
    case 'stalled':
      return (
        <p role="alert" className="error">
          The update didn’t finish. The app is on {current}. You can try again, or use the Terminal line below.
        </p>
      );
  }
}

function TerminalUpdate() {
  return (
    <div>
      <p>To update, open Terminal (PowerShell on Windows) on the computer that runs the app, paste this line and press Return:</p>
      <CopyText text={TERMINAL_LINE} />
      <p className="muted small">If the app is installed in another folder, use that one after cd. On Proxmox it’s /opt/pco-playlist-sync, inside the container.</p>
    </div>
  );
}

/** Settings, Backups and version: which version runs, and installing a newer one. */
export function VersionAndUpdates() {
  const qc = useQueryClient();
  const updates = useQuery({
    queryKey: ['updates'],
    queryFn: api.updates,
    // Keeps asking through the restart, while the app doesn't answer.
    refetchInterval: (q) => (isUpdateActive(q.state.data?.job) ? POLL_MS : false),
  });
  const settings = useQuery({ queryKey: ['settings'], queryFn: api.settings });
  const install = useMutation({
    mutationFn: api.installUpdate,
    onSuccess: ({ job }) => qc.setQueryData<UpdateCheck>(['updates'], (old) => old && { ...old, job }),
  });
  const look = useMutation({
    mutationFn: api.checkUpdates,
    onSuccess: (d) => qc.setQueryData(['updates'], d),
  });
  const auto = useMutation({
    mutationFn: (autoUpdate: boolean) => api.updateSettings({ autoUpdate }),
    onSuccess: (s) => qc.setQueryData(['settings'], s),
  });

  // This page's own code is from the version it was loaded with: once another one has settled in, load it afresh.
  const loadedWith = useRef<string | null>(null);
  const data = updates.data;
  const active = isUpdateActive(data?.job);
  useEffect(() => {
    if (!data) return;
    loadedWith.current ??= data.current;
    if (!active && data.current !== loadedWith.current) reloadPage();
  }, [data, active]);

  if (!data) return <p className="muted">{updates.isError ? 'Couldn’t check for updates right now.' : 'Checking for updates…'}</p>;
  const { current, channel, update, checkedAt, helper } = data;
  const notes = httpUrl(update?.notesUrl);
  const newer = !!update?.newer;
  // "Updated to" is out of date once a newer version turns up or someone checks again.
  const job = data.job?.state === 'updated' && (newer || look.isSuccess) ? null : data.job;
  const needsTerminal = newer && !active && (helper === 'missing' || job?.state === 'not_picked_up' || job?.state === 'stalled');
  return (
    <>
      <dl className="facts">
        <div>
          <dt>Version</dt>
          <dd>{current}</dd>
        </div>
        <div>
          <dt>Channel</dt>
          <dd>{channel === 'beta' ? 'Beta' : 'Stable'}</dd>
        </div>
      </dl>
      {job && <JobMessage job={job} current={current} />}
      {!active && newer && (
        <p className="note">
          Version {update.latest} is available.{' '}
          {notes && (
            <a href={notes} target="_blank" rel="noopener noreferrer">
              Release notes
            </a>
          )}
        </p>
      )}
      {!active && !newer && (checkedAt ? !job && <p role="status">You’re on the latest version.</p> : <p role="status">Couldn’t check for updates.</p>)}
      {!active && newer && helper === 'ready' && (
        <p>
          <ConfirmAction
            label="Update now"
            question={`Update to ${update.latest}? The app will be unavailable for a few minutes. Your playlists and settings are kept.`}
            confirmLabel="Yes, update"
            onConfirm={() => install.mutate()}
            busy={install.isPending}
          />
        </p>
      )}
      {!active && (
        <div className="update-check">
          <button type="button" className={newer ? 'link' : 'secondary'} onClick={() => look.mutate()} disabled={look.isPending || install.isPending}>
            {look.isPending ? 'Checking…' : 'Check for updates'}
          </button>
          {checkedAt && <span className="muted small">Last checked {formatDateTime(checkedAt)}</span>}
        </div>
      )}
      {look.isError && !active && (
        <p role="alert" className="error">
          {friendlyError(look.error)}
        </p>
      )}
      {install.isError && (
        <p role="alert" className="error">
          {friendlyError(install.error)}
        </p>
      )}
      {newer && helper === 'pinned' && <p className="muted">This install is set to stay on {current}. To change that, edit PPS_VERSION in its .env file.</p>}
      {needsTerminal && <TerminalUpdate />}
      {helper === 'missing' && (
        <p className="muted small">
          On a Mac, you can{' '}
          <a href={GUIDE_URL} target="_blank" rel="noopener noreferrer">
            add an Update button here
          </a>
          .
        </p>
      )}
      {helper === 'ready' && settings.data && (
        <>
          <div className="field">
            <label className="check">
              <input type="checkbox" role="switch" checked={settings.data.autoUpdate} disabled={auto.isPending} onChange={(e) => auto.mutate(e.target.checked)} />
              Update automatically overnight
            </label>
          </div>
          <p className="muted">Between 2 and 4 AM, except the night before a Sunday. If a new version doesn’t start, the app goes back to the one before.</p>
          {auto.isError && (
            <p role="alert" className="error">
              {friendlyError(auto.error)}
            </p>
          )}
        </>
      )}
    </>
  );
}
