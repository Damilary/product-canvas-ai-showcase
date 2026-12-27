import { useEffect, useState } from 'react';

export type BatchWriterLockState = 'acquiring' | 'writer' | 'another-tab' | 'unavailable';

const BATCH_WRITER_LOCK_NAME = 'product-canvas-ai-batch-writer';
const LOCK_ACQUISITION_ATTEMPTS = 3;
const LOCK_RETRY_DELAY_MS = 50;

/** Keeps one tab as the batch-state writer so stale tabs cannot overwrite newer IndexedDB snapshots. */
export const useBatchWriterLock = (): BatchWriterLockState => {
  const [state, setState] = useState<BatchWriterLockState>('acquiring');

  useEffect(() => {
    let isMounted = true;
    let releaseLock: (() => void) | undefined;

    if (typeof navigator === 'undefined' || !navigator.locks) {
      setState('unavailable');
      return () => {
        isMounted = false;
      };
    }

    const holdLock = new Promise<void>(resolve => {
      releaseLock = resolve;
    });

    const acquireLock = async () => {
      for (let attempt = 0; attempt < LOCK_ACQUISITION_ATTEMPTS; attempt += 1) {
        const acquired = await navigator.locks.request(
          BATCH_WRITER_LOCK_NAME,
          { ifAvailable: true },
          async lock => {
            if (!isMounted || !lock) return false;
            setState('writer');
            await holdLock;
            return true;
          },
        );

        if (acquired || !isMounted) return;
        if (attempt < LOCK_ACQUISITION_ATTEMPTS - 1) {
          await new Promise(resolve => setTimeout(resolve, LOCK_RETRY_DELAY_MS));
        }
      }

      if (isMounted) setState('another-tab');
    };

    void acquireLock().catch(error => {
      if (!isMounted) return;
      console.error('Batch writer lock could not be acquired.', error);
      setState('unavailable');
    });

    return () => {
      isMounted = false;
      releaseLock?.();
    };
  }, []);

  return state;
};
