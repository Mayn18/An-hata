import React, { useEffect, useState } from 'react';
import { Disc3, LoaderCircle, Music2, RotateCw, ChevronDown } from 'lucide-react';
import { api } from '../services/api';
import { usePlayerStore } from '../stores/playerStore';
import type { Album } from '../types';

const artworkTones = [
  'from-cyan-300/35 via-sky-800/30 to-slate-950/60',
  'from-rose-300/30 via-fuchsia-900/35 to-slate-950/70',
  'from-amber-200/30 via-orange-900/35 to-slate-950/70',
  'from-violet-300/35 via-indigo-900/35 to-slate-950/70',
  'from-emerald-200/25 via-teal-900/40 to-slate-950/70',
];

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
    void setSearchQuery(album.title);
    setActiveView('library');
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
      <div className="flex shrink-0 items-end justify-between px-7 pb-5 pt-7 sm:px-9 sm:pt-9">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-secondary/70">
            <span className="h-px w-5 bg-primary/60" />
            Collected records
          </div>
          <h2 className="text-[clamp(1.7rem,3vw,2.4rem)] font-semibold tracking-[-0.045em] text-ink">Albums</h2>
          <p className="mt-1.5 text-xs text-secondary/80">
            {albums ? `${albums.length.toLocaleString()} albums ${albums.length >= 200 ? 'loaded' : 'in your library'}` : 'Your music, in full'}
          </p>
        </div>
        {albums && albums.length > 0 && (
          <button
            type="button"
            onClick={() => setRequestId((id) => id + 1)}
            aria-label="Refresh albums"
            className="focus-ring mb-1 flex h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 text-xs text-secondary transition hover:bg-white/[0.07] hover:text-ink"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-7">
        {failed ? (
          <div className="glass-subtle flex min-h-56 flex-col items-center justify-center rounded-2xl p-8 text-center">
            <p className="text-sm font-medium text-ink">Albums couldn’t be loaded</p>
            <p role="alert" className="mt-2 max-w-md break-words text-xs text-red-300">{failed}</p>
            <button type="button" onClick={() => setRequestId((id) => id + 1)} className="focus-ring mt-4 rounded-lg border border-white/10 px-3 py-2 text-xs text-secondary hover:text-ink">
              Try again
            </button>
          </div>
        ) : albums === null ? (
          <div role="status" className="flex min-h-56 items-center justify-center gap-2 text-xs text-secondary">
            <LoaderCircle className="h-4 w-4 animate-spin text-primary" /> Gathering your albums…
          </div>
        ) : albums.length === 0 ? (
          <div className="glass-subtle flex min-h-64 flex-col items-center justify-center rounded-2xl px-6 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-primary/80">
              <Disc3 className="h-7 w-7" strokeWidth={1.4} />
            </div>
            <h3 className="text-sm font-semibold text-ink">Your album shelf is waiting</h3>
            <p className="mt-2 max-w-sm text-xs leading-5 text-secondary">
              Add a music folder and albums with tags will appear here.
            </p>
            {folders.length === 0 && (
              <button type="button" onClick={() => void addFolder()} disabled={!backendAvailable} className="focus-ring mt-5 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-background transition hover:brightness-105 disabled:opacity-40">
                Add music folder
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(158px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(176px,1fr))] sm:gap-4">
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => browseAlbum(album)}
                aria-label={`Browse ${album.title} by ${album.artist}, ${album.track_count} tracks`}
                className="focus-ring group min-w-0 rounded-2xl p-2.5 text-left transition duration-200 hover:-translate-y-0.5 hover:bg-white/[0.045] active:translate-y-0"
              >
                <div className={`relative mb-3 aspect-square overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br ${artworkTones[album.id % artworkTones.length]} shadow-lg shadow-black/15 transition duration-300 group-hover:shadow-xl`}>
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_10%,rgb(255_255_255/0.28),transparent_55%)]" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Disc3 className="h-[34%] w-[34%] text-white/65 drop-shadow-lg transition duration-300 group-hover:scale-105 group-hover:text-white/80" strokeWidth={1.1} />
                  </div>
                  <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/35 px-2 py-1 text-[9px] font-medium text-white/85 backdrop-blur-md">
                    <Music2 className="h-3 w-3" /> {album.track_count} {album.track_count === 1 ? 'track' : 'tracks'}
                  </span>
                </div>
                <p className="truncate px-1 text-[13px] font-semibold text-ink/95">{album.title}</p>
                <p className="mt-1 truncate px-1 text-[11px] text-secondary">{album.artist}{album.year ? ` · ${album.year}` : ''}</p>
              </button>
            ))}
            {hasMore && (
              <div className="col-span-full flex flex-col items-center gap-2 py-4">
                {loadMoreError && <p role="alert" className="text-xs text-red-300">{loadMoreError}</p>}
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="focus-ring inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-4 text-xs font-medium text-secondary transition hover:border-primary/25 hover:bg-primary/[0.07] hover:text-primary disabled:opacity-50"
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
