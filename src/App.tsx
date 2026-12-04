import React, { useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { TrackList } from './components/TrackList';
import { PlayerBar } from './components/PlayerBar';
import { SettingsView } from './components/SettingsView';
import { AlbumGrid } from './components/AlbumGrid';
import { PlaylistView } from './components/PlaylistView';
import { NowPlayingView } from './components/NowPlayingView';
import { usePlayerStore } from './stores/playerStore';

export type Theme = 'obsidian' | 'parchment' | 'midnight';

function readTheme(): Theme {
  try {
    const savedTheme = localStorage.getItem('anahata-theme');
    if (savedTheme === 'parchment' || savedTheme === 'midnight') return savedTheme;
    return savedTheme === 'light' ? 'parchment' : 'obsidian';
  } catch (error) {
    console.warn('Could not read the saved appearance preference:', error);
    return 'obsidian';
  }
}

export const App: React.FC = () => {
  const init = usePlayerStore((s) => s.init);
  const activeView = usePlayerStore((s) => s.activeView);
  const errorMessage = usePlayerStore((s) => s.errorMessage);
  const dismissError = usePlayerStore((s) => s.dismissError);
  const selectedPlaylistId = usePlayerStore((s) => s.selectedPlaylistId);
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('anahata-theme', theme);
    } catch (error) {
      console.warn('Could not save the appearance preference:', error);
    }
  }, [theme]);

  useEffect(() => {
    let off: (() => void) | undefined;
    let cancelled = false;
    init().then((unsubscribe) => {
      if (cancelled) unsubscribe();
      else off = unsubscribe;
    });
    return () => {
      cancelled = true;
      off?.();
    };
  }, [init]);

  return (
    <div data-theme={theme} className="app-shell relative isolate flex h-screen w-screen gap-4 overflow-hidden bg-background p-4 text-ink">
      <div aria-hidden="true" className="ambient-glows">
        <span className="ambient-glow ambient-glow-one" />
        <span className="ambient-glow ambient-glow-two" />
        <span className="ambient-glow ambient-glow-three" />
      </div>
      <Sidebar />
      <div className="main-panel relative z-[1] flex min-w-0 flex-1 flex-col overflow-hidden pb-[108px]">
        <Header />
        {errorMessage && (
          <div role="alert" className="feedback-enter mx-6 mt-2 flex items-start justify-between gap-4 border-l-2 border-danger/45 bg-danger/[0.06] px-4 py-3 text-sm text-danger">
            <span>{errorMessage}</span>
            <button onClick={dismissError} className="focus-ring flex h-control shrink-0 items-center justify-center px-2 py-1 underline underline-offset-2 hover:bg-danger/10">Dismiss</button>
          </div>
        )}
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div key={activeView} className="view-content flex min-h-0 flex-1 flex-col overflow-hidden">
            {activeView === 'library' && <TrackList />}
            {activeView === 'albums' && <AlbumGrid />}
            {activeView === 'nowplaying' && <NowPlayingView />}
            {activeView === 'settings' && <SettingsView theme={theme} onThemeChange={setTheme} />}
            {activeView === 'playlist' && selectedPlaylistId !== null && <PlaylistView playlistId={selectedPlaylistId} />}
          </div>
        </main>
      </div>
      <div className="pointer-events-none absolute inset-4 z-10">
        <PlayerBar />
      </div>
    </div>
  );
};

export default App;
