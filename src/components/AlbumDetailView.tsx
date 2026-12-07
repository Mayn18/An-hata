import React, { useEffect, useState } from 'react';
import { ChevronLeft, ListPlus, Play, Plus } from 'lucide-react';
import { Cover } from './Cover';
import { AddTrackToPlaylistDialog } from './AddTrackToPlaylistDialog';
import { coverSeed } from '../lib/cover';
import { formatClock } from '../lib/time';
import { api } from '../services/api';
import { usePlayerStore } from '../stores/playerStore';
import type { Track } from '../types';

const sameAlbum = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isUnknownAlbum = (title: string) => ['', 'unknown album'].includes(title.trim().toLowerCase());

/**
 * Album detail. The Figma archive records frame 08 only by name, size and its Escape-to-back reaction,
 * so this layout reuses the Playlist view pattern and the shared tokens instead of a measured design.
 */
export const AlbumDetailView: React.FC = () => {
  const album = usePlayerStore((s) => s.selectedAlbum);
  const backView = usePlayerStore((s) => s.backView);
  const goBack = usePlayerStore((s) => s.goBack);
  const currentItem = usePlayerStore((s) => s.current_item);
  const playTrackIds = usePlayerStore((s) => s.playTrackIds);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playlists = usePlayerStore((s) => s.playlists);
  const addTrackToPlaylist = usePlayerStore((s) => s.addTrackToPlaylist);
  const lastScan = usePlayerStore((s) => s.lastScan);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [trackForPlaylist, setTrackForPlaylist] = useState<Track | null>(null);

  const title = album?.title ?? '';

  useEffect(() => {
    if (!title) return;
    let alive = true;
    setTracks(null);
    setFailed(null);
    // Albums are looked up through the existing full-text search, then narrowed to the exact album.
    api.searchTracks(title, 200)
      .then((results) => {
        if (!alive) return;
        const matches = results.filter((track) => sameAlbum(track.album, title));
        const artist = album?.artist ?? '';
        setTracks(isUnknownAlbum(title) && artist ? matches.filter((track) => sameAlbum(track.artist, artist)) : matches);
      })
      .catch((error: unknown) => {
        if (alive) setFailed(String(error));
      });
    return () => {
      alive = false;
    };
  }, [title, album?.artist, attempt, lastScan]);

  if (!album) return null;

  const meta = [album.artist, album.year ? String(album.year) : null, tracks ? `${tracks.length.toLocaleString()} ${tracks.length === 1 ? 'track' : 'tracks'}` : null]
    .filter(Boolean)
    .join(' · ');
  const backLabel = backView === 'library' ? 'Songs' : 'Albums';

  return (
    <section aria-label={`Album: ${album.title}`} className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-end gap-5 px-8 pb-5 pt-4">
        <button
          type="button"
          onClick={() => goBack()}
          aria-label={`Back to ${backLabel}`}
          className="focus-ring motion-control mb-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span aria-hidden="true" className="now-playing-art block h-28 w-28 shrink-0 overflow-hidden rounded-scale-l">
          <Cover
            seed={coverSeed(album.title, album.artist)}
            artworkId={album.artwork_id ?? tracks?.find((track) => track.artwork_id != null)?.artwork_id}
          />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="view-title truncate text-[32px] leading-[38px] text-ink">{album.title}</h2>
          <p className="mt-1.5 truncate text-[12px] text-secondary">{meta}</p>
        </div>
        <button
          type="button"
          onClick={() => tracks && playTrackIds(tracks.map((track) => track.id), tracks[0]?.id ?? null)}
          disabled={!tracks || tracks.length === 0}
          className="focus-ring motion-control mb-1 flex h-10 shrink-0 items-center gap-2 rounded-button bg-accent px-4 text-xs font-semibold text-onAccent hover:brightness-105 active:scale-[0.98] disabled:opacity-40"
        >
          <Play className="h-4 w-4 fill-current" /> Play album
        </button>
      </div>

      <div className="mx-8 mb-3 min-h-0 flex-1 overflow-auto">
        {failed ? (
          <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-base font-medium text-ink">This album couldn’t be loaded</p>
            <p className="max-w-sm text-xs text-secondary">{failed}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="focus-ring motion-control h-10 rounded-button border border-accent/30 bg-accent/10 px-4 text-xs font-semibold text-accent hover:bg-accent/15">Try again</button>
          </div>
        ) : tracks === null ? (
          <div role="status" aria-label="Loading album" className="space-y-1 pt-3">
            {Array.from({ length: 6 }, (_, index) => <div key={index} className="skeleton-block h-9 rounded-sm opacity-60" />)}
          </div>
        ) : tracks.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <h3 className="text-base font-medium text-ink">No songs found for this album</h3>
            <p className="mt-2 text-xs text-secondary">It may have been removed from your library.</p>
          </div>
        ) : (
          <table className="track-table w-full min-w-[480px] border-separate border-spacing-0 text-left text-[13px]">
            <thead className="sticky top-0 z-[1] text-[10px] font-semibold uppercase tracking-[0.12em] text-ink3">
              <tr>
                <th scope="col" className="w-14 border-b border-border/15 px-4 py-3 text-center">#</th>
                <th scope="col" className="border-b border-border/15 px-3 py-3">Title</th>
                <th scope="col" className="w-[30%] border-b border-border/15 px-3 py-3">Artist</th>
                <th scope="col" className="w-20 border-b border-border/15 px-4 py-3 text-right">Length</th>
                <th scope="col" aria-label="Actions" className="w-24 border-b border-border/15" />
              </tr>
            </thead>
            <tbody>
              {tracks.map((track, index) => {
                const isCurrent = currentItem?.track_id === track.id;
                return (
                  <tr key={track.id} className={`motion-row group h-row ${isCurrent ? 'track-row-selected bg-selected' : 'hover:bg-hover'}`}>
                    <td className="border-b border-border/10 px-3 py-1 text-center">
                      <button type="button" onClick={() => playTrackIds(tracks.map((item) => item.id), track.id)} aria-label={`Play ${track.title}`} className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                      <span className="sr-only">Track {index + 1}</span>
                    </td>
                    <td className="max-w-0 truncate border-b border-border/10 px-3 py-2 text-[13px] font-medium text-ink">{track.title}</td>
                    <td className="max-w-0 truncate border-b border-border/10 px-3 py-2 text-secondary">{track.artist}</td>
                    <td className="border-b border-border/10 px-4 py-2 text-right font-mono text-[11px] tabular-nums text-secondary">{formatClock(track.duration_ms)}</td>
                    <td className="border-b border-border/10 px-2 py-1">
                      <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                        <button type="button" onClick={() => void addToQueue(track)} disabled={!backendAvailable} aria-label={`Add ${track.title} to queue`} title="Add to queue" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent disabled:opacity-40">
                          <Plus className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setTrackForPlaylist(track)} disabled={!backendAvailable} aria-label={`Add ${track.title} to playlist`} title="Add to playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent disabled:opacity-40">
                          <ListPlus className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {trackForPlaylist && (
        <AddTrackToPlaylistDialog track={trackForPlaylist} playlists={playlists} onAdd={addTrackToPlaylist} onClose={() => setTrackForPlaylist(null)} />
      )}
    </section>
  );
};
