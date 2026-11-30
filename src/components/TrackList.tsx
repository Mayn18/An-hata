import React from 'react';
import { Clock3, Disc3, ListMusic, LoaderCircle, Play, SearchX } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';
import type { Track } from '../types';

const formatDuration = (ms: number) => {
  const totalSecs = Math.floor(ms / 1000);
  return `${Math.floor(totalSecs / 60)}:${(totalSecs % 60).toString().padStart(2, '0')}`;
};

export const TrackList: React.FC = () => {
  const tracks = usePlayerStore((s) => s.tracks);
  const totalTracks = usePlayerStore((s) => s.totalTracks);
  const currentItem = usePlayerStore((s) => s.current_item);
  const status = usePlayerStore((s) => s.status);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const searchQuery = usePlayerStore((s) => s.searchQuery);
  const folders = usePlayerStore((s) => s.folders);
  const addFolder = usePlayerStore((s) => s.addFolder);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const loadMoreTracks = usePlayerStore((s) => s.loadMoreTracks);

  const searching = Boolean(searchQuery.trim());

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-end justify-between gap-5 px-7 pb-5 pt-7 sm:px-9 sm:pt-9">
        <div className="min-w-0">
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-secondary/70">
            <span className="h-px w-5 bg-primary/60" />
            {searching ? 'Search results' : 'Your collection'}
          </div>
          <h2 className="truncate text-[clamp(1.7rem,3vw,2.4rem)] font-semibold tracking-[-0.045em] text-ink">
            {searching ? `“${searchQuery.trim()}”` : 'All songs'}
          </h2>
          <p className="mt-1.5 text-xs text-secondary/80">
            {searching
              ? tracks.length === 200 ? 'Up to 200 matching tracks' : `${tracks.length} matching ${tracks.length === 1 ? 'track' : 'tracks'}`
              : `${totalTracks.toLocaleString()} ${totalTracks === 1 ? 'track' : 'tracks'} · showing ${tracks.length.toLocaleString()}`}
          </p>
        </div>
        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => playTrack(tracks[0])}
            className="focus-ring mb-1 flex h-10 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-background shadow-lg shadow-primary/10 transition hover:brightness-105 active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            Play shown
          </button>
        )}
      </div>

      <div className="mx-5 mb-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.085] bg-black/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.04)] sm:mx-7">
        {tracks.length === 0 && !isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-secondary">
              {searching ? <SearchX className="h-6 w-6" strokeWidth={1.5} /> : <Disc3 className="h-7 w-7" strokeWidth={1.4} />}
            </div>
            <h3 className="text-sm font-semibold text-ink">
              {searching ? 'No tracks found' : folders.length === 0 ? 'Start with your music folder' : 'No playable tracks yet'}
            </h3>
            <p className="mt-2 max-w-sm text-xs leading-5 text-secondary">
              {searching
                ? 'Try another title, artist, or album.'
                : folders.length === 0
                  ? 'Add a local music folder and Anāhata will build your library.'
                  : 'Try a rescan or add another folder to your library.'}
            </p>
            {!searching && folders.length === 0 && (
              <button
                type="button"
                onClick={() => void addFolder()}
                disabled={!backendAvailable}
                className="focus-ring mt-5 rounded-xl border border-primary/20 bg-primary/[0.12] px-4 py-2.5 text-xs font-semibold text-primary transition hover:bg-primary/20"
              >
                Add music folder
              </button>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[13px]">
              <thead className="sticky top-0 z-[1] bg-surface/95 text-[10px] font-semibold uppercase tracking-[0.14em] text-secondary/75 backdrop-blur-xl">
                <tr>
                  <th scope="col" className="w-14 border-b border-white/[0.07] px-4 py-3 text-center font-medium">#</th>
                  <th scope="col" className="border-b border-white/[0.07] px-3 py-3 font-medium">Title</th>
                  <th scope="col" className="w-[23%] border-b border-white/[0.07] px-3 py-3 font-medium">Artist</th>
                  <th scope="col" className="w-[23%] border-b border-white/[0.07] px-3 py-3 font-medium">Album</th>
                  <th scope="col" className="w-20 border-b border-white/[0.07] px-5 py-3 text-right font-medium">
                    <Clock3 className="ml-auto h-3.5 w-3.5" aria-label="Duration" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {tracks.length === 0 && isLoading && (
                  <tr>
                    <td colSpan={5} role="status" className="py-16 text-center text-xs text-secondary">
                      <span className="inline-flex items-center gap-2"><LoaderCircle className="h-4 w-4 animate-spin text-primary" />Gathering your music…</span>
                    </td>
                  </tr>
                )}
                {tracks.map((track: Track, index: number) => {
                  const isCurrent = currentItem?.track_id === track.id;
                  const isPlaying = isCurrent && status === 'Playing';

                  return (
                    <tr
                      key={track.id}
                      onDoubleClick={() => playTrack(track)}
                      className={`group cursor-default transition-colors duration-150 ${
                        isCurrent ? 'bg-primary/[0.075]' : 'hover:bg-white/[0.035]'
                      }`}
                    >
                      <td className="border-b border-white/[0.045] px-3 py-1 text-center">
                        <button
                          type="button"
                          onClick={() => isCurrent ? togglePlay() : playTrack(track)}
                          aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title} by ${track.artist}`}
                          className="focus-ring flex h-10 w-9 items-center justify-center rounded-lg text-secondary/70 transition-colors hover:bg-primary/10 hover:text-primary group-hover:text-secondary"
                        >
                          {isPlaying ? (
                            <span className="flex h-3.5 items-end gap-[2px]" aria-label="Now playing">
                              <i className="h-2 w-[2px] animate-pulse rounded bg-primary" />
                              <i className="h-3.5 w-[2px] animate-pulse rounded bg-primary [animation-delay:120ms]" />
                              <i className="h-2.5 w-[2px] animate-pulse rounded bg-primary [animation-delay:240ms]" />
                            </span>
                          ) : (
                            <>
                              <Play className="hidden h-3.5 w-3.5 fill-current group-hover:block" />
                              <span className="text-[11px] tabular-nums group-hover:hidden">{index + 1}</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td className="max-w-0 border-b border-white/[0.045] px-3 py-1">
                        <span className={`block truncate font-medium ${isCurrent ? 'text-primary' : 'text-ink/90'}`}>
                          {track.title}
                        </span>
                      </td>
                      <td className="max-w-0 truncate border-b border-white/[0.045] px-3 py-1 text-secondary">{track.artist}</td>
                      <td className="max-w-0 truncate border-b border-white/[0.045] px-3 py-1 text-secondary/85">{track.album}</td>
                      <td className="border-b border-white/[0.045] px-5 py-1 text-right font-mono text-[11px] tabular-nums text-secondary/75">
                        {formatDuration(track.duration_ms)}
                      </td>
                    </tr>
                  );
                })}
                {isLoading && tracks.length > 0 && (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-xs text-secondary">
                      <span className="inline-flex items-center gap-2"><LoaderCircle className="h-3.5 w-3.5 animate-spin" />Loading tracks…</span>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {!searching && tracks.length > 0 && tracks.length < totalTracks && (
          <div className="flex shrink-0 items-center justify-between border-t border-white/[0.07] px-4 py-3">
            <span className="text-[11px] text-secondary/75">More of your library is just below</span>
            <button
              type="button"
              onClick={() => void loadMoreTracks()}
              disabled={isLoading}
              className="focus-ring inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-medium text-secondary transition hover:border-primary/25 hover:bg-primary/[0.07] hover:text-primary disabled:opacity-50"
            >
              <ListMusic className="h-3.5 w-3.5" />
              {isLoading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
