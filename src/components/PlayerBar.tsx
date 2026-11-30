import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Volume2,
  VolumeX,
  Disc,
} from 'lucide-react';
import { interpolatedPositionMs, usePlayerStore } from '../stores/playerStore';

export const PlayerBar: React.FC = () => {
  const current_item = usePlayerStore((s) => s.current_item);
  const status = usePlayerStore((s) => s.status);
  const playbackError = usePlayerStore((s) => s.error);
  const position = usePlayerStore((s) => s.position);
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
  const duration = position.duration_ms;
  const [scrubPercent, setScrubPercent] = useState<number | null>(null);

  // The backend reports position about once a second; interpolate for a smooth scrubber.
  const [, forceTick] = useState(0);
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => forceTick((n) => n + 1), 250);
    return () => clearInterval(timer);
  }, [isPlaying]);
  const positionMs = interpolatedPositionMs(usePlayerStore.getState());
  const progressPercent = scrubPercent
    ?? (duration ? Math.min(100, (positionMs / duration) * 100) : 0);

  const formatTime = (ms: number) => {
    const totalSecs = Math.floor(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setScrubPercent(parseFloat(e.target.value));
  };

  const handleSeekCommit = (e: React.SyntheticEvent<HTMLInputElement>) => {
    if (!duration) return;
    const percent = parseFloat(e.currentTarget.value);
    const newPos = (percent / 100) * duration;
    setScrubPercent(null);
    seek(newPos);
  };

  const handleSeekKeyUp = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      handleSeekCommit(e);
    }
  };

  return (
    <footer className="h-24 bg-surface border-t border-border px-6 flex items-center justify-between select-none z-10">
      {/* Currently Playing Track Info */}
      <div className="w-1/4 flex items-center gap-3 min-w-0">
        <div className="w-14 h-14 rounded-lg bg-surfaceHover border border-border flex items-center justify-center text-secondary overflow-hidden shrink-0 shadow-md">
          <Disc className={`w-8 h-8 ${isPlaying ? 'animate-spin text-primary' : ''}`} style={{ animationDuration: '6s' }} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-100 truncate">
            {current_item ? current_item.title : 'No track playing'}
          </p>
          {playbackError ? (
            <p className="text-xs text-red-400 truncate mt-0.5" role="alert">
              {playbackError}
            </p>
          ) : (
            <p className="text-xs text-secondary truncate mt-0.5">
              {current_item ? current_item.artist : 'Select a track to start playback'}
            </p>
          )}
        </div>
      </div>

      {/* Main Transport & Progress Bar */}
      <div className="w-2/4 max-w-xl flex flex-col items-center gap-2">
        <div className="flex items-center gap-6">
          <button
            onClick={toggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={shuffle}
            className={`transition-colors ${shuffle ? 'text-primary' : 'text-secondary hover:text-slate-200'}`}
            title="Toggle Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            onClick={prevTrack}
            aria-label="Previous track"
            className="text-secondary hover:text-slate-100 transition-colors"
            title="Previous track"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            onClick={togglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full bg-slate-100 text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-md shadow-white/10"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={nextTrack}
            aria-label="Next track"
            className="text-secondary hover:text-slate-100 transition-colors"
            title="Next track"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <button
            onClick={toggleRepeat}
            aria-label={`Repeat: ${repeat}`}
            aria-pressed={repeat !== 'Off'}
            className={`transition-colors ${repeat !== 'Off' ? 'text-primary' : 'text-secondary hover:text-slate-200'}`}
            title={`Repeat: ${repeat}`}
          >
            {repeat === 'One' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
        </div>

        {/* Scrubber */}
        <div className="w-full flex items-center gap-3">
          <span className="text-[11px] font-mono text-secondary w-10 text-right">
            {formatTime(positionMs)}
          </span>
          <div className="relative flex-1 flex items-center">
            <input
              type="range"
              min="0"
              max="100"
              step="0.1"
              value={progressPercent || 0}
              disabled={!duration}
              onChange={handleSeekChange}
              onPointerUp={handleSeekCommit}
              onKeyUp={handleSeekKeyUp}
              aria-label="Playback position"
              className="w-full h-1.5 bg-surfaceHover rounded-lg appearance-none cursor-pointer accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            />
          </div>
          <span className="text-[11px] font-mono text-secondary w-10">
            {formatTime(position.duration_ms ?? 0)}
          </span>
        </div>
      </div>

      {/* Volume and Extra Controls */}
      <div className="w-1/4 flex items-center justify-end gap-3">
        <button
          onClick={() => setVolume(volume > 0 ? 0 : 0.8)}
          aria-label={volume === 0 ? 'Unmute' : 'Mute'}
          className="text-secondary hover:text-slate-100 transition-colors"
        >
          {volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(e) => setVolume(parseFloat(e.target.value))}
          aria-label="Volume"
          className="w-24 h-1.5 bg-surfaceHover rounded-lg appearance-none cursor-pointer accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        />
      </div>
    </footer>
  );
};
