
import { useState, useEffect, useRef } from 'react';
import { getBatchBlobs } from '../utils/db';

export interface HydratedBlobData {
    imageUrl?: string;
    resultUrl?: string;
    error?: string;
}

export interface BatchHydrationTarget {
    id: string;
    hasSourceFallback: boolean;
    hasResultFallback: boolean;
    expectsResult: boolean;
}

export const useBatchHydrator = (targets: BatchHydrationTarget[]) => {
    const [hydratedData, setHydratedData] = useState<Record<string, HydratedBlobData>>({});
    const [isLoading, setIsLoading] = useState(false);
    const [hydrationError, setHydrationError] = useState<string | null>(null);

    // We use a ref to track currently active URLs so we can revoke them
    // either when replacing them or when unmounting.
    const activeUrlsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        let isCancelled = false;

        const hydrate = async () => {
            if (targets.length === 0) {
                if (!isCancelled) {
                    setHydratedData({});
                    setHydrationError(null);
                    // Revoke old URLs immediately
                    activeUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
                    activeUrlsRef.current.clear();
                }
                return;
            }

            setIsLoading(true);

            try {
                // 1. Fetch Blobs from IndexedDB
                const blobsMap = await getBatchBlobs(targets.map(target => target.id));

                if (isCancelled) return;

                // 2. Generate New URLs
                const newHydratedData: Record<string, HydratedBlobData> = {};
                const newUrls = new Set<string>();

                targets.forEach(target => {
                    const entry = blobsMap.get(target.id);
                    const data: HydratedBlobData = {};
                    if (entry?.sourceBlob) {
                        const url = URL.createObjectURL(entry.sourceBlob);
                        data.imageUrl = url;
                        newUrls.add(url);
                    }
                    if (entry?.resultBlob) {
                        const url = URL.createObjectURL(entry.resultBlob);
                        data.resultUrl = url;
                        newUrls.add(url);
                    }
                    const hasSource = target.hasSourceFallback || !!data.imageUrl;
                    const hasResult = target.hasResultFallback || !!data.resultUrl;
                    if (!hasSource || (target.expectsResult && !hasResult)) {
                        data.error = !hasSource
                            ? 'Source image is missing from local recovery storage.'
                            : 'Result image is missing from local recovery storage.';
                    }
                    newHydratedData[target.id] = data;
                });

                // 3. Revoke Old URLs & Swap
                // We revoke AFTER creating new ones to minimize visual glitching during transition.
                activeUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
                activeUrlsRef.current = newUrls;

                setHydratedData(newHydratedData);
                setHydrationError(null);

            } catch (err) {
                console.error("Batch Hydration Error:", err);
                if (!isCancelled) {
                    setHydrationError('Saved batch image data could not be loaded from local storage.');
                }
            } finally {
                if (!isCancelled) setIsLoading(false);
            }
        };

        hydrate();

        return () => {
            isCancelled = true;
        };
    }, [JSON.stringify(targets)]); // Deep compare for the visible task recovery state

    // Cleanup on Unmount
    useEffect(() => {
        return () => {
            // Revoke all URLs when the component using the hook is destroyed
            activeUrlsRef.current.forEach(url => URL.revokeObjectURL(url));
            activeUrlsRef.current.clear();
        };
    }, []);

    return { hydratedData, isLoading, error: hydrationError };
};
