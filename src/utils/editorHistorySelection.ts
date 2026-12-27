import type { HistoryItem } from '../types/history';

export interface EditorHistorySelection {
    rawImageUrl: string;
    displayedImageUrl: string;
    refinementHistory: string[];
    refinementHistoryIndex: number;
    viewMode: 'result';
}

/** Starts a new refinement branch from the selected generated image. */
export function selectEditorHistoryImage(imageUrl: string): EditorHistorySelection {
    return {
        rawImageUrl: imageUrl,
        displayedImageUrl: imageUrl,
        refinementHistory: [imageUrl],
        refinementHistoryIndex: 0,
        viewMode: 'result',
    };
}

/**
 * Restores the selected generation after a reload. The saved raw output is the
 * authoritative image currently shown and operated on; history metadata keeps
 * the selected generation's settings and identity.
 */
export function restoreEditorHistorySelection(
    items: HistoryItem[],
    selectedHistoryItemId: string | null | undefined,
    activeImageUrl: string | null,
): HistoryItem | null {
    if (!selectedHistoryItemId) return null;

    const selectedItem = items.find(item => item.id === selectedHistoryItemId);
    if (!selectedItem) return null;

    return activeImageUrl
        ? { ...selectedItem, imageUrl: activeImageUrl }
        : selectedItem;
}

/** Creates the selected history source for a Batch Studio result handoff. */
export function createBatchHandoffHistoryItem(
    imageUrl: string,
    settings: HistoryItem['settings'],
): HistoryItem {
    return {
        id: 'batch-handoff-output',
        imageUrl,
        settings,
    };
}
