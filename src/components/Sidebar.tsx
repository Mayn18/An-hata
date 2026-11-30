import React from 'react';
import { Disc3, Library, Settings, AudioLines } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

export const Sidebar: React.FC = () => {
  const activeView = usePlayerStore((s) => s.activeView);
  const setActiveView = usePlayerStore((s) => s.setActiveView);
  const totalTracks = usePlayerStore((s) => s.totalTracks);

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

        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-secondary/65">Library</p>
        <nav aria-label="Main navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`focus-ring group flex min-h-10 w-full items-center gap-3 border-l-2 px-3 text-[13px] font-medium transition-colors duration-200 ${
                  isActive
                    ? 'border-primary text-primary'
                    : 'border-transparent text-secondary hover:text-ink'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] transition-transform duration-200 ${isActive ? '' : 'group-hover:scale-105'}`} strokeWidth={1.8} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mx-3 my-6 h-px bg-border/15" />
        <button
          onClick={() => setActiveView('settings')}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          className={`focus-ring flex min-h-10 w-full items-center gap-3 border-l-2 px-3 text-[13px] font-medium transition-colors duration-200 ${
            activeView === 'settings'
              ? 'border-primary text-primary'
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
        <p className="mt-2 text-[11px] tabular-nums text-secondary/70">
          {totalTracks.toLocaleString()} {totalTracks === 1 ? 'track' : 'tracks'}
        </p>
      </div>
    </aside>
  );
};
