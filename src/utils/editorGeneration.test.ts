import assert from 'node:assert/strict';
import test from 'node:test';
import {
    createHistoryGenerationFile,
    definedEditorGenerationSettings,
    generationSettingsFromHistory,
    resolveEditorGenerationRequest,
    type EditorGenerationSettings,
} from './editorGeneration';

const activeSettings: EditorGenerationSettings = {
    primaryGoal: 'edit',
    removeMannequin: false,
    removeWatermark: false,
    customPrompt: 'active prompt',
    outputAspectRatio: 'original',
    outputResolution: '4K',
    removeBgType: 'transparent',
    solidBgType: 'white',
    customBgColor: '#FFFFFF',
    addShadow: false,
    addReflection: false,
    modelTier: 'pro',
};

test('undefined history settings do not replace the active editor settings', () => {
    const current = {
        source: { url: 'blob:current', file: { name: 'current.png' } },
        settings: activeSettings,
    };
    const settings = definedEditorGenerationSettings({
        primaryGoal: undefined,
        customPrompt: undefined,
        outputResolution: undefined,
    });

    assert.equal(settings, undefined);
    assert.deepEqual(resolveEditorGenerationRequest(current, settings ? { settings } : undefined), current);
});

test('partial history settings preserve the active values that were not overridden', () => {
    const settings = definedEditorGenerationSettings({
        primaryGoal: undefined,
        customPrompt: '',
    });

    assert.deepEqual(settings, { customPrompt: '' });
    assert.deepEqual(
        resolveEditorGenerationRequest(
            {
                source: { url: 'blob:current', file: { name: 'current.png' } },
                settings: activeSettings,
            },
            settings ? { settings } : undefined,
        )?.settings,
        { ...activeSettings, customPrompt: '' },
    );
});

test('history settings retain the complete generation configuration', () => {
    const settings = {
        primaryGoal: 'remove_bg',
        removeMannequin: true,
        removeWatermark: true,
        customPrompt: 'Keep the product unchanged',
        outputAspectRatio: '4:5',
        outputResolution: '2K',
        removeBgType: 'image',
        solidBgType: 'custom',
        customBgColor: '#123456',
        addShadow: true,
        addReflection: true,
        modelTier: 'standard',
    } as const;

    assert.deepEqual(generationSettingsFromHistory(settings), settings);
    assert.deepEqual(definedEditorGenerationSettings(settings), settings);
});

test('history regeneration resolves every recorded setting over the active editor state', () => {
    const recordedSettings = {
        ...activeSettings,
        primaryGoal: 'remove_bg',
        removeMannequin: true,
        removeWatermark: true,
        outputAspectRatio: '4:5',
        outputResolution: '2K',
        removeBgType: 'solid',
        solidBgType: 'custom',
        customBgColor: '#123456',
        addShadow: true,
        addReflection: true,
        modelTier: 'standard',
    } as const;
    const result = resolveEditorGenerationRequest(
        {
            source: { url: 'blob:active', file: { name: 'active.png' } },
            settings: activeSettings,
        },
        { settings: generationSettingsFromHistory(recordedSettings) },
    );

    assert.deepEqual(result?.settings, recordedSettings);
});

test('a selected history image overrides the uploaded source and its generation settings', () => {
    const uploadedFile = { name: 'original.png' };
    const historyFile = { name: 'history.png' };
    const result = resolveEditorGenerationRequest(
        {
            source: { url: 'blob:original', file: uploadedFile },
            settings: { primaryGoal: 'edit', customPrompt: 'original prompt' },
        },
        {
            source: { url: 'blob:history', file: historyFile },
            settings: { primaryGoal: 'remove_bg', customPrompt: 'history prompt' },
        },
    );

    assert.deepEqual(result, {
        source: { url: 'blob:history', file: historyFile },
        settings: { primaryGoal: 'remove_bg', customPrompt: 'history prompt' },
    });
});

test('generation cannot start without both a source URL and file', () => {
    assert.equal(resolveEditorGenerationRequest(
        { source: { url: null, file: null }, settings: { customPrompt: '' } },
    ), null);
});

test('a selected history image is converted into a named file for provider input', async () => {
    const sourceBlob = new Blob(['history-image'], { type: 'image/webp' });
    const file = await createHistoryGenerationFile(
        'blob:history',
        'history/item:1',
        async () => new Response(sourceBlob, { status: 200 }),
    );

    assert.equal(file.name, 'history-history_item_1.webp');
    assert.equal(file.type, 'image/webp');
    assert.equal(await file.text(), 'history-image');
});
