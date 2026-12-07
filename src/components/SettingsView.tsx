import React, { useEffect, useRef, useState } from 'react';
import { Check, FolderPlus, Keyboard, RefreshCw, X } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';
import type { Theme } from '../App';

interface SettingsViewProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
}

const themeOptions: { id: Theme; label: string; description: string }[] = [
  { id: 'obsidian', label: 'Obsidian', description: 'Graphite, orange accent' },
  { id: 'parchment', label: 'Parchment', description: 'Warm cream, rust accent' },
  { id: 'midnight', label: 'Midnight', description: 'Deep teal, cyan accent' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({ theme, onThemeChange }) => {
  const folders = usePlayerStore((s) => s.folders);
  const lastScan = usePlayerStore((s) => s.lastScan);
  const addFolder = usePlayerStore((s) => s.addFolder);
  const rescanAll = usePlayerStore((s) => s.rescanAll);
  const cancelScan = usePlayerStore((s) => s.cancelScan);
  const scanning = usePlayerStore((s) => s.scanning);
  const scanProgress = usePlayerStore((s) => s.scanProgress);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const shortcutsButtonRef = useRef<HTMLButtonElement>(null);
  const shortcutsCloseRef = useRef<HTMLButtonElement>(null);
  const hasOpenedShortcuts = useRef(false);
  const isMac = navigator.userAgent.includes('Mac');

  useEffect(() => {
    if (shortcutsOpen) {
      hasOpenedShortcuts.current = true;
      shortcutsCloseRef.current?.focus();
    } else if (hasOpenedShortcuts.current) {
      shortcutsButtonRef.current?.focus();
    }
  }, [shortcutsOpen]);

  const scanStats = lastScan && [
    ['Added', lastScan.added],
    ['Updated', lastScan.updated],
    ['Moved', lastScan.moved],
    ['Missing', lastScan.missing],
    ['Duplicates', lastScan.duplicates],
    ['Unsupported', lastScan.unsupported],
    ['Errors', lastScan.errors],
  ] as const;

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex h-[74px] shrink-0 items-start justify-between gap-5 px-6 pt-1.5">
        <div className="min-w-0">
          <h2 className="view-title text-[34px] leading-[38px] text-ink">Settings</h2>
          <p className="text-xs text-ink3">Appearance, music folders and shortcuts</p>
        </div>
        <button
          ref={shortcutsButtonRef}
          type="button"
          onClick={() => setShortcutsOpen(true)}
          aria-haspopup="dialog"
          className="focus-ring motion-control mt-5 inline-flex h-9 w-[163px] shrink-0 items-center justify-center gap-2 rounded-button border border-strong px-3 text-xs text-secondary hover:border-accent hover:bg-hover hover:text-ink"
        >
          <Keyboard className="h-4 w-4" />
          Keyboard shortcuts
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-8">
        <div className="border-b border-border/20 pb-[13px] pt-1">
          <h3 className="mb-[14px] h-[26px] text-sm font-semibold leading-[26px] text-ink">Appearance</h3>
          <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label="Color theme">
            {themeOptions.map(({ id, label, description }) => (
              <button
                key={id}
                type="button"
                onClick={() => onThemeChange(id)}
                aria-pressed={theme === id}
                className={`focus-ring motion-control flex h-16 min-w-0 items-center gap-3 rounded-scale-l border px-3 text-left ${
                  theme === id
                    ? 'border-accent bg-selected text-ink'
                    : 'border-border/50 bg-raised/50 text-secondary hover:bg-hover hover:text-ink'
                }`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-scale-m border border-border/40 bg-hover" aria-hidden="true">
                  <span className={`theme-swatch-${id} h-3.5 w-3.5 rounded-full border`} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold">{label}</span>
                  <span className="mt-0.5 block truncate text-[10px] text-secondary">{description}</span>
                </span>
                {theme === id && <Check className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />}
              </button>
            ))}
          </div>
        </div>

        <section className="border-b border-border/20 pb-[13px]">
          <div className="flex h-[50px] flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 pt-2">
              <h3 className="text-sm font-semibold text-ink">Music folders</h3>
              <p className="text-[11px] text-secondary">Files are indexed where they are. They are never moved or edited.</p>
            </div>
            <div className="mt-[11px] flex shrink-0 items-center gap-2">
              {scanning ? (
                <button type="button" onClick={() => void cancelScan()} className="focus-ring motion-control h-9 rounded-button border border-danger/20 px-3 text-xs text-danger hover:bg-danger/10 active:scale-[0.98]">
                  Cancel scan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void rescanAll()}
                  disabled={!backendAvailable || folders.length === 0}
                  className="focus-ring motion-control inline-flex h-9 items-center gap-2 rounded-button border border-strong px-3 text-xs text-secondary hover:border-accent hover:bg-hover hover:text-ink active:scale-[0.98] disabled:opacity-40"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Rescan
                </button>
              )}
              <button
                type="button"
                onClick={() => void addFolder()}
                disabled={!backendAvailable || scanning}
                className="focus-ring motion-control inline-flex h-9 items-center gap-2 rounded-button border border-accent/30 bg-accent/10 px-3 text-xs font-medium text-accent hover:bg-accent/15 active:scale-[0.98] disabled:opacity-40"
              >
                <FolderPlus className="h-3.5 w-3.5" /> Add folder
              </button>
            </div>
          </div>

          {scanning && (
            <div role="status" aria-live="polite" className="feedback-enter mb-3 border-l-2 border-accent/45 bg-accent/[0.06] px-3 py-2 text-[11px] text-accent">
              {scanProgress && scanProgress.files_total > 0
                ? `Scanning ${scanProgress.files_done.toLocaleString()} of ${scanProgress.files_total.toLocaleString()} files`
                : 'Preparing scan…'}
            </div>
          )}

          {folders.length === 0 ? (
            <p className="mt-3.5 border-t border-border/10 py-5 text-xs text-secondary">No folders added yet.</p>
          ) : (
            <ul className="mt-3.5 space-y-3.5">
              {folders.map((folder) => (
                <li key={folder.id} className="flex h-14 min-w-0 items-center gap-3 border-b border-line px-3">
                  <FolderPlus className="h-[18px] w-[18px] shrink-0 text-ink3" strokeWidth={1.6} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink/90">{folder.display_name}</p>
                    <p className="mt-1 truncate text-[10px] text-ink3">{folder.location}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`inline-flex items-center gap-1.5 text-[10px] ${folder.availability === 'available' ? 'text-success' : 'text-warning'}`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {folder.availability === 'unavailable' ? 'Unavailable' : folder.availability === 'unknown' ? 'Not scanned' : 'Available'}
                    </span>
                    <p className="mt-1 text-[10px] tabular-nums text-ink3">
                      {folder.track_count.toLocaleString()} tracks · {folder.last_scan_at ? new Date(folder.last_scan_at).toLocaleDateString() : 'Never scanned'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {lastScan && scanStats && (
          <section className="pt-0">
            <h3 className="h-5 text-sm font-semibold leading-5 text-ink">
              Latest scan <span className="font-normal text-secondary">· {lastScan.cancelled ? 'Cancelled' : 'Complete'}, {lastScan.files_seen.toLocaleString()} files checked</span>
            </h3>
            <dl className="mt-[14px] grid h-[60px] grid-cols-4 md:grid-cols-7">
              {scanStats.map(([label, count]) => (
                <div key={label} className="border-l border-border/15 px-3 py-1.5 first:border-l-0">
                  <dd className="text-base font-semibold leading-[26px] tabular-nums text-ink">{count.toLocaleString()}</dd>
                  <dt className="text-[10px] leading-4 text-secondary">{label}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-[14px] text-[10px] text-ink3">
              Also reported: {lastScan.skipped.toLocaleString()} skipped · {lastScan.purged.toLocaleString()} removed from the index
            </p>
          </section>
        )}
      </div>

      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setShortcutsOpen(false); }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setShortcutsOpen(false);
            }
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="shortcuts-title" className="queue-popover w-full max-w-[420px] rounded-panel p-6">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 id="shortcuts-title" className="text-[17px] font-medium text-ink">Keyboard shortcuts</h2>
              <button
                ref={shortcutsCloseRef}
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close keyboard shortcuts"
                className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-3 border-t border-border/15 pt-4 text-xs">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-secondary">Focus Songs / Albums search</dt>
                <dd><kbd className="rounded-scale-s border border-strong px-2 py-1 font-mono text-[11px] text-ink">{isMac ? '⌘ K' : 'Ctrl K'}</kbd></dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-secondary">Close an open dialog or queue</dt>
                <dd><kbd className="rounded-scale-s border border-strong px-2 py-1 font-mono text-[11px] text-ink">Esc</kbd></dd>
              </div>
            </dl>
          </section>
        </div>
      )}
    </section>
  );
};
