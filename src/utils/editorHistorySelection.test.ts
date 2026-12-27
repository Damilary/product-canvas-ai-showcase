import assert from 'node:assert/strict';
import test from 'node:test';
import { createBatchHandoffHistoryItem, restoreEditorHistorySelection, selectEditorHistoryImage } from './editorHistorySelection';
import type { HistoryItem } from '../types/history';

test('selecting a generated image aligns display, operation source, and refinement history', () => {
    const selectedUrl = 'blob:generated-image';

    assert.deepEqual(selectEditorHistoryImage(selectedUrl), {
        rawImageUrl: selectedUrl,
        displayedImageUrl: selectedUrl,
        refinementHistory: [selectedUrl],
        refinementHistoryIndex: 0,
        viewMode: 'result',
    });
});

test('session recovery restores the selected history metadata but operates on the saved active image', () => {
    const selected: HistoryItem = {
        id: 'generation-2',
        imageUrl: 'blob:old-object-url',
        settings: {
            primaryGoal: 'edit',
            removeMannequin: false,
            removeWatermark: false,
            customPrompt: 'Keep the woven pattern intact',
            outputAspectRatio: 'original',
            outputResolution: '4K',
            removeBgType: 'transparent',
            solidBgType: 'white',
            customBgColor: '#FFFFFF',
            addShadow: false,
            addReflection: false,
            modelTier: 'pro',
        },
    };

    const restored = restoreEditorHistorySelection([selected], 'generation-2', 'blob:restored-active-image');
    assert.deepEqual(restored, { ...selected, imageUrl: 'blob:restored-active-image' });
    assert.equal(selected.imageUrl, 'blob:old-object-url', 'recovery must preserve the original history entry image');
});

test('session recovery does not invent a selected history item when its ID is missing', () => {
    const item = {
        id: 'generation-1',
        imageUrl: 'blob:generation-1',
        settings: {} as HistoryItem['settings'],
    };

    assert.equal(restoreEditorHistorySelection([item], null, 'blob:active'), null);
    assert.equal(restoreEditorHistorySelection([item], 'missing-id', 'blob:active'), null);
});

test('a batch result handoff becomes the active editor history source', () => {
    const settings: HistoryItem['settings'] = {
        primaryGoal: 'edit',
        removeMannequin: false,
        removeWatermark: false,
        customPrompt: 'Preserve the batch result',
        outputAspectRatio: 'original',
        outputResolution: '4K',
        removeBgType: 'transparent',
        solidBgType: 'white',
        customBgColor: '#FFFFFF',
        addShadow: false,
        addReflection: false,
        modelTier: 'standard',
    };

    assert.deepEqual(createBatchHandoffHistoryItem('blob:batch-result', settings), {
        id: 'batch-handoff-output',
        imageUrl: 'blob:batch-result',
        settings,
    });
});
