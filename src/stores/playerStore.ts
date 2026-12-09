import { create } from 'zustand';
import { api, isTauri, subscribe } from '../services/api';
import type {
  Folder,
  PlaybackPosition,
  Playlist,
  PlayerState,
  RepeatMode,
  ScanProgress,
  ScanSummary,
  Track,
} from '../types';

export type View = 'library' | 'albums' | 'album' | 'settings' | 'playlist';

export interface AlbumRef {
  title: string;
  artist: string;
  year?: number | null;
  track_count?: number;
  artwork_id?: number | null;
}

const PAGE = 200;
const TOAST_MS = 5000;

export interface Toast {
  id: number;
  title: string;
  detail?: string;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastCounter = 0;

interface PlayerStore extends PlayerState {
  /** Wall-clock time (ms) at which `position.position_ms` was true. Used to interpolate between backend updates. */
  positionAnchorAt: number;
  tracks: Track[];
  totalTracks: number;
  folders: Folder[];
  playlists: Playlist[];
  selectedPlaylistId: number | null;
  playlistTracks: Track[];
  playlistTracksLoading: boolean;
  searchQuery: string;
  isLoading: boolean;
  activeView: View;
  playerExpanded: boolean;
  /** The view Escape returns to from the Album view or artist results. */
  backView: View;
  selectedAlbum: AlbumRef | null;
  /** Set while the song list shows results opened from an artist link, so Escape can leave them. */
  resultsOrigin: 'artist' | null;
  queueOpen: boolean;
  backendAvailable: boolean;
  queueLoaded: boolean;
  scanning: boolean;
  scanProgress: ScanProgress | null;
  lastScan: ScanSummary | null;
  errorMessage: string | null;
  toast: Toast | null;

