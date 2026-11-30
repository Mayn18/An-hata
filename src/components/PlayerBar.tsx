import React, { useEffect, useState } from 'react';
import {
  Disc3,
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
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const prevTrack = usePlayerStore((s) => s.prevTrack);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const toggleRepeat = usePlayerStore((s) => s.toggleRepeat);

  const isPlaying = status === 'Playing';
  const hasTrack = currentItem !== null;
  const canPlay = hasTrack || tracks.length > 0;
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

  const controlClass = 'focus-ring flex h-9 w-9 items-center justify-center rounded-full text-secondary transition hover:bg-white/[0.07] hover:text-ink disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <footer className="glass-panel relative z-20 mx-3 mb-3 grid min-h-[5.75rem] shrink-0 grid-cols-[minmax(0,1fr)_minmax(17rem,1.35fr)_minmax(0,1fr)] items-center gap-4 rounded-2xl px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-primary/20 via-violet-400/10 to-white/[0.03] text-primary/80 shadow-inner">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_10%,rgb(255_255_255/0.18),transparent_60%)]" />
          <Disc3 className={`relative h-6 w-6 ${isPlaying ? 'animate-[spin_9s_linear_infinite]' : ''}`} strokeWidth={1.4} />
        </div>
        <div className="min-w-0">
          <p aria-live="polite" className="truncate text-xs font-semibold text-ink">
            {currentItem ? currentItem.title : 'Nothing playing'}
          </p>
          <p className="mt-1 truncate text-[10px] text-secondary/80">
            {playbackError ? <span role="alert" className="text-red-300">{playbackError}</span> : currentItem ? currentItem.artist : 'Choose something from your library'}
          </p>
        </div>
      </div>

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
            className="focus-ring mx-1 flex h-10 w-10 items-center justify-center rounded-full bg-primary text-background shadow-lg shadow-primary/15 transition hover:scale-[1.04] hover:brightness-105 active:scale-95 disabled:opacity-50"
          >
            {isPlaying ? <Pause className="h-[17px] w-[17px] fill-current" /> : <Play className="ml-0.5 h-[17px] w-[17px] fill-current" />}
          </button>
          <button type="button" onClick={nextTrack} aria-label="Next track" disabled={!canPlay} className={controlClass}>
            <SkipForward className="h-[17px] w-[17px] fill-current" />
          </button>
          <button type="button" onClick={toggleRepeat} aria-label={`Repeat: ${repeat}`} aria-pressed={repeat !== 'Off'} className={`${controlClass} ${repeat !== 'Off' ? 'text-primary' : ''}`}>
            {repeat === 'One' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
          </button>
        </div>

        <div className="flex w-full items-center gap-2.5">
          <span className="w-8 shrink-0 text-right font-mono text-[9px] tabular-nums text-secondary/80">{formatTime(positionMs)}</span>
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
            aria-label="Playback position"
            className="focus-ring h-1 min-w-0 flex-1 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-40"
          />
          <span className="w-8 shrink-0 font-mono text-[9px] tabular-nums text-secondary/80">{formatTime(duration ?? 0)}</span>
        </div>
      </div>

      <div className="flex min-w-0 items-center justify-end gap-2">
        {currentItem && (
          <div className="hidden min-w-0 max-w-[42%] items-center gap-1.5 border-r border-white/10 pr-3 lg:flex" title="Queue position">
            <ListMusic className="h-3.5 w-3.5 shrink-0 text-secondary/65" />
            <span className="truncate text-[10px] text-secondary/75">
              Track {((currentQueueIndex ?? 0) + 1).toLocaleString()}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
          aria-label={volume === 0 ? 'Unmute' : 'Mute'}
          className="focus-ring flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-secondary transition hover:bg-white/[0.07] hover:text-ink"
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
          aria-label="Volume"
          className="focus-ring h-1 w-[clamp(3.5rem,8vw,6rem)] cursor-pointer accent-primary"
        />
      </div>
    </footer>
  );
};
