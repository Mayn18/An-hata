import React from 'react';
import { X } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

/** Transient confirmation above the player bar. One toast at a time; a new one replaces the last. */
export const ToastHost: React.FC = () => {
  const toast = usePlayerStore((s) => s.toast);
  const dismissToast = usePlayerStore((s) => s.dismissToast);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none absolute bottom-[116px] right-4 z-40 w-[440px] max-w-[calc(100%-2rem)]">
      {toast && (
        <div key={toast.id} className="glass-raised glass-toast pointer-events-auto flex min-h-[54px] items-center gap-3 rounded-scale-l px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold text-ink">{toast.title}</p>
            {toast.detail && <p className="mt-0.5 text-[12px] leading-4 text-secondary">{toast.detail}</p>}
          </div>
          <button type="button" onClick={dismissToast} aria-label="Dismiss notification" className="focus-ring motion-control flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
