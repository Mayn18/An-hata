import React, { useState } from 'react';
import { Disc3, Library, Music2, Pencil, Plus, Settings, AudioLines, Trash2 } from 'lucide-react';
import { usePlayerStore, type View } from '../stores/playerStore';
import { updateWithViewTransition } from '../services/viewTransition';
import { PlaylistNameDialog } from './PlaylistNameDialog';
import type { Playlist } from '../types';

export const Sidebar: React.FC = () => {
  const activeView = usePlayerStore((s) => s.activeView);
  const setActiveView = usePlayerStore((s) => s.setActiveView);
  const totalTracks = usePlayerStore((s) => s.totalTracks);
  const playlists = usePlayerStore((s) => s.playlists);
  const selectedPlaylistId = usePlayerStore((s) => s.selectedPlaylistId);
  const openPlaylist = usePlayerStore((s) => s.openPlaylist);
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const renamePlaylist = usePlayerStore((s) => s.renamePlaylist);
  const deletePlaylist = usePlayerStore((s) => s.deletePlaylist);
  const navigateTo = (view: View) => updateWithViewTransition(() => setActiveView(view));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);

  const openCreateDialog = () => {
    setEditingPlaylist(null);
    setDialogOpen(true);
  };

  const submitPlaylistName = async (name: string) => {
    if (editingPlaylist) {
      return renamePlaylist(editingPlaylist.id, name);
    }
    const id = await createPlaylist(name);
    if (id === null) return false;
    updateWithViewTransition(() => openPlaylist(id));
    return true;
  };

  const navItems = [
    { id: 'library', label: 'Songs', icon: Library },
    { id: 'albums', label: 'Albums', icon: Disc3 },
  ] as const;

  return (
    <aside className="sidebar-rail z-10 flex w-[12.5rem] shrink-0 flex-col justify-between px-4 pb-5 pt-6">
      <div>
        <div className="mb-12 flex items-center gap-3 px-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/[0.08] text-primary">
            <AudioLines className="h-6 w-6" strokeWidth={1.8} />
          </div>
          <h1 className="text-[14px] font-semibold tracking-[0.12em] text-ink">ANĀHATA</h1>
        </div>

        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink3">Library</p>
        <nav aria-label="Main navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`focus-ring motion-control group flex min-h-control w-full items-center gap-3 rounded-nav border-l-2 px-3 text-[13px] font-medium active:scale-[0.98] ${
                  isActive
                    ? 'border-accent text-accent'
                    : 'border-transparent text-secondary hover:text-ink'
                }`}
              >
                <Icon className={`motion-control h-[18px] w-[18px] ${isActive ? '' : 'group-hover:scale-105'}`} strokeWidth={1.8} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mb-2 mt-7 flex items-center justify-between px-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink3">Playlists</p>
          <button type="button" onClick={openCreateDialog} aria-label="Create playlist" title="Create playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
        <nav aria-label="Playlists" className="max-h-[34vh] space-y-0.5 overflow-y-auto">
          {playlists.map((playlist) => {
            const isActive = activeView === 'playlist' && selectedPlaylistId === playlist.id;
            return (
              <div key={playlist.id} className="group flex min-w-0 items-center">
                <button
                  type="button"
                  onClick={() => updateWithViewTransition(() => openPlaylist(playlist.id))}
                  aria-current={isActive ? 'page' : undefined}
                  className={`focus-ring motion-control flex min-h-control min-w-0 flex-1 items-center gap-2 rounded-nav border-l-2 px-3 text-left text-[12px] ${isActive ? 'border-accent text-accent' : 'border-transparent text-secondary hover:text-ink'}`}
                >
                  <Music2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                  <span className="min-w-0 flex-1 truncate">{playlist.name}</span>
                  <span className="text-[10px] tabular-nums text-ink3">{playlist.track_count}</span>
                </button>
                <div className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button type="button" onClick={() => { setEditingPlaylist(playlist); setDialogOpen(true); }} aria-label={`Rename ${playlist.name}`} title="Rename playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => { if (window.confirm(`Delete “${playlist.name}”?`)) void deletePlaylist(playlist.id); }} aria-label={`Delete ${playlist.name}`} title="Delete playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-danger">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="mx-3 my-6 h-px bg-border/15" />
        <button
          onClick={() => navigateTo('settings')}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          className={`focus-ring motion-control flex min-h-control w-full items-center gap-3 rounded-nav border-l-2 px-3 text-[13px] font-medium active:scale-[0.98] ${
            activeView === 'settings'
              ? 'border-accent text-accent'
              : 'border-transparent text-secondary hover:text-ink'
          }`}
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
          Settings
        </button>
      </div>

      <div className="border-t border-border/15 px-2 pt-4">
        <div className="flex items-center gap-2 text-[11px] font-medium text-secondary">
          <span className="h-1.5 w-1.5 rounded-full bg-primary/80" />
          Local library
        </div>
        <p className="mt-2 text-[11px] tabular-nums text-ink3">
          {totalTracks.toLocaleString()} {totalTracks === 1 ? 'track' : 'tracks'}
        </p>
      </div>
      {dialogOpen && (
        <PlaylistNameDialog
          initialName={editingPlaylist?.name}
          onSubmit={submitPlaylistName}
          onClose={() => setDialogOpen(false)}
        />
      )}
    </aside>
  );
};
