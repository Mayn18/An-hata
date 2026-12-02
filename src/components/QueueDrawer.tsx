import React, { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Disc3, GripVertical, Play, Trash2, X } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';

interface QueueDrawerProps {
  id: string;
  onClose: () => void;
}

export const QueueDrawer: React.FC<QueueDrawerProps> = ({ id, onClose }) => {
  const currentItem = usePlayerStore((state) => state.current_item);
  const upNext = usePlayerStore((state) => state.up_next);
  const queueRevision = usePlayerStore((state) => state.queue_revision);
  const queueLoaded = usePlayerStore((state) => state.queueLoaded);
  const playQueueItem = usePlayerStore((state) => state.playQueueItem);
  const removeQueueItem = usePlayerStore((state) => state.removeQueueItem);
  const clearQueue = usePlayerStore((state) => state.clearQueue);
  const reorderQueue = usePlayerStore((state) => state.reorderQueue);
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  React.useEffect(() => {
    headingRef.current?.focus();
  }, []);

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

  return (
    <section
      id={id}
      role="region"
      aria-labelledby="queue-heading"
      className="queue-popover absolute bottom-[calc(100%+0.75rem)] right-0 z-30 flex max-h-[min(70vh,34rem)] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-panel"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-border/15 px-4 py-3">
        <div>
          <h2 id="queue-heading" ref={headingRef} tabIndex={-1} className="text-[15px] font-medium text-ink focus:outline-none">Up Next</h2>
          <p className="mt-0.5 text-[11px] text-secondary">{upNext.length} {upNext.length === 1 ? 'track' : 'tracks'} queued</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void clearQueue()}
            disabled={upNext.length === 0}
            aria-label="Clear upcoming tracks"
            title="Clear upcoming"
            className="focus-ring motion-control flex h-control items-center rounded-full px-3 text-[11px] text-secondary hover:bg-hover hover:text-ink disabled:opacity-40"
          >
            Clear
          </button>
          <button type="button" onClick={onClose} aria-label="Close Up Next" className="focus-ring motion-control flex h-control w-control items-center justify-center rounded-full text-secondary hover:bg-hover hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {currentItem && (
        <div className="shrink-0 border-b border-border/15 px-4 py-3">
          <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-primary">Now playing</p>
          <p aria-live="polite" className="mt-1 truncate text-[13px] font-medium text-ink">{currentItem.title}</p>
          <p className="mt-0.5 truncate text-[11px] text-secondary">{currentItem.artist}</p>
        </div>
      )}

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
              className={`group flex min-h-[60px] min-w-0 items-center gap-1 border-b border-border/10 px-1 py-1.5 last:border-0 ${draggedId === item.id ? 'opacity-45' : ''}`}
            >
              <span aria-hidden="true" className="flex h-control w-control shrink-0 cursor-grab items-center justify-center text-secondary/55 active:cursor-grabbing">
                <GripVertical className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 py-1">
                <p className="truncate text-[12px] font-medium text-ink">{item.title}</p>
                <p className="mt-0.5 truncate text-[10px] text-secondary">{item.artist}</p>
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
    </section>
  );
};