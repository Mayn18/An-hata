import React, { useEffect } from 'react';
import { ListMusic, Play, Trash2 } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

interface PlaylistViewProps {
  playlistId: number;
}

const formatDuration = (ms: number) => {
  const totalSeconds = Math.floor(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}:${(totalSeconds % 60).toString().padStart(2, '0')}`;
};

export const PlaylistView: React.FC<PlaylistViewProps> = ({ playlistId }) => {
  const playlist = usePlayerStore((state) => state.playlists.find((item) => item.id === playlistId));
  const tracks = usePlayerStore((state) => state.playlistTracks);
  const loading = usePlayerStore((state) => state.playlistTracksLoading);
  const currentItem = usePlayerStore((state) => state.current_item);
  const loadTracks = usePlayerStore((state) => state.loadPlaylistTracks);
  const playPlaylist = usePlayerStore((state) => state.playPlaylist);
  const playTrackIds = usePlayerStore((state) => state.playTrackIds);
  const removeTrack = usePlayerStore((state) => state.removeTrackFromPlaylist);

  useEffect(() => {
    void loadTracks(playlistId);
  }, [loadTracks, playlistId]);

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-end justify-between gap-5 px-8 pb-6 pt-4">
        <div className="min-w-0">
          <h2 className="view-title truncate text-[34px] leading-tight text-ink">{playlist?.name ?? 'Playlist'}</h2>
          <p className="mt-2 text-[12px] text-secondary">
            {loading ? 'Loading tracks…' : `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}`}
          </p>
        </div>
        <button type="button" onClick={() => void playPlaylist(playlistId)} disabled={loading || tracks.length === 0} className="focus-ring motion-control mb-1 flex h-10 shrink-0 items-center gap-2 rounded-button bg-accent px-4 text-xs font-semibold text-onAccent hover:brightness-105 active:scale-[0.98] disabled:opacity-40">
          <Play className="h-4 w-4 fill-current" /> Play playlist
        </button>
      </div>

      <div className="mx-8 mb-3 min-h-0 flex-1 overflow-auto border-t border-border/15">
        {loading ? (
          <div role="status" aria-label="Loading playlist" className="space-y-1 pt-3">
            {Array.from({ length: 5 }, (_, index) => <div key={index} className="skeleton-block h-9 rounded-sm opacity-60" />)}
          </div>
        ) : tracks.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <ListMusic className="mb-4 h-8 w-8 text-secondary/55" strokeWidth={1.4} />
            <h3 className="text-base font-medium text-ink">This playlist is empty</h3>
            <p className="mt-2 text-xs text-secondary">Add songs from the Songs view.</p>
          </div>
        ) : (
          <table className="w-full min-w-[560px] border-separate border-spacing-0 text-left text-[13px]">
            <thead className="sticky top-0 z-[1] bg-background/95 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink3">
              <tr>
                <th scope="col" className="w-14 border-b border-border/15 px-4 py-3 text-center">#</th>
                <th scope="col" className="border-b border-border/15 px-3 py-3">Title</th>
                <th scope="col" className="w-[30%] border-b border-border/15 px-3 py-3">Artist</th>
                <th scope="col" className="w-[30%] border-b border-border/15 px-3 py-3">Album</th>
                <th scope="col" className="w-20 border-b border-border/15 px-4 py-3 text-right">Length</th>
                <th scope="col" aria-label="Actions" className="w-16 border-b border-border/15" />
              </tr>
            </thead>
            <tbody>
              {tracks.map((track, index) => {
                const isCurrent = currentItem?.track_id === track.id;
                return (
                  <tr key={track.id} className={`motion-row group h-row ${isCurrent ? 'bg-selected' : 'hover:bg-hover'}`}>
                    <td className="border-b border-border/10 px-3 py-1 text-center">
                      <button type="button" onClick={() => playTrackIds(tracks.map((item) => item.id), track.id)} aria-label={`Play ${track.title}`} className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                    </td>
                    <td className="max-w-0 truncate border-b border-border/10 px-3 py-2 text-[13px] font-medium text-ink">{track.title}</td>
                    <td className="max-w-0 truncate border-b border-border/10 px-3 py-2 text-secondary">{track.artist}</td>
                    <td className="max-w-0 truncate border-b border-border/10 px-3 py-2 text-ink3">{track.album}</td>
                    <td className="border-b border-border/10 px-4 py-2 text-right font-mono text-[11px] tabular-nums text-secondary">{formatDuration(track.duration_ms)}</td>
                    <td className="border-b border-border/10 px-2 py-1 text-right">
                      <button type="button" onClick={() => void removeTrack(playlistId, track.id)} aria-label={`Remove ${track.title} from playlist`} title="Remove from playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary opacity-0 hover:bg-hover hover:text-danger group-hover:opacity-100 focus:opacity-100">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <span className="sr-only">Track {index + 1}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};