// @vitest-environment happy-dom
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Cover } from './Cover';

const { getArtwork, inTauri } = vi.hoisted(() => ({
  getArtwork: vi.fn(),
  inTauri: vi.fn(() => true),
}));

vi.mock('../services/api', () => ({
  api: { getArtwork },
  isTauri: inTauri,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mount = async (element: React.ReactElement) => {
  const container = document.createElement('div');
  const root = createRoot(container);
  await act(async () => root.render(element));
  await act(async () => { await Promise.resolve(); });
  return {
    container,
    unmount: () => act(async () => root.unmount()),
  };
};

describe('shared artwork cover', () => {
  beforeEach(() => {
    getArtwork.mockReset();
    inTauri.mockReturnValue(true);
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private readonly callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      disconnect() {}
    });
  });

  it('keeps generated artwork when a referenced image is missing', async () => {
    getArtwork.mockResolvedValue(null);
    const { container, unmount } = await mount(<Cover seed="album:missing" artworkId={801} />);

    expect(getArtwork).toHaveBeenCalledWith(801);
    expect(container.querySelector('svg[data-cover-seed="album:missing"]')).not.toBeNull();
    expect(container.querySelector('img')).toBeNull();
    await unmount();
  });

  it('shows local artwork only after it loads and falls back on decode failure', async () => {
    getArtwork.mockResolvedValue('anahata-art://fixture/decode-error.png');
    const { container, unmount } = await mount(<Cover seed="album:decode-error" artworkId={802} />);
    const image = container.querySelector('img');

    expect(image).not.toBeNull();
    expect(image?.className).toContain('opacity-0');
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('opacity-100');

    await act(async () => image?.dispatchEvent(new Event('error')));

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('opacity-100');
    await unmount();
  });

  it('displays the real image after it has loaded', async () => {
    getArtwork.mockResolvedValue('anahata-art://fixture/loaded.png');
    const { container, unmount } = await mount(<Cover seed="album:loaded" artworkId={804} />);
    const image = container.querySelector('img');

    await act(async () => image?.dispatchEvent(new Event('load')));

    expect(image?.className).toContain('opacity-100');
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('opacity-0');
    await unmount();
  });

  it('reuses one artwork request across cover instances for the same album', async () => {
    getArtwork.mockResolvedValue('anahata-art://fixture/shared.png');
    const { container, unmount } = await mount(
      <>
        <Cover seed="album:shared" artworkId={803} />
        <Cover seed="album:shared" artworkId={803} />
      </>,
    );

    expect(getArtwork).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('img')).toHaveLength(2);
    await unmount();
  });
});
