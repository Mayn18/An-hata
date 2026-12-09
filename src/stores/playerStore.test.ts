// @vitest-environment happy-dom

import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerBar } from '../components/PlayerBar';
import { AlbumGrid } from '../components/AlbumGrid';
import { Header } from '../components/Header';
import { SettingsView } from '../components/SettingsView';
import { Sidebar } from '../components/Sidebar';
import { TrackList } from '../components/TrackList';
import { QueueDrawer } from '../components/QueueDrawer';
import { PlaylistView } from '../components/PlaylistView';
import { AddTrackToPlaylistDialog } from '../components/AddTrackToPlaylistDialog';
import { api, isTauri, subscribe } from '../services/api';
import { updateWithViewTransition } from '../services/viewTransition';
import type { ScanSummary, Track } from '../types';
import { interpolatedPositionMs, usePlayerStore } from './playerStore';

vi.mock('../services/api', () => ({
  api: {
    listTracks: vi.fn(),
    countTracks: vi.fn(),
    searchTracks: vi.fn(),
    listAlbums: vi.fn(),
    listFolders: vi.fn(),
    listPlaylists: vi.fn(),
    listPlaylistTracks: vi.fn(),
    createPlaylist: vi.fn(),
    renamePlaylist: vi.fn(),
    deletePlaylist: vi.fn(),
    addTrackToPlaylist: vi.fn(),
    removeTrackFromPlaylist: vi.fn(),
    playTracks: vi.fn(),
    addToQueue: vi.fn(),
    playNext: vi.fn(),
    reorderQueue: vi.fn(),
    playQueueItem: vi.fn(),
    removeQueueItem: vi.fn(),
    clearQueue: vi.fn(),
    scanFolder: vi.fn(),
    seek: vi.fn(),
    getPlayerState: vi.fn(),
  },
  isTauri: vi.fn(() => false),
  subscribe: vi.fn(),
}));

const track = (id: number, title: string): Track => ({
  id,
  title,
  artist: 'Test Artist',
  album: 'Test Album',
  duration_ms: 1000,
});

const summary = (cancelled: boolean): ScanSummary => ({
  scan_id: 1,
  files_seen: 0,
  added: 0,
  updated: 0,
  moved: 0,
  missing: 0,
  duplicates: 0,
  skipped: 0,
  unsupported: 0,
  errors: 0,
  purged: 0,
  cancelled,
});

