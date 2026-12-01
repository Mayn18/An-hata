import React, { useEffect, useState } from 'react';
import { Disc3, LoaderCircle, RotateCw, ChevronDown } from 'lucide-react';
import { api } from '../services/api';
import { updateWithViewTransition } from '../services/viewTransition';
import { usePlayerStore } from '../stores/playerStore';
import type { Album } from '../types';

export const AlbumGrid: React.FC = () => {
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [requestId, setRequestId] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const setSearchQuery = usePlayerStore((s) => s.setSearchQuery);
  const setActiveView = usePlayerStore((s) => s.setActiveView);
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
  }, [requestId]);

  const browseAlbum = (album: Album) => {
    updateWithViewTransition(() => {
      void setSearchQuery(album.title);
      setActiveView('library');
    });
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
      <div className="flex shrink-0 items-end justify-between gap-5 px-8 pb-6 pt-4">
        <div>
          <h2 className="view-title text-[34px] leading-tight text-ink">Albums</h2>
          <p className="mt-2 text-[12px] text-secondary">
            {albums ? `${albums.length.toLocaleString()} albums ${albums.length >= 200 ? 'loaded' : 'in your library'}` : 'Your music, in full'}
          </p>
        </div>
        {albums && albums.length > 0 && (
          <button
            type="button"
            onClick={() => setRequestId((id) => id + 1)}
            aria-label="Refresh albums"
            className="focus-ring motion-control mb-1 flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-3 text-xs text-secondary hover:bg-white/[0.07] hover:text-ink active:scale-[0.98]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-8 pb-5">
        {failed ? (
          <div className="flex min-h-56 flex-col items-center justify-center py-12 text-center">
            <p className="text-base font-medium text-ink">Albums couldn’t be loaded</p>
            <p role="alert" className="mt-2 max-w-md break-words text-xs text-danger">{failed}</p>
            <button type="button" onClick={() => setRequestId((id) => id + 1)} className="focus-ring mt-4 px-3 py-2 text-xs text-secondary underline underline-offset-4 hover:text-ink">
              Try again
            </button>
          </div>
        ) : albums === null ? (
          <div role="status" aria-label="Loading albums" className="space-y-1 pt-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="grid grid-cols-[3rem_minmax(0,1fr)_minmax(0,30%)_6rem_6rem] items-center gap-3 border-b border-border/10 py-3">
                <span className="skeleton-block h-5 w-5 justify-self-center rounded-full" />
                <span className="skeleton-block h-3 w-3/5 rounded-sm" />
                <span className="skeleton-block h-3 w-2/3 rounded-sm" />
                <span className="skeleton-block h-3 w-8 rounded-sm" />
                <span className="skeleton-block h-3 w-6 justify-self-end rounded-sm" />
              </div>
            ))}
          </div>
        ) : albums.length === 0 ? (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 text-center">
            <Disc3 className="mb-5 h-9 w-9 text-secondary/60" strokeWidth={1.2} />
            <h3 className="text-base font-medium text-ink">Your album library is empty</h3>
            <p className="mt-2 max-w-sm text-xs leading-5 text-secondary">
              Add a music folder and albums with tags will appear here.
            </p>
            {folders.length === 0 && (
              <button type="button" onClick={() => void addFolder()} disabled={!backendAvailable} className="focus-ring motion-control mt-5 rounded-lg bg-primary px-4 py-2.5 text-xs font-semibold text-background hover:brightness-105 active:scale-[0.98] disabled:opacity-40">
                Add music folder
              </button>
            )}
          </div>
        ) : (
          <div className="min-w-0 overflow-auto">
            <table className="w-full min-w-[620px] border-separate border-spacing-0 text-left">
              <thead className="sticky top-0 z-[1] bg-background/95 text-[10px] font-semibold uppercase tracking-[0.12em] text-secondary/75">
                <tr>
                  <th scope="col" className="w-12 border-b border-border/15 py-3" />
                  <th scope="col" className="border-b border-border/15 px-3 py-3 font-medium">Album</th>
                  <th scope="col" className="w-[30%] border-b border-border/15 px-3 py-3 font-medium">Artist</th>
                  <th scope="col" className="w-24 border-b border-border/15 px-3 py-3 font-medium">Year</th>
                  <th scope="col" className="w-24 border-b border-border/15 px-3 py-3 text-right font-medium">Tracks</th>
                </tr>
              </thead>
              <tbody>
                {albums.map((album) => (
                  <tr key={album.id} className="motion-row group hover:bg-white/[0.035]">
                    <td className="border-b border-border/10 py-2.5 pl-3">
                      <Disc3 className="motion-control h-5 w-5 text-secondary/50 group-hover:text-primary/80" strokeWidth={1.4} />
                    </td>
                    <td className="max-w-0 border-b border-border/10 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => browseAlbum(album)}
                        aria-label={`Browse ${album.title} by ${album.artist}, ${album.track_count} tracks`}
                        className="focus-ring motion-control block max-w-full truncate text-left text-[13px] font-medium text-ink/95 hover:text-primary active:scale-[0.99]"
                      >
                        {album.title}
                      </button>
                    </td>
                    <td className="max-w-0 truncate border-b border-border/10 px-3 py-2.5 text-[13px] text-secondary">{album.artist}</td>
                    <td className="border-b border-border/10 px-3 py-2.5 text-[12px] tabular-nums text-secondary">{album.year ?? '—'}</td>
                    <td className="border-b border-border/10 px-3 py-2.5 text-right text-[12px] tabular-nums text-secondary">{album.track_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
