// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NowPlayingView } from './NowPlayingView';
import { PlayerBar } from './PlayerBar';
import { Header } from './Header';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: { playQueueItem: vi.fn(), listFolders: vi.fn(), seek: vi.fn() },
  isTauri: vi.fn(() => false),
  subscribe: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const item = (id: number, title: string) => ({ id, track_id: id, title, artist: 'Juno Abara' });

const mount = async (element: React.ReactElement) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: () => act(async () => root.unmount()) };
};

describe('Now Playing view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePlayerStore.setState({
      activeView: 'library',
      playerExpanded: true,
      queueOpen: false,
      status: 'Paused',
      current_item: item(1, 'Copper Tide'),
      up_next: [item(2, 'Second'), item(3, 'Third')],
      tracks: [],
      backendAvailable: true,
    });
  });

  it('shows the current track, its cover and the upcoming queue', async () => {
    const { container, unmount } = await mount(React.createElement(NowPlayingView));
    expect(container.textContent).toContain('Copper Tide');
    expect(container.textContent).toContain('Juno Abara');
    expect(container.textContent).toContain('Up next · 2');
    expect(container.querySelectorAll('svg[data-cover-seed]').length).toBe(3);
    await unmount();
  });

  it('opens album navigation with album artwork instead of track artwork', async () => {
    usePlayerStore.setState({
      current_item: {
        id: 1,
        track_id: 1,
        title: 'Copper Tide',
        artist: 'Juno Abara',
        album: 'Test Album',
        artwork_id: 42,
        album_artwork_id: 99,
      },
      tracks: [{
        id: 1,
        title: 'Copper Tide',
        artist: 'Juno Abara',
        album: 'Test Album',
        duration_ms: 1000,
        artwork_id: 42,
        album_artwork_id: 99,
      }],
    });

    const { container, unmount } = await mount(React.createElement(NowPlayingView));
    const albumButton = container.querySelector<HTMLButtonElement>('[aria-label="Show album Test Album"]');
    await act(async () => albumButton?.click());
    expect(usePlayerStore.getState().selectedAlbum?.artwork_id).toBe(99);
    await unmount();
  });

  it('contains no playback controls and collapsing preserves the underlying view and playback state', async () => {
    const { container, unmount } = await mount(React.createElement(NowPlayingView));
    expect(container.querySelectorAll('input[type="range"]')).toHaveLength(0);
    expect(container.querySelector('[aria-label="Pause playback"]')).toBeNull();
    expect(container.querySelector('[aria-label="Volume"]')).toBeNull();

    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Collapse Now Playing"]')?.click());
    expect(usePlayerStore.getState()).toMatchObject({
      activeView: 'library',
      playerExpanded: false,
      status: 'Paused',
      current_item: item(1, 'Copper Tide'),
    });
    await unmount();
  });

  it('keeps transport controls and sliders solely in the persistent player bar', async () => {
    const { container, unmount } = await mount(
      React.createElement(React.Fragment, null, React.createElement(PlayerBar), React.createElement(NowPlayingView)),
    );
    expect(container.querySelectorAll('input[type="range"]')).toHaveLength(2);
    expect(container.querySelector('[aria-label="Playback position"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="Volume"]')?.getAttribute('aria-valuetext')).toBe('80%');
    expect(container.querySelectorAll('[aria-label="Previous track"]')).toHaveLength(1);
    expect(container.querySelectorAll('[aria-label="Next track"]')).toHaveLength(1);
    await unmount();
  });

  it('plays an upcoming item and opens the queue from Edit queue', async () => {
    vi.mocked(api.playQueueItem).mockResolvedValue();
    const { container, unmount } = await mount(React.createElement(NowPlayingView));
    const play = container.querySelector<HTMLButtonElement>('[aria-label="Play Second by Juno Abara"]');
    await act(async () => play?.click());
    expect(api.playQueueItem).toHaveBeenCalledWith(2);

    const edit = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Edit queue'));
    await act(async () => edit?.click());
    expect(usePlayerStore.getState().queueOpen).toBe(true);
    await unmount();
  });

  it('shows an empty state when nothing is playing', async () => {
    usePlayerStore.setState({ current_item: null, up_next: [] });
    const { container, unmount } = await mount(React.createElement(NowPlayingView));
    expect(container.textContent).toContain('Nothing playing');
    expect(container.querySelector('svg[data-cover-seed]')).toBeNull();
    await unmount();
  });

  it('opens from the persistent player bar without changing playback', async () => {
    usePlayerStore.setState({ playerExpanded: false });
    const bar = await mount(React.createElement(PlayerBar));
    await act(async () => bar.container.querySelector<HTMLButtonElement>('[aria-label="Open Now Playing"]')?.click());
    expect(usePlayerStore.getState()).toMatchObject({ playerExpanded: true, activeView: 'library', status: 'Paused' });
    await bar.unmount();
  });

  it('hides the library header while expanded', async () => {
    usePlayerStore.setState({ playerExpanded: true });
    const header = await mount(React.createElement(Header));
    expect(header.container.querySelector('header')).toBeNull();
    await header.unmount();
  });
});
