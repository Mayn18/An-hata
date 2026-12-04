import React, { useMemo } from 'react';
import { coverFor } from '../lib/cover';

interface CoverProps {
  /** Output of `coverSeed(...)`. */
  seed: string;
  className?: string;
}

/**
 * Generated album cover. It fills its parent, so the parent sets the size, the corner radius and
 * `overflow-hidden`. It is decorative; the surrounding text names the album.
 */
export const Cover: React.FC<CoverProps> = ({ seed, className }) => {
  const spec = useMemo(() => coverFor(seed), [seed]);
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className={`block h-full w-full ${className ?? ''}`}
      data-cover-seed={seed}
    >
      <rect width="100" height="100" fill={spec.base} />
      {spec.circles.map((circle, index) => (
        <circle key={index} cx={circle.cx * 100} cy={circle.cy * 100} r={circle.r * 100} fill={circle.fill} />
      ))}
    </svg>
  );
};
