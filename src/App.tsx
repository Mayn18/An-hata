import React, { useEffect, useState } from 'react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { TrackList } from './components/TrackList';
import { PlayerBar } from './components/PlayerBar';
import { SettingsView } from './components/SettingsView';
import { AlbumGrid } from './components/AlbumGrid';
import { usePlayerStore } from './stores/playerStore';

type Theme = 'dark' | 'light';

function readTheme(): Theme {
  try {
    return localStorage.getItem('anahata-theme') === 'light' ? 'light' : 'dark';
  } catch (error) {
    console.warn('Could not read the saved appearance preference:', error);
    return 'dark';
  }
}

export const App: React.FC = () => {
  const init = usePlayerStore((s) => s.init);
  const activeView = usePlayerStore((s) => s.activeView);
  const errorMessage = usePlayerStore((s) => s.errorMessage);
  const dismissError = usePlayerStore((s) => s.dismissError);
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
    <div data-theme={theme} className="relative flex h-screen w-screen flex-col overflow-hidden bg-background text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 -top-56 h-[34rem] w-[34rem] rounded-full bg-primary/10 blur-[110px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-48 top-20 h-[30rem] w-[30rem] rounded-full bg-violet-400/10 blur-[120px]" />
      <div className="relative flex min-h-0 flex-1 overflow-hidden p-3 pb-0">
        <Sidebar />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          <Header />
          {errorMessage && (
            <div role="alert" className="mx-6 mt-3 flex items-start justify-between gap-4 rounded-xl border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              <span>{errorMessage}</span>
              <button onClick={dismissError} className="focus-ring shrink-0 rounded px-2 py-1 text-red-100 underline underline-offset-2 hover:bg-red-400/10">Dismiss</button>
            </div>
          )}
          {activeView === 'library' && <TrackList />}
          {activeView === 'albums' && <AlbumGrid />}
          {activeView === 'settings' && <SettingsView theme={theme} onThemeChange={setTheme} />}
        </main>
      </div>
      <PlayerBar />
    </div>
  );
};

export default App;
