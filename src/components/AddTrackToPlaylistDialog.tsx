import React, { useEffect, useState } from 'react';
import { ListMusic, X } from 'lucide-react';
import type { Playlist, Track } from '../types';

interface AddTrackToPlaylistDialogProps {
  track: Track;
  playlists: Playlist[];
  onAdd: (playlistId: number, trackId: number) => Promise<boolean>;
  onClose: () => void;
}

export const AddTrackToPlaylistDialog: React.FC<AddTrackToPlaylistDialogProps> = ({ track, playlists, onAdd, onClose }) => {
  const [addingId, setAddingId] = useState<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && addingId === null) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [addingId, onClose]);

  const choosePlaylist = async (playlistId: number) => {
    setAddingId(playlistId);
    if (await onAdd(playlistId, track.id)) onClose();
    setAddingId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4" onMouseDown={(event) => { if (event.target === event.currentTarget && addingId === null) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="add-track-title" className="queue-popover w-full max-w-[420px] rounded-panel p-6">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="add-track-title" className="text-[15px] font-medium text-ink">Add to playlist</h2>
            <p className="mt-1 truncate text-[11px] text-secondary">{track.title} · {track.artist}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="focus-ring motion-control flex h-control w-control shrink-0 items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        {playlists.length === 0 ? (
          <p className="border-t border-border/15 py-4 text-xs text-secondary">Create a playlist from the sidebar first.</p>
        ) : (
          <ul className="max-h-64 overflow-y-auto border-t border-border/15 pt-1">
            {playlists.map((playlist) => (
              <li key={playlist.id}>
                <button type="button" onClick={() => void choosePlaylist(playlist.id)} disabled={addingId !== null} className="focus-ring motion-control flex min-h-10 w-full items-center gap-3 rounded-scale-s px-2 text-left text-[13px] text-ink hover:bg-hover disabled:opacity-50">
                  <ListMusic className="h-4 w-4 text-secondary" />
                  <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
                  <span className="text-[10px] tabular-nums text-secondary">{playlist.track_count}</span>
                  {addingId === playlist.id && <span className="text-[10px] text-secondary">Adding…</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};