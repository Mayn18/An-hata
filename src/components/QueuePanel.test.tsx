// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { QueueDrawer } from './QueueDrawer';
import { usePlayerStore } from '../stores/playerStore';
import { api } from '../services/api';

vi.mock('../services/api', () => ({
  api: { reorderQueue: vi.fn(), clearQueue: vi.fn(), listAlbums: vi.fn() },
  isTauri: vi.fn(() => false),
  subscribe: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const queued = [
  { id: 21, track_id: 4, title: 'First', artist: 'June' },
  { id: 34, track_id: 8, title: 'Second', artist: 'Milo' },
];

const setCompact = (compact: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: compact,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
};

const mount = async (element: React.ReactElement) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
};

const press = (key: string, init: KeyboardEventInit = {}, target: EventTarget = window) =>
  act(async () => { target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init })); });

describe('queue panel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setCompact(false);
    usePlayerStore.setState({
      activeView: 'library',
      queueOpen: false,
      queueLoaded: true,
      queue_revision: 3,
      current_item: { id: 1, track_id: 1, title: 'Copper Tide', artist: 'Juno Abara' },
      up_next: queued,
      tracks: [],
      errorMessage: null,
    });
  });

  afterEach(() => { document.body.innerHTML = ''; });

  it('docks beside the main area in the wide layout and toggles with Q', async () => {
    const { container, unmount } = await mount(React.createElement(App));
    await act(async () => usePlayerStore.setState({ backendAvailable: true }));
    expect(container.querySelector('#queue-panel')).toBeNull();

    await press('q');
    const panel = container.querySelector('#queue-panel');
    expect(panel?.classList.contains('queue-docked')).toBe(true);
    expect(panel?.textContent).toContain('2 up next · saved until you quit');
    expect(panel?.textContent).toContain('Copper Tide');
    expect(container.querySelector('.app-shell')?.getAttribute('data-queue-docked')).toBe('true');

    await press('q');
    expect(container.querySelector('#queue-panel')).toBeNull();
    await unmount();
  });

  it('ignores Q while typing and closes with Escape', async () => {
    const { container, unmount } = await mount(React.createElement(App));
    usePlayerStore.setState({ backendAvailable: true, queueOpen: true });
    await act(async () => {});
    const input = document.createElement('input');
    document.body.appendChild(input);
    await press('q', {}, input);
    expect(usePlayerStore.getState().queueOpen).toBe(true);

    await press('Escape');
    expect(usePlayerStore.getState().queueOpen).toBe(false);
    expect(container.querySelector('#queue-panel')).toBeNull();
    await unmount();
  });

  it('uses the glass overlay with a back button in the compact layout', async () => {
    setCompact(true);
    const { container, unmount } = await mount(React.createElement(App));
    usePlayerStore.setState({ backendAvailable: true, queueOpen: true });
    await act(async () => {});
    const panel = container.querySelector('#queue-panel');
    expect(panel?.classList.contains('queue-popover')).toBe(true);
    expect(container.querySelector('.app-shell')?.getAttribute('data-queue-docked')).toBeNull();
    const back = container.querySelector<HTMLButtonElement>('[aria-label="Back"]');
    await act(async () => back?.click());
    expect(usePlayerStore.getState().queueOpen).toBe(false);
    await unmount();
  });

  it('reorders the focused row with Alt + arrow keys', async () => {
    vi.mocked(api.reorderQueue).mockResolvedValue();
    const { container, unmount } = await mount(React.createElement(QueueDrawer, { id: 'queue-panel', onClose: vi.fn(), variant: 'docked' }));
    const rows = container.querySelectorAll('li');
    await press('ArrowUp', { altKey: true }, rows[1]);
    expect(api.reorderQueue).toHaveBeenCalledWith([34, 21], 3);
    await press('ArrowDown', { altKey: true }, rows[0]);
    expect(api.reorderQueue).toHaveBeenLastCalledWith([34, 21], 3);
    await press('ArrowUp', {}, rows[1]);
    expect(api.reorderQueue).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('Alt + ↑ ↓ to reorder');
    await unmount();
  });
});
