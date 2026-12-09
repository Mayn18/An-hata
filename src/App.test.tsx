// @vitest-environment happy-dom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

const { mockInit, mockDismissError, mockErrorMessage } = vi.hoisted(() => ({
  mockInit: vi.fn(),
  mockDismissError: vi.fn(),
  mockErrorMessage: { value: null as string | null },
}));

type ThemeValue = 'obsidian' | 'parchment' | 'midnight';
type AppStoreState = {
  init: () => Promise<() => void>;
  activeView: 'settings';
  playerExpanded: boolean;
  errorMessage: string | null;
  dismissError: () => void;
  selectedPlaylistId: null;
};

vi.mock('./stores/playerStore', () => ({
  usePlayerStore: (selector: (state: AppStoreState) => unknown) => selector({
    init: () => mockInit(),
    activeView: 'settings',
    playerExpanded: false,
    errorMessage: mockErrorMessage.value,
    dismissError: mockDismissError,
    selectedPlaylistId: null,
  }),
}));

vi.mock('./components/Sidebar', () => ({ Sidebar: () => null }));
vi.mock('./components/Header', () => ({ Header: () => null }));
vi.mock('./components/TrackList', () => ({ TrackList: () => null }));
vi.mock('./components/PlayerBar', () => ({ PlayerBar: () => null }));
vi.mock('./components/AlbumGrid', () => ({ AlbumGrid: () => null }));
vi.mock('./components/PlaylistView', () => ({ PlaylistView: () => null }));
vi.mock('./components/SettingsView', () => ({
  SettingsView: ({ theme, onThemeChange }: { theme: ThemeValue; onThemeChange: (theme: ThemeValue) => void }) => (
    <button type="button" aria-label="Switch to Midnight" onClick={() => onThemeChange('midnight')}>
      {theme}
    </button>
  ),
}));

describe('App theme persistence', () => {
  let host: HTMLDivElement;
  let root: Root;
  const storage = new Map<string, string>();
  const localStorageMock = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, String(value)),
    removeItem: (key: string) => storage.delete(key),
    clear: () => storage.clear(),
  };

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', localStorageMock);
    mockInit.mockReset().mockImplementation(() => Promise.resolve(() => {}));
    mockDismissError.mockReset();
    mockErrorMessage.value = null;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    document.documentElement.removeAttribute('data-theme');
    storage.clear();
    vi.unstubAllGlobals();
  });

  const renderApp = async () => {
    await act(async () => root.render(<App />));
  };

  it('uses Obsidian when no saved theme exists', async () => {
    await renderApp();

    expect(document.documentElement.dataset.theme).toBe('obsidian');
    expect(localStorageMock.getItem('anahata-theme')).toBe('obsidian');
  });

  it.each([
    ['obsidian', 'obsidian'],
    ['parchment', 'parchment'],
    ['midnight', 'midnight'],
    ['light', 'parchment'],
    ['unsupported', 'obsidian'],
  ] as const)('restores %s as %s', async (savedTheme, expectedTheme) => {
    localStorageMock.setItem('anahata-theme', savedTheme);

    await renderApp();

    expect(document.documentElement.dataset.theme).toBe(expectedTheme);
    expect(localStorageMock.getItem('anahata-theme')).toBe(expectedTheme);
  });

  it('persists theme changes to the document and local storage', async () => {
    localStorageMock.setItem('anahata-theme', 'obsidian');
    await renderApp();

    await act(async () => {
      host.querySelector<HTMLButtonElement>('[aria-label="Switch to Midnight"]')?.click();
    });

    expect(document.documentElement.dataset.theme).toBe('midnight');
    expect(host.firstElementChild?.getAttribute('data-theme')).toBe('midnight');
    expect(localStorageMock.getItem('anahata-theme')).toBe('midnight');
  });

  it('displays backend errors accessibly and lets the user dismiss them', () => {
    mockErrorMessage.value = 'Audio device unavailable';
    const { rerender } = render(<App />);

    expect(screen.getByRole('alert').textContent).toContain('Audio device unavailable');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(mockDismissError).toHaveBeenCalledOnce();

    mockErrorMessage.value = null;
    rerender(<App />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
