import { flushSync } from 'react-dom';

type DocumentWithViewTransitions = Document & {
  startViewTransition?: (callback: () => void) => unknown;
};

export function updateWithViewTransition(update: () => void): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    update();
    return;
  }

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const startViewTransition = (document as DocumentWithViewTransitions).startViewTransition;
  if (reduceMotion || typeof startViewTransition !== 'function') {
    update();
    return;
  }

  let didUpdate = false;
  const commitUpdate = () => {
    flushSync(() => {
      update();
      didUpdate = true;
    });
  };

  try {
    startViewTransition.call(document, commitUpdate);
  } catch {
    if (!didUpdate) update();
  }
}