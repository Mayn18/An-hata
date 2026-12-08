// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { AlbumDetailView } from './AlbumDetailView';
import { Sidebar } from './Sidebar';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../services/api';
import type { Track } from '../types';

vi.mock('../services/api', () => ({
  api: {
    searchTracks: vi.fn(),
    listTracks: vi.fn(),
    countTracks: vi.fn(),
    listFolders: vi.fn(),
    playTracks: vi.fn(),
    listAlbums: vi.fn(),
    addToQueue: vi.fn(),
  },
  isTauri: vi.fn(() => false),
  subscribe: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const track = (id: number, title: string, album: string, artist = 'June'): Track => ({ id, title, artist, album, duration_ms: 185000 });

const mount = async (element: React.ReactElement) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
};

const press = (key: string, target: EventTarget = window) =>
  act(async () => { target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.searchTracks).mockResolvedValue([]);
  vi.mocked(api.listTracks).mockResolvedValue([]);
  vi.mocked(api.countTracks).mockResolvedValue(0);
  vi.mocked(api.listFolders).mockResolvedValue([]);
  vi.mocked(api.listAlbums).mockResolvedValue([]);
  usePlayerStore.setState({
    activeView: 'albums', backView: 'library', selectedAlbum: null, resultsOrigin: null, searchQuery: '',
    queueOpen: false, playerExpanded: false, tracks: [], playlists: [], current_item: null, backendAvailable: true, errorMessage: null,
  });
});
afterEach(() => { document.body.innerHTML = ''; });

describe('album and artist navigation', () => {
  it('goes back from an album to where it was opened', async () => {
    usePlayerStore.getState().openAlbum({ title: 'Quiet Hours', artist: 'June' });
    expect(usePlayerStore.getState()).toMatchObject({ activeView: 'album', backView: 'albums' });

    usePlayerStore.getState().openAlbum({ title: 'Other', artist: 'Milo' });
    expect(usePlayerStore.getState().backView).toBe('albums');

    expect(usePlayerStore.getState().goBack()).toBe(true);
    expect(usePlayerStore.getState().activeView).toBe('albums');
    expect(usePlayerStore.getState().goBack()).toBe(false);
  });

  it('opens artist results and leaves them with goBack, clearing the search', async () => {
    usePlayerStore.setState({ activeView: 'albums' });
    await act(async () => usePlayerStore.getState().openArtistResults('Juno Abara'));
    expect(usePlayerStore.getState()).toMatchObject({ activeView: 'library', searchQuery: 'Juno Abara', resultsOrigin: 'artist', backView: 'albums' });
    expect(api.searchTracks).toHaveBeenCalledWith('Juno Abara', 200);

    await act(async () => { usePlayerStore.getState().goBack(); });
    expect(usePlayerStore.getState()).toMatchObject({ activeView: 'albums', searchQuery: '', resultsOrigin: null });
  });

  it('collapses the expanded player before navigating back from the underlying view', () => {
    usePlayerStore.setState({ activeView: 'albums', playerExpanded: true });
    expect(usePlayerStore.getState().goBack()).toBe(true);
    expect(usePlayerStore.getState()).toMatchObject({ activeView: 'albums', playerExpanded: false });
  });

  it('does not treat a typed search as artist results', async () => {
    await act(async () => usePlayerStore.getState().openArtistResults('June'));
    await act(async () => usePlayerStore.getState().setSearchQuery('moon'));
    expect(usePlayerStore.getState().resultsOrigin).toBeNull();
    expect(usePlayerStore.getState().goBack()).toBe(false);
  });
});

describe('Album view', () => {
  it('lists only the exact album and plays it', async () => {
    vi.mocked(api.searchTracks).mockResolvedValue([
      track(1, 'Opening', 'Quiet Hours'),
      track(2, 'Same words', 'Quiet Hours Live'),
      track(3, 'Closing', 'quiet hours'),
    ]);
    vi.mocked(api.playTracks).mockResolvedValue();
    usePlayerStore.setState({ activeView: 'album', selectedAlbum: { title: 'Quiet Hours', artist: 'June', year: 2024 } });
    const { container, unmount } = await mount(React.createElement(AlbumDetailView));

    expect(api.searchTracks).toHaveBeenCalledWith('Quiet Hours', 200);
    expect(container.textContent).toContain('June · 2024 · 2 tracks');
    expect(container.textContent).toContain('Opening');
    expect(container.textContent).toContain('Closing');
    expect(container.textContent).not.toContain('Same words');
    expect(container.querySelector('svg[data-cover-seed]')).not.toBeNull();

    const play = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Play album'));
    await act(async () => play?.click());
    expect(api.playTracks).toHaveBeenCalledWith([1, 3], 1);
    await unmount();
  });

  it('shows an error with retry, and an empty state', async () => {
    vi.mocked(api.searchTracks).mockRejectedValueOnce('library offline').mockResolvedValueOnce([]);
    usePlayerStore.setState({ activeView: 'album', selectedAlbum: { title: 'Ghost', artist: 'June' } });
    const { container, unmount } = await mount(React.createElement(AlbumDetailView));
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('library offline');

    const retry = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Try again');
    await act(async () => retry?.click());
    expect(container.textContent).toContain('No songs found for this album');
    await unmount();
  });

  it('keeps Albums highlighted in the sidebar while an album is open', async () => {
    usePlayerStore.setState({ activeView: 'album', selectedAlbum: { title: 'Quiet Hours', artist: 'June' } });
    const { container, unmount } = await mount(React.createElement(Sidebar));
    expect(container.querySelector('[aria-label="Albums"][aria-current="page"], button[aria-current="page"]')?.textContent).toContain('Albums');
    await unmount();
  });
});

describe('Escape as back', () => {
  it('returns from the Album view', async () => {
    usePlayerStore.getState().openAlbum({ title: 'Quiet Hours', artist: 'June' });
    const { unmount } = await mount(React.createElement(App));
    await press('Escape');
    expect(usePlayerStore.getState().activeView).toBe('albums');
    await unmount();
  });

  it('lets the queue panel take Escape first', async () => {
    usePlayerStore.getState().openAlbum({ title: 'Quiet Hours', artist: 'June' });
    usePlayerStore.setState({ queueOpen: true, queueLoaded: true, up_next: [] });
    const { unmount } = await mount(React.createElement(App));
    await press('Escape');
    expect(usePlayerStore.getState()).toMatchObject({ queueOpen: false, activeView: 'album' });
    await press('Escape');
    expect(usePlayerStore.getState().activeView).toBe('albums');
    await unmount();
  });

  it('ignores Escape while typing in a field', async () => {
    usePlayerStore.getState().openAlbum({ title: 'Quiet Hours', artist: 'June' });
    const { unmount } = await mount(React.createElement(App));
    const input = document.createElement('input');
    document.body.appendChild(input);
    await press('Escape', input);
    expect(usePlayerStore.getState().activeView).toBe('album');
    await unmount();
  });
});
