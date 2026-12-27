export type EditorSessionReadResult<T> =
    | { status: 'ready-empty'; session: null }
    | { status: 'ready-restored'; session: T }
    | { status: 'unavailable'; error: unknown };

export type EditorSessionLoadStatus = EditorSessionReadResult<unknown>['status'] | 'loading';

export function hasMeaningfulEditorSession(session: unknown): boolean {
    if (typeof session !== 'object' || session === null) return false;

    const candidate = session as {
        uploadedImage?: unknown;
        rawOutputUrl?: unknown;
        sessionHistory?: unknown;
        history?: unknown;
    };

    const hasImageData = (value: unknown): boolean => {
        if (typeof value === 'string') return value.trim().length > 0;
        if (typeof value !== 'object' || value === null) return false;
        const size = (value as { size?: unknown }).size;
        return typeof size === 'number' && Number.isFinite(size) && size > 0;
    };

    if (hasImageData(candidate.uploadedImage) || hasImageData(candidate.rawOutputUrl)) return true;
    if (Array.isArray(candidate.sessionHistory) && candidate.sessionHistory.some(item =>
        typeof item === 'object' && item !== null && hasImageData((item as { imageUrl?: unknown }).imageUrl)
    )) return true;
    return Array.isArray(candidate.history) && candidate.history.some(hasImageData);
}

export function canPersistEditorSession(
    status: EditorSessionLoadStatus,
    hasMeaningfulContent = false,
): boolean {
    return status === 'ready-restored' || (status === 'ready-empty' && hasMeaningfulContent);
}

/**
 * Reads the local editor session without mutating persistence on failure.
 * A successful null read means a new workspace; any thrown error means the
 * stored workspace could not be determined and must be preserved for retry.
 */
export async function readEditorSessionSafely<T>(
    initialize: () => Promise<unknown>,
    load: () => Promise<T | null>,
): Promise<EditorSessionReadResult<T>> {
    try {
        await initialize();
        const session = await load();
        return session === null || !hasMeaningfulEditorSession(session)
            ? { status: 'ready-empty', session: null }
            : { status: 'ready-restored', session };
    } catch (error) {
        return { status: 'unavailable', error };
    }
}
