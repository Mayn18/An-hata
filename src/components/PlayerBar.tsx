import React, { useEffect, useState } from 'react';
import {
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Shuffle,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { interpolatedPositionMs, usePlayerStore } from '../stores/playerStore';
import { QueueDrawer } from './QueueDrawer';
import { Cover } from './Cover';
import { queueItemCoverSeed } from '../lib/cover';

export const PlayerBar: React.FC = () => {
  const currentItem = usePlayerStore((s) => s.current_item);
  const status = usePlayerStore((s) => s.status);
  const playbackError = usePlayerStore((s) => s.error);
  const position = usePlayerStore((s) => s.position);
  const positionAnchorAt = usePlayerStore((s) => s.positionAnchorAt);
  const currentQueueIndex = usePlayerStore((s) => s.current_queue_index);
  const tracks = usePlayerStore((s) => s.tracks);
  const volume = usePlayerStore((s) => s.volume);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const upNext = usePlayerStore((s) => s.up_next);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const toggleRepeat = usePlayerStore((s) => s.toggleRepeat);
  const queueOpen = usePlayerStore((s) => s.queueOpen);
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen);
  const setActiveView = usePlayerStore((s) => s.setActiveView);
  const queueButtonRef = React.useRef<HTMLButtonElement>(null);

  const isPlaying = status === 'Playing';
  const hasTrack = currentItem !== null;
  const canPlay = hasTrack || tracks.length > 0 || upNext.length > 0;
  const duration = position.duration_ms;
  const [scrubPercent, setScrubPercent] = useState<number | null>(null);
  const [, forceTick] = useState(0);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => forceTick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [isPlaying]);

  useEffect(() => {
    if (!queueOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setQueueOpen(false);
        queueButtonRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [queueOpen]);

  const closeQueue = () => {
    setQueueOpen(false);
    queueButtonRef.current?.focus();
  };

  const positionMs = interpolatedPositionMs({ position, status, positionAnchorAt });
  const progressPercent = scrubPercent ?? (duration ? Math.min(100, (positionMs / duration) * 100) : 0);

  const formatTime = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000);
    return `${Math.floor(totalSecs / 60)}:${(totalSecs % 60).toString().padStart(2, '0')}`;
  };

  const handleSeekCommit = (e: React.SyntheticEvent<HTMLInputElement>) => {
    if (!duration) return;
    const newPos = (parseFloat(e.currentTarget.value) / 100) * duration;
    setScrubPercent(null);
    seek(newPos);
  };

  const handleSeekKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      handleSeekCommit(e);
    }
  };

  const controlClass = 'focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink active:scale-95 disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <footer className="player-dock compact-player pointer-events-auto absolute inset-x-0 bottom-0 z-20 grid h-[92px] shrink-0 grid-cols-[minmax(0,1fr)_minmax(17rem,1.35fr)_minmax(0,1fr)] items-center gap-5 rounded-player px-5 py-0">
      <button type="button" onClick={() => setActiveView('nowplaying')} aria-label="Open Now Playing" className="focus-ring motion-control flex min-w-0 items-center gap-3 rounded-nav text-left">
        <div className={`now-playing-art player-cover h-14 w-14 shrink-0 overflow-hidden rounded-xl ${isPlaying ? 'is-playing' : ''}`}>
          <Cover seed={queueItemCoverSeed(currentItem, tracks)} />
        </div>
        <div className="min-w-0">
          <p key={currentItem?.track_id ?? 'idle'} aria-live="polite" className="track-info-enter truncate text-[14px] font-medium text-ink">
            {currentItem ? currentItem.title : 'Nothing playing'}
          </p>
          <p className="mt-1 truncate text-[11px] text-secondary">
            {playbackError ? <span role="alert" className="text-danger">{playbackError}</span> : currentItem ? currentItem.artist : 'Choose something from your library'}
          </p>
        </div>
      </button>

      <div className="flex min-w-0 flex-col items-center gap-1">
        <div className="flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={toggleShuffle} aria-label="Toggle shuffle" aria-pressed={shuffle} className={`${controlClass} ${shuffle ? 'text-primary' : ''}`}>
            <Shuffle className="h-4 w-4" strokeWidth={1.8} />
          </button>
          <button type="button" onClick={prevTrack} aria-label="Previous track" disabled={!canPlay} className={controlClass}>
            <SkipBack className="h-[17px] w-[17px] fill-current" />
          </button>
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            disabled={!canPlay}
            className={`focus-ring motion-control mx-1 flex h-11 w-11 items-center justify-center rounded-full bg-accent text-onAccent hover:scale-[1.04] active:scale-95 disabled:opacity-50 ${isPlaying ? 'scale-[1.02]' : ''}`}
          >
            <span key={isPlaying ? 'pause' : 'play'} className="play-state-icon flex items-center justify-center">
              {isPlaying ? <Pause className="h-[17px] w-[17px] fill-current" /> : <Play className="ml-0.5 h-[17px] w-[17px] fill-current" />}
            </span>
          </button>
          <button type="button" onClick={nextTrack} aria-label="Next track" disabled={!canPlay} className={controlClass}>
            <SkipForward className="h-[17px] w-[17px] fill-current" />
          </button>
          <button type="button" onClick={toggleRepeat} aria-label={`Repeat: ${repeat}`} aria-pressed={repeat !== 'Off'} className={`${controlClass} ${repeat !== 'Off' ? 'text-primary' : ''}`}>
            {repeat === 'One' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex w-full items-center gap-2.5">
          <span className="w-8 shrink-0 text-right font-mono text-[9px] tabular-nums text-ink3">{formatTime(positionMs)}</span>
          <input
            type="range"
            min="0"
            max="100"
            step="0.1"
            value={progressPercent || 0}
            disabled={!duration}
            onChange={(e) => setScrubPercent(parseFloat(e.target.value))}
            onPointerUp={handleSeekCommit}
            onPointerCancel={() => setScrubPercent(null)}
            onKeyUp={handleSeekKeyUp}
            style={{ '--range-progress': `${progressPercent}%` } as React.CSSProperties}
            aria-label="Playback position"
            className={`focus-ring player-range h-control min-w-0 flex-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 ${scrubPercent !== null ? 'is-scrubbing' : ''}`}
          />
          <span className="w-8 shrink-0 font-mono text-[9px] tabular-nums text-ink3">{formatTime(duration ?? 0)}</span>
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-end gap-2">
        <button
          ref={queueButtonRef}
          type="button"
          onClick={() => setQueueOpen(!queueOpen)}
          aria-label={`Up Next, ${upNext.length} ${upNext.length === 1 ? 'track' : 'tracks'}`}
          aria-expanded={queueOpen}
          aria-controls="queue-panel"
          disabled={!backendAvailable}
          className="focus-ring motion-control flex h-10 items-center gap-2 rounded-button px-2 text-secondary hover:bg-hover hover:text-ink disabled:opacity-40"
        >
          <ListMusic className="h-4 w-4" />
          <span className="min-w-4 text-[11px] tabular-nums">{upNext.length}</span>
        </button>
        {currentItem && (
          <div className="hidden min-w-0 max-w-[42%] items-center gap-1.5 border-r border-line pr-3 lg:flex" title="Queue position">
            <ListMusic className="h-3.5 w-3.5 shrink-0 text-secondary/65" />
            <span className="truncate text-[11px] text-ink3">
              Track {((currentQueueIndex ?? 0) + 1).toLocaleString()}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
          aria-label={volume === 0 ? 'Unmute' : 'Mute'}
          className="focus-ring motion-control flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink active:scale-95"
        >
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
          aria-label="Volume"
          className="focus-ring player-range h-control w-[clamp(3.5rem,8vw,6rem)] cursor-pointer"
        />
      </div>
      {queueOpen && <QueueDrawer id="queue-panel" onClose={closeQueue} />}
    </footer>
  );
};