  init: () => Promise<() => void>;
  fetchTracks: () => Promise<void>;
  loadMoreTracks: () => Promise<void>;
  setSearchQuery: (query: string) => Promise<void>;
  setActiveView: (view: View) => void;
  setPlayerExpanded: (expanded: boolean) => void;
  openAlbum: (album: AlbumRef) => void;
  openArtistResults: (artist: string) => Promise<void>;
  /** Leaves the Album view or artist results. Returns false when there is nothing to go back from. */
  goBack: () => boolean;
  setQueueOpen: (open: boolean) => void;
  openPlaylist: (playlistId: number) => void;
  refreshPlaylists: () => Promise<void>;
  loadPlaylistTracks: (playlistId: number) => Promise<void>;
  createPlaylist: (name: string) => Promise<number | null>;
  renamePlaylist: (playlistId: number, name: string) => Promise<boolean>;
  deletePlaylist: (playlistId: number) => Promise<void>;
  addTrackToPlaylist: (playlistId: number, trackId: number) => Promise<boolean>;
  removeTrackFromPlaylist: (playlistId: number, trackId: number) => Promise<void>;
  playPlaylist: (playlistId: number) => Promise<void>;
  addFolder: () => Promise<void>;
  rescanAll: () => Promise<void>;
  cancelScan: () => Promise<void>;
  dismissError: () => void;
  showToast: (title: string, detail?: string) => void;
  dismissToast: () => void;
  playTrack: (track: Track) => void;
  playTrackIds: (trackIds: number[], startTrackId: number | null) => void;
  togglePlay: () => void;
  addToQueue: (track: Track) => Promise<void>;
  playNext: (track: Track) => Promise<void>;
  playQueueItem: (queueItemId: number) => Promise<void>;
  removeQueueItem: (queueItemId: number) => Promise<void>;
  clearQueue: () => Promise<void>;
  reorderQueue: (queueItemIds: number[], expectedRevision: number) => Promise<void>;
  nextTrack: () => void;
  prevTrack: () => void;
  seek: (ms: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
}

const idleState: PlayerState = {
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
};

/** Latest search/list request; responses from older requests are dropped. */
let requestSeq = 0;
let playlistRequestSeq = 0;

export const usePlayerStore = create<PlayerStore>((set, get) => {
  const report = (e: unknown) => set({ errorMessage: String(e) });

  /** Runs a backend call; surfaces its failure to the user instead of swallowing it. */
  const run = (p: Promise<unknown>) => {
    p.catch(report);
  };

  return {
    ...idleState,
    positionAnchorAt: Date.now(),
    tracks: [],
    totalTracks: 0,
    folders: [],
    playlists: [],
    selectedPlaylistId: null,
    playlistTracks: [],
    playlistTracksLoading: false,
    searchQuery: '',
    isLoading: false,
    activeView: 'library',
    playerExpanded: false,
    backView: 'library',
    selectedAlbum: null,
    resultsOrigin: null,
    queueOpen: false,
    backendAvailable: false,
    queueLoaded: false,
    scanning: false,
    scanProgress: null,
    lastScan: null,
    errorMessage: null,
    toast: null,

    showToast: (title, detail) => {
      if (toastTimer) clearTimeout(toastTimer);
      toastCounter += 1;
      set({ toast: { id: toastCounter, title, detail } });
      toastTimer = setTimeout(() => set({ toast: null }), TOAST_MS);
    },

    dismissToast: () => {
      if (toastTimer) clearTimeout(toastTimer);
      set({ toast: null });
    },

    init: async () => {
      if (!isTauri()) {
        set({
          backendAvailable: false,
          errorMessage: 'Anāhata is running outside its desktop shell, so there is no audio or library backend.',
        });
        return () => {};
      }
      set({ backendAvailable: true });

      let off: () => void = () => {};
      try {
        off = await subscribe({
          onState: (s) => set({ ...s, positionAnchorAt: Date.now() }),
          onPosition: (position: PlaybackPosition) => set({ position, positionAnchorAt: Date.now() }),
          onError: (message) => set({ errorMessage: message }),
          onErrorCleared: () => set({ errorMessage: null }),
          onScanProgress: (scanProgress) => set({ scanProgress }),
          onScanFinished: (lastScan) => set({ lastScan }),
        });
      } catch (e) {
        report(e);
      }

      try {
        const [state, folders, playlists] = await Promise.all([api.getPlayerState(), api.listFolders(), api.listPlaylists()]);
        set({ ...state, folders, playlists, positionAnchorAt: Date.now(), queueLoaded: true });
      } catch (e) {
        set({ queueLoaded: true });
        report(e);
      }
      await get().fetchTracks();
      return off;
    },

    fetchTracks: async () => {
      const seq = ++requestSeq;
      set({ isLoading: true });
      const query = get().searchQuery.trim();
      try {
        const [tracks, totalTracks, folders] = await Promise.all([
          query ? api.searchTracks(query, PAGE) : api.listTracks(PAGE, 0),
          api.countTracks(),
          api.listFolders(),
        ]);
        if (seq === requestSeq) set({ tracks, totalTracks, folders, isLoading: false });
      } catch (e) {
        if (seq === requestSeq) {
          set({ isLoading: false });
          report(e);
        }
      }
    },

    loadMoreTracks: async () => {
      if (get().isLoading || get().searchQuery.trim() || get().tracks.length >= get().totalTracks) return;
      const seq = requestSeq;
      const offset = get().tracks.length;
      set({ isLoading: true });
      try {
        const tracks = await api.listTracks(PAGE, offset);
        if (seq === requestSeq && !get().searchQuery.trim() && get().tracks.length === offset) {
          set((state) => ({ tracks: [...state.tracks, ...tracks], isLoading: false }));
        } else if (seq === requestSeq) {
          set({ isLoading: false });
        }
      } catch (e) {
        if (seq === requestSeq) {
          set({ isLoading: false });
          report(e);
        }
      }
    },

    setSearchQuery: async (query: string) => {
      set({ searchQuery: query, resultsOrigin: null });
      await get().fetchTracks();
    },

    setActiveView: (activeView) => set({ activeView, playerExpanded: false }),

    setPlayerExpanded: (playerExpanded) => set({ playerExpanded }),

    openAlbum: (album) => set((state) => ({
      selectedAlbum: album,
      backView: state.activeView === 'album' ? state.backView : state.activeView,
      activeView: 'album',
      playerExpanded: false,
    })),

    openArtistResults: async (artist) => {
      const from = get().activeView;
      set({ backView: from === 'album' ? get().backView : from, activeView: 'library', playerExpanded: false });
      await get().setSearchQuery(artist);
      set({ resultsOrigin: 'artist' });
    },

    goBack: () => {
      const { activeView, resultsOrigin, backView, playerExpanded } = get();
      if (playerExpanded) {
        set({ playerExpanded: false });
        return true;
      }
      if (activeView === 'album') {
        set({ activeView: backView === 'album' ? 'albums' : backView });
        return true;
      }
      if (activeView === 'library' && resultsOrigin === 'artist') {
        set({ activeView: backView, resultsOrigin: null });
        void get().setSearchQuery('');
        return true;
      }
      return false;
    },

    setQueueOpen: (queueOpen) => set({ queueOpen }),

    openPlaylist: (playlistId) => set({
      activeView: 'playlist',
      playerExpanded: false,
      selectedPlaylistId: playlistId,
      playlistTracks: [],
      playlistTracksLoading: true,
    }),

    refreshPlaylists: async () => {
      try {
        set({ playlists: await api.listPlaylists() });
      } catch (e) {
        report(e);
      }
    },

    loadPlaylistTracks: async (playlistId) => {
      const seq = ++playlistRequestSeq;
      set({ playlistTracksLoading: true });
      try {
        const playlistTracks = await api.listPlaylistTracks(playlistId);
        if (seq === playlistRequestSeq && get().selectedPlaylistId === playlistId) {
          set({ playlistTracks, playlistTracksLoading: false });
        }
      } catch (e) {
        if (seq === playlistRequestSeq) {
          set({ playlistTracksLoading: false });
          report(e);
        }
      }
    },

    createPlaylist: async (name) => {
      try {
        const playlistId = await api.createPlaylist(name);
        await get().refreshPlaylists();
        return playlistId;
      } catch (e) {
        report(e);
        return null;
      }
    },

    renamePlaylist: async (playlistId, name) => {
      try {
        await api.renamePlaylist(playlistId, name);
        await get().refreshPlaylists();
        return true;
      } catch (e) {
        report(e);
        return false;
      }
    },

    deletePlaylist: async (playlistId) => {
      try {
        await api.deletePlaylist(playlistId);
        await get().refreshPlaylists();
        if (get().selectedPlaylistId === playlistId) {
          set({ activeView: 'library', selectedPlaylistId: null, playlistTracks: [] });
        }
      } catch (e) {
        report(e);
      }
    },

    addTrackToPlaylist: async (playlistId, trackId) => {
      try {
        await api.addTrackToPlaylist(playlistId, trackId);
        await get().refreshPlaylists();
        if (get().activeView === 'playlist' && get().selectedPlaylistId === playlistId) {
          await get().loadPlaylistTracks(playlistId);
        }
        const playlistName = get().playlists.find((playlist) => playlist.id === playlistId)?.name;
        get().showToast(playlistName ? `Added to ${playlistName}` : 'Added to playlist');
        return true;
      } catch (e) {
        report(e);
        return false;
      }
    },

    removeTrackFromPlaylist: async (playlistId, trackId) => {
      try {
        const removedTitle = get().playlistTracks.find((track) => track.id === trackId)?.title;
        await api.removeTrackFromPlaylist(playlistId, trackId);
        await get().refreshPlaylists();
        if (get().selectedPlaylistId === playlistId) await get().loadPlaylistTracks(playlistId);
        const playlistName = get().playlists.find((playlist) => playlist.id === playlistId)?.name;
        get().showToast(playlistName ? `Removed from ${playlistName}` : 'Removed from playlist', removedTitle);
      } catch (e) {
        report(e);
      }
    },

    playPlaylist: async (playlistId) => {
      try {
        const tracks = get().selectedPlaylistId === playlistId
          ? get().playlistTracks
          : await api.listPlaylistTracks(playlistId);
        if (tracks.length > 0) {
          run(api.playTracks(tracks.map((track) => track.id), tracks[0].id));
        }
      } catch (e) {
        report(e);
      }
    },

    addFolder: async () => {
      try {
        const folder = await api.addFolder();
        if (!folder) return; // picker cancelled
        await get().fetchTracks();
        await runScan(folder.id);
      } catch (e) {
        report(e);
      }
    },

    rescanAll: async () => {
      try {
        const folders = await api.listFolders();
        for (const f of folders) {
          const result = await runScan(f.id);
          if (!result || result.cancelled) break;
        }
      } catch (e) {
        report(e);
      }
    },

    cancelScan: async () => {
      try {
        await api.cancelScan();
      } catch (e) {
        report(e);
      }
    },

    dismissError: () => set({ errorMessage: null }),

    playTrack: (track: Track) => {
      // The visible list becomes the queue; the backend resolves paths from ids.
      const ids = get().tracks.map((t) => t.id);
      run(api.playTracks(ids, track.id));
    },

    playTrackIds: (trackIds, startTrackId) => run(api.playTracks(trackIds, startTrackId)),

    togglePlay: () => {
      const { current_item, tracks, up_next } = get();
      if (!current_item && up_next.length === 0 && tracks.length > 0) {
        get().playTrack(tracks[0]);
        return;
      }
      run(api.toggle());
    },

    addToQueue: async (track) => {
      try {
        await api.addToQueue(track.id);
        get().showToast('Added to queue', track.title);
      } catch (e) {
        report(e);
      }
    },

    playNext: async (track) => {
      try {
        await api.playNext(track.id);
        get().showToast('Playing next', track.title);
      } catch (e) {
        report(e);
      }
    },

    playQueueItem: async (queueItemId) => {
      try {
        await api.playQueueItem(queueItemId);
      } catch (e) {
        report(e);
      }
    },

    removeQueueItem: async (queueItemId) => {
      try {
        await api.removeQueueItem(queueItemId);
      } catch (e) {
        report(e);
      }
    },

    clearQueue: async () => {
      try {
        await api.clearQueue();
      } catch (e) {
        report(e);
      }
    },

    reorderQueue: async (queueItemIds, expectedRevision) => {
      try {
        await api.reorderQueue(queueItemIds, expectedRevision);
      } catch (e) {
        // The backend rejects a reorder made from a stale queue snapshot; that is recoverable, not a fault.
        if (String(e).includes('queue changed')) {
          get().showToast('Queue changed', 'Your reorder was not applied because the queue was updated. Try again.');
        } else {
          report(e);
        }
      }
    },

    nextTrack: () => run(api.next()),
    prevTrack: () => run(api.previous()),

    seek: (ms: number) => {
      set((s) => ({ position: { ...s.position, position_ms: ms }, positionAnchorAt: Date.now() }));
      run(api.seek(Math.max(0, Math.round(ms))));
    },

    setVolume: (volume: number) => {
      const v = Math.max(0, Math.min(1, volume));
      set({ volume: v });
      run(api.setVolume(v));
    },

    toggleShuffle: () => run(api.setShuffle(!get().shuffle)),

    toggleRepeat: () => {
      const current = get().repeat;
      const next: RepeatMode = current === 'Off' ? 'All' : current === 'All' ? 'One' : 'Off';
      run(api.setRepeat(next));
    },
  };

  async function runScan(folderId: number): Promise<ScanSummary | null> {
    if (get().scanning) return null;
    set({ scanning: true, scanProgress: null });
    let result: ScanSummary | null = null;
    try {
      result = await api.scanFolder(folderId);
      set({ lastScan: result });
    } catch (e) {
      report(e);
    } finally {
      set({ scanning: false, scanProgress: null });
      await get().fetchTracks();
    }
    return result;
  }
});

/** Current playback position in ms, interpolated between backend updates while playing. */
export function interpolatedPositionMs(s: Pick<PlayerStore, 'position' | 'status' | 'positionAnchorAt'>): number {
  const base = s.position.position_ms;
  if (s.status !== 'Playing') return base;
  const elapsed = Date.now() - s.positionAnchorAt;
  const pos = base + Math.max(0, elapsed);
  return s.position.duration_ms != null ? Math.min(pos, s.position.duration_ms) : pos;
}
