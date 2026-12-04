// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NowPlayingView } from './NowPlayingView';
import { Sidebar } from './Sidebar';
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
      activeView: 'nowplaying',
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

  it('is reachable from the sidebar and hides the library header', async () => {
    usePlayerStore.setState({ activeView: 'library' });
    const sidebar = await mount(React.createElement(Sidebar));
    const nav = sidebar.container.querySelector<HTMLButtonElement>('button[aria-label="Now Playing"]');
    expect(nav).not.toBeNull();
    await act(async () => nav?.click());
    expect(usePlayerStore.getState().activeView).toBe('nowplaying');
    await sidebar.unmount();

    const header = await mount(React.createElement(Header));
    expect(header.container.querySelector('header')).toBeNull();
    await header.unmount();
  });
});
