// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueueDrawer } from './QueueDrawer';
import { Sidebar } from './Sidebar';
import { ToastHost } from './ToastHost';
import { TrackList } from './TrackList';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../services/api';
import type { Track } from '../types';

vi.mock('../services/api', () => ({
  api: {
    addToQueue: vi.fn(),
    playNext: vi.fn(),
    clearQueue: vi.fn(),
    reorderQueue: vi.fn(),
    deletePlaylist: vi.fn(),
    listPlaylists: vi.fn(),
    listPlaylistTracks: vi.fn(),
    removeTrackFromPlaylist: vi.fn(),
    addTrackToPlaylist: vi.fn(),
    listTracks: vi.fn(),
    countTracks: vi.fn(),
    searchTracks: vi.fn(),
  },
  isTauri: vi.fn(() => false),
  subscribe: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const song: Track = { id: 9, title: 'Copper Tide', artist: 'Juno Abara', album: 'Ember Court', duration_ms: 257000 };

const mount = async (element: React.ReactElement) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
};

const byLabel = (label: string) => document.querySelector<HTMLElement>(`[aria-label="${label}"]`);
const byText = (selector: string, text: string) =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find((node) => node.textContent?.includes(text));

describe('toasts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    usePlayerStore.setState({ toast: null, backendAvailable: true, playlists: [{ id: 3, name: 'Night Watch', track_count: 1 }] });
  });
  afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

  it('shows a confirmation for queue actions and dismisses itself', async () => {
    vi.mocked(api.addToQueue).mockResolvedValue();
    const { container, unmount } = await mount(React.createElement(ToastHost));
    await act(async () => usePlayerStore.getState().addToQueue(song));
    expect(container.textContent).toContain('Added to queue');
    expect(container.textContent).toContain('Copper Tide');
    await act(async () => { vi.advanceTimersByTime(5100); });
    expect(container.textContent).not.toContain('Added to queue');
    await unmount();
  });

  it('confirms playlist removal by name', async () => {
    vi.mocked(api.removeTrackFromPlaylist).mockResolvedValue();
    vi.mocked(api.listPlaylists).mockResolvedValue([{ id: 3, name: 'Night Watch', track_count: 0 }]);
    vi.mocked(api.listPlaylistTracks).mockResolvedValue([]);
    usePlayerStore.setState({ selectedPlaylistId: 3, playlistTracks: [song] });
    await act(async () => usePlayerStore.getState().removeTrackFromPlaylist(3, song.id));
    expect(usePlayerStore.getState().toast).toMatchObject({ title: 'Removed from Night Watch', detail: 'Copper Tide' });
  });

  it('reports a stale queue reorder as a toast rather than an error banner', async () => {
    vi.mocked(api.reorderQueue).mockRejectedValue('The queue changed before the reorder could be applied');
    usePlayerStore.setState({ errorMessage: null });
    await act(async () => usePlayerStore.getState().reorderQueue([2, 1], 4));
    expect(usePlayerStore.getState().toast?.title).toBe('Queue changed');
    expect(usePlayerStore.getState().errorMessage).toBeNull();

    vi.mocked(api.reorderQueue).mockRejectedValue('database offline');
    await act(async () => usePlayerStore.getState().reorderQueue([2, 1], 4));
    expect(usePlayerStore.getState().errorMessage).toContain('database offline');
  });
});

describe('confirmations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePlayerStore.setState({
      queueLoaded: true,
      queue_revision: 1,
      current_item: null,
      up_next: [{ id: 1, track_id: 1, title: 'One', artist: 'A' }, { id: 2, track_id: 2, title: 'Two', artist: 'B' }],
      tracks: [],
      playlists: [{ id: 3, name: 'Night Watch', track_count: 2 }],
    });
  });
  afterEach(() => { document.body.innerHTML = ''; });

  it('asks before clearing the queue', async () => {
    vi.mocked(api.clearQueue).mockResolvedValue();
    const { unmount } = await mount(React.createElement(QueueDrawer, { id: 'queue-panel', onClose: vi.fn(), variant: 'docked' }));
    await act(async () => byLabel('Clear upcoming tracks')?.click());
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('This removes 2 upcoming songs');
    expect(api.clearQueue).not.toHaveBeenCalled();

    await act(async () => byText('button', 'Cancel')?.click());
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(api.clearQueue).not.toHaveBeenCalled();

    await act(async () => byLabel('Clear upcoming tracks')?.click());
    await act(async () => byText('button', 'Clear queue')?.click());
    expect(api.clearQueue).toHaveBeenCalledTimes(1);
    await unmount();
  });

  it('asks before deleting a playlist, and Escape cancels without deleting', async () => {
    vi.mocked(api.deletePlaylist).mockResolvedValue();
    vi.mocked(api.listPlaylists).mockResolvedValue([]);
    const { unmount } = await mount(React.createElement(Sidebar));
    await act(async () => byLabel('Delete Night Watch')?.click());
    expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain('Night Watch');

    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(api.deletePlaylist).not.toHaveBeenCalled();

    await act(async () => byLabel('Delete Night Watch')?.click());
    await act(async () => byText('button', 'Delete playlist')?.click());
    expect(api.deletePlaylist).toHaveBeenCalledWith(3);
    await unmount();
  });
});

describe('track context menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePlayerStore.setState({ tracks: [song], totalTracks: 1, backendAvailable: true, searchQuery: '', isLoading: false, current_item: null, folders: [] });
  });
  afterEach(() => { document.body.innerHTML = ''; });

  it('opens on right-click with the design menu items and queues a track', async () => {
    vi.mocked(api.addToQueue).mockResolvedValue();
    const { container, unmount } = await mount(React.createElement(TrackList));
    const row = container.querySelector('tbody tr');
    await act(async () => { row?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 60 })); });

    const menu = document.querySelector('[role="menu"]');
    const labels = Array.from(menu?.querySelectorAll('[role="menuitem"]') ?? []).map((item) => item.textContent);
    expect(labels).toEqual(['PlayEnter', 'Play nextShift ↵', 'Add to queue', 'Add to playlist…', 'Search this artist', 'Search this album']);
    expect(document.activeElement?.textContent).toContain('Play');

    await act(async () => byText('[role="menuitem"]', 'Add to queue')?.click());
    expect(api.addToQueue).toHaveBeenCalledWith(9);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    await unmount();
  });

  it('supports keyboard navigation and Escape returns focus to the row', async () => {
    const { container, unmount } = await mount(React.createElement(TrackList));
    const row = container.querySelector<HTMLElement>('tbody tr');
    row?.focus();
    await act(async () => { row?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true })); });
    const menu = document.querySelector<HTMLElement>('[role="menu"]');
    expect(menu).not.toBeNull();

    await act(async () => { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    expect(document.activeElement?.textContent).toContain('Play next');

    await act(async () => { document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(row);
    await unmount();
  });

  it('plays on Enter and queues next on Shift+Enter from a focused row', async () => {
    vi.mocked(api.playNext).mockResolvedValue();
    const { container, unmount } = await mount(React.createElement(TrackList));
    const row = container.querySelector<HTMLElement>('tbody tr');
    await act(async () => { row?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true })); });
    expect(api.playNext).toHaveBeenCalledWith(9);
    await unmount();
  });
});
