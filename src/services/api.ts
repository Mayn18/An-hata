import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import type {
  Album,
  Folder,
  PlaybackPosition,
  Playlist,
  PlayerState,
  RepeatMode,
  ScanProgress,
  ScanSummary,
  Track,
} from '../types';

/** True when running inside the Tauri webview (false in a plain browser, e.g. `vite dev`). */
export const isTauri = (): boolean =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const api = {
  // Library
  listTracks: (limit = 200, offset = 0) => invoke<Track[]>('library_list_tracks', { limit, offset }),
  countTracks: () => invoke<number>('library_count_tracks'),
  searchTracks: (query: string, limit = 200) => invoke<Track[]>('library_search_tracks', { query, limit }),
  listAlbums: (limit = 200, offset = 0) => invoke<Album[]>('library_list_albums', { limit, offset }),
  getArtwork: (artworkId: number) => invoke<string | null>('library_get_artwork', { artworkId }),
  listFolders: () => invoke<Folder[]>('library_list_folders'),
  listPlaylists: () => invoke<Playlist[]>('library_list_playlists'),
  listPlaylistTracks: (playlistId: number) => invoke<Track[]>('library_list_playlist_tracks', { playlistId }),
  createPlaylist: (name: string) => invoke<number>('library_create_playlist', { name }),
  renamePlaylist: (playlistId: number, name: string) =>
    invoke<void>('library_rename_playlist', { playlistId, name }),
  deletePlaylist: (playlistId: number) => invoke<void>('library_delete_playlist', { playlistId }),
  addTrackToPlaylist: (playlistId: number, trackId: number) =>
    invoke<void>('library_add_track_to_playlist', { playlistId, trackId }),
  removeTrackFromPlaylist: (playlistId: number, trackId: number) =>
    invoke<void>('library_remove_track_from_playlist', { playlistId, trackId }),
  /** Opens the native folder picker; resolves to null if the user cancels. */
  addFolder: () => invoke<Folder | null>('library_add_folder'),
  scanFolder: (folderId: number) => invoke<ScanSummary>('library_scan_folder', { folderId }),
  cancelScan: () => invoke<boolean>('library_cancel_scan'),

  // Player (tracks are always referred to by library id, never by path)
  playTracks: (trackIds: number[], startTrackId: number | null) =>
    invoke<void>('player_play_tracks', { trackIds, startTrackId }),
  addToQueue: (trackId: number) => invoke<void>('player_add_to_queue', { trackId }),
  playNext: (trackId: number) => invoke<void>('player_play_next', { trackId }),
  reorderQueue: (queueItemIds: number[], expectedRevision: number) =>
    invoke<void>('player_reorder_queue', { queueItemIds, expectedRevision }),
  playQueueItem: (queueItemId: number) => invoke<void>('player_play_item', { queueItemId }),
  removeQueueItem: (queueItemId: number) => invoke<void>('player_remove_queue_item', { queueItemId }),
  clearQueue: () => invoke<void>('player_clear_queue'),
  toggle: () => invoke<void>('player_toggle'),
  next: () => invoke<void>('player_next'),
  previous: () => invoke<void>('player_previous'),
  seek: (positionMs: number) => invoke<void>('player_seek', { positionMs }),
  setVolume: (volume: number) => invoke<void>('player_set_volume', { volume }),
  setShuffle: (enabled: boolean) => invoke<void>('player_set_shuffle', { enabled }),
  setRepeat: (mode: RepeatMode) => invoke<void>('player_set_repeat', { mode }),
  getPlayerState: () => invoke<PlayerState>('player_get_state'),
};

export interface BackendListeners {
  onState: (s: PlayerState) => void;
  onPosition: (p: PlaybackPosition) => void;
  onError: (message: string) => void;
  onErrorCleared: () => void;
  onScanProgress: (p: ScanProgress) => void;
  onScanFinished: (s: ScanSummary) => void;
}

/** Subscribes to backend events. Returns a function that removes every subscription. */
export async function subscribe(l: BackendListeners): Promise<() => void> {
  const registrations = await Promise.allSettled([
    listen<PlayerState>('player://state', (e) => l.onState(e.payload)),
    listen<PlaybackPosition>('player://position', (e) => l.onPosition(e.payload)),
    listen<string>('player://error', (e) => l.onError(e.payload)),
    listen<null>('player://error-cleared', () => l.onErrorCleared()),
    listen<ScanProgress>('library://scan-progress', (e) => l.onScanProgress(e.payload)),
    listen<ScanSummary>('library://scan-finished', (e) => l.onScanFinished(e.payload)),
  ]);
  const offs: UnlistenFn[] = registrations.flatMap((registration) =>
    registration.status === 'fulfilled' ? [registration.value] : [],
  );
  const failure = registrations.find((registration) => registration.status === 'rejected');
  if (failure?.status === 'rejected') {
    offs.forEach((off) => off());
    throw failure.reason;
  }
  return () => offs.forEach((off) => off());
}
