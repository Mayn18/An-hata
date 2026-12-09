import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Cover } from '../components/Cover';
import {
  COVER_PALETTES,
  coverFor,
  coverSeed,
  hashString,
  queueItemAlbumArtworkId,
  queueItemArtworkId,
  queueItemCoverSeed,
} from './cover';

describe('cover generation', () => {
  it('hashes strings to stable values', () => {
    expect(hashString('')).toBe(0x811c9dc5);
    expect(hashString('a')).toBe(0xe40c292c);
  });

  it('is deterministic for a seed', () => {
    expect(coverFor('album:copper tide')).toEqual(coverFor('album:copper tide'));
  });

  it('keys covers by album, ignoring case, spacing and the track', () => {
    expect(coverSeed('  Copper   Tide ', 'A')).toBe(coverSeed('copper tide', 'B', 'Other'));
  });

  it('falls back to artist then title for unknown albums', () => {
    expect(coverSeed('Unknown Album', 'Juno Abara', 'Song')).toBe('artist:juno abara');
    expect(coverSeed('', '', 'Song')).toBe('title:song');
    expect(coverSeed(null, undefined, 'Song')).toBe('title:song');
  });

  it('uses every archived palette and several layouts across many albums', () => {
    const bases = new Set<string>();
    const layouts = new Set<string>();
    for (let index = 0; index < 400; index += 1) {
      const spec = coverFor(coverSeed(`Album ${index}`));
      bases.add(spec.base);
      layouts.add(spec.circles.map((circle) => `${circle.cx},${circle.cy}`).join('|'));
    }
    expect(bases.size).toBe(COVER_PALETTES.length);
    expect(layouts.size).toBeGreaterThanOrEqual(4);
  });

  it('only produces palette colours and in-bounds circle centres', () => {
    const allowed = new Set(COVER_PALETTES.flatMap((palette) => Object.values(palette)));
    for (let index = 0; index < 100; index += 1) {
      const spec = coverFor(`seed-${index}`);
      expect(allowed.has(spec.base)).toBe(true);
      expect(spec.circles).toHaveLength(4);
      for (const circle of spec.circles) {
        expect(allowed.has(circle.fill)).toBe(true);
        expect(circle.cx).toBeGreaterThan(0);
        expect(circle.cx).toBeLessThan(1);
        expect(circle.cy).toBeGreaterThan(0);
        expect(circle.cy).toBeLessThan(1);
      }
    }
  });

  it('renders a decorative svg', () => {
    const html = renderToStaticMarkup(React.createElement(Cover, { seed: 'album:x' }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('<circle');
  });

  it('matches a queue item to its library album, with an artist/title fallback', () => {
    const tracks = [{ id: 7, album: 'Copper Tide' }];
    const item = { track_id: 7, title: 'Song', artist: 'Juno' };
    expect(queueItemCoverSeed(item, tracks)).toBe(coverSeed('copper tide'));
    expect(queueItemCoverSeed({ ...item, track_id: 8 }, tracks)).toBe('artist:juno');
    expect(queueItemCoverSeed(null, tracks)).toBe('title:');
  });

  it('prefers refreshed library artwork over stale queue snapshots', () => {
    const item = { track_id: 7, artwork_id: 43 };
    const tracks = [{ id: 7, artwork_id: 42 }];

    expect(queueItemArtworkId(item, tracks)).toBe(42);
    expect(queueItemArtworkId({ ...item, artwork_id: null }, [{ id: 7, artwork_id: null }])).toBeNull();
    expect(queueItemArtworkId(null, tracks)).toBeNull();
  });

  it('preserves separate album artwork for queue album navigation', () => {
    const item = { track_id: 7, album_artwork_id: 91 };
    const staleTracks = [{ id: 7, album_artwork_id: 92 }];
    expect(queueItemAlbumArtworkId(item, staleTracks)).toBe(92);

    expect(queueItemAlbumArtworkId(item, [])).toBe(91);
    expect(queueItemAlbumArtworkId(null, staleTracks)).toBeNull();
  });
});
