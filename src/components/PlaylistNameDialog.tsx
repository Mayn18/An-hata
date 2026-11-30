import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface PlaylistNameDialogProps {
  initialName?: string;
  onSubmit: (name: string) => Promise<boolean>;
  onClose: () => void;
}

export const PlaylistNameDialog: React.FC<PlaylistNameDialogProps> = ({ initialName = '', onSubmit, onClose }) => {
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, saving]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const normalizedName = name.trim();
    if (!normalizedName || saving) return;
    setSaving(true);
    try {
      if (await onSubmit(normalizedName)) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="playlist-dialog-title" className="queue-popover w-full max-w-sm rounded-xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="playlist-dialog-title" className="text-[15px] font-medium text-ink">
            {initialName ? 'Rename playlist' : 'New playlist'}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="focus-ring motion-control flex h-8 w-8 items-center justify-center rounded-full text-secondary hover:bg-white/[0.06] hover:text-ink">
            <X className="h-4 w-4" />
          </button>
        </div>
        <form onSubmit={(event) => void submit(event)}>
          <label htmlFor="playlist-name" className="mb-1.5 block text-[11px] text-secondary">Playlist name</label>
          <input
            id="playlist-name"
            autoFocus
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="focus-ring h-10 w-full rounded-lg border border-border/20 bg-background/45 px-3 text-[13px] text-ink outline-none placeholder:text-secondary/60"
            placeholder="Name this playlist"
          />
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="focus-ring motion-control h-9 rounded-lg px-3 text-xs text-secondary hover:bg-white/[0.05] hover:text-ink disabled:opacity-40">Cancel</button>
            <button type="submit" disabled={saving || !name.trim()} className="focus-ring motion-control h-9 rounded-lg bg-primary px-4 text-xs font-medium text-background hover:brightness-105 disabled:opacity-40">
              {saving ? 'Saving…' : initialName ? 'Save name' : 'Create playlist'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};