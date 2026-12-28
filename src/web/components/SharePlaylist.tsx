import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { api, friendlyError, type Mapping } from '../api';
import { useMappingMutation } from '../pages/Playlists';
import { CopyText } from './CopyText';

/** Blank squares around the code; scanners need four. */
const MARGIN = 4;

/** The link's QR code as rows of dark and light squares, margin included. */
function qrSquares(text: string): boolean[][] {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount() + MARGIN * 2;
  const at = (i: number) => i - MARGIN;
  const inside = (i: number) => at(i) >= 0 && at(i) < qr.getModuleCount();
  return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => inside(y) && inside(x) && qr.isDark(at(y), at(x))));
}

/** Saves the code as a PNG big enough to print. */
function downloadPng(squares: boolean[][], name: string) {
  const scale = Math.ceil(1000 / squares.length);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = squares.length * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  squares.forEach((row, y) => row.forEach((dark, x) => dark && ctx.fillRect(x * scale, y * scale, scale, scale)));
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `${name.replace(/[^\p{L}\p{N} _-]+/gu, '').replace(/\s+/g, ' ').trim() || 'Playlist'} QR code.png`;
  a.click();
}

/** The playlist's Spotify link to copy, and a QR code of it to scan, save or print. */
export function SharePlaylist({ m }: { m: Mapping }) {
  const url = `https://open.spotify.com/playlist/${m.spotifyPlaylistId}`;
  const squares = useMemo(() => qrSquares(url), [url]);
  const makePublic = useMappingMutation(() => api.updateMapping(m.id, { public: true }));
  const path = squares.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('');
  return (
    <section className="share" aria-label={`Share ${m.name}`}>
      {!m.public && (
        <div className="share-private">
          <p>This playlist is private, so other people may not be able to open it.</p>
          <button type="button" className="secondary" onClick={() => makePublic.mutate(undefined)} disabled={makePublic.isPending}>
            {makePublic.isPending ? 'Making it public…' : 'Make it public'}
          </button>
          {makePublic.isError && (
            <p className="error" role="alert">
              {friendlyError(makePublic.error)}
            </p>
          )}
        </div>
      )}
      <div className="share-body">
        <svg className="share-qr" viewBox={`0 0 ${squares.length} ${squares.length}`} role="img" aria-label={`QR code for ${m.name}`} shapeRendering="crispEdges">
          <rect width="100%" height="100%" fill="#fff" />
          <path d={path} fill="#000" />
        </svg>
        <div className="share-ways">
          <p>Send this link, or have people scan the code with their phone’s camera. Both stay the same when the songs change.</p>
          <CopyText text={url} label="Copy link" />
          <button type="button" className="secondary" onClick={() => downloadPng(squares, m.name)}>
            Save QR code
          </button>
        </div>
      </div>
    </section>
  );
}
