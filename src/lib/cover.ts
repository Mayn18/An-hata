/**
 * Deterministic album artwork.
 *
 * The Figma archive does not contain album artwork or a generation algorithm: its 27 cover SVGs are
 * 6 sample compositions (a rounded square with four circles) repeated across three frames. This module
 * reproduces that composition and uses the six archived palettes, choosing between them and a few
 * layout variants from a stable hash of the album name. It remains the deterministic fallback when
 * local embedded or cached artwork is absent or cannot be decoded.
 */

export interface CoverPalette {
  base: string;
  b1: string;
  b2: string;
  b3: string;
  b4: string;
}

export interface CoverCircle {
  cx: number;
  cy: number;
  r: number;
  fill: string;
}

export interface CoverSpec {
  base: string;
  circles: CoverCircle[];
}

/** Colours read directly from design/figma-archive/assets/covers (base, b1..b4). */
export const COVER_PALETTES: readonly CoverPalette[] = [
  { base: '#91B7FE', b1: '#E2D1FF', b2: '#0988A1', b3: '#EBF2FE', b4: '#132341' },
  { base: '#9FC769', b1: '#96F0CE', b2: '#9C7305', b3: '#ECF6E1', b4: '#1B2905' },
  { base: '#FF9689', b1: '#FFD2A2', b2: '#B45191', b3: '#FEEEEB', b4: '#3C1713' },
  { base: '#36CAF1', b1: '#C7DCFE', b2: '#088F77', b3: '#DEF7FF', b4: '#002934' },
  { base: '#47D2AE', b1: '#8CECFF', b2: '#628900', b3: '#DFF9EF', b4: '#002C21' },
  { base: '#E8AA4E', b1: '#D8E396', b2: '#C35141', b3: '#FEEFDC', b4: '#341F00' },
];

/** Circle geometry of the archived 26px cover, as fractions of the cover size. */
const BASE_LAYOUT = [
  { key: 'b1', cx: 0.76875, cy: 0.74375, r: 0.40625 },
  { key: 'b2', cx: 0.1375, cy: 0.1125, r: 0.3 },
  { key: 'b3', cx: 0.80625, cy: 0.21875, r: 0.10625 },
  { key: 'b4', cx: 0.20625, cy: 0.80625, r: 0.06875 },
] as const;

/** 32-bit FNV-1a. Stable across platforms and releases, which keeps covers from changing. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function normalise(value: string | null | undefined): string {
  return (value ?? '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

const UNKNOWN_ALBUM = new Set(['', 'unknown album', '<unknown>']);

/**
 * The seed for a track's cover. Albums are keyed by title alone so a track, its album card and the
 * player bar always agree even when track artist and album artist differ. Tracks without a real album
 * fall back to the artist, then the title.
 */
export function coverSeed(album: string | null | undefined, artist?: string | null, title?: string | null): string {
  const albumKey = normalise(album);
  if (!UNKNOWN_ALBUM.has(albumKey)) return `album:${albumKey}`;
  const artistKey = normalise(artist);
  if (artistKey) return `artist:${artistKey}`;
  return `title:${normalise(title)}`;
}

const round = (value: number) => Math.round(value * 10000) / 10000;

/** Returns the colours and circle geometry (0–1 coordinates) for a seed. */
export function coverFor(seed: string): CoverSpec {
  const hash = hashString(seed);
  const palette = COVER_PALETTES[hash % COVER_PALETTES.length];
  // Independent bits for the layout so palette and layout vary independently.
  const layoutBits = hashString(`${seed}#layout`);
  const flipX = (layoutBits & 1) === 1;
  const flipY = (layoutBits & 2) === 2;
  const swapLarge = (layoutBits & 4) === 4;

  const circles = BASE_LAYOUT.map((circle) => {
    let fill = palette[circle.key];
    if (swapLarge && circle.key === 'b1') fill = palette.b2;
    else if (swapLarge && circle.key === 'b2') fill = palette.b1;
    return {
      cx: round(flipX ? 1 - circle.cx : circle.cx),
      cy: round(flipY ? 1 - circle.cy : circle.cy),
      r: circle.r,
      fill,
    };
  });

  return { base: palette.base, circles };
}

/**
 * Seed for a queue item. Queue items carry no album, so the track is looked up in the loaded library
 * to keep its cover identical to its row; unmatched items fall back to artist, then title.
 */
export function queueItemCoverSeed(
  item: { track_id: number; title: string; artist: string; album?: string } | null | undefined,
  tracks: ReadonlyArray<{ id: number; album: string }>,
): string {
  if (!item) return coverSeed('', '', '');
  if (item.album) return coverSeed(item.album, item.artist, item.title);
  const track = tracks.find((candidate) => candidate.id === item.track_id);
  return coverSeed(track?.album, item.artist, item.title);
}

/** Resolves queue artwork from the refreshed library track if its queue snapshot is stale. */
export function queueItemArtworkId(
  item: { track_id: number; artwork_id?: number | null } | null | undefined,
  tracks: ReadonlyArray<{ id: number; artwork_id?: number | null }>,
): number | null {
  if (!item) return null;
  const libraryTrack = tracks.find((track) => track.id === item.track_id);
  if (libraryTrack) return libraryTrack.artwork_id ?? null;
  return item.artwork_id ?? null;
}

/** Resolves queue album artwork from fresher library data before falling back to the snapshot. */
export function queueItemAlbumArtworkId(
  item: { track_id: number; album_artwork_id?: number | null } | null | undefined,
  tracks: ReadonlyArray<{ id: number; album_artwork_id?: number | null }>,
): number | null {
  if (!item) return null;
  const libraryTrack = tracks.find((track) => track.id === item.track_id);
  if (libraryTrack) return libraryTrack.album_artwork_id ?? null;
  return item.album_artwork_id ?? null;
}
