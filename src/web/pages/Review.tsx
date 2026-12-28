import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { PlanSong, ReviewReason, SpotifyTrack } from '../../shared/types';
import { api, ApiError, friendlyError, type ReviewItem } from '../api';
import { PageHeader } from '../components/PageHeader';
import { CandidateCard } from '../components/CandidateCard';
import { httpUrl, plural } from '../format';

const REASONS: Record<ReviewReason, string> = {
  low_confidence: 'The best match is a low-confidence guess.',
  close_call: 'It’s a close call between the top matches.',
  no_match: 'No match was found on Spotify, so the song is left off.',
  explicit: 'The only version found is explicit, so the song is left off.',
  pco_link_changed: 'The Spotify link in Planning Center changed since a match was chosen.',
  other_arrangement: 'You chose this track for another arrangement of this song. Use it for this one too?',
};

const LINK_KINDS: Record<string, string> = { spotify: 'Spotify', youtube: 'YouTube', apple_music: 'Apple Music', other: 'Link' };

type Key = { songId: string; arrangementId: string | null };
const sameKey = (a: Key, b: Key) => a.songId === b.songId && a.arrangementId === b.arrangementId;
const keyId = (k: Key) => `${k.songId}:${k.arrangementId ?? ''}`;

/** A song matched during this visit, kept as a one-line row until the page is left. */
interface CollapsedSong {
  key: Key;
  title: string;
  track: SpotifyTrack;
  /** The review item as first shown, so "Change" brings back the full row without a fetch. */
  item: ReviewItem;
  /** True until the server has saved the choice and re-synced the playlists that use it. */
  saving?: boolean;
}

/** Router state a "Change match" link may carry: the song's PCO title and author for the heading. */
export interface FocusState {
  title?: string | null;
  author?: string | null;
}

/** Saves a choice; the server's review list drops the song and the playlists that use it re-sync on the server. */
function useChoose(onDone: (msg: string, track: SpotifyTrack, key: Key) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, track }: { key: Key; track: SpotifyTrack }) => api.chooseTrack(key.songId, key.arrangementId, track.id),
    onSuccess: (res, { key, track }) => {
      qc.setQueryData<ReviewItem[]>(['review'], (old) => old?.filter((i) => !sameKey(i, key)));
      void qc.invalidateQueries({ queryKey: ['review'] });
      void qc.invalidateQueries({ queryKey: ['review-count'] });
      void qc.invalidateQueries({ queryKey: ['mappings'] });
      void qc.invalidateQueries({ queryKey: ['mapping-songs'] });
      const updated = res.syncs.filter((s) => s.result === 'updated').length;
      const failed = res.syncs.filter((s) => s.result === 'error').length;
      let msg = 'Match saved.';
      if (updated) msg += ` ${plural(updated, 'playlist')} updated.`;
      if (failed) msg += ` ${plural(failed, 'playlist')} couldn’t sync; check the dashboard.`;
      onDone(msg, track, key);
    },
  });
}

