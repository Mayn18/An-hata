import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, isTauri } from '../services/api';
import { coverFor } from '../lib/cover';

interface CoverProps {
  /** Output of `coverSeed(...)`. */
  seed: string;
  artworkId?: number | null;
  className?: string;
}

const artworkRequests = new Map<number, Promise<string | null>>();
const invalidArtworkIds = new Set<number>();
const MAX_CACHED_ARTWORKS = 16;

function requestArtwork(artworkId: number): Promise<string | null> {
  if (invalidArtworkIds.has(artworkId)) return Promise.resolve(null);
  const cached = artworkRequests.get(artworkId);
  if (cached) {
    artworkRequests.delete(artworkId);
    artworkRequests.set(artworkId, cached);
    return cached;
  }

  let request: Promise<string | null>;
  request = api.getArtwork(artworkId).then((src) => {
    if (src === null && artworkRequests.get(artworkId) === request) {
      artworkRequests.delete(artworkId);
    }
    return src;
  }).catch((error: unknown) => {
    if (artworkRequests.get(artworkId) === request) {
      artworkRequests.delete(artworkId);
    }
    console.warn(`Could not load artwork ${artworkId}:`, error);
    return null;
  });
  artworkRequests.set(artworkId, request);
  if (artworkRequests.size > MAX_CACHED_ARTWORKS) {
    const oldestId = artworkRequests.keys().next().value;
    if (oldestId !== undefined) artworkRequests.delete(oldestId);
  }
  return request;
}

/**
 * Real artwork is loaded from the local cache when available; the generated cover remains visible
 * until the image decodes and is also used if the reference is missing or invalid.
 */
export const Cover: React.FC<CoverProps> = ({ seed, artworkId, className }) => {
  const spec = useMemo(() => coverFor(seed), [seed]);
  const coverRef = useRef<HTMLSpanElement>(null);
  const [image, setImage] = useState<{ id: number; src: string; loaded: boolean } | null>(null);
  const [visibleArtworkId, setVisibleArtworkId] = useState<number | null>(null);

  useEffect(() => {
    setVisibleArtworkId(null);
    if (artworkId == null || !isTauri()) return;

    if (typeof IntersectionObserver === 'undefined') {
      setVisibleArtworkId(artworkId);
      return;
    }

    const element = coverRef.current;
    if (!element) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisibleArtworkId(artworkId);
        observer.disconnect();
      }
    }, { rootMargin: '128px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [artworkId]);

  useEffect(() => {
    let active = true;
    setImage(null);
    if (artworkId == null || visibleArtworkId !== artworkId || !isTauri()) {
      return () => { active = false; };
    }
    void requestArtwork(artworkId).then((src) => {
      if (active && src) setImage({ id: artworkId, src, loaded: false });
    });
    return () => { active = false; };
  }, [artworkId, visibleArtworkId]);

  const activeImage = image && image.id === artworkId ? image : null;
  const showImage = Boolean(activeImage?.loaded);
  return (
    <span ref={coverRef} className={`relative block h-full w-full ${className ?? ''}`}>
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
        className={`absolute inset-0 block h-full w-full ${showImage ? 'opacity-0' : 'opacity-100'}`}
        data-cover-seed={seed}
      >
        <rect width="100" height="100" fill={spec.base} />
        {spec.circles.map((circle, index) => (
          <circle key={index} cx={circle.cx * 100} cy={circle.cy * 100} r={circle.r * 100} fill={circle.fill} />
        ))}
      </svg>
      {activeImage && (
        <img
          aria-hidden="true"
          alt=""
          src={activeImage.src}
          loading="lazy"
          className={`absolute inset-0 h-full w-full object-cover ${showImage ? 'opacity-100' : 'opacity-0'}`}
          onLoad={() => setImage((current) => current?.id === activeImage.id ? { ...current, loaded: true } : current)}
          onError={() => {
            invalidArtworkIds.add(activeImage.id);
            setImage((current) => current?.id === activeImage.id ? null : current);
          }}
        />
      )}
    </span>
  );
};
