import React, { useEffect, useState } from 'react';
import { ListMusic, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { Cover } from './Cover';
import { coverFor, queueItemCoverSeed } from '../lib/cover';
import { formatClock } from '../lib/time';
import { updateWithViewTransition } from '../services/viewTransition';
import { interpolatedPositionMs, usePlayerStore } from '../stores/playerStore';

const controlClass = 'focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink active:scale-95 disabled:cursor-not-allowed disabled:opacity-35';

export const NowPlayingView: React.FC = () => {
  const currentItem = usePlayerStore((s) => s.current_item);
  const upNext = usePlayerStore((s) => s.up_next);
  const status = usePlayerStore((s) => s.status);
  const position = usePlayerStore((s) => s.position);
  const positionAnchorAt = usePlayerStore((s) => s.positionAnchorAt);
  const tracks = usePlayerStore((s) => s.tracks);
  const volume = usePlayerStore((s) => s.volume);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const toggleRepeat = usePlayerStore((s) => s.toggleRepeat);
  const setActiveView = usePlayerStore((s) => s.setActiveView);
  const queueOpen = usePlayerStore((s) => s.queueOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery);
  const playQueueItem = usePlayerStore((s) => s.playQueueItem);

  const isPlaying = status === 'Playing';
  const duration = position.duration_ms;
  const [scrubPercent, setScrubPercent] = useState<number | null>(null);
  const [, forceTick] = useState(0);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => forceTick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const positionMs = interpolatedPositionMs({ position, status, positionAnchorAt });
  const progressPercent = scrubPercent ?? (duration ? Math.min(100, (positionMs / duration) * 100) : 0);

  const commitSeek = (event: React.SyntheticEvent<HTMLInputElement>) => {
    if (!duration) return;
    const target = (parseFloat(event.currentTarget.value) / 100) * duration;
    setScrubPercent(null);
    seek(target);
  };

  const showArtist = () => {
    if (!currentItem) return;
    updateWithViewTransition(() => {
      void setSearchQuery(currentItem.artist);
      setActiveView('library');
    });
  };

  if (!currentItem) {
    return (
      <section aria-label="Now Playing" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <h2 className="font-display text-[22px] font-medium text-ink">Nothing playing</h2>
        <p className="max-w-sm text-[13px] text-secondary">Choose a song from your library and it will appear here.</p>
        <button
          type="button"
          onClick={() => updateWithViewTransition(() => setActiveView('library'))}
          className="focus-ring motion-control mt-1 h-10 rounded-button border border-accent/30 bg-accent/10 px-4 text-xs font-semibold text-accent hover:bg-accent/15"
        >
          Browse songs
        </button>
      </section>
    );
  }

  const seed = queueItemCoverSeed(currentItem, tracks);
  const glow = coverFor(seed);
  const glowColours = [glow.circles[0].fill, glow.base, glow.circles[1].fill];

  return (
    <section aria-label="Now Playing" className="flex min-h-0 flex-1 gap-4 overflow-hidden px-6 pb-2">
      <div className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-4 overflow-hidden">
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

        <div className="relative aspect-square w-[min(340px,42vh)] overflow-hidden rounded-[28px] shadow-[0_18px_48px_rgb(0_0_0/0.35)]">
          <Cover seed={seed} />
        </div>

        <div className="relative flex w-full max-w-[420px] flex-col items-center gap-1 text-center">
          <button
            type="button"
            onClick={showArtist}
            aria-label={`Show songs by ${currentItem.artist}`}
            className="focus-ring motion-control mb-1 inline-flex h-[26px] max-w-full items-center rounded-full border border-line bg-hover/60 px-3 text-[12px] font-bold text-ink2 hover:text-accent"
          >
            <span className="truncate">{currentItem.artist}</span>
          </button>
          <h2 aria-live="polite" className="max-w-full truncate font-display text-[26px] font-medium leading-8 text-ink">{currentItem.title}</h2>
        </div>

        <div className="relative flex w-full max-w-[420px] items-center gap-2.5">
          <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums text-ink3">{formatClock(positionMs)}</span>
          <input
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={progressPercent || 0}
            disabled={!duration}
            onChange={(e) => setScrubPercent(parseFloat(e.target.value))}
            onPointerUp={commitSeek}
            onPointerCancel={() => setScrubPercent(null)}
            onKeyUp={(e) => {
              if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) commitSeek(e);
            }}
            style={{ '--range-progress': `${progressPercent}%` } as React.CSSProperties}
            aria-label="Now Playing position"
            className={`focus-ring player-range h-control min-w-0 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${scrubPercent !== null ? 'is-scrubbing' : ''}`}
          />
          <span className="w-9 shrink-0 font-mono text-[11px] tabular-nums text-ink3">{formatClock(duration ?? 0)}</span>
        </div>

        <div className="relative flex w-full max-w-[420px] items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={toggleShuffle} aria-label="Shuffle" aria-pressed={shuffle} className={`${controlClass} ${shuffle ? 'text-primary' : ''}`}>
              <Shuffle className="h-4 w-4" strokeWidth={1.8} />
            </button>
            <button type="button" onClick={prevTrack} aria-label="Previous" className={controlClass}>
              <SkipBack className="h-[17px] w-[17px] fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause playback' : 'Resume playback'}
              className="focus-ring motion-control mx-1 flex h-12 w-12 items-center justify-center rounded-full bg-accent text-onAccent hover:scale-[1.04] active:scale-95"
            >
              {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
            </button>
            <button type="button" onClick={nextTrack} aria-label="Next" className={controlClass}>
              <SkipForward className="h-[17px] w-[17px] fill-current" />
            </button>
            <button type="button" onClick={toggleRepeat} aria-label={`Repeat mode: ${repeat}`} aria-pressed={repeat !== 'Off'} className={`${controlClass} ${repeat !== 'Off' ? 'text-primary' : ''}`}>
              {repeat === 'One' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => setVolume(volume > 0 ? 0 : 0.8)} aria-label={volume === 0 ? 'Unmute audio' : 'Mute audio'} className={controlClass}>
              {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              style={{ '--range-progress': `${volume * 100}%` } as React.CSSProperties}
              aria-label="Now Playing volume"
              className="focus-ring player-range h-control w-20 cursor-pointer"
            />
            <span className="w-9 text-right font-mono text-[11px] tabular-nums text-ink3">{Math.round(volume * 100)}%</span>
          </div>
        </div>
      </div>

      {!queueOpen && <aside aria-label="Up next" className="glass-subtle hidden w-[300px] shrink-0 flex-col overflow-hidden rounded-panel p-4 lg:flex">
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
                  className="focus-ring motion-control flex h-12 w-full items-center gap-3 rounded-nav px-2 text-left hover:bg-hover"
                >
                  <span aria-hidden="true" className="h-9 w-9 shrink-0 overflow-hidden rounded-lg">
                    <Cover seed={queueItemCoverSeed(item, tracks)} />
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
      </aside>}
    </section>
  );
};
