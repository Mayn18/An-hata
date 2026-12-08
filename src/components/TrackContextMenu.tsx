import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, ListPlus, Play, Plus, Search } from 'lucide-react';
import type { Track } from '../types';

export interface TrackMenuActions {
  play: (track: Track) => void;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  addToPlaylist: (track: Track) => void;
  searchArtist: (track: Track) => void;
  searchAlbum: (track: Track) => void;
}

interface TrackContextMenuProps {
  track: Track;
  x: number;
  y: number;
  backendAvailable: boolean;
  actions: TrackMenuActions;
  /** `restoreFocus` is true when the menu was dismissed from the keyboard. */
  onClose: (restoreFocus: boolean) => void;
}

type Entry = { key: string; label: string; hint?: string; icon: React.ReactNode; disabled?: boolean; run: () => void } | 'divider';

const MENU_WIDTH = 248;

export const TrackContextMenu: React.FC<TrackContextMenuProps> = ({ track, x, y, backendAvailable, actions, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  const icon = 'h-4 w-4 shrink-0 text-secondary';

  const entries: Entry[] = [
    { key: 'play', label: 'Play', hint: 'Enter', icon: <Play className={icon} />, run: () => actions.play(track) },
    { key: 'next', label: 'Play next', hint: 'Shift ↵', icon: <ArrowUp className={icon} />, disabled: !backendAvailable, run: () => actions.playNext(track) },
    { key: 'queue', label: 'Add to queue', icon: <Plus className={icon} />, disabled: !backendAvailable, run: () => actions.addToQueue(track) },
    'divider',
    { key: 'playlist', label: 'Add to playlist…', icon: <ListPlus className={icon} />, disabled: !backendAvailable, run: () => actions.addToPlaylist(track) },
    'divider',
    { key: 'artist', label: 'Search this artist', icon: <Search className={icon} />, run: () => actions.searchArtist(track) },
    { key: 'album', label: 'Search this album', icon: <Search className={icon} />, run: () => actions.searchAlbum(track) },
  ];

  // Keep the menu inside the window.
  useLayoutEffect(() => {
    const height = menuRef.current?.offsetHeight ?? 0;
    setPosition({
      left: Math.max(8, Math.min(x, window.innerWidth - MENU_WIDTH - 8)),
      top: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
    });
  }, [x, y]);

  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);

  useEffect(() => {
    items()[0]?.focus();
    const close = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose(false);
    };
    const dismiss = () => onClose(false);
    document.addEventListener('mousedown', close);
    window.addEventListener('blur', dismiss);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('blur', dismiss);
      window.removeEventListener('resize', dismiss);
    };
  }, [onClose]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      list[(index + 1) % list.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      list[(index - 1 + list.length) % list.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      list[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      list[list.length - 1]?.focus();
    } else if (event.key === 'Tab') {
      event.preventDefault();
      onClose(true);
    }
  };

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Actions for ${track.title}`}
      onKeyDown={onKeyDown}
      style={{ left: position.left, top: position.top, width: MENU_WIDTH }}
      className="glass-raised fixed z-50 flex flex-col gap-0.5 rounded-menu p-2"
    >
      {entries.map((entry, index) =>
        entry === 'divider' ? (
          <div key={`divider-${index}`} role="separator" className="my-0.5 h-px bg-line" />
        ) : (
          <button
            key={entry.key}
            type="button"
            role="menuitem"
            disabled={entry.disabled}
            onClick={() => {
              onClose(false);
              entry.run();
            }}
            className="focus-ring motion-control flex h-[38px] w-full items-center gap-2.5 rounded-scale-l px-2.5 text-left text-[14px] font-medium text-ink hover:bg-hover focus:bg-hover disabled:opacity-40"
          >
            {entry.icon}
            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
            {entry.hint && <span className="text-[12px] text-ink3">{entry.hint}</span>}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
};
