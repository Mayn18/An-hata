import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ConfirmDialogProps {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Modal confirmation for destructive actions. Cancel is focused first so Enter never destroys by accident. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ title, body, confirmLabel, onConfirm, onCancel }) => {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);

  useEffect(() => {
    cancelRef.current?.focus();
    const previous = returnFocus.current;
    return () => {
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCancel();
      } else if (event.key === 'Tab') {
        // Two controls: keep focus inside the dialog.
        event.preventDefault();
        (document.activeElement === cancelRef.current ? confirmRef : cancelRef).current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onCancel]);

  // Portalled to <body>: ancestors with backdrop-filter (sidebar, queue) would otherwise trap `fixed` positioning.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body" className="glass-raised w-full max-w-[420px] rounded-[32px] p-6">
        <h2 id="confirm-title" className="font-display text-[19px] font-medium leading-6 text-ink">{title}</h2>
        <p id="confirm-body" className="mt-2 text-[13px] leading-5 text-secondary">{body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} className="focus-ring motion-control h-10 rounded-button px-4 text-xs font-medium text-secondary hover:bg-hover hover:text-ink">Cancel</button>
          <button ref={confirmRef} type="button" onClick={onConfirm} className="focus-ring motion-control h-10 rounded-button bg-danger px-4 text-xs font-bold text-background hover:brightness-105">{confirmLabel}</button>
        </div>
      </section>
    </div>,
    document.body,
  );
};
