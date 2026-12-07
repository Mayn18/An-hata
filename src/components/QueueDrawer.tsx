import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronUp, Disc3, GripVertical, Play, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { Cover } from './Cover';
import { queueItemArtworkId, queueItemCoverSeed } from '../lib/cover';
import { usePlayerStore } from '../stores/playerStore';

interface QueueDrawerProps {
  id: string;
  onClose: () => void;
  /** `docked` is the solid 320 px side panel; `overlay` is the glass panel used in the compact layout. */
  variant?: 'docked' | 'overlay';
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ id, onClose, variant = 'overlay' }) => {
  const currentItem = usePlayerStore((state) => state.current_item);
  const upNext = usePlayerStore((state) => state.up_next);
  const queueRevision = usePlayerStore((state) => state.queue_revision);
  const queueLoaded = usePlayerStore((state) => state.queueLoaded);
  const tracks = usePlayerStore((state) => state.tracks);
  const playQueueItem = usePlayerStore((state) => state.playQueueItem);
  const removeQueueItem = usePlayerStore((state) => state.removeQueueItem);
  const clearQueue = usePlayerStore((state) => state.clearQueue);
  const reorderQueue = usePlayerStore((state) => state.reorderQueue);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [confirmingClear, setConfirmingClear] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    headingRef.current?.focus();
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      // Marks the key as handled so Escape-as-back elsewhere does not also fire.
      event.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const commitOrder = (itemIds: number[]) => {
    void reorderQueue(itemIds, queueRevision);
  };

  const moveItem = (itemId: number, offset: number) => {
    const itemIds = upNext.map((item) => item.id);
    const from = itemIds.indexOf(itemId);
    const to = from + offset;
    if (from < 0 || to < 0 || to >= itemIds.length) return;
    [itemIds[from], itemIds[to]] = [itemIds[to], itemIds[from]];
    commitOrder(itemIds);
  };

  const dropOn = (sourceId: number, targetId: number) => {
    if (sourceId === targetId) return;
    const itemIds = upNext.map((item) => item.id);
    const from = itemIds.indexOf(sourceId);
    const to = itemIds.indexOf(targetId);
    if (from < 0 || to < 0) return;
    itemIds.splice(from, 1);
    itemIds.splice(to, 0, sourceId);
    commitOrder(itemIds);
    setDraggedId(null);
  };

  const docked = variant === 'docked';
  return (
    <section
      id={id}
      role="region"
      aria-labelledby="queue-heading"
      className={docked
        ? 'queue-docked relative z-[1] flex w-[320px] shrink-0 flex-col overflow-hidden rounded-panel pb-[108px]'
        : 'queue-popover flex max-h-[410px] w-[320px] flex-col overflow-hidden rounded-panel'}
    >
      <header className="flex shrink-0 items-center gap-2 px-4 pb-2 pt-4">
        {!docked && (
          <button type="button" onClick={onClose} aria-label="Back" className="focus-ring motion-control flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h2 id="queue-heading" ref={headingRef} tabIndex={-1} className="font-display text-[19px] font-medium leading-6 text-ink focus:outline-none">Queue</h2>
          <p className="mt-0.5 truncate text-[11px] text-secondary">{upNext.length} up next · saved until you quit</p>
        </div>
        {docked && (
          <button type="button" onClick={onClose} aria-label="Close queue" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        )}
      </header>

      {currentItem && (
        <div className="mx-3 mb-2 shrink-0 rounded-scale-l border border-line bg-raised/60 p-3">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-primary">Now playing</p>
          <div className="mt-2 flex items-center gap-3">
            <span aria-hidden="true" className="h-11 w-11 shrink-0 overflow-hidden rounded-scale-m">
              <Cover seed={queueItemCoverSeed(currentItem, tracks)} artworkId={queueItemArtworkId(currentItem, tracks)} />
            </span>
            <div className="min-w-0">
              <p aria-live="polite" className="truncate text-[14px] font-bold text-ink">{currentItem.title}</p>
              <p className="mt-0.5 truncate text-[12px] text-secondary">{currentItem.artist}</p>
            </div>
          </div>
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between px-4 py-1">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink3">Up next</p>
        <button
          type="button"
          onClick={() => setConfirmingClear(true)}
          disabled={upNext.length === 0}
          aria-label="Clear upcoming tracks"
          title="Clear upcoming"
          className="focus-ring motion-control flex h-8 items-center rounded-scale-l px-3 text-[11px] font-bold text-secondary hover:bg-hover hover:text-ink disabled:opacity-40"
        >
          Clear
        </button>
      </div>

      {!queueLoaded ? (
        <div role="status" aria-label="Loading queue" className="space-y-1 p-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex items-center gap-3 px-2 py-3">
              <span className="skeleton-block h-4 w-4 rounded-sm" />
              <span className="skeleton-block h-3 flex-1 rounded-sm" />
            </div>
          ))}
        </div>
      ) : upNext.length === 0 ? (
        <div className="flex min-h-28 flex-col items-center justify-center px-5 py-6 text-center">
          <Disc3 className="mb-3 h-6 w-6 text-secondary/55" strokeWidth={1.4} />
          <p className="text-[13px] font-medium text-ink">Nothing queued</p>
        </div>
      ) : (
        <ol aria-label="Upcoming tracks" className="min-h-0 overflow-y-auto px-2 py-1">
          {upNext.map((item, index) => (
            <li
              key={item.id}
              draggable
              onDragStart={(event) => {
                setDraggedId(item.id);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(item.id));
              }}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const sourceId = Number(event.dataTransfer.getData('text/plain')) || draggedId;
                if (sourceId !== null) {
                  dropOn(sourceId, item.id);
                }
              }}
              onDragEnd={() => setDraggedId(null)}
              tabIndex={0}
              aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
              onKeyDown={(event) => {
                if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
                event.preventDefault();
                moveItem(item.id, event.key === 'ArrowUp' ? -1 : 1);
              }}
              className={`focus-ring group flex min-h-[48px] min-w-0 items-center gap-1 border-b border-border/10 px-1 py-1 last:border-0 ${draggedId === item.id ? 'opacity-45' : ''}`}
            >
              <span aria-hidden="true" className="flex h-control w-control shrink-0 cursor-grab items-center justify-center text-secondary/55 active:cursor-grabbing">
                <GripVertical className="h-4 w-4" />
              </span>
              <span aria-hidden="true" className="h-9 w-9 shrink-0 overflow-hidden rounded-scale-m">
                <Cover seed={queueItemCoverSeed(item, tracks)} artworkId={queueItemArtworkId(item, tracks)} />
              </span>
              <div className="min-w-0 flex-1 py-1 pl-1">
                <p className="truncate text-[13px] font-bold text-ink">{item.title}</p>
                <p className="mt-0.5 truncate text-[11px] text-secondary">{item.artist}</p>
              </div>
              <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <button type="button" onClick={() => moveItem(item.id, -1)} disabled={index === 0} aria-label={`Move ${item.title} up`} className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink disabled:opacity-30">
                  <ChevronUp className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => moveItem(item.id, 1)} disabled={index === upNext.length - 1} aria-label={`Move ${item.title} down`} className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink disabled:opacity-30">
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => void playQueueItem(item.id)} aria-label={`Play ${item.title} now`} className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-accent">
                  <Play className="h-3.5 w-3.5 fill-current" />
                </button>
                <button type="button" onClick={() => void removeQueueItem(item.id)} aria-label={`Remove ${item.title} from queue`} className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-danger">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="shrink-0 px-4 pb-3 pt-2 text-[10px] leading-4 text-ink3">Drag, use arrows, or Alt + ↑ ↓ to reorder</p>
      {confirmingClear && (
        <ConfirmDialog
          title="Clear the queue?"
          body={`This removes ${upNext.length} upcoming ${upNext.length === 1 ? 'song' : 'songs'}. The song that is playing keeps playing.`}
          confirmLabel="Clear queue"
          onCancel={() => setConfirmingClear(false)}
          onConfirm={() => {
            setConfirmingClear(false);
            void clearQueue();
          }}
        />
      )}
    </section>
  );
};