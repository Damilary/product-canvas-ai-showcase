/** Memoizes an in-flight async initializer and clears the cache after failure. */
export function createRetryablePromiseCache<T>(factory: () => Promise<T>): () => Promise<T> {
    let cachedPromise: Promise<T> | null = null;

    return () => {
        if (cachedPromise) return cachedPromise;

        const attempt = Promise.resolve().then(factory);
        cachedPromise = attempt;
        void attempt.catch(() => {
            if (cachedPromise === attempt) cachedPromise = null;
        });

        return attempt;
    };
}