function SongDetails({ song, fallbackTitle }: { song: PlanSong | null; fallbackTitle: string }) {
  if (!song)
    return (
      <h2 className="review-title" tabIndex={-1}>
        {fallbackTitle}
      </h2>
    );
  const rows: [string, string | number | null][] = [
    ['Author', song.author],
    ['CCLI', song.ccli],
    ['Arrangement', song.arrangementName],
    ['Key', song.key],
    ['BPM', song.bpm],
  ];
  return (
    <>
      <h2 className="review-title" tabIndex={-1}>
        {song.title}
      </h2>
      <dl className="facts">
        {rows
          .filter(([, v]) => v !== null && v !== '')
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      {song.links.length > 0 && (
        <ul className="song-links">
          {song.links.map((l, i) => {
            const href = httpUrl(l.url);
            const label = `${LINK_KINDS[l.kind] ?? 'Link'} (${l.source === 'arrangement' ? 'arrangement' : 'song'})`;
            return (
              <li key={`${l.url}-${i}`}>
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {label}
                  </a>
                ) : (
                  <>
                    <span className="muted">{label}: </span>
                    <code>{l.url}</code>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function Candidates({
  label,
  tracks,
  currentId,
  currentLabel,
  onUse,
  busy,
}: {
  label: string;
  tracks: SpotifyTrack[];
  currentId?: string | null;
  currentLabel?: string;
  onUse: (t: SpotifyTrack) => void;
  busy: boolean;
}) {
  return (
    <ul className="candidates" aria-label={label}>
      {tracks.map((t) => (
        <li key={t.id}>
          <CandidateCard track={t} current={t.id === currentId} currentLabel={currentLabel} busy={busy} onUse={() => onUse(t)} />
        </li>
      ))}
    </ul>
  );
}

/** Manual Spotify search for one song. */
function SearchBox({ songKey, onUse, busy }: { songKey: Key; onUse: (t: SpotifyTrack) => void; busy: boolean }) {
  const id = useId();
  const [text, setText] = useState('');
  const [q, setQ] = useState<string | null>(null);
  const results = useQuery({
    queryKey: ['review-search', songKey.songId, songKey.arrangementId, q],
    queryFn: () => api.reviewSearch(songKey.songId, songKey.arrangementId, q!),
    enabled: q !== null,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) setQ(text.trim());
  };
  return (
    <div className="review-search">
      <form onSubmit={submit} className="search-row">
        <div className="field">
          <label htmlFor={`${id}-q`}>Search Spotify</label>
          <input id={`${id}-q`} type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Title, artist or a Spotify link" />
        </div>
        <button type="submit" className="secondary" disabled={!text.trim()}>
          Search
        </button>
      </form>
      {results.isFetching && <p className="muted">Searching…</p>}
      {results.isError && (
        <p className="error" role="alert">
          {friendlyError(results.error)}
        </p>
      )}
      {results.isSuccess && results.data.length === 0 && <p className="muted">No clean (non-explicit) tracks found for “{q}”.</p>}
      {results.isSuccess && results.data.length > 0 && (
        <Candidates label={`Search results for ${q}`} tracks={results.data} onUse={onUse} busy={busy} />
      )}
    </div>
  );
}

function ReviewRow({ item, onUse, busy = false, error, onCancel }: { item: ReviewItem; onUse: (t: SpotifyTrack) => void; busy?: boolean; error?: unknown; onCancel?: () => void }) {
  const currentLabel = item.reason === 'other_arrangement' ? `Your choice for ${item.otherArrangementName || 'another arrangement'}` : undefined;
  return (
    <article className="review-item" data-song-key={keyId(item)}>
      <div className="review-song">
        <SongDetails song={item.song} fallbackTitle={item.song.title} />
        <p className="review-reason">{REASONS[item.reason]}</p>
        {item.usedBy.length > 0 && <p className="muted small">Used by {item.usedBy.map((u) => u.name).join(', ')}</p>}
      </div>
      <div className="review-picks">
        {item.candidates.length > 0 ? (
          <Candidates label={`Spotify candidates for ${item.song.title}`} tracks={item.candidates} currentId={item.current?.id} currentLabel={currentLabel} onUse={onUse} busy={busy} />
        ) : (
          <p className="muted">No candidates. Search below.</p>
        )}
        {error != null && (
          <p className="error" role="alert">
            {friendlyError(error)}
          </p>
        )}
        <SearchBox songKey={item} onUse={onUse} busy={busy} />
        {onCancel && (
          <p>
            <button type="button" className="secondary" onClick={onCancel}>
              Cancel
            </button>
          </p>
        )}
      </div>
    </article>
  );
}

/** The review row for one song on its own page: it waits for the save, since there is no next song to move to. */
function FocusedReviewRow({ item, onSaved }: { item: ReviewItem; onSaved: (msg: string, track: SpotifyTrack) => void }) {
  const choose = useChoose(onSaved);
  return <ReviewRow item={item} onUse={(track) => choose.mutate({ key: item, track })} busy={choose.isPending} error={choose.error} />;
}

/** One song from ?songId=: its review item if it has one, else a fresh search (to change a confident match). */
function FocusedSong({
  songKey,
  items,
  onSaved,
}: {
  songKey: Key;
  items: ReviewItem[];
  onSaved: (msg: string, track: SpotifyTrack) => void;
}) {
  const location = useLocation();
  const state = (location.state ?? {}) as FocusState;
  const item = items.find((i) => sameKey(i, songKey));
  const [saved, setSaved] = useState(false);
  const choose = useChoose((msg, track) => {
    setSaved(true);
    onSaved(msg, track);
  });
  const suggestions = useQuery({
    queryKey: ['review-search', songKey.songId, songKey.arrangementId, null],
    queryFn: () => api.reviewSearch(songKey.songId, songKey.arrangementId),
    enabled: !item,
  });
  if (item && !saved) return <FocusedReviewRow item={item} onSaved={onSaved} />;
  const use = (t: SpotifyTrack) => choose.mutate({ key: songKey, track: t });
  const noQuery = suggestions.error instanceof ApiError && suggestions.error.code === 'query_required';
  return (
    <article className="review-item" data-song-key={keyId(songKey)}>
      <div className="review-song">
        <h2 className="review-title" tabIndex={-1}>
          {state.title ?? 'This song'}
        </h2>
        {state.author && <p className="muted">{state.author}</p>}
        <p className="muted small">Choose another Spotify track. The choice is saved for this arrangement and every playlist using it re-syncs.</p>
      </div>
      <div className="review-picks">
        {suggestions.isPending && !item && <p className="muted">Finding suggestions…</p>}
        {suggestions.isError && !noQuery && (
          <p className="error" role="alert">
            {friendlyError(suggestions.error)}
          </p>
        )}
        {suggestions.isSuccess && suggestions.data.length > 0 && (
          <Candidates label="Spotify suggestions" tracks={suggestions.data} onUse={use} busy={choose.isPending} />
        )}
        {(noQuery || (suggestions.isSuccess && suggestions.data.length === 0)) && <p className="muted">No suggestions. Search below.</p>}
        {choose.isError && (
          <p className="error" role="alert">
            {friendlyError(choose.error)}
          </p>
        )}
        <SearchBox songKey={songKey} onUse={use} busy={choose.isPending} />
      </div>
    </article>
  );
}

/** A song whose track is chosen: one line with the match and a way to change it. */
function CollapsedRow({ entry, onChange }: { entry: CollapsedSong; onChange: () => void }) {
  return (
    <article className="review-item is-collapsed" data-song-key={keyId(entry.key)}>
      <h2 className="review-title" tabIndex={-1}>
        {entry.title}
      </h2>
      <p className="review-matched">
        {entry.saving ? 'Saving' : 'Matched to'} {entry.track.name} – {entry.track.artists[0] ?? 'Unknown artist'}
        {entry.saving && '…'}
      </p>
      {/* Hidden, not removed, while saving: the row keeps its height, so the songs below don't move. */}
      <button type="button" className="secondary" data-change onClick={onChange} style={entry.saving ? { visibility: 'hidden' } : undefined}>
        Change
      </button>
    </article>
  );
}

function moveFocusTo(el: HTMLElement | null | undefined, scroll = true) {
  if (!el) return;
  el.focus({ preventScroll: true });
  if (!scroll || typeof el.scrollIntoView !== 'function') return;
  const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (el.closest('article') ?? el).scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
}

type FocusReq =
  | { id: number; kind: 'next'; from: string }
  | { id: number; kind: 'heading' | 'change'; key: string };

/** The list view: songs in the order first seen, so a matched one collapses in place instead of vanishing. */
function ReviewList({ items, onSaved, statusRef }: { items: ReviewItem[]; onSaved: (msg: string) => void; statusRef: React.RefObject<HTMLElement | null> }) {
  const [collapsed, setCollapsed] = useState<CollapsedSong[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [focusReq, setFocusReq] = useState<FocusReq | null>(null);
  const [order, setOrder] = useState<Key[]>(() => items.map((i) => ({ songId: i.songId, arrangementId: i.arrangementId })));
  const [errors, setErrors] = useState<Record<string, unknown>>({});
  const root = useRef<HTMLDivElement>(null);
  const runs = useRef(0);
  const focused = useRef<HTMLElement | null>(null);
  const fresh = items.filter((i) => !order.some((k) => sameKey(k, i)));
  if (fresh.length > 0) setOrder([...order, ...fresh.map((i) => ({ songId: i.songId, arrangementId: i.arrangementId }))]);

  const article = (id: string) => [...(root.current?.querySelectorAll<HTMLElement>('[data-song-key]') ?? [])].find((a) => a.dataset.songKey === id);

  // Focus the next song still waiting for a choice, going back to the top of the list after the last one (then the
  // status message). Runs for the request and once more if a refreshed server list removes the song it moved to.
  useEffect(() => {
    if (!focusReq) return;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (runs.current >= 2 || (runs.current === 1 && (!lost || focused.current?.isConnected))) return;
    runs.current += 1;
    if (focusReq.kind === 'next') {
      const at = order.findIndex((k) => keyId(k) === focusReq.from);
      const target = [...order.slice(at + 1), ...order.slice(0, at)]
        .map((k) => article(keyId(k)))
        .find((a) => a && !a.classList.contains('is-collapsed'));
      const heading = target?.querySelector<HTMLElement>('h2');
      focused.current = heading ?? statusRef.current ?? article(focusReq.from)?.querySelector<HTMLElement>('h2') ?? null;
      moveFocusTo(focused.current);
    } else {
      const el = article(focusReq.key);
      focused.current = el?.querySelector<HTMLElement>(focusReq.kind === 'heading' ? 'h2' : '[data-change]') ?? null;
      moveFocusTo(focused.current, false);
    }
  }, [focusReq, items, order, statusRef]);

  const request = (r: DistributiveOmit<FocusReq, 'id'>) => {
    runs.current = 0;
    setFocusReq((p) => ({ ...r, id: (p?.id ?? 0) + 1 }) as FocusReq);
  };

  const choose = useChoose((msg, _track, key) => {
    setCollapsed((c) => c.map((x) => (sameKey(x.key, key) ? { ...x, saving: false } : x)));
    onSaved(msg);
  });

  // Fold the song and move on at once; the save (which waits for playlists to re-sync) carries on behind it. If it
  // fails, the song opens again with the error, and is next in line once the songs after it are done.
  const use = (item: ReviewItem, track: SpotifyTrack) => {
    const key: Key = { songId: item.songId, arrangementId: item.arrangementId };
    const id = keyId(key);
    const previous = collapsed.find((c) => sameKey(c.key, key));
    setErrors(({ [id]: _cleared, ...rest }) => rest);
    setCollapsed((c) => [...c.filter((x) => !sameKey(x.key, key)), { key, title: item.song.title, track, item, saving: true }]);
    setExpanded((e) => e.filter((x) => x !== id));
    onSaved('Saving…');
    request({ kind: 'next', from: id });
    choose.mutateAsync({ key, track }).catch((error: unknown) => {
      setErrors((e) => ({ ...e, [id]: error }));
      setCollapsed((c) => [...c.filter((x) => !sameKey(x.key, key)), ...(previous ? [previous] : [])]);
      if (previous) setExpanded((e) => [...e, id]);
      onSaved('');
      const othersOpen = root.current?.querySelector('[data-song-key]:not(.is-collapsed)');
      if (!othersOpen) request({ kind: 'heading', key: id });
    });
  };

  return (
    <div ref={root}>
      {items.length === 0 && collapsed.length === 0 && <p className="empty">Nothing needs review. Every song has a confident match.</p>}
      {items.length === 0 && collapsed.length > 0 && <p className="empty">All done. Every song has a match.</p>}
      {order.map((key) => {
        const id = keyId(key);
        const live = items.find((i) => keyId(i) === id);
        const found = collapsed.find((c) => sameKey(c.key, key));
        // A song the server lists again with a different reason or candidates needs a new look: don't keep it collapsed.
        const done = found && (found.saving || !(live && reviewChanged(found.item, live))) ? found : undefined;
        if (done && expanded.includes(id)) {
          return (
            <ReviewRow
              key={`${id}:open`}
              item={done.item}
              onUse={(track) => use(done.item, track)}
              error={errors[id]}
              onCancel={() => {
                setExpanded((e) => e.filter((x) => x !== id));
                request({ kind: 'change', key: id });
              }}
            />
          );
        }
        if (done) {
          return (
            <CollapsedRow
              key={id}
              entry={done}
              onChange={() => {
                setExpanded((e) => [...e, id]);
                request({ kind: 'heading', key: id });
              }}
            />
          );
        }
        const item = live;
        return item ? <ReviewRow key={id} item={item} onUse={(track) => use(item, track)} error={errors[id]} /> : null;
      })}
    </div>
  );
}

/** True when the song's review has moved on since it was collapsed (another reason, other candidates). */
const reviewChanged = (was: ReviewItem, now: ReviewItem) =>
  was.reason !== now.reason || was.candidates.map((t) => t.id).join() !== now.candidates.map((t) => t.id).join();

type DistributiveOmit<T, K extends keyof never> = T extends unknown ? Omit<T, K> : never;

export function Review() {
  const [params] = useSearchParams();
  const songId = params.get('songId');
  const focus: Key | null = songId ? { songId, arrangementId: params.get('arrangementId') || null } : null;
  const review = useQuery({ queryKey: ['review'], queryFn: api.review });
  const [message, setMessage] = useState('');
  const statusRef = useRef<HTMLParagraphElement>(null);

  return (
    <>
      <PageHeader
        kicker="Songs"
        title={focus ? 'Change match' : 'Needs review'}
        lede={
          focus
            ? undefined
            : 'Check these songs and pick the right Spotify track. A choice is saved for the arrangement and the playlists that use it update straight away.'
        }
      />
      {focus ? (
        <p>
          <Link to="/review">See all songs that need review</Link>
        </p>
      ) : null}
      <p role="status" tabIndex={-1} ref={statusRef} className={message ? 'ok' : 'visually-hidden'}>
        {message}
      </p>
      {review.isPending && <p className="muted">Loading…</p>}
      {review.isError && (
        <p className="error" role="alert">
          {friendlyError(review.error)}
        </p>
      )}
      {review.isSuccess &&
        (focus ? (
          <FocusedSong key={`${focus.songId}:${focus.arrangementId ?? ''}`} songKey={focus} items={review.data} onSaved={setMessage} />
        ) : (
          <ReviewList items={review.data} onSaved={setMessage} statusRef={statusRef} />
        ))}
    </>
  );
}
