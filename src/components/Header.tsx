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
  const title = activeView === 'albums' ? 'Albums' : activeView === 'settings' ? 'Settings' : 'Music library';
  const subtitle = activeView === 'albums'
    ? 'A home for the records you return to'
    : activeView === 'settings'
      ? 'Make Anāhata feel like yours'
      : 'Your collection, ready when you are';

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

  return (
    <header className="glass-subtle sticky top-0 z-10 flex min-h-[5.25rem] shrink-0 items-center justify-between gap-5 border-x-0 border-t-0 px-7 py-3">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary/80">{title}</p>
        <p className="mt-1 truncate text-xs text-secondary/80">{subtitle}</p>
      </div>

      <div className="flex min-w-0 items-center justify-end gap-2.5">
        {activeView !== 'settings' && (
          <label className="glass-subtle focus-within:ring-2 focus-within:ring-primary/50 relative flex h-10 w-[min(31vw,22rem)] min-w-[12rem] items-center gap-2.5 rounded-xl px-3 text-secondary transition-colors hover:border-white/15">
            {isLoading ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary" /> : <Search className="h-4 w-4 shrink-0" strokeWidth={1.8} />}
            <input
              type="search"
              aria-label="Search tracks"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your music"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-secondary/65"
            />
            <kbd className="hidden rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] text-secondary/70 xl:inline">
              {navigator.userAgent.includes('Mac') ? '⌘ K' : 'Ctrl K'}
            </kbd>
          </label>
        )}

        {scanning && (
          <span className="hidden whitespace-nowrap text-[11px] tabular-nums text-secondary sm:inline" role="status" aria-live="polite">
            {scanProgress && scanProgress.files_total > 0
              ? `Scanning · ${scanProgress.files_done.toLocaleString()} / ${scanProgress.files_total.toLocaleString()}`
              : 'Preparing scan…'}
          </span>
        )}

        {scanning ? (
          <button
            onClick={() => cancelScan()}
            aria-label="Cancel scan"
            className="focus-ring flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 text-xs font-medium text-secondary transition-colors hover:border-red-300/25 hover:bg-red-400/10 hover:text-red-100"
          >
            <X className="w-4 h-4" />
            <span className="hidden md:inline">Cancel</span>
          </button>
        ) : (
          <button
            onClick={() => rescanAll()}
            aria-label="Rescan library"
            disabled={!backendAvailable || folders.length === 0}
            className="focus-ring flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 text-xs font-medium text-secondary transition-colors hover:border-white/20 hover:bg-white/[0.07] hover:text-ink disabled:pointer-events-none disabled:opacity-40"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} />
            <span className="hidden md:inline">Rescan</span>
          </button>
        )}

        <button
          onClick={() => addFolder()}
          aria-label="Add folder"
          disabled={!backendAvailable || scanning}
          className="focus-ring flex h-10 items-center gap-2 rounded-xl border border-primary/20 bg-primary/[0.13] px-3.5 text-xs font-semibold text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.1)] transition-all hover:border-primary/35 hover:bg-primary/[0.19] hover:shadow-[0_6px_24px_rgb(var(--color-primary)/0.12)] disabled:pointer-events-none disabled:opacity-40"
        >
          <FolderPlus className="h-4 w-4" strokeWidth={1.9} />
          <span className="hidden sm:inline">Add folder</span>
        </button>
      </div>
    </header>
  );
};
