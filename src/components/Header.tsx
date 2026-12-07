import React, { useEffect } from 'react';
import { Search, LoaderCircle } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

export const Header: React.FC = () => {
  const activeView = usePlayerStore((s) => s.activeView);
  const playerExpanded = usePlayerStore((s) => s.playerExpanded);
  const searchQuery = usePlayerStore((s) => s.searchQuery);
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery);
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

  if (playerExpanded || activeView === 'settings' || activeView === 'album') return null;

  return (
    <header className="relative z-10 flex min-h-[4.5rem] shrink-0 items-center px-6 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {showLibraryTools && (
          <label className="glass-subtle motion-control focus-within:ring-2 focus-within:ring-accent/80 relative mr-auto flex h-11 w-[360px] max-w-full items-center gap-2.5 rounded-search px-3 text-secondary hover:border-strong">
            {isLoading ? <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-primary" /> : <Search className="h-4 w-4 shrink-0" strokeWidth={1.8} />}
            <input
              type="search"
              aria-label="Search tracks"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, artists, albums"
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink3"
            />
            <kbd className="hidden rounded-scale-s border border-line px-1.5 py-0.5 text-[9px] text-ink3 xl:inline">
              {navigator.userAgent.includes('Mac') ? '⌘ K' : 'Ctrl K'}
            </kbd>
          </label>
        )}

      </div>
    </header>
  );
};
