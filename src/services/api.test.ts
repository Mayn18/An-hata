import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, isTauri, subscribe } from './api';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));

describe('Tauri API boundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    Reflect.deleteProperty(window, '__TAURI_INTERNALS__');
  });

  it('detects the desktop runtime without invoking backend commands', () => {
    expect(isTauri()).toBe(false);
    Object.defineProperty(window, '__TAURI_INTERNALS__', { configurable: true, value: {} });
    expect(isTauri()).toBe(true);
  });

  it('sends library track IDs to the playback command', async () => {
    vi.mocked(invoke).mockResolvedValue(undefined);

    await api.playTracks([12, 18], 18);

    expect(invoke).toHaveBeenCalledWith('player_play_tracks', {
      trackIds: [12, 18],
      startTrackId: 18,
    });
  });

  it('registers each backend event and removes every listener on cleanup', async () => {
    const unlisten = vi.fn();
    const handlers = new Map<string, (event: { event: string; id: number; payload: unknown }) => void>();
    vi.mocked(listen).mockImplementation(async (eventName, handler) => {
      handlers.set(eventName, (event) => handler(event));
      return unlisten;
    });
    const onState = vi.fn();
    const onPosition = vi.fn();
    const onError = vi.fn();
    const onErrorCleared = vi.fn();
    const onScanProgress = vi.fn();
    const onScanFinished = vi.fn();
    const playerState = { status: 'Playing' };
    const position = { position_ms: 1250, duration_ms: 5000, playing: true };
    const error = 'Audio device unavailable';
    const scanProgress = { phase: 'Indexing', files_total: 12, files_done: 5 };
    const scanFinished = { scan_id: 1, added: 2, cancelled: false };

    const cleanup = await subscribe({
      onState,
      onPosition,
      onError,
      onErrorCleared,
      onScanProgress,
      onScanFinished,
    });

    expect(vi.mocked(listen).mock.calls.map(([eventName]) => eventName)).toEqual([
      'player://state',
      'player://position',
      'player://error',
      'player://error-cleared',
      'library://scan-progress',
      'library://scan-finished',
    ]);

    handlers.get('player://state')?.({ event: 'player://state', id: 1, payload: playerState });
    handlers.get('player://position')?.({ event: 'player://position', id: 2, payload: position });
    handlers.get('player://error')?.({ event: 'player://error', id: 3, payload: error });
    handlers.get('player://error-cleared')?.({ event: 'player://error-cleared', id: 4, payload: null });
    handlers.get('library://scan-progress')?.({ event: 'library://scan-progress', id: 5, payload: scanProgress });
    handlers.get('library://scan-finished')?.({ event: 'library://scan-finished', id: 6, payload: scanFinished });

    expect(onState).toHaveBeenCalledWith(playerState);
    expect(onPosition).toHaveBeenCalledWith(position);
    expect(onError).toHaveBeenCalledWith(error);
    expect(onErrorCleared).toHaveBeenCalledOnce();
    expect(onScanProgress).toHaveBeenCalledWith(scanProgress);
    expect(onScanFinished).toHaveBeenCalledWith(scanFinished);

    cleanup();
    expect(unlisten).toHaveBeenCalledTimes(6);
  });

  it('cleans up listeners that registered before a later subscription failed', async () => {
    const failure = new Error('event registration failed');
    let unlistenCalls = 0;
    vi.mocked(listen).mockImplementation(async (eventName) => {
      if (eventName === 'player://error') throw failure;
      return () => { unlistenCalls += 1; };
    });

    await expect(subscribe({
      onState: vi.fn(),
      onPosition: vi.fn(),
      onError: vi.fn(),
      onErrorCleared: vi.fn(),
      onScanProgress: vi.fn(),
      onScanFinished: vi.fn(),
    })).rejects.toBe(failure);

    expect(unlistenCalls).toBe(5);
  });
});
