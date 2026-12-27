import type { HistorySettings } from './db';

export type EditorGenerationSettings = Omit<HistorySettings, 'primaryGoal'> & {
    primaryGoal: HistorySettings['primaryGoal'] | 'inpaint';
};

export interface EditorGenerationSource<TFile> {
    url: string | null;
    file: TFile | null;
}

export interface EditorGenerationRequest<TFile, TSettings> {
    source: EditorGenerationSource<TFile>;
    settings: TSettings;
}

export interface EditorGenerationOverrides<TFile, TSettings> {
    source?: { url: string; file: TFile };
    settings?: Partial<TSettings>;
}

export type EditorGenerationSettingOverrides = Partial<EditorGenerationSettings>;

/** Removes absent settings while preserving explicit empty-string values. */
export function definedEditorGenerationSettings(
    settings?: EditorGenerationSettingOverrides,
): EditorGenerationSettingOverrides | undefined {
    if (!settings) return undefined;

    const defined: EditorGenerationSettingOverrides = {
        ...(settings.primaryGoal !== undefined ? { primaryGoal: settings.primaryGoal } : {}),
        ...(settings.removeMannequin !== undefined ? { removeMannequin: settings.removeMannequin } : {}),
        ...(settings.removeWatermark !== undefined ? { removeWatermark: settings.removeWatermark } : {}),
        ...(settings.customPrompt !== undefined ? { customPrompt: settings.customPrompt } : {}),
        ...(settings.outputAspectRatio !== undefined ? { outputAspectRatio: settings.outputAspectRatio } : {}),
        ...(settings.outputResolution !== undefined ? { outputResolution: settings.outputResolution } : {}),
        ...(settings.removeBgType !== undefined ? { removeBgType: settings.removeBgType } : {}),
        ...(settings.solidBgType !== undefined ? { solidBgType: settings.solidBgType } : {}),
        ...(settings.customBgColor !== undefined ? { customBgColor: settings.customBgColor } : {}),
        ...(settings.addShadow !== undefined ? { addShadow: settings.addShadow } : {}),
        ...(settings.addReflection !== undefined ? { addReflection: settings.addReflection } : {}),
        ...(settings.modelTier !== undefined ? { modelTier: settings.modelTier } : {}),
    };

    return Object.keys(defined).length > 0 ? defined : undefined;
}

export function resolveEditorGenerationRequest<TFile, TSettings extends object>(
    current: EditorGenerationRequest<TFile, TSettings>,
    overrides?: EditorGenerationOverrides<TFile, TSettings>,
): { source: { url: string; file: TFile }; settings: TSettings } | null {
    const source = overrides?.source ?? current.source;
    if (!source.url || !source.file) return null;

    return {
        source: { url: source.url, file: source.file },
        settings: { ...current.settings, ...overrides?.settings },
    };
}

export function generationSettingsFromHistory(settings: HistorySettings): EditorGenerationSettings {
    return { ...settings };
}

export async function createHistoryGenerationFile(
    imageUrl: string,
    historyId: string,
    fetchImage: typeof fetch = fetch,
): Promise<File> {
    const response = await fetchImage(imageUrl);
    if (!response.ok) throw new Error(`Could not load selected history image (${response.status}).`);

    const blob = await response.blob();
    if (blob.size === 0) throw new Error('Selected history image is empty.');

    const mimeType = blob.type.startsWith('image/') ? blob.type : 'image/png';
    const extension = mimeType.split('/')[1]?.split(/[;+]/)[0] || 'png';
    const safeHistoryId = historyId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'image';
    return new File([blob], `history-${safeHistoryId}.${extension}`, { type: mimeType });
}
