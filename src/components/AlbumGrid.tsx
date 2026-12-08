import React, { useEffect, useState } from 'react';
import { Disc3, LoaderCircle, RotateCw, ChevronDown } from 'lucide-react';
import { api } from '../services/api';
import { updateWithViewTransition } from '../services/viewTransition';
import { Cover } from './Cover';
import { coverSeed } from '../lib/cover';
import { usePlayerStore } from '../stores/playerStore';
import type { Album } from '../types';

export const AlbumGrid: React.FC = () => {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [requestId, setRequestId] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const openAlbum = usePlayerStore((s) => s.openAlbum);
  const lastScan = usePlayerStore((s) => s.lastScan);
  const addFolder = usePlayerStore((s) => s.addFolder);
  const folders = usePlayerStore((s) => s.folders);
  const backendAvailable = usePlayerStore((s) => s.backendAvailable);

  useEffect(() => {
    let alive = true;
    setAlbums(null);
    setFailed(null);
    api.listAlbums()
      .then((result) => {
        if (alive) {
          setAlbums(result);
          setHasMore(result.length === 200);
        }
      })
      .catch((error: unknown) => {
        if (alive) setFailed(String(error));
      });
    return () => {
      alive = false;
    };
  }, [requestId, lastScan]);

  const browseAlbum = (album: Album) => {
    updateWithViewTransition(() => openAlbum({
      title: album.title,
      artist: album.artist,
      year: album.year,
      track_count: album.track_count,
      artwork_id: album.artwork_id,
    }));
  };

  const loadMore = async () => {
    if (!albums || loadingMore) return;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const nextPage = await api.listAlbums(200, albums.length);
      setAlbums((current) => current ? [...current, ...nextPage] : nextPage);
      setHasMore(nextPage.length === 200);
    } catch (error) {
      setLoadMoreError(String(error));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex shrink-0 items-end justify-between gap-5 px-6 pb-3 pt-1.5">
        <div>
          <h2 className="view-title text-[32px] leading-[38px] text-ink">
            Albums
            {albums && (
              <span className="ml-2 font-sans text-[14px] font-medium text-secondary">
                · {albums.length.toLocaleString()} {hasMore ? 'loaded albums' : 'albums'}
              </span>
            )}
          </h2>
          {!albums && <p className="mt-0.5 text-[12px] text-secondary">Your music, in full</p>}
        </div>
        {albums && albums.length > 0 && (
          <button
            type="button"
            onClick={() => setRequestId((id) => id + 1)}
            aria-label="Refresh albums"
            className="focus-ring motion-control mb-1 flex h-9 items-center gap-2 rounded-button border border-strong bg-surface px-3 text-xs text-secondary hover:border-accent hover:bg-hover hover:text-ink active:scale-[0.98]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">
        {failed ? (
          <div className="flex min-h-56 flex-col items-center justify-center py-12 text-center">
            <p className="text-base font-medium text-ink">Albums couldn’t be loaded</p>
            <p role="alert" className="mt-2 max-w-md break-words text-xs text-danger">{failed}</p>
            <button type="button" onClick={() => setRequestId((id) => id + 1)} className="focus-ring mt-4 px-3 py-2 text-xs text-secondary underline underline-offset-4 hover:text-ink">
              Try again
            </button>
          </div>
        ) : albums === null ? (
          <div role="status" aria-label="Loading albums" className="grid grid-cols-[repeat(auto-fill,194px)] gap-x-5 gap-y-[18px] pt-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex h-[258px] w-[194px] flex-col">
                <span className="skeleton-block h-[194px] w-[194px] rounded-scale-l" />
                <span className="skeleton-block mt-3 h-3 w-3/4 rounded-sm" />
                <span className="skeleton-block mt-2 h-3 w-full rounded-sm" />
              </div>
            ))}
          </div>
        ) : albums.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <Disc3 className="mb-5 h-9 w-9 text-secondary/60" strokeWidth={1.2} />
            <h3 className="text-base font-medium text-ink">No albums yet</h3>
            <p className="mt-2 max-w-sm text-xs leading-5 text-secondary">
              Add a music folder and your albums will appear here.
            </p>
            {folders.length === 0 && (
              <button type="button" onClick={() => void addFolder()} disabled={!backendAvailable} className="focus-ring motion-control mt-5 rounded-button bg-accent px-4 py-2.5 text-xs font-semibold text-onAccent hover:brightness-105 active:scale-[0.98] disabled:opacity-40">
                Add music folder
              </button>
            )}
          </div>
        ) : (
          <div>
            <div className="grid grid-cols-[repeat(auto-fill,194px)] gap-x-5 gap-y-[18px]">
              {albums.map((album) => (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => browseAlbum(album)}
                  aria-label={`Browse ${album.title} by ${album.artist}, ${album.track_count} tracks`}
                  className="focus-ring motion-control group flex h-[258px] w-[194px] flex-col overflow-hidden rounded-scale-l text-left active:scale-[0.99]"
                >
                  <span aria-hidden="true" className="now-playing-art block h-[194px] w-[194px] shrink-0 overflow-hidden rounded-scale-l transition-transform group-hover:scale-[1.015]">
                    <Cover seed={coverSeed(album.title, album.artist)} artworkId={album.artwork_id} />
                  </span>
                  <span className="mt-2 block w-full truncate text-[14px] font-bold leading-5 text-ink">{album.title}</span>
                  <span className="mt-0.5 block w-full truncate text-[12px] leading-[18px] text-secondary">
                    {album.artist}{album.year ? ` ${album.year}` : ''} · {album.track_count.toLocaleString()} tracks
                  </span>
                </button>
              ))}
            </div>
            {hasMore && (
              <div className="flex flex-col items-center gap-2 py-4">
                {loadMoreError && <p role="alert" className="text-xs text-danger">{loadMoreError}</p>}
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="focus-ring motion-control inline-flex h-10 items-center gap-2 px-4 text-xs font-medium text-secondary hover:text-primary active:scale-[0.98] disabled:opacity-50"
                >
                  {loadingMore ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  {loadingMore ? 'Loading albums…' : 'Load more albums'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
