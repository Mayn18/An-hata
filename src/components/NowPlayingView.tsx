import React from 'react';
import { ChevronDown, Disc3, ListMusic } from 'lucide-react';
import { Cover } from './Cover';
import {
  coverFor,
  queueItemAlbumArtworkId,
  queueItemArtworkId,
  queueItemCoverSeed,
} from '../lib/cover';
import { updateWithViewTransition } from '../services/viewTransition';
import { usePlayerStore } from '../stores/playerStore';

export const NowPlayingView: React.FC = () => {
  const currentItem = usePlayerStore((s) => s.current_item);
  const upNext = usePlayerStore((s) => s.up_next);
  const tracks = usePlayerStore((s) => s.tracks);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const setPlayerExpanded = usePlayerStore((s) => s.setPlayerExpanded);
  const queueOpen = usePlayerStore((s) => s.queueOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);
  const openAlbum = usePlayerStore((s) => s.openAlbum);
  const openArtistResults = usePlayerStore((s) => s.openArtistResults);
  const playQueueItem = usePlayerStore((s) => s.playQueueItem);

  if (!currentItem) {
    return (
      <section id="expanded-player" aria-label="Now Playing" className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <button
          type="button"
          onClick={() => setPlayerExpanded(false)}
          aria-label="Collapse Now Playing"
          className="focus-ring motion-control absolute right-6 top-4 flex h-10 w-10 items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink"
        >
          <ChevronDown className="h-5 w-5" />
        </button>
        <h2 className="font-display text-[22px] font-medium text-ink">Nothing playing</h2>
        <p className="max-w-sm text-[13px] text-secondary">Choose a song from your library and it will appear here.</p>
        <button
          type="button"
          onClick={() => setPlayerExpanded(false)}
          className="focus-ring motion-control mt-1 h-10 rounded-button border border-accent/30 bg-accent/10 px-4 text-xs font-semibold text-accent hover:bg-accent/15"
        >
          Back to library
        </button>
      </section>
    );
  }

  const seed = queueItemCoverSeed(currentItem, tracks);
  const glow = coverFor(seed);
  const libraryTrack = tracks.find((track) => track.id === currentItem.track_id);
  const album = libraryTrack?.album.trim() || currentItem.album?.trim();
  const glowColours = [glow.circles[0].fill, glow.base, glow.circles[1].fill];

  return (
    <section id="expanded-player" aria-label="Now Playing" className="relative flex min-h-0 flex-1 gap-4 overflow-hidden px-6 pb-2">
      <div className="now-playing-composition relative flex min-w-0 flex-1 flex-col items-center justify-center gap-5 overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
          {[300, 380, 420].map((size, index) => (
            <span
              key={size}
              className="absolute rounded-full opacity-[0.22] blur-[90px]"
              style={{
                width: size,
                height: size,
                backgroundColor: glowColours[index],
                transform: `translate(${(index - 1) * 70}px, ${index === 1 ? -50 : 40}px)`,
              }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => setPlayerExpanded(false)}
          aria-label="Collapse Now Playing"
          className="focus-ring motion-control absolute left-0 top-0 z-10 flex h-10 items-center gap-2 rounded-button px-3 text-[12px] font-semibold text-secondary hover:bg-hover hover:text-ink"
        >
          <ChevronDown className="h-4 w-4" />
          Back
        </button>

        <div className="now-playing-cover relative aspect-square w-[min(340px,48vh)] shrink-0 overflow-hidden rounded-[21.25%] shadow-[0_18px_48px_rgb(0_0_0/0.35)]">
          <Cover seed={seed} artworkId={queueItemArtworkId(currentItem, tracks)} />
        </div>

        <div className="relative flex w-full max-w-[420px] flex-col items-center gap-1 text-center">
          <button
            type="button"
            onClick={() => updateWithViewTransition(() => void openArtistResults(currentItem.artist))}
            aria-label={`Show songs by ${currentItem.artist}`}
            className="focus-ring motion-control mb-1 inline-flex h-[26px] max-w-full items-center rounded-full border border-line bg-hover/60 px-3 text-[12px] font-bold text-ink2 hover:text-accent"
          >
            <span className="truncate">{currentItem.artist}</span>
          </button>
          <h2 aria-live="polite" className="max-w-full truncate font-display text-[26px] font-medium leading-8 text-ink">{currentItem.title}</h2>
          {album && (
            <button
              type="button"
              onClick={() => updateWithViewTransition(() => openAlbum({
                title: album,
                artist: currentItem.artist,
                artwork_id: queueItemAlbumArtworkId(currentItem, tracks),
              }))}
              aria-label={`Show album ${album}`}
              className="focus-ring motion-control mt-1 inline-flex max-w-full items-center gap-1.5 truncate text-[13px] text-secondary hover:text-accent"
            >
              <Disc3 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{album}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setQueueOpen(true)}
          disabled={!backendAvailable}
          aria-expanded={queueOpen}
          aria-controls="queue-panel"
          className="focus-ring motion-control relative inline-flex h-9 items-center gap-2 rounded-button px-3 text-[12px] font-semibold text-secondary hover:bg-hover hover:text-ink disabled:opacity-40 lg:hidden"
        >
          <ListMusic className="h-4 w-4" />
          Queue · {upNext.length}
        </button>
      </div>

      {!queueOpen && (
        <aside aria-label="Up next" className="hidden w-[300px] shrink-0 flex-col overflow-hidden rounded-panel border border-line bg-surface p-4 lg:flex">
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.1em] text-ink3">Up next · {upNext.length}</h3>
          {upNext.length === 0 ? (
            <p className="py-4 text-[13px] text-secondary">Nothing queued after this song.</p>
          ) : (
            <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto">
              {upNext.slice(0, 7).map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void playQueueItem(item.id)}
                    aria-label={`Play ${item.title} by ${item.artist}`}
                    className="focus-ring motion-control flex h-12 w-full items-center gap-3 rounded-scale-l px-2 text-left hover:bg-hover"
                  >
                    <span aria-hidden="true" className="h-9 w-9 shrink-0 overflow-hidden rounded-scale-m">
                      <Cover seed={queueItemCoverSeed(item, tracks)} artworkId={queueItemArtworkId(item, tracks)} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-bold text-ink">{item.title}</span>
                      <span className="block truncate text-[11px] text-secondary">{item.artist}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          <button
            type="button"
            onClick={() => setQueueOpen(true)}
            disabled={!backendAvailable}
            className="focus-ring motion-control mt-3 inline-flex h-10 items-center justify-center gap-2 rounded-button text-[12px] font-semibold text-accent hover:bg-accent/10 disabled:opacity-40"
          >
            <ListMusic className="h-4 w-4" />
            Edit queue (Q)
          </button>
        </aside>
      )}
    </section>
  );
};
