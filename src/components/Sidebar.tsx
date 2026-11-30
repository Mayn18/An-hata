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
    <aside className="glass-panel z-10 flex w-[15.5rem] shrink-0 flex-col justify-between rounded-2xl p-4">
      <div>
        <div className="mb-8 flex items-center gap-3 px-2 py-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[15px] border border-white/20 bg-gradient-to-br from-cyan-100/25 via-primary/20 to-violet-300/15 text-primary shadow-lg shadow-cyan-950/20">
            <AudioLines className="h-6 w-6" strokeWidth={1.8} />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold tracking-[0.12em] text-ink">ANĀHATA</h1>
            <p className="mt-0.5 text-[11px] tracking-wide text-secondary">A quieter kind of listening</p>
          </div>
        </div>

        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-secondary/65">Your library</p>
        <nav aria-label="Main navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`focus-ring group flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'border border-primary/20 bg-primary/[0.11] text-primary shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]'
                    : 'border border-transparent text-secondary hover:border-white/[0.07] hover:bg-white/[0.045] hover:text-ink'
                }`}
              >
                <Icon className={`h-[18px] w-[18px] transition-transform duration-200 ${isActive ? '' : 'group-hover:scale-105'}`} strokeWidth={1.8} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mx-3 my-6 h-px bg-gradient-to-r from-transparent via-border/20 to-transparent" />
        <button
          onClick={() => setActiveView('settings')}
          aria-current={activeView === 'settings' ? 'page' : undefined}
          className={`focus-ring flex min-h-11 w-full items-center gap-3 rounded-xl border px-3 text-sm font-medium transition-all duration-200 ${
            activeView === 'settings'
              ? 'border-primary/20 bg-primary/[0.11] text-primary'
              : 'border-transparent text-secondary hover:border-white/[0.07] hover:bg-white/[0.045] hover:text-ink'
          }`}
        >
          <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
          Settings
        </button>
      </div>

      <div className="mx-1 rounded-xl border border-white/[0.07] bg-black/[0.08] px-3 py-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-secondary">
          <span className="h-1.5 w-1.5 rounded-full bg-primary/80 shadow-[0_0_10px_rgb(var(--color-primary)/0.55)]" />
          Local library
        </div>
        <p className="mt-2 text-[11px] tabular-nums text-secondary/70">
          {totalTracks.toLocaleString()} {totalTracks === 1 ? 'track' : 'tracks'}
        </p>
      </div>
    </aside>
  );
};
