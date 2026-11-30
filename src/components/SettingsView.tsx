import React from 'react';
import { Check, FolderPlus, Moon, RefreshCw, Sun } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

interface SettingsViewProps {
  theme: 'dark' | 'light';
  onThemeChange: (theme: 'dark' | 'light') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ theme, onThemeChange }) => {
  const folders = usePlayerStore((s) => s.folders);
  const lastScan = usePlayerStore((s) => s.lastScan);
  const addFolder = usePlayerStore((s) => s.addFolder);
  const rescanAll = usePlayerStore((s) => s.rescanAll);
  const cancelScan = usePlayerStore((s) => s.cancelScan);
  const scanning = usePlayerStore((s) => s.scanning);
  const scanProgress = usePlayerStore((s) => s.scanProgress);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);

  return (
    <section className="min-h-0 flex-1 overflow-y-auto px-7 pb-8 pt-7 sm:px-9 sm:pt-9">
      <div className="mb-7">
        <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-secondary/70">
          <span className="h-px w-5 bg-primary/60" /> Preferences
        </div>
        <h2 className="text-[clamp(1.7rem,3vw,2.4rem)] font-semibold tracking-[-0.045em] text-ink">Settings</h2>
        <p className="mt-1.5 text-xs text-secondary/80">A few thoughtful touches for your listening space.</p>
      </div>

      <div className="mx-auto grid max-w-4xl gap-4">
        <section className="glass-subtle rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-5">
            <div>
              <h3 className="text-sm font-semibold text-ink">Appearance</h3>
              <p className="mt-1 text-xs text-secondary">Choose a comfortable look for your listening space.</p>
            </div>
            <div className="flex rounded-xl border border-white/10 bg-black/[0.08] p-1" role="group" aria-label="Color theme">
              {([
                { id: 'dark', label: 'Dark', Icon: Moon },
                { id: 'light', label: 'Light', Icon: Sun },
              ] as const).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onThemeChange(id)}
                  aria-pressed={theme === id}
                  className={`focus-ring inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium transition ${
                    theme === id ? 'bg-primary/[0.15] text-primary shadow-sm' : 'text-secondary hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                  {theme === id && <Check className="h-3 w-3" />}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="glass-subtle rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Music folders</h3>
              <p className="mt-1 text-xs text-secondary">Anāhata indexes your files in place. Your music is never moved.</p>
            </div>
            <div className="flex items-center gap-2">
              {scanning ? (
                <button type="button" onClick={() => void cancelScan()} className="focus-ring h-9 rounded-lg border border-red-300/20 px-3 text-xs text-red-200 transition hover:bg-red-400/10">
                  Cancel scan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void rescanAll()}
                  disabled={!backendAvailable || folders.length === 0}
                  className="focus-ring inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-secondary transition hover:bg-white/[0.06] hover:text-ink disabled:opacity-40"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Rescan
                </button>
              )}
              <button
                type="button"
                onClick={() => void addFolder()}
                disabled={!backendAvailable || scanning}
                className="focus-ring inline-flex h-9 items-center gap-2 rounded-lg border border-primary/20 bg-primary/[0.12] px-3 text-xs font-medium text-primary transition hover:bg-primary/20 disabled:opacity-40"
              >
                <FolderPlus className="h-3.5 w-3.5" /> Add folder
              </button>
            </div>
          </div>

          {scanning && (
            <div role="status" aria-live="polite" className="mb-3 rounded-lg border border-primary/15 bg-primary/[0.07] px-3 py-2 text-[11px] text-primary">
              {scanProgress && scanProgress.files_total > 0
                ? `Scanning ${scanProgress.files_done.toLocaleString()} of ${scanProgress.files_total.toLocaleString()} files`
                : 'Preparing scan…'}
            </div>
          )}

          {folders.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-secondary">No folders added yet.</p>
          ) : (
            <ul className="divide-y divide-white/[0.07]">
              {folders.map((folder) => (
                <li key={folder.id} className="flex min-w-0 items-center gap-3 py-3 first:pt-1 last:pb-1">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.035] text-secondary">
                    <FolderPlus className="h-4 w-4" strokeWidth={1.6} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink/90">{folder.display_name}</p>
                    <p className="mt-1 truncate text-[10px] text-secondary/75">{folder.location}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`inline-flex items-center gap-1.5 text-[10px] ${folder.availability === 'available' ? 'text-primary/90' : 'text-amber-200/85'}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {folder.availability === 'unavailable' ? 'Unavailable' : folder.availability === 'unknown' ? 'Not scanned' : 'Available'}
                    </span>
                    <p className="mt-1 text-[10px] tabular-nums text-secondary/65">
                      {folder.track_count.toLocaleString()} tracks · {folder.last_scan_at ? new Date(folder.last_scan_at).toLocaleDateString() : 'Never scanned'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {lastScan && (
          <section className="glass-subtle rounded-2xl p-5 sm:p-6">
            <h3 className="text-sm font-semibold text-ink">Latest library scan</h3>
            <p className="mt-1 text-xs text-secondary">
              {lastScan.cancelled ? 'Scan cancelled · ' : 'Scan complete · '}
              {lastScan.files_seen.toLocaleString()} files checked
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Added', lastScan.added],
                ['Updated', lastScan.updated],
                ['Missing', lastScan.missing],
                ['Issues', lastScan.errors + lastScan.unsupported],
              ].map(([label, count]) => (
                <div key={label} className="rounded-xl border border-white/[0.07] bg-black/[0.06] px-3 py-2.5">
                  <p className="text-[10px] text-secondary">{label}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums text-ink">{count.toLocaleString()}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </section>
  );
};
