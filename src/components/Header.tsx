import React, { useEffect } from 'react';
import { Search, FolderPlus, RefreshCw, X, LoaderCircle } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

export const Header: React.FC = () => {
  const activeView = usePlayerStore((s) => s.activeView);
  const searchQuery = usePlayerStore((s) => s.searchQuery);
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery);
  const addFolder = usePlayerStore((s) => s.addFolder);
  const rescanAll = usePlayerStore((s) => s.rescanAll);
  const cancelScan = usePlayerStore((s) => s.cancelScan);
  const scanning = usePlayerStore((s) => s.scanning);
  const scanProgress = usePlayerStore((s) => s.scanProgress);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const folders = usePlayerStore((s) => s.folders);
  const isLoading = usePlayerStore((s) => s.isLoading);
  const showLibraryTools = activeView === 'library' || activeView === 'albums';
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('[aria-label="Search tracks"]')?.focus();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  if (activeView === 'settings' || activeView === 'nowplaying' || activeView === 'album') return null;

  return (
    <header className="relative z-10 flex min-h-[4.5rem] shrink-0 items-center px-6 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {showLibraryTools && (
          <label className="glass-subtle motion-control focus-within:ring-2 focus-within:ring-accent/80 relative mr-auto flex h-11 w-[min(34vw,22.5rem)] min-w-[12rem] items-center gap-2.5 rounded-search px-3 text-secondary hover:border-strong">
            {isLoading ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary" /> : <Search className="h-4 w-4 shrink-0" strokeWidth={1.8} />}
            <input
              type="search"
              aria-label="Search tracks"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your music"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink3"
            />
            <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[9px] text-ink3 xl:inline">
              {navigator.userAgent.includes('Mac') ? '⌘ K' : 'Ctrl K'}
            </kbd>
          </label>
        )}

        {showLibraryTools && scanning && (
          <span className="hidden whitespace-nowrap text-[11px] tabular-nums text-secondary sm:inline" role="status" aria-live="polite">
            {scanProgress && scanProgress.files_total > 0
              ? `Scanning · ${scanProgress.files_done.toLocaleString()} / ${scanProgress.files_total.toLocaleString()}`
              : 'Preparing scan…'}
          </span>
        )}

        {showLibraryTools && (scanning ? (
          <button
            onClick={() => cancelScan()}
            aria-label="Cancel scan"
            className="focus-ring motion-control flex h-10 items-center gap-2 rounded-button border border-danger/20 px-3 text-xs font-medium text-secondary hover:bg-danger/10 hover:text-danger active:scale-[0.98]"
          >
            <X className="w-4 h-4" />
            <span className="hidden md:inline">Cancel</span>
          </button>
        ) : (
          <button
            onClick={() => rescanAll()}
            aria-label="Rescan library"
            disabled={!backendAvailable || folders.length === 0}
            className="focus-ring motion-control flex h-10 items-center gap-2 rounded-button border border-transparent px-3 text-xs font-medium text-secondary hover:bg-hover hover:text-ink active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} />
            <span className="hidden md:inline">Rescan</span>
          </button>
        ))}

        <button
          onClick={() => addFolder()}
          aria-label="Add folder"
          disabled={!backendAvailable || scanning}
          className="focus-ring motion-control flex h-10 items-center gap-2 rounded-button border border-accent/30 bg-accent/10 px-3.5 text-xs font-semibold text-accent hover:bg-accent/15 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
        >
          <FolderPlus className="h-4 w-4" strokeWidth={1.9} />
          <span className="hidden sm:inline">Add folder</span>
        </button>
      </div>
    </header>
  );
};
