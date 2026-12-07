import React, { useState } from 'react';
import { Disc3, Library, Music2, Pencil, Plus, Settings, AudioLines, Trash2, RefreshCw } from 'lucide-react';
import { usePlayerStore, type View } from '../stores/playerStore';
import { updateWithViewTransition } from '../services/viewTransition';
import { PlaylistNameDialog } from './PlaylistNameDialog';
import { ConfirmDialog } from './ConfirmDialog';
import type { Playlist } from '../types';

export const Sidebar: React.FC = () => {
  const activeView = usePlayerStore((s) => s.activeView);
  const setActiveView = usePlayerStore((s) => s.setActiveView);
  const playlists = usePlayerStore((s) => s.playlists);
  const selectedPlaylistId = usePlayerStore((s) => s.selectedPlaylistId);
  const openPlaylist = usePlayerStore((s) => s.openPlaylist);
  const createPlaylist = usePlayerStore((s) => s.createPlaylist);
  const renamePlaylist = usePlayerStore((s) => s.renamePlaylist);
  const deletePlaylist = usePlayerStore((s) => s.deletePlaylist);
  const folders = usePlayerStore((s) => s.folders);
  const rescanAll = usePlayerStore((s) => s.rescanAll);
  const scanning = usePlayerStore((s) => s.scanning);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const navigateTo = (view: View) => updateWithViewTransition(() => setActiveView(view));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [playlistToDelete, setPlaylistToDelete] = useState<Playlist | null>(null);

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
    <aside className="sidebar-rail compact-sidebar glass-sidebar relative z-10 flex w-[13.5rem] shrink-0 flex-col justify-between rounded-panel px-3 pb-[108px] pt-4">
      <div>
        <div className="mb-3 flex items-center gap-2.5 px-1.5">
          <div className="flex h-[26px] w-[26px] items-center justify-center rounded-scale-m border border-primary/25 bg-primary/[0.12] text-primary">
            <AudioLines className="h-4 w-4" strokeWidth={1.8} />
          </div>
          <h1 className="compact-sidebar-label font-display text-[19px] font-medium leading-[26px] text-ink">Anāhata</h1>
        </div>

        <nav aria-label="Main navigation" className="space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id || (activeView === 'album' && item.id === 'albums');
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className={`focus-ring motion-control group flex h-9 w-full items-center gap-3 rounded-nav px-3.5 text-[14px] font-medium active:scale-[0.98] ${
                  isActive
                    ? 'bg-selected text-ink'
                    : 'text-ink2 hover:bg-hover hover:text-ink'
                }`}
              >
                <Icon className={`motion-control h-[18px] w-[18px] ${isActive ? '' : 'group-hover:scale-105'}`} strokeWidth={1.8} />
                <span className="compact-sidebar-label">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="compact-playlist-heading mb-1 mt-4 flex items-center justify-between px-2">
          <p className="compact-sidebar-label text-[11px] font-extrabold uppercase tracking-[0.1em] text-ink3">Playlists</p>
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
                  aria-label={playlist.name}
                  aria-current={isActive ? 'page' : undefined}
                  title={playlist.name}
                  className={`focus-ring motion-control flex h-9 min-w-0 flex-1 items-center gap-2 rounded-nav px-3.5 text-left text-[13px] ${isActive ? 'bg-selected text-ink' : 'text-ink2 hover:bg-hover hover:text-ink'}`}
                >
                  <Music2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                  <span className="compact-sidebar-label min-w-0 flex-1 truncate">{playlist.name}</span>
                  <span className="compact-sidebar-count text-[10px] tabular-nums text-ink3">{playlist.track_count}</span>
                </button>
                <div className="compact-sidebar-actions flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button type="button" onClick={() => { setEditingPlaylist(playlist); setDialogOpen(true); }} aria-label={`Rename ${playlist.name}`} title="Rename playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={() => setPlaylistToDelete(playlist)} aria-label={`Delete ${playlist.name}`} title="Delete playlist" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-danger">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </nav>

        <div className="mx-2 my-3 h-px bg-border/40" />
        <button
          onClick={() => navigateTo('settings')}
          aria-label="Settings"
          aria-current={activeView === 'settings' ? 'page' : undefined}
          title="Settings"
          className={`focus-ring motion-control flex h-9 w-full items-center gap-3 rounded-nav px-3.5 text-[14px] font-medium active:scale-[0.98] ${
            activeView === 'settings'
              ? 'bg-selected text-ink'
              : 'text-ink2 hover:bg-hover hover:text-ink'
          }`}
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <span className="compact-sidebar-label">Settings</span>
        </button>
      </div>

      <div className="compact-sidebar-footer border-t border-border/40 px-2 pt-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-secondary">
          <span className="h-1.5 w-1.5 rounded-full bg-primary/80" />
          Local library · {folders.length} {folders.length === 1 ? 'folder' : 'folders'}
        </div>
        <button
          type="button"
          onClick={() => void rescanAll()}
          disabled={!backendAvailable || folders.length === 0 || scanning}
          className="focus-ring motion-control mt-2 flex h-6 items-center gap-1.5 text-[13px] font-extrabold text-ink2 hover:text-accent disabled:opacity-40"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
          {scanning ? 'Scanning' : 'Rescan'}
        </button>
      </div>
      {playlistToDelete && (
        <ConfirmDialog
          title="Delete this playlist?"
          body={`“${playlistToDelete.name}” will be deleted. The songs stay in your library.`}
          confirmLabel="Delete playlist"
          onCancel={() => setPlaylistToDelete(null)}
          onConfirm={() => {
            const target = playlistToDelete;
            setPlaylistToDelete(null);
            void deletePlaylist(target.id);
          }}
        />
      )}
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