describe('player store regressions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePlayerStore.setState({
      tracks: [],
      totalTracks: 0,
      folders: [],
      playlists: [],
      selectedPlaylistId: null,
      playlistTracks: [],
      playlistTracksLoading: false,
      activeView: 'library',
      searchQuery: '',
      isLoading: false,
      up_next: [],
      queue_revision: 0,
      queueLoaded: false,
      scanning: false,
      lastScan: null,
      errorMessage: null,
    });
    vi.mocked(api.listTracks).mockResolvedValue([]);
    vi.mocked(api.countTracks).mockResolvedValue(0);
    vi.mocked(api.searchTracks).mockResolvedValue([]);
    vi.mocked(api.listAlbums).mockResolvedValue([]);
    vi.mocked(api.listFolders).mockResolvedValue([]);
    vi.mocked(api.listPlaylists).mockResolvedValue([]);
    vi.mocked(api.listPlaylistTracks).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports that the backend is unavailable outside Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(false);

    const cleanup = await usePlayerStore.getState().init();

    expect(usePlayerStore.getState().backendAvailable).toBe(false);
    expect(usePlayerStore.getState().errorMessage).toBe(
      'Anāhata is running outside its desktop shell, so there is no audio or library backend.',
    );
    expect(subscribe).not.toHaveBeenCalled();
    expect(api.getPlayerState).not.toHaveBeenCalled();

    cleanup();
  });

  it('initializes the backend and cleans up event subscriptions', async () => {
    vi.mocked(isTauri).mockReturnValue(true);

    const unsubscribe = vi.fn();
    vi.mocked(subscribe).mockResolvedValue(unsubscribe);

    vi.mocked(api.getPlayerState).mockResolvedValue({
      status: 'Stopped',
      queue_revision: 0,
      current_queue_index: null,
      current_item: null,
      up_next: [],
      position: { position_ms: 0, duration_ms: null, playing: false },
      volume: 0.8,
      shuffle: false,
      repeat: 'Off',
      error: null,
    });

    const cleanup = await usePlayerStore.getState().init();

    expect(usePlayerStore.getState().backendAvailable).toBe(true);
    expect(usePlayerStore.getState().queueLoaded).toBe(true);
    expect(usePlayerStore.getState().status).toBe('Stopped');
    expect(subscribe).toHaveBeenCalledOnce();
    expect(api.getPlayerState).toHaveBeenCalledOnce();

    cleanup();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('applies playback, error, and scan events to store state', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.spyOn(Date, 'now').mockReturnValue(123_456);
    let listeners: Parameters<typeof subscribe>[0] | undefined;
    vi.mocked(subscribe).mockImplementation(async (registeredListeners) => {
      listeners = registeredListeners;
      return () => {};
    });
    vi.mocked(api.getPlayerState).mockResolvedValue({
      status: 'Stopped',
      queue_revision: 0,
      current_queue_index: null,
      current_item: null,
      up_next: [],
      position: { position_ms: 0, duration_ms: null, playing: false },
      volume: 0.8,
      shuffle: false,
      repeat: 'Off',
      error: null,
    });

    const cleanup = await usePlayerStore.getState().init();
    const playbackState = {
      status: 'Playing' as const,
      queue_revision: 2,
      current_queue_index: 0,
      current_item: { id: 8, track_id: 8, title: 'Current', artist: 'Artist' },
      up_next: [],
      position: { position_ms: 500, duration_ms: 20_000, playing: true },
      volume: 0.6,
      shuffle: true,
      repeat: 'All' as const,
      error: null,
    };

    listeners?.onState(playbackState);
    expect(usePlayerStore.getState()).toMatchObject({
      status: 'Playing',
      current_item: playbackState.current_item,
      position: playbackState.position,
      positionAnchorAt: 123_456,
      shuffle: true,
    });

    const position = { position_ms: 1_250, duration_ms: 20_000, playing: true };
    listeners?.onPosition(position);
    expect(usePlayerStore.getState()).toMatchObject({ position, positionAnchorAt: 123_456 });

    listeners?.onError('Audio device unavailable');
    expect(usePlayerStore.getState().errorMessage).toBe('Audio device unavailable');
    listeners?.onErrorCleared();
    expect(usePlayerStore.getState().errorMessage).toBeNull();

    const progress = { phase: 'Indexing' as const, files_total: 12, files_done: 5 };
    listeners?.onScanProgress(progress);
    expect(usePlayerStore.getState().scanProgress).toEqual(progress);

    const completedScan = summary(false);
    listeners?.onScanFinished(completedScan);
    expect(usePlayerStore.getState().lastScan).toEqual(completedScan);
    cleanup();
  });

  it('reports subscription failures and continues loading backend state', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(subscribe).mockRejectedValue(new Error('event bridge unavailable'));
    vi.mocked(api.getPlayerState).mockResolvedValue({
      status: 'Stopped',
      queue_revision: 0,
      current_queue_index: null,
      current_item: null,
      up_next: [],
      position: { position_ms: 0, duration_ms: null, playing: false },
      volume: 0.8,
      shuffle: false,
      repeat: 'Off',
      error: null,
    });

    const cleanup = await usePlayerStore.getState().init();

    expect(usePlayerStore.getState()).toMatchObject({
      backendAvailable: true,
      queueLoaded: true,
      status: 'Stopped',
      errorMessage: 'Error: event bridge unavailable',
    });
    cleanup();
  });

  it('reports backend state loading failures while finishing initialization', async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(subscribe).mockResolvedValue(vi.fn());
    vi.mocked(api.getPlayerState).mockRejectedValue(new Error('player state unavailable'));

    const cleanup = await usePlayerStore.getState().init();

    expect(usePlayerStore.getState()).toMatchObject({
      backendAvailable: true,
      queueLoaded: true,
      isLoading: false,
      errorMessage: 'Error: player state unavailable',
    });
    cleanup();
  });

  it('clears the visible error when dismissed', () => {
    usePlayerStore.setState({ errorMessage: 'Audio device unavailable' });

    usePlayerStore.getState().dismissError();

    expect(usePlayerStore.getState().errorMessage).toBeNull();
  });

  it('allows rescan after a prior scan was cancelled', async () => {
    const folders = [
      { id: 1, location: '/music/a', display_name: 'A', availability: 'available' as const, last_scan_at: null, track_count: 0 },
      { id: 2, location: '/music/b', display_name: 'B', availability: 'available' as const, last_scan_at: null, track_count: 0 },
    ];
    vi.mocked(api.listFolders).mockResolvedValue(folders);
    vi.mocked(api.scanFolder)
      .mockResolvedValueOnce(summary(true))
      .mockResolvedValueOnce(summary(false))
      .mockResolvedValueOnce(summary(false));

    await usePlayerStore.getState().rescanAll();
    expect(api.scanFolder).toHaveBeenCalledTimes(1);

    await usePlayerStore.getState().rescanAll();
    expect(api.scanFolder).toHaveBeenCalledTimes(3);
    expect(api.scanFolder).toHaveBeenLastCalledWith(2);
  });

  it('keeps scan refreshes filtered by the current search query', async () => {
    const matchingTrack = track(1, 'Target song');
    vi.mocked(api.listFolders).mockResolvedValue([
      { id: 1, location: '/music', display_name: 'Music', availability: 'available', last_scan_at: null, track_count: 0 },
    ]);
    vi.mocked(api.searchTracks).mockResolvedValue([matchingTrack]);
    vi.mocked(api.scanFolder).mockResolvedValue(summary(false));

    await usePlayerStore.getState().setSearchQuery('target');
    await usePlayerStore.getState().rescanAll();

    expect(api.searchTracks).toHaveBeenLastCalledWith('target', 200);
    expect(usePlayerStore.getState().tracks).toEqual([matchingTrack]);
  });

  it('reloads album artwork after a library scan completes', async () => {
    const beforeScan = {
      id: 3, title: 'Test Album', artist: 'Test Artist', track_count: 1, year: null, artwork_id: null,
    };
    const afterScan = { ...beforeScan, artwork_id: 42 };
    vi.mocked(api.listAlbums).mockResolvedValueOnce([beforeScan]).mockResolvedValueOnce([afterScan]);

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(AlbumGrid)));
    expect(api.listAlbums).toHaveBeenCalledTimes(1);

    await act(async () => {
      usePlayerStore.setState({ lastScan: summary(false) });
      await Promise.resolve();
    });

    expect(api.listAlbums).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });

  it('does not allow a stale search response to replace newer results', async () => {
    const oldTrack = track(1, 'Old result');
    const newTrack = track(2, 'New result');
    let resolveOld!: (tracks: Track[]) => void;
    const oldResponse = new Promise<Track[]>((resolve) => {
      resolveOld = resolve;
    });
    vi.mocked(api.searchTracks).mockImplementation((query) =>
      query === 'old' ? oldResponse : Promise.resolve([newTrack]),
    );

    const oldRequest = usePlayerStore.getState().setSearchQuery('old');
    const newRequest = usePlayerStore.getState().setSearchQuery('new');
    await newRequest;
    resolveOld([oldTrack]);
    await oldRequest;

    expect(usePlayerStore.getState().tracks).toEqual([newTrack]);
    expect(usePlayerStore.getState().isLoading).toBe(false);
  });

  it('keeps search loading until the current request completes', async () => {
    const result = track(7, 'Search result');
    let resolveSearch!: (tracks: Track[]) => void;
    vi.mocked(api.searchTracks).mockReturnValue(new Promise((resolve) => {
      resolveSearch = resolve;
    }));

    const request = usePlayerStore.getState().setSearchQuery('needle');
    expect(usePlayerStore.getState()).toMatchObject({ searchQuery: 'needle', isLoading: true });

    resolveSearch([result]);
    await request;

    expect(usePlayerStore.getState()).toMatchObject({ tracks: [result], isLoading: false });
  });

  it('clears search loading and surfaces search failures', async () => {
    vi.mocked(api.searchTracks).mockRejectedValue(new Error('search unavailable'));

    await usePlayerStore.getState().setSearchQuery('needle');

    expect(usePlayerStore.getState()).toMatchObject({
      isLoading: false,
      errorMessage: 'Error: search unavailable',
    });
  });

  it('loads the next library page without replacing tracks already shown', async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) => track(index + 1, `Track ${index + 1}`));
    const nextTrack = track(201, 'Track 201');
    usePlayerStore.setState({ tracks: firstPage, totalTracks: 250, isLoading: false, searchQuery: '' });
    vi.mocked(api.listTracks).mockResolvedValue([nextTrack]);

    await usePlayerStore.getState().loadMoreTracks();

    expect(api.listTracks).toHaveBeenCalledWith(200, 200);
    expect(usePlayerStore.getState().tracks).toHaveLength(201);
    const loadedTracks = usePlayerStore.getState().tracks;
    expect(loadedTracks[loadedTracks.length - 1]).toEqual(nextTrack);
  });

  it('sends library ids and the backend queue revision for queue operations', async () => {
    const selectedTrack = track(42, 'Queue target');
    usePlayerStore.setState({ queue_revision: 17 });
    vi.mocked(api.addToQueue).mockResolvedValue();
    vi.mocked(api.playNext).mockResolvedValue();
    vi.mocked(api.reorderQueue).mockResolvedValue();

    await usePlayerStore.getState().addToQueue(selectedTrack);
    await usePlayerStore.getState().playNext(selectedTrack);
    await usePlayerStore.getState().reorderQueue([4, 8], 17);

    expect(api.addToQueue).toHaveBeenCalledWith(42);
    expect(api.playNext).toHaveBeenCalledWith(42);
    expect(api.reorderQueue).toHaveBeenCalledWith([4, 8], 17);
    expect(usePlayerStore.getState().up_next).toEqual([]);
  });

  it('plays the visible track list using track ids and the selected start id', () => {
    const tracks = [track(17, 'First'), track(29, 'Selected')];
    usePlayerStore.setState({ tracks });
    vi.mocked(api.playTracks).mockResolvedValue();

    usePlayerStore.getState().playTrack(tracks[1]);

    expect(api.playTracks).toHaveBeenCalledWith([17, 29], 29);
  });

  it('surfaces playback command failures to the error state', async () => {
    vi.mocked(api.playTracks).mockRejectedValue(new Error('audio device unavailable'));

    usePlayerStore.getState().playTrack(track(17, 'Selected'));

    await vi.waitFor(() => {
      expect(usePlayerStore.getState().errorMessage).toBe('Error: audio device unavailable');
    });
  });

  it('creates a playlist, loads its tracks, and plays it through the existing queue', async () => {
    const playlistTracks = [track(17, 'First'), track(29, 'Second')];
    vi.mocked(api.createPlaylist).mockResolvedValue(8);
    vi.mocked(api.listPlaylists).mockResolvedValue([{ id: 8, name: 'Road songs', track_count: 2 }]);
    vi.mocked(api.listPlaylistTracks).mockResolvedValue(playlistTracks);
    vi.mocked(api.playTracks).mockResolvedValue();

    const playlistId = await usePlayerStore.getState().createPlaylist('Road songs');
    expect(playlistId).toBe(8);
    expect(usePlayerStore.getState().playlists[0].name).toBe('Road songs');

    usePlayerStore.getState().openPlaylist(playlistId!);
    await usePlayerStore.getState().loadPlaylistTracks(playlistId!);
    await usePlayerStore.getState().playPlaylist(playlistId!);

    expect(api.listPlaylistTracks).toHaveBeenCalledWith(8);
    expect(api.playTracks).toHaveBeenCalledWith([17, 29], 17);
    expect(usePlayerStore.getState().playlistTracks).toEqual(playlistTracks);
  });

  it('adds and removes playlist membership using playlist and library track ids', async () => {
    vi.mocked(api.addTrackToPlaylist).mockResolvedValue();
    vi.mocked(api.removeTrackFromPlaylist).mockResolvedValue();

    expect(await usePlayerStore.getState().addTrackToPlaylist(5, 42)).toBe(true);
    await usePlayerStore.getState().removeTrackFromPlaylist(5, 42);

    expect(api.addTrackToPlaylist).toHaveBeenCalledWith(5, 42);
    expect(api.removeTrackFromPlaylist).toHaveBeenCalledWith(5, 42);
  });

  it('lets the Songs view add a track to a selected playlist', async () => {
    const onAdd = vi.fn().mockResolvedValue(true);
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(AddTrackToPlaylistDialog, {
      track: track(42, 'Queue target'),
      playlists: [{ id: 5, name: 'Road songs', track_count: 0 }],
      onAdd,
      onClose: vi.fn(),
    })));

    await act(async () => {
      Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
        .find((button) => button.textContent?.includes('Road songs'))
        ?.click();
    });

    expect(onAdd).toHaveBeenCalledWith(5, 42);
    await act(async () => root.unmount());
  });

  it('removes a song from the selected playlist and reloads backend membership', async () => {
    const playlistTrack = track(42, 'Playlist song');
    usePlayerStore.setState({
      activeView: 'playlist',
      selectedPlaylistId: 5,
      playlists: [{ id: 5, name: 'Road songs', track_count: 1 }],
    });
    vi.mocked(api.listPlaylistTracks).mockResolvedValueOnce([playlistTrack]).mockResolvedValueOnce([]);
    vi.mocked(api.listPlaylists).mockResolvedValue([{ id: 5, name: 'Road songs', track_count: 0 }]);
    vi.mocked(api.removeTrackFromPlaylist).mockResolvedValue();

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(PlaylistView, { playlistId: 5 })));
    expect(container.textContent).toContain('Playlist song');

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Remove Playlist song from playlist"]')?.click();
    });

    expect(api.removeTrackFromPlaylist).toHaveBeenCalledWith(5, 42);
    expect(container.textContent).not.toContain('Playlist song');
    await act(async () => root.unmount());
  });

  it('uses accessible move controls to request backend ordering by queue-item id', async () => {
    const queued = [
      { id: 21, track_id: 4, title: 'First', artist: 'June' },
      { id: 34, track_id: 8, title: 'Second', artist: 'Milo' },
    ];
    usePlayerStore.setState({ up_next: queued, queue_revision: 6, queueLoaded: true });
    vi.mocked(api.reorderQueue).mockResolvedValue();
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(QueueDrawer, { id: 'queue-panel', onClose: vi.fn() })));

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Move Second up"]')?.click();
    });

    expect(api.reorderQueue).toHaveBeenCalledWith([34, 21], 6);
    expect(usePlayerStore.getState().up_next).toEqual(queued);
    await act(async () => root.unmount());
  });

  it('removes a queue occurrence by its stable queue-item id', async () => {
    usePlayerStore.setState({
      up_next: [{ id: 55, track_id: 4, title: 'Queued song', artist: 'June' }],
      queueLoaded: true,
    });
    vi.mocked(api.removeQueueItem).mockResolvedValue();
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(QueueDrawer, { id: 'queue-panel', onClose: vi.fn() })));

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Remove Queued song from queue"]')?.click();
    });

    expect(api.removeQueueItem).toHaveBeenCalledWith(55);
    expect(usePlayerStore.getState().up_next).toHaveLength(1);
    await act(async () => root.unmount());
  });

  it('disables the scrubber when duration is unknown', async () => {
    usePlayerStore.setState({
      position: { position_ms: 500, duration_ms: null, playing: true },
      status: 'Playing',
    });

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(PlayerBar)));
    const slider = container.querySelector<HTMLInputElement>('input[type="range"][max="100"]');
    expect(slider?.disabled).toBe(true);
    await act(async () => root.unmount());
  });

  it('displays the playback error reported by the backend', async () => {
    usePlayerStore.setState({
      error: 'Audio device unavailable: no output device',
    });

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(PlayerBar)));

    expect(container.querySelector('[role="alert"]')?.textContent)
      .toBe('Audio device unavailable: no output device');
    await act(async () => root.unmount());
  });

  it('shows playlist navigation without exposing an incomplete playlists placeholder', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(Sidebar)));

    expect(container.textContent).toContain('Songs');
    expect(container.textContent).toContain('Settings');
    expect(container.textContent).toContain('Playlists');
    expect(container.textContent).not.toContain('Playlists are not built yet');
    await act(async () => root.unmount());
  });

  it('shows loaded library stats and plays the displayed tracks', async () => {
    const loadedTracks = [track(11, 'First song'), track(12, 'Second song')];
    usePlayerStore.setState({
      tracks: loadedTracks,
      totalTracks: 3,
      playlists: [{ id: 5, name: 'Road songs', track_count: 2 }],
    });
    vi.mocked(api.playTracks).mockResolvedValue();

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(TrackList)));

    expect(container.textContent).toContain('3 songs · 2 loaded');
    expect(container.textContent).toContain('1 playlist');
    const playLoaded = Array.from(container.querySelectorAll<HTMLButtonElement>('button'))
      .find((button) => button.textContent?.includes('Play loaded (2)'));
    expect(playLoaded).toBeDefined();
    expect(container.querySelectorAll('.now-playing-art')).toHaveLength(2);

    await act(async () => playLoaded?.click());

    expect(api.playTracks).toHaveBeenCalledWith([11, 12], 11);
    await act(async () => root.unmount());
  });

  it('opens an album card in the Album view', async () => {
    vi.mocked(api.listAlbums).mockResolvedValue([
      { id: 8, title: 'Quiet Hours', artist: 'June', track_count: 7, year: 2024 },
    ]);

    usePlayerStore.setState({ activeView: 'albums' });
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(AlbumGrid)));
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label^="Browse Quiet Hours"]')?.click();
    });

    expect(usePlayerStore.getState().activeView).toBe('album');
    expect(usePlayerStore.getState().backView).toBe('albums');
    expect(usePlayerStore.getState().selectedAlbum).toMatchObject({ title: 'Quiet Hours', artist: 'June', year: 2024 });
    await act(async () => root.unmount());
  });

  it('focuses library search with Ctrl/Command+K', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(Header)));

    const search = container.querySelector<HTMLInputElement>('[aria-label="Search tracks"]');
    const focus = vi.spyOn(search!, 'focus');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));

    expect(focus).toHaveBeenCalledOnce();
    await act(async () => root.unmount());
    container.remove();
  });

  it('commits navigation inside the native view transition', () => {
    const update = vi.fn();
    const startViewTransition = vi.fn((callback: () => void) => callback());
    Object.defineProperty(document, 'startViewTransition', { configurable: true, value: startViewTransition });

    updateWithViewTransition(update);

    expect(startViewTransition).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledOnce();
    Reflect.deleteProperty(document, 'startViewTransition');
  });

  it('bypasses native view transitions when reduced motion is enabled', () => {
    const update = vi.fn();
    const startViewTransition = vi.fn();
    Object.defineProperty(document, 'startViewTransition', { configurable: true, value: startViewTransition });
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);

    updateWithViewTransition(update);

    expect(update).toHaveBeenCalledOnce();
    expect(startViewTransition).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, 'startViewTransition');
  });

  it('lets the user switch to the Parchment appearance', async () => {
    const onThemeChange = vi.fn();
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(SettingsView, { theme: 'obsidian', onThemeChange })));

    await act(async () => {
      container.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')?.click();
    });

    expect(onThemeChange).toHaveBeenCalledWith('parchment');
    await act(async () => root.unmount());
  });

  it('renders all scan counts and secondary scan results', async () => {
    usePlayerStore.setState({
      lastScan: {
        ...summary(false),
        files_seen: 1248,
        added: 36,
        updated: 4,
        moved: 2,
        missing: 1,
        duplicates: 5,
        unsupported: 3,
        errors: 0,
        skipped: 7,
        purged: 2,
      },
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(SettingsView, { theme: 'obsidian', onThemeChange: vi.fn() })));

    expect(container.textContent).toContain('Complete, 1,248 files checked');
    expect(container.textContent).toContain('36Added');
    expect(container.textContent).toContain('2Moved');
    expect(container.textContent).toContain('5Duplicates');
    expect(container.textContent).toContain('3Unsupported');
    expect(container.textContent).toContain('Also reported: 7 skipped · 2 removed from the index');
    await act(async () => root.unmount());
  });

  it('shows only supported keyboard shortcuts and closes the reference with Escape', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(SettingsView, { theme: 'obsidian', onThemeChange: vi.fn() })));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')?.click());

    const dialog = container.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.textContent).toContain('Ctrl K');
    expect(dialog?.textContent).toContain('Esc');
    expect(dialog?.textContent).not.toContain('Shift Enter');
    await act(async () => {
      dialog?.querySelector('button')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => root.unmount());
  });

  it('marks the cover as active only while playback is active', async () => {
    usePlayerStore.setState({
      current_item: { id: 1, track_id: 1, title: 'Quiet Hours', artist: 'June' },
      status: 'Paused',
    });
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(PlayerBar)));

    const disc = container.querySelector('.player-cover');
    expect(disc?.classList.contains('is-playing')).toBe(false);
    await act(async () => usePlayerStore.setState({ status: 'Playing' }));
    expect(disc?.classList.contains('is-playing')).toBe(true);
    await act(async () => usePlayerStore.setState({ status: 'Paused' }));
    expect(disc?.classList.contains('is-playing')).toBe(false);

    await act(async () => root.unmount());
  });

  it('sends one seek when the scrubber drag is committed', async () => {
    vi.mocked(api.seek).mockResolvedValue();
    usePlayerStore.setState({
      position: { position_ms: 0, duration_ms: 100_000, playing: true },
      status: 'Playing',
    });

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(PlayerBar)));
    const slider = container.querySelector<HTMLInputElement>('input[type="range"][max="100"]');
    expect(slider).not.toBeNull();

    await act(async () => {
      const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setValue?.call(slider, '25');
      slider?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(api.seek).not.toHaveBeenCalled();

    await act(async () => {
      slider?.dispatchEvent(new Event('pointerup', { bubbles: true }));
    });
    expect(api.seek).toHaveBeenCalledTimes(1);
    expect(api.seek).toHaveBeenCalledWith(25_000);

    await act(async () => {
      slider?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }));
    });
    expect(api.seek).toHaveBeenCalledTimes(1);

    await act(async () => {
      slider?.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true }));
    });
    expect(api.seek).toHaveBeenCalledTimes(2);

    await act(async () => root.unmount());
  });
  describe('playback position interpolation', () => {
    it('advances the position while playback is active', () => {
      vi.spyOn(Date, 'now').mockReturnValue(12_500);

      expect(interpolatedPositionMs({
        position: { position_ms: 10_000, duration_ms: 60_000, playing: true },
        status: 'Playing',
        positionAnchorAt: 10_000,
      })).toBe(12_500);
    });

    it.each(['Paused', 'Stopped'] as const)(
      'does not advance the position when %s',
      (status) => {
        vi.spyOn(Date, 'now').mockReturnValue(12_500);

        expect(interpolatedPositionMs({
          position: { position_ms: 10_000, duration_ms: 60_000, playing: false },
          status,
          positionAnchorAt: 10_000,
        })).toBe(10_000);
      },
    );

    it('does not move backwards if the system clock moves backwards', () => {
      vi.spyOn(Date, 'now').mockReturnValue(9_000);

      expect(interpolatedPositionMs({
        position: { position_ms: 10_000, duration_ms: 60_000, playing: true },
        status: 'Playing',
        positionAnchorAt: 10_000,
      })).toBe(10_000);
    });

    it('never advances beyond the track duration', () => {
      vi.spyOn(Date, 'now').mockReturnValue(70_000);

      expect(interpolatedPositionMs({
        position: { position_ms: 58_000, duration_ms: 60_000, playing: true },
        status: 'Playing',
        positionAnchorAt: 10_000,
      })).toBe(60_000);
    });

    it('continues interpolating when the duration is unknown', () => {
      vi.spyOn(Date, 'now').mockReturnValue(15_000);

      expect(interpolatedPositionMs({
        position: { position_ms: 10_000, duration_ms: null, playing: true },
        status: 'Playing',
        positionAnchorAt: 10_000,
      })).toBe(15_000);
    });
  });
});
