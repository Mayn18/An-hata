import React, { useState } from 'react';
import { ArrowUp, Disc3, ListMusic, ListPlus, MoreHorizontal, Play, Plus, SearchX } from 'lucide-react';
import { Cover } from './Cover';
import { coverSeed } from '../lib/cover';
import { usePlayerStore } from '../stores/playerStore';
import type { Track } from '../types';
import { AddTrackToPlaylistDialog } from './AddTrackToPlaylistDialog';
import { TrackContextMenu } from './TrackContextMenu';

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
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const playNext = usePlayerStore((s) => s.playNext);
  const playlists = usePlayerStore((s) => s.playlists);
  const addTrackToPlaylist = usePlayerStore((s) => s.addTrackToPlaylist);
  const openAlbum = usePlayerStore((s) => s.openAlbum);
  const openArtistResults = usePlayerStore((s) => s.openArtistResults);
  const [trackForPlaylist, setTrackForPlaylist] = useState<Track | null>(null);
  const [menu, setMenu] = useState<{ track: Track; x: number; y: number; returnTo: HTMLElement | null } | null>(null);

  const openMenu = (track: Track, x: number, y: number, returnTo: HTMLElement | null) => setMenu({ track, x, y, returnTo });
  const openMenuAtElement = (track: Track, element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    openMenu(track, rect.left, rect.bottom + 4, element);
  };

  const searching = Boolean(searchQuery.trim());

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="track-list-heading flex shrink-0 items-end justify-between gap-5 px-6 pb-3 pt-1.5">
        <div className="min-w-0">
          <p className="mb-0.5 text-[11px] font-extrabold leading-4 uppercase tracking-[0.1em] text-accent">
            {searching ? 'Search results' : 'Good evening'}
          </p>
          <h2 className="view-title truncate text-[32px] leading-[38px] text-ink">
            {searching ? `Results for “${searchQuery.trim()}”` : 'All songs'}
          </h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-[14px] bg-raised px-2 py-1 text-[12px] leading-4 text-ink2">
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-accent" />
              {searching
                ? `${tracks.length.toLocaleString()} matching ${tracks.length === 1 ? 'track' : 'tracks'} loaded`
                : `${totalTracks.toLocaleString()} ${totalTracks === 1 ? 'song' : 'songs'} · ${tracks.length.toLocaleString()} loaded`}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-[14px] bg-raised px-2 py-1 text-[12px] leading-4 text-ink2">
              <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-success" />
              {playlists.length.toLocaleString()} {playlists.length === 1 ? 'playlist' : 'playlists'}
            </span>
          </div>
        </div>
        {tracks.length > 0 && (
          <button
            type="button"
            onClick={() => playTrack(tracks[0])}
            className="focus-ring motion-control mb-1 flex h-9 shrink-0 items-center gap-2 rounded-button bg-accent px-5 text-[13px] font-extrabold text-onAccent hover:brightness-105 active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" strokeWidth={1.8} />
            Play loaded ({tracks.length})
          </button>
        )}
      </div>

      <div className="track-list-frame mx-4 mb-3 flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border/15">
        {tracks.length === 0 && !isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-5 text-secondary/60">
              {searching ? <SearchX className="h-8 w-8" strokeWidth={1.4} /> : <Disc3 className="h-9 w-9" strokeWidth={1.2} />}
            </div>
            <h3 className="text-base font-medium text-ink">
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
                className="focus-ring motion-control mt-5 min-h-control rounded-button border border-accent/30 bg-accent/10 px-4 py-2.5 text-xs font-semibold text-accent hover:bg-accent/15 active:scale-[0.98]"
              >
                Add music folder
              </button>
            )}
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="compact-track-table w-full min-w-[740px] border-separate border-spacing-0 text-left text-[13px]">
              <thead className="sticky top-0 z-[1] bg-surface text-[11px] font-extrabold uppercase tracking-[0.1em] text-ink3">
                <tr>
                  <th scope="col" className="w-10 border-b border-border/15 px-2 py-2 text-center font-extrabold">#</th>
                  <th scope="col" aria-label="Cover art" className="w-14 border-b border-border/15 px-1 py-2" />
                  <th scope="col" className="border-b border-border/15 px-3 py-2 font-extrabold">Title</th>
                  <th scope="col" className="w-[23%] border-b border-border/15 px-3 py-2 font-extrabold">Artist</th>
                  <th scope="col" className="album-column w-[23%] border-b border-border/15 px-3 py-2 font-extrabold">Album</th>
                  <th scope="col" className="w-16 border-b border-border/15 px-3 py-2 text-right font-extrabold">Time</th>
                  <th scope="col" aria-label="Track actions" className="w-28 border-b border-border/15" />
                </tr>
              </thead>
              <tbody>
                {tracks.length === 0 && isLoading && (
                  <tr>
                    <td colSpan={7} role="status" aria-label="Loading tracks" className="py-4">
                      <div className="space-y-1">
                        {Array.from({ length: 6 }, (_, index) => (
                          <div key={index} className="grid grid-cols-[3.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_3rem_4rem] items-center gap-3 border-b border-border/10 px-3 py-3">
                            <span className="skeleton-block h-3 w-4 justify-self-center rounded-sm" />
                            <span className="skeleton-block h-3 w-3/5 rounded-sm" />
                            <span className="skeleton-block h-3 w-2/3 rounded-sm" />
                            <span className="skeleton-block h-3 w-1/2 rounded-sm" />
                            <span className="skeleton-block h-3 w-6 justify-self-end rounded-sm" />
                          </div>
                        ))}
                      </div>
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
                      tabIndex={0}
                      aria-label={`${track.title} by ${track.artist}`}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        openMenu(track, event.clientX, event.clientY, event.currentTarget);
                      }}
                      onKeyDown={(event) => {
                        if (event.target !== event.currentTarget) return;
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          if (event.shiftKey) {
                            if (backendAvailable) void playNext(track);
                          } else {
                            playTrack(track);
                          }
                        } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                          event.preventDefault();
                          openMenuAtElement(track, event.currentTarget);
                        }
                      }}
                      className={`motion-row group h-row cursor-default active:bg-hover ${
                        isCurrent ? 'track-row-selected bg-selected' : 'hover:bg-hover'
                      }`}
                    >
                      <td className="border-b border-border/10 px-3 py-1 text-center">
                        <button
                          type="button"
                          onClick={() => isCurrent ? togglePlay() : playTrack(track)}
                          aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title} by ${track.artist}`}
                          className="focus-ring motion-control flex h-9 w-8 items-center justify-center rounded-lg text-ink2 hover:bg-hover hover:text-accent group-hover:text-secondary active:scale-95"
                        >
                          {isCurrent ? (
                            <Disc3 className="h-4 w-4 text-accent" aria-label={isPlaying ? 'Now playing' : 'Current track'} />
                          ) : (
                            <>
                              <Play className="hidden h-3.5 w-3.5 fill-current group-hover:block" />
                              <span className="text-[11px] tabular-nums group-hover:hidden">{index + 1}</span>
                            </>
                          )}
                        </button>
                      </td>
                      <td aria-hidden="true" className="border-b border-border/10 px-1 py-1">
                        <div className="now-playing-art h-11 w-11 overflow-hidden rounded-[9px]">
                          <Cover seed={coverSeed(track.album, track.artist, track.title)} />
                        </div>
                      </td>
                      <td className="max-w-0 border-b border-border/10 px-3 py-1">
                        <span className={`block truncate text-[14px] font-bold ${isCurrent ? 'text-accent' : 'text-ink/90'}`}>
                          {track.title}
                        </span>
                      </td>
                      <td className="max-w-0 truncate border-b border-border/10 px-3 py-1 text-secondary">{track.artist}</td>
                      <td className="album-column max-w-0 truncate border-b border-border/10 px-3 py-1 text-ink3">{track.album}</td>
                      <td className="border-b border-border/10 px-3 py-1 text-right font-mono text-[12px] tabular-nums text-ink3">
                        {formatDuration(track.duration_ms)}
                      </td>
                      <td className="border-b border-border/10 px-2 py-1">
                        <div className="flex justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => void playNext(track)}
                            disabled={!backendAvailable}
                            aria-label={`Play ${track.title} next`}
                            title="Play next"
                            className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent disabled:opacity-40"
                          >
                            <ArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void addToQueue(track)}
                            disabled={!backendAvailable}
                            aria-label={`Add ${track.title} to queue`}
                            title="Add to queue"
                            className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent disabled:opacity-40"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTrackForPlaylist(track)}
                            disabled={!backendAvailable}
                            aria-label={`Add ${track.title} to playlist`}
                            title="Add to playlist"
                            className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent disabled:opacity-40"
                          >
                            <ListPlus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(event) => openMenuAtElement(track, event.currentTarget)}
                            aria-label={`More actions for ${track.title}`}
                            aria-haspopup="menu"
                            title="More actions"
                            className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {isLoading && tracks.length > 0 && (
                  <tr>
                    <td colSpan={7} role="status" aria-label="Loading more tracks" className="py-2">
                      <div className="grid grid-cols-[3.5rem_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_3rem_4rem] items-center gap-3 px-3 py-2">
                        <span className="skeleton-block h-3 w-4 justify-self-center rounded-sm" />
                        <span className="skeleton-block h-3 w-3/5 rounded-sm" />
                        <span className="skeleton-block h-3 w-2/3 rounded-sm" />
                        <span className="skeleton-block h-3 w-1/2 rounded-sm" />
                        <span className="skeleton-block h-3 w-6 justify-self-end rounded-sm" />
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {!searching && tracks.length > 0 && tracks.length < totalTracks && (
          <div className="flex shrink-0 items-center justify-between border-t border-border/15 px-2 py-3">
            <span className="text-[11px] text-ink3">Showing {tracks.length.toLocaleString()} of {totalTracks.toLocaleString()}</span>
            <button
              type="button"
              onClick={() => void loadMoreTracks()}
              disabled={isLoading}
              className="focus-ring motion-control inline-flex h-10 items-center gap-2 rounded-button border border-strong px-3 text-xs font-medium text-secondary hover:border-accent hover:bg-accent/[0.07] hover:text-accent active:scale-[0.98] disabled:opacity-50"
            >
              <ListMusic className="h-3.5 w-3.5" />
              {isLoading ? 'Loading…' : 'Load more'}
            </button>
          </div>
        )}
      </div>
      {menu && (
        <TrackContextMenu
          track={menu.track}
          x={menu.x}
          y={menu.y}
          backendAvailable={backendAvailable}
          actions={{
            play: playTrack,
            playNext: (track) => void playNext(track),
            addToQueue: (track) => void addToQueue(track),
            addToPlaylist: setTrackForPlaylist,
            searchArtist: (track) => void openArtistResults(track.artist),
            searchAlbum: (track) => openAlbum({ title: track.album, artist: track.artist }),
          }}
          onClose={(restoreFocus) => {
            if (restoreFocus) menu.returnTo?.focus();
            setMenu(null);
          }}
        />
      )}
      {trackForPlaylist && (
        <AddTrackToPlaylistDialog
          track={trackForPlaylist}
          playlists={playlists}
          onAdd={addTrackToPlaylist}
          onClose={() => setTrackForPlaylist(null)}
        />
      )}
    </section>
  );
};
