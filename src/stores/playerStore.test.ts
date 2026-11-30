// @vitest-environment happy-dom

import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerBar } from '../components/PlayerBar';
import { Sidebar } from '../components/Sidebar';
import { api } from '../services/api';
import type { ScanSummary, Track } from '../types';
import { usePlayerStore } from './playerStore';

vi.mock('../services/api', () => ({
  api: {
    listTracks: vi.fn(),
    countTracks: vi.fn(),
    searchTracks: vi.fn(),
    listFolders: vi.fn(),
    scanFolder: vi.fn(),
    seek: vi.fn(),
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
      searchQuery: '',
      isLoading: false,
      scanning: false,
      lastScan: null,
      errorMessage: null,
    });
    vi.mocked(api.listTracks).mockResolvedValue([]);
    vi.mocked(api.countTracks).mockResolvedValue(0);
    vi.mocked(api.searchTracks).mockResolvedValue([]);
    vi.mocked(api.listFolders).mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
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

  it('does not expose incomplete Albums or Playlists screens', async () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(Sidebar)));

    expect(container.textContent).toContain('All Songs');
    expect(container.textContent).toContain('Settings');
    expect(container.textContent).not.toContain('Albums');
    expect(container.textContent).not.toContain('Playlists');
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
});
