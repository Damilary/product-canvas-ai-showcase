import React, { useState, useCallback, useEffect, useRef, FC, MouseEvent, ChangeEvent, DragEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createGeminiClient, type GeminiClient } from '../../services/geminiService';
import * as db from '../../utils/db';
import type { HistorySettings } from '../../utils/db';
import { HistoryItem } from '../../types/history';
import type { OutputResolution } from '../../types/generation';
import { canPersistEditorSession, hasMeaningfulEditorSession, readEditorSessionSafely } from '../../utils/editorSessionRecovery';
import { createBatchHandoffHistoryItem, restoreEditorHistorySelection, selectEditorHistoryImage } from '../../utils/editorHistorySelection';
import { createHistoryGenerationFile, definedEditorGenerationSettings, resolveEditorGenerationRequest } from '../../utils/editorGeneration';
import {
    AiSuggestions,
    ModelTier,
    ReferenceImageOption,
    processEditOrRemoveBg,
    processBackgroundReplacement,
    processInpainting,
    analyzeImageForSuggestions,
    generate4kVersion
} from '../../services/geminiService';
import { PROMPT_SUGGESTIONS } from '../../constants/promptSuggestions';
import { resizeCanvas, cropBlackBars, verifyAspectRatio, applyWatermark, convertToFormat } from '../../utils/imageUtils';
import AspectRatioSelector from '../../components/AspectRatioSelector/AspectRatioSelector';
import EnhancedLoader from '../../components/EnhancedLoader/EnhancedLoader';
import GenerationHistoryTray from '../../components/GenerationHistoryTray/GenerationHistoryTray';
import DownloadOptions from '../../components/DownloadOptions/DownloadOptions';
import ToggleSwitch from '../../components/ToggleSwitch/ToggleSwitch';
import WatermarkEditor, { WatermarkOptions } from '../../components/WatermarkEditor/WatermarkEditor';
import ImagePreviewModal from '../../components/ImagePreviewModal/ImagePreviewModal';
import MaskingCanvas from '../../components/MaskingCanvas/MaskingCanvas';
import GlobalSidebar from '../../components/GlobalSidebar/GlobalSidebar';
import { BACKGROUND_IMAGES } from '../../constants/backgroundsData';
import './MainEditorPage.css';

const CONFLICT_KEYWORDS: Record<string, { label: string, words: string[] }> = {
    '16:9': { label: 'Widescreen', words: ['vertical', 'portrait', 'tall', 'story', 'phone screen', '9:16', '2:3', '4:5'] },
    '3:2': { label: 'Photo', words: ['vertical', 'portrait', 'tall', 'story', 'phone screen', '9:16', '4:5', '2:3'] },
    '9:16': { label: 'Story', words: ['horizontal', 'landscape', 'wide', 'banner', 'desktop screen', '16:9', '3:2'] },
    '4:5': { label: 'Social', words: ['horizontal', 'landscape', 'wide', 'banner', 'desktop screen', '16:9', '3:2'] },
    '2:3': { label: 'Portrait', words: ['horizontal', 'landscape', 'wide', 'banner', 'desktop screen', '16:9', '3:2'] },
    '1:1': { label: 'Square', words: ['vertical', 'portrait', 'tall', 'story', 'horizontal', 'landscape', 'wide', 'banner', 'widescreen'] },
};

const INITIAL_WATERMARK_OPTIONS: WatermarkOptions = {
    addWatermark: false,
    type: 'text',
    text: 'Your Brand',
    position: 'bottom-right',
    color: '#FFFFFF',
    font: 'Inter',
    size: 4,
    isBold: false,
    opacity: 0.6,
    logoFile: null,
    logoUrl: null,
    logoSize: 10,
};

type PrimaryGoal = 'edit' | 'remove_bg' | 'inpaint';
type RemoveBgType = 'transparent' | 'solid' | 'image';
type SolidBgType = 'white' | 'custom';
type BackgroundSource = 'library' | 'custom';
type ViewMode = 'result' | 'original' | 'split';

interface EditorEntryState {
    [key: string]: unknown;
    initialImageUrl?: string;
    initialFile?: File;
    initialPrompt?: string;
}

const generateAsoOkePatternSample = (): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 600, 600);

    const colors = ['#1e3a8a', '#d97706', '#0f172a', '#b45309', '#1e40af', '#f59e0b'];
    const stripeWidth = 25;
    for (let x = 0; x < 600; x += stripeWidth) {
        ctx.fillStyle = colors[Math.floor(x / stripeWidth) % colors.length] ?? '#1e3a8a';
        ctx.fillRect(x, 0, stripeWidth - 2, 600);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.4)';
        ctx.fillRect(x + 2, 0, 2, 600);
    }

    for (let y = 0; y < 600; y += 4) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(0, y, 600, 2);
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Aso-Oke Pattern Sample', 30, 560);

    return canvas.toDataURL('image/png');
};

const generateModelContextSample = (): string => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    const grad = ctx.createLinearGradient(0, 0, 600, 600);
    grad.addColorStop(0, '#fef3c7');
    grad.addColorStop(0.5, '#fde68a');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 600, 600);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.arc(300, 220, 90, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(300, 480, 180, 220, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Female Model Scene Sample', 30, 560);

    return canvas.toDataURL('image/png');
};

const MainEditorPage: FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const entryState = location.state as EditorEntryState | null;
    const hasEntryHandoff = Boolean(entryState && (
        typeof entryState.initialPrompt === 'string' || entryState.initialFile || entryState.initialImageUrl
    ));
    const appliedEntryKeyRef = useRef<string | null>(null);
    const sessionReadVersionRef = useRef(0);
    const entryImageVersionRef = useRef(0);
    const entryImageRef = useRef<HTMLImageElement | null>(null);

    const [sessionLoadStatus, setSessionLoadStatus] = useState<'loading' | 'ready-empty' | 'ready-restored' | 'unavailable'>('loading');
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
    const [uploadedImageDimensions, setUploadedImageDimensions] = useState<{ width: number; height: number } | null>(null);

    const [rawFinalImageUrl, setRawFinalImageUrl] = useState<string | null>(null);
    const [finalImageUrl, setFinalImageUrl] = useState<string | null>(null);
    const [outputImageDimensions, setOutputImageDimensions] = useState<{ width: number; height: number } | null>(null);
    const [processing, setProcessing] = useState(false);
    const [processingSteps, setProcessingSteps] = useState<string[]>([]);
    const [currentStep, setCurrentStep] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isSendingToBatch, setIsSendingToBatch] = useState(false);

    // Core states
    const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal>('edit');
    const [removeBgType, setRemoveBgType] = useState<RemoveBgType>('transparent');
    const [customBgColor, setCustomBgColor] = useState('#FFFFFF');
    const [customPrompt, setCustomPrompt] = useState('');
    const [outputAspectRatio, setOutputAspectRatio] = useState<string>('original');
    const [modelTier, setModelTier] = useState<ModelTier>('pro');
    const [targetResolution, setTargetResolution] = useState<OutputResolution>('4K');
    const [viewMode, setViewMode] = useState<ViewMode>('result');

    // 2 Reference Image States (Ingredient + Model Context)
    const [ref1Url, setRef1Url] = useState<string | null>(null);
    const [ref1File, setRef1File] = useState<File | null>(null);
    const [ref1Label, setRef1Label] = useState<string>('Aso-Oke Pattern');
    const ref1InputRef = useRef<HTMLInputElement>(null);

    const [ref2Url, setRef2Url] = useState<string | null>(null);
    const [ref2File, setRef2File] = useState<File | null>(null);
    const [ref2Label, setRef2Label] = useState<string>('Female Model');
    const ref2InputRef = useRef<HTMLInputElement>(null);

    // Background Image & Upload states
    const [backgroundSource, setBackgroundSource] = useState<BackgroundSource>('library');
    const [selectedLibraryBg, setSelectedLibraryBg] = useState<string | null>(BACKGROUND_IMAGES[0]?.src ?? null);
    const [customBgFile, setCustomBgFile] = useState<File | null>(null);
    const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
    const customBgInputRef = useRef<HTMLInputElement>(null);

    // Pre-generation refinement states
    const [addShadow, setAddShadow] = useState(false);
    const [addReflection, setAddReflection] = useState(false);
    const [removeMannequin, setRemoveMannequin] = useState(false);
    const [removeWatermark, setRemoveWatermark] = useState(false);
    const [solidBgType, setSolidBgType] = useState<SolidBgType>('white');

    // Post-generation states
    const [watermarkOptions, setWatermarkOptions] = useState<WatermarkOptions>(INITIAL_WATERMARK_OPTIONS);
    const [downloadFormat, setDownloadFormat] = useState<'png' | 'jpeg' | 'webp'>('png');

    // DB & History states
    const [sessionHistory, setSessionHistory] = useState<HistoryItem[]>([]);
    const [history, setHistory] = useState<string[]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);
    const [selectedGenerationSource, setSelectedGenerationSource] = useState<HistoryItem | null>(null);

    // AI Suggestions, Prompt Auto-complete & Conflict Warning states
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [aiSuggestions, setAiSuggestions] = useState<AiSuggestions>({ prompts: [], colors: [] });
    const [clickedSuggestionIndex, setClickedSuggestionIndex] = useState<number | null>(null);
    const [promptPulse, setPromptPulse] = useState(false);
    const [promptConflictWarning, setPromptConflictWarning] = useState<string | null>(null);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [filteredSuggestions, setFilteredSuggestions] = useState<Record<string, string[]>>({});

    // Interactive Masking & Touch-up Refinements
    const [isMaskingMode, setIsMaskingMode] = useState(false);
    const [isRefining, setIsRefining] = useState(false);
    const [sessionPromptVisible, setSessionPromptVisible] = useState(false);

    const ai = useRef<GeminiClient | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const promptTextareaRef = useRef<HTMLTextAreaElement>(null);
    const suggestionsContainerRef = useRef<HTMLDivElement>(null);
    const requestCancelledRef = useRef<boolean>(false);
    const objectUrlsToRevoke = useRef<string[]>([]);
    const transformedHistoryCounterRef = useRef(0);

    const getCurrentHistorySettings = (): HistorySettings => ({
        primaryGoal: primaryGoal === 'inpaint' ? 'edit' : primaryGoal,
        removeMannequin,
        removeWatermark,
        customPrompt,
        outputAspectRatio,
        outputResolution: targetResolution,
        removeBgType,
        solidBgType,
        customBgColor,
        addShadow,
        addReflection,
        modelTier,
    });

    const applyHistorySettings = (settings: HistorySettings) => {
        setPrimaryGoal(settings.primaryGoal ?? 'edit');
        setRemoveMannequin(settings.removeMannequin ?? false);
        setRemoveWatermark(settings.removeWatermark ?? false);
        setCustomPrompt(settings.customPrompt ?? '');
        setOutputAspectRatio(settings.outputAspectRatio ?? 'original');
        setTargetResolution(settings.outputResolution ?? '4K');
        setRemoveBgType(settings.removeBgType ?? 'transparent');
        setSolidBgType(settings.solidBgType ?? 'white');
        setCustomBgColor(settings.customBgColor ?? '#FFFFFF');
        setAddShadow(settings.addShadow ?? false);
        setAddReflection(settings.addReflection ?? false);
        setModelTier(settings.modelTier ?? 'pro');
    };

    const addSelectedTransformToHistory = (imageUrl: string) => {
        if (!selectedGenerationSource) return;
        transformedHistoryCounterRef.current += 1;
        const transformedItem: HistoryItem = {
            id: `${selectedGenerationSource.id}_transform_${Date.now()}_${transformedHistoryCounterRef.current}`,
            imageUrl,
            settings: getCurrentHistorySettings(),
        };
        setSessionHistory(prev => [...prev, transformedItem]);
        setSelectedGenerationSource(transformedItem);
    };

    useEffect(() => {
        ai.current = createGeminiClient();
    }, []);

    const restoreStateFromSession = useCallback(async (session: db.SessionData) => {
        const restoredUploadedFile = session.uploadedImage
            ? new File([session.uploadedImage], 'restored_image.png', { type: session.uploadedImage.type })
            : null;

        const blobToUrl = (blob: Blob | null) => {
            if (!blob) return null;
            const url = URL.createObjectURL(blob);
            objectUrlsToRevoke.current.push(url);
            return url;
        };

        const restoredUploadedImageUrl = blobToUrl(session.uploadedImage);
        const restoredRawOutputUrl = blobToUrl(session.rawOutputUrl);

        const restoredSessionHistory: HistoryItem[] = session.sessionHistory.map(item => ({
            ...item,
            imageUrl: blobToUrl(item.imageUrl)!,
        }));

        const restoredHistoryUrls = session.history.map(blobToUrl).filter((url): url is string => url !== null);
        const restoredLogoUrl = blobToUrl(session.watermarkOptions.logoFile);

        setUploadedFile(restoredUploadedFile);
        setUploadedImageUrl(restoredUploadedImageUrl);
        setUploadedImageDimensions(session.uploadedImageDimensions);

        setPrimaryGoal(session.primaryGoal as PrimaryGoal);
        setRemoveMannequin(session.removeMannequin);
        setRemoveWatermark(session.removeWatermark);
        setCustomPrompt(session.customPrompt);
        setOutputAspectRatio(session.outputAspectRatio);
        setTargetResolution(session.outputResolution ?? '4K');
        setRemoveBgType(session.removeBgType ?? 'transparent');
        setSolidBgType(session.solidBgType ?? 'white');
        setCustomBgColor(session.customBgColor ?? '#FFFFFF');
        setAddShadow(session.addShadow ?? false);
        setAddReflection(session.addReflection ?? false);
        setModelTier(session.modelTier || 'pro');

        setRawFinalImageUrl(restoredRawOutputUrl);
        setFinalImageUrl(restoredRawOutputUrl);
        setOutputImageDimensions(session.outputImageDimensions);
        setDownloadFormat(session.downloadFormat);
        setWatermarkOptions({ ...session.watermarkOptions, logoUrl: restoredLogoUrl, logoFile: session.watermarkOptions.logoFile });
        setHistory(restoredHistoryUrls);
        setHistoryIndex(session.historyIndex);

        let restoredSelectedGenerationSource = restoreEditorHistorySelection(
            restoredSessionHistory,
            session.selectedHistoryItemId,
            restoredRawOutputUrl,
        );

        if (!restoredSelectedGenerationSource && session.fromBatch && restoredRawOutputUrl) {
            const batchResult = createBatchHandoffHistoryItem(restoredRawOutputUrl, {
                primaryGoal: session.primaryGoal,
                removeMannequin: session.removeMannequin,
                removeWatermark: session.removeWatermark,
                customPrompt: session.customPrompt,
                outputAspectRatio: session.outputAspectRatio,
                outputResolution: session.outputResolution,
                removeBgType: session.removeBgType,
                solidBgType: session.solidBgType,
                customBgColor: session.customBgColor,
                addShadow: session.addShadow,
                addReflection: session.addReflection,
                modelTier: session.modelTier,
            });
            restoredSessionHistory.push(batchResult);
            restoredSelectedGenerationSource = batchResult;
        }

        setSessionHistory(restoredSessionHistory);
        setSelectedGenerationSource(restoredSelectedGenerationSource);

    }, []);

    const loadSavedSession = useCallback(async () => {
        const readVersion = ++sessionReadVersionRef.current;
        entryImageVersionRef.current += 1;
        setSessionLoadStatus('loading');
        objectUrlsToRevoke.current.forEach(URL.revokeObjectURL);
        objectUrlsToRevoke.current = [];

        const result = await readEditorSessionSafely(db.initDB, db.loadSession);
        if (readVersion !== sessionReadVersionRef.current) return;
        if (result.status === 'unavailable') {
            console.error('Failed to initialize DB or load session:', result.error);
            setSessionLoadStatus('unavailable');
            return;
        }

        try {
            if (result.session) {
                await restoreStateFromSession(result.session);
                if (readVersion !== sessionReadVersionRef.current) return;
                setSessionPromptVisible(!result.session.autoLoad);
            } else {
                setSessionPromptVisible(false);
            }
            setSessionLoadStatus(result.status);
        } catch (error) {
            if (readVersion !== sessionReadVersionRef.current) return;
            console.error('Failed to restore saved session:', error);
            setSessionLoadStatus('unavailable');
        }
    }, [restoreStateFromSession]);

    useEffect(() => {
        void loadSavedSession();

        return () => {
            sessionReadVersionRef.current += 1;
            entryImageVersionRef.current += 1;
            if (entryImageRef.current) {
                entryImageRef.current.onload = null;
                entryImageRef.current.onerror = null;
                entryImageRef.current = null;
            }
            objectUrlsToRevoke.current.forEach(URL.revokeObjectURL);
            objectUrlsToRevoke.current = [];
        };
    }, [loadSavedSession]);

    useEffect(() => {
        const hasCurrentContent = hasMeaningfulEditorSession({
            uploadedImage: uploadedFile,
            rawOutputUrl: rawFinalImageUrl,
            sessionHistory,
            history,
        });
        if (!canPersistEditorSession(sessionLoadStatus, hasCurrentContent)) return;
        // Recovery must finish and the incoming entry must be applied before
        // persisting a snapshot, otherwise the old workspace can win this handoff.
        if (hasEntryHandoff && appliedEntryKeyRef.current !== location.key) return;

        const saveCurrentSession = async () => {
            try {
                const sessionHistoryForDb = await Promise.all(
                    sessionHistory.map(async item => ({
                        ...item,
                        imageUrl: await (await fetch(item.imageUrl)).blob()
                    }))
                );

                await db.saveSession({
                    uploadedImage: uploadedFile,
                    uploadedImageDimensions,
                    didAutoCrop: false,
                    primaryGoal: primaryGoal === 'inpaint' ? 'edit' : primaryGoal,
                    removeMannequin,
                    removeWatermark,
                    customPrompt,
                    outputAspectRatio,
                    outputResolution: targetResolution,
                    removeBgType,
                    solidBgType,
                    customBgColor,
                    addShadow,
                    addReflection,
                    modelTier,
                    rawOutputUrl: rawFinalImageUrl ? await (await fetch(rawFinalImageUrl)).blob() : null,
                    outputImageDimensions,
                    didAutoCropOutput: false,
                    refineAspectRatio: 'original',
                    sessionHistory: sessionHistoryForDb,
                    selectedHistoryItemId: selectedGenerationSource?.id ?? null,
                    history: await Promise.all(history.map(async url => (await fetch(url)).blob())),
                    historyIndex,
                    downloadFormat,
                    watermarkOptions: (({ logoUrl: _ignored, ...rest }) => rest)(watermarkOptions),
                });
            } catch (err) {
                console.error("Failed to save session:", err);
            }
        };

        saveCurrentSession();
    }, [
        sessionLoadStatus, uploadedFile, uploadedImageDimensions, primaryGoal,
        removeMannequin, removeWatermark, customPrompt, outputAspectRatio,
        targetResolution, removeBgType, solidBgType, customBgColor, addShadow, addReflection, modelTier,
        rawFinalImageUrl, outputImageDimensions, sessionHistory, history,
        historyIndex, downloadFormat, watermarkOptions, selectedGenerationSource,
        hasEntryHandoff, location.key
    ]);

    useEffect(() => {
        const handleClickOutside = (event: globalThis.MouseEvent) => {
            if (
                promptTextareaRef.current && !promptTextareaRef.current.contains(event.target as Node) &&
                suggestionsContainerRef.current && !suggestionsContainerRef.current.contains(event.target as Node)
            ) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const conflictCheck = CONFLICT_KEYWORDS[outputAspectRatio];
        if (!conflictCheck || primaryGoal !== 'edit' || customPrompt.trim() === '') {
            setPromptConflictWarning(null);
            return;
        }

        const promptText = customPrompt.toLowerCase();
        const conflictingWord = conflictCheck.words.find(word =>
            new RegExp(`\\b${word.replace(':', '\\:')}\\b`, 'i').test(promptText)
        );

        if (conflictingWord) {
            const educationalMessage = `Tip: Your prompt contains '${conflictingWord}', which may conflict with the selected ${conflictCheck.label} ratio. For best results, remove directional words from your prompt and let the selector control the output size.`;
            setPromptConflictWarning(educationalMessage);
        } else {
            setPromptConflictWarning(null);
        }
    }, [customPrompt, outputAspectRatio, primaryGoal]);

    useEffect(() => {
        if (!entryState || !hasEntryHandoff) return;
        if (sessionLoadStatus !== 'ready-empty' && sessionLoadStatus !== 'ready-restored') return;
        if (appliedEntryKeyRef.current === location.key) return;
        appliedEntryKeyRef.current = location.key;
        const consumeEntry = () => {
            const { initialPrompt: _prompt, initialFile: _file, initialImageUrl: _url, ...remainingState } = entryState;
            navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
                replace: true,
                state: Object.keys(remainingState).length > 0 ? remainingState : null,
            });
        };

        if (typeof entryState.initialPrompt === 'string') {
            setCustomPrompt(entryState.initialPrompt);
        }
        setSessionPromptVisible(false);

        if (!entryState.initialFile && !entryState.initialImageUrl) {
            consumeEntry();
            return;
        }
        const imageVersion = ++entryImageVersionRef.current;

        // Own a fresh URL for a transferred File; the Home page may release its
        // preview URL when it unmounts. Preserve generation history, as upload does.
        const imageUrl = entryState.initialFile
            ? URL.createObjectURL(entryState.initialFile)
            : entryState.initialImageUrl!;
        if (entryState.initialFile) objectUrlsToRevoke.current.push(imageUrl);
        setUploadedFile(entryState.initialFile ?? null);
        setUploadedImageUrl(imageUrl);
        setUploadedImageDimensions(null);
        setSelectedGenerationSource(null);
        setRawFinalImageUrl(null);
        setFinalImageUrl(null);
        setOutputImageDimensions(null);
        setHistory([]);
        setHistoryIndex(-1);
        setAiSuggestions({ prompts: [], colors: [] });
        setIsAnalyzing(false);
        setError(null);

        const img = new Image();
        if (entryImageRef.current) {
            entryImageRef.current.onload = null;
            entryImageRef.current.onerror = null;
        }
        entryImageRef.current = img;
        const finishImageLoad = () => {
            img.onload = null;
            img.onerror = null;
            if (entryImageRef.current === img) entryImageRef.current = null;
        };
        img.onload = () => {
            if (imageVersion === entryImageVersionRef.current) {
                setUploadedImageDimensions({ width: img.width, height: img.height });
            }
            finishImageLoad();
        };
        img.onerror = () => {
            if (imageVersion === entryImageVersionRef.current) {
                setError('Failed to load the image transferred to the editor.');
            }
            finishImageLoad();
        };
        img.src = imageUrl;
        // Clearing consumed router state must not cancel this image decode.
        // Its lifetime is guarded by the image version and component cleanup.
        consumeEntry();
    }, [entryState, hasEntryHandoff, location.key, location.pathname, location.search, location.hash, navigate, sessionLoadStatus]);

    useEffect(() => {
        const handlePaste = async (e: ClipboardEvent) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item && item.type.indexOf('image') !== -1) {
                    const file = item.getAsFile();
                    if (file) {
                        e.preventDefault();
                        await handleFileSelection(file);
                        break;
                    }
                }
            }
        };
        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, []);

    const onCustomBgFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setCustomBgFile(file);
            setCustomBgUrl(URL.createObjectURL(file));
        }
    };

    const handleRef1Select = (file: File) => {
        setRef1File(file);
        setRef1Url(URL.createObjectURL(file));
    };

    const handleRef2Select = (file: File) => {
        setRef2File(file);
        setRef2Url(URL.createObjectURL(file));
    };

    useEffect(() => {
        if (!rawFinalImageUrl) {
            setFinalImageUrl(null);
            return;
        }
        let cancelled = false;

        const updateFinalImage = async () => {
            if (!watermarkOptions.addWatermark) {
                setFinalImageUrl(rawFinalImageUrl);
                return;
            }

            try {
                const watermarkedUrl = await applyWatermark(rawFinalImageUrl, watermarkOptions);
                if (!cancelled) setFinalImageUrl(watermarkedUrl);
            } catch (error) {
                console.error("Failed to apply watermark:", error);
                if (!cancelled) setFinalImageUrl(rawFinalImageUrl);
            }
        };

        updateFinalImage();
        return () => { cancelled = true; };
    }, [rawFinalImageUrl, watermarkOptions]);

    const handleDragOver = (e: DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = async (e: DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
            await handleFileSelection(file);
        }
    };

    const updateImageHistory = (newImageUrl: string) => {
        setHistory(prev => {
            const newHistory = prev.slice(0, historyIndex + 1);
            newHistory.push(newImageUrl);
            while (newHistory.length > 20) {
                const removed = newHistory.shift();
                if (removed && removed.startsWith('blob:') && removed !== uploadedImageUrl) {
                    URL.revokeObjectURL(removed);
                }
            }
            return newHistory;
        });
        setHistoryIndex(prev => Math.min(prev + 1, 19));
    };

    const handleFileSelection = async (file: File) => {
        entryImageVersionRef.current += 1;
        setSelectedGenerationSource(null);
        setUploadedFile(file);
        setAiSuggestions({ prompts: [], colors: [] });
        setIsAnalyzing(true);
        try {
            const img = new Image();
            const objectUrl = URL.createObjectURL(file);
            img.onload = async () => {
                const MAX_WIDTH = 2048;
                const MAX_HEIGHT = 2048;
                let finalFile = file;
                let finalUrl = objectUrl;

                if (img.width > MAX_WIDTH || img.height > MAX_HEIGHT) {
                    const canvas = document.createElement('canvas');
                    const scale = Math.min(MAX_WIDTH / img.width, MAX_HEIGHT / img.height);
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                        finalUrl = canvas.toDataURL('image/png');
                        const res = await fetch(finalUrl);
                        const blob = await res.blob();
                        finalFile = new File([blob], file.name, { type: 'image/png' });
                    }
                }

                setUploadedFile(finalFile);
                setUploadedImageUrl(finalUrl);
                setUploadedImageDimensions({ width: img.width, height: img.height });
                setRawFinalImageUrl(null);
                setFinalImageUrl(null);
                setOutputImageDimensions(null);
                setHistory([]);
                setHistoryIndex(-1);

                if (ai.current) {
                    try {
                        const suggestions = await analyzeImageForSuggestions(ai.current, finalUrl, finalFile.type, modelTier);
                        setAiSuggestions(suggestions);
                    } catch (err) {
                        console.error("Could not fetch AI suggestions:", err);
                    } finally {
                        setIsAnalyzing(false);
                    }
                } else {
                    setIsAnalyzing(false);
                }
            };
            img.src = objectUrl;
        } catch (err) {
            console.error("Error loading image", err);
            setError("Failed to load image.");
            setIsAnalyzing(false);
        }
    };

    const handleRefinement = async (type: 'scratches' | 'wrinkles' | 'smudges') => {
        if (!rawFinalImageUrl || !ai.current) return;
        setIsRefining(true);
        setError(null);
        try {
            let prompt = '';
            switch (type) {
                case 'scratches':
                    prompt = "Carefully examine the main product in this image. Remove only minor dust, light scratches, and small blemishes from its surface. Crucially, do not change the material, shape, or overall appearance of the product. If the product has no such imperfections, return the original image.";
                    break;
                case 'wrinkles':
                    prompt = "Examine the product in the image. If the product is made of fabric or a similar material that can have wrinkles, subtly smooth out any minor creases. Do not change the product into fabric if it is not already fabric. The result must look natural. If the product is not fabric or has no wrinkles, return the original image.";
                    break;
                case 'smudges':
                    prompt = "Identify the primary product in the image. Remove only minor smudges, fingerprints, or small dirt marks from its surface to make it look clean. Do not alter the product's material, texture, or shape. If the product is already clean, return the original image.";
                    break;
            }

            const refinedUrl = await processEditOrRemoveBg(ai.current, {
                imageDataUrl: rawFinalImageUrl,
                mimeType: 'image/png',
                primaryGoal: 'edit',
                customPrompt: prompt,
                removeMannequin: false,
                removeWatermark: false,
                outputAspectRatio: 'original',
                addShadow: false,
                addReflection: false,
                modelTier
            });
            setRawFinalImageUrl(refinedUrl);
            setFinalImageUrl(refinedUrl);
            updateImageHistory(refinedUrl);
            addSelectedTransformToHistory(refinedUrl);
        } catch (err: any) {
            setError(err.message || "An unknown error occurred during refinement.");
        } finally {
            setIsRefining(false);
        }
    };

    const handleApplyMask = async (maskDataUrl: string) => {
        if (!rawFinalImageUrl || !ai.current) return;

        setIsMaskingMode(false);
        setIsRefining(true);
        setError(null);

        try {
            const refinedUrl = await processInpainting(ai.current, rawFinalImageUrl, maskDataUrl, 'image/png', modelTier);
            setRawFinalImageUrl(refinedUrl);
            setFinalImageUrl(refinedUrl);
            updateImageHistory(refinedUrl);
            addSelectedTransformToHistory(refinedUrl);
        } catch (err: any) {
            setError(err.message || "An unknown error occurred during object removal.");
        } finally {
            setIsRefining(false);
        }
    };

    const handleUndo = () => {
        if (historyIndex > 0) {
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            const targetUrl = history[newIndex];
            if (targetUrl) {
            setRawFinalImageUrl(targetUrl);
            setFinalImageUrl(targetUrl);
            if (selectedGenerationSource) {
                setSelectedGenerationSource({ ...selectedGenerationSource, imageUrl: targetUrl });
            }
            }
        }
    };

    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const newIndex = historyIndex + 1;
            setHistoryIndex(newIndex);
            const targetUrl = history[newIndex];
            if (targetUrl) {
            setRawFinalImageUrl(targetUrl);
            setFinalImageUrl(targetUrl);
            if (selectedGenerationSource) {
                setSelectedGenerationSource({ ...selectedGenerationSource, imageUrl: targetUrl });
            }
            }
        }
    };

    const handlePromptChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        setCustomPrompt(value);

        const lastPhrase = value.split(',').pop()?.trim().toLowerCase() || '';

        if (lastPhrase.length > 1) {
            const newFiltered: Record<string, string[]> = {};
            for (const [category, suggestions] of Object.entries(PROMPT_SUGGESTIONS)) {
                const suggestionsInCategory = suggestions.filter((suggestion: string) =>
                    suggestion.toLowerCase().includes(lastPhrase) && !value.toLowerCase().includes(suggestion.toLowerCase())
                );
                if (suggestionsInCategory.length > 0) {
                    newFiltered[category] = suggestionsInCategory;
                }
            }
            setFilteredSuggestions(newFiltered);
            setShowSuggestions(Object.keys(newFiltered).length > 0);
        } else {
            setShowSuggestions(false);
        }
    };

    const handleSuggestionClick = (suggestion: string) => {
        const parts = customPrompt.split(',');
        parts.pop();
        parts.push(` ${suggestion}`);
        let newPrompt = parts.join(',').trim();
        if (newPrompt.startsWith(',')) {
            newPrompt = newPrompt.substring(1).trim();
        }
        setCustomPrompt(newPrompt);
        setShowSuggestions(false);
        promptTextareaRef.current?.focus();
    };

    const handleAiSuggestionClick = (prompt: string, index: number) => {
        setCustomPrompt(prompt);
        setClickedSuggestionIndex(index);
        setTimeout(() => {
            setClickedSuggestionIndex(null);
        }, 400);

        setPromptPulse(true);
        setTimeout(() => {
            setPromptPulse(false);
            promptTextareaRef.current?.focus();
        }, 500);
    };

    const handleSuggestedColorClick = (color: string) => {
        setRemoveBgType('solid');
        setCustomBgColor(color);
        setSolidBgType(color.toUpperCase() === '#FFFFFF' ? 'white' : 'custom');
    };

    const handleUpscale4k = async () => {
        if (!ai.current || (!finalImageUrl && !rawFinalImageUrl)) return;
        const sourceImage = finalImageUrl || rawFinalImageUrl;
        if (!sourceImage) return;

        setProcessing(true);
        setProcessingSteps(['Analyzing details...', 'Applying 4K enhancement pipeline...', 'Finalizing high-res output...']);
        setCurrentStep(0);

        try {
            const upscaledUrl = await generate4kVersion(ai.current, sourceImage, modelTier);
            setRawFinalImageUrl(upscaledUrl);
            setFinalImageUrl(upscaledUrl);
            setTargetResolution('4K');

            const newHistoryItem: HistoryItem = {
                id: `gen_4k_${Date.now()}`,
                imageUrl: upscaledUrl,
                settings: {
                    primaryGoal: primaryGoal === 'inpaint' ? 'edit' : primaryGoal,
                    removeMannequin,
                    removeWatermark,
                    customPrompt: (customPrompt || 'Product Photo') + ' [4K Native Ultra]',
                    outputAspectRatio,
                    outputResolution: '4K',
                    removeBgType,
                    solidBgType,
                    customBgColor,
                    addShadow,
                    addReflection,
                    modelTier
                }
            };
            if (selectedGenerationSource) {
                setSelectedGenerationSource(newHistoryItem);
                applyHistorySettings(newHistoryItem.settings);
            }

            setSessionHistory(prev => {
                const nextHistory = [...prev, newHistoryItem];
                localStorage.setItem('ai_canvas_session_v1', JSON.stringify({ items: nextHistory }));
                return nextHistory;
            });
        } catch (err: any) {
            console.error("4K Upscale failed:", err);
            setError(err.message || "4K Upscale failed.");
        } finally {
            setProcessing(false);
            setProcessingSteps([]);
        }
    };

    const handleProcessImage = async (options?: { source?: HistoryItem; settings?: Partial<HistoryItem['settings']> }) => {
        const historySource = options?.source ?? selectedGenerationSource;
        if (!ai.current) return;

        let sourceFile = uploadedFile;
        if (historySource) {
            try {
                sourceFile = await createHistoryGenerationFile(historySource.imageUrl, historySource.id);
            } catch (sourceError) {
                setError(sourceError instanceof Error ? sourceError.message : 'Could not load the selected history image.');
                return;
            }
        }

        const settingsOverride = definedEditorGenerationSettings(options?.settings);
        const generationOverrides = {
            ...(historySource && sourceFile
                ? { source: { url: historySource.imageUrl, file: sourceFile } }
                : {}),
            ...(settingsOverride ? { settings: settingsOverride } : {}),
        };
        const generationRequest = resolveEditorGenerationRequest(
            { source: { url: uploadedImageUrl, file: uploadedFile }, settings: getCurrentHistorySettings() },
            generationOverrides,
        );
        if (!generationRequest) return;
        const { url: generationImageUrl, file: resolvedGenerationFile } = generationRequest.source;
        const generationFile = resolvedGenerationFile;
        const {
            primaryGoal: generationGoal,
            removeMannequin: generationRemoveMannequin,
            removeWatermark: generationRemoveWatermark,
            customPrompt: generationPrompt,
            outputAspectRatio: generationAspectRatio,
            outputResolution: generationResolution,
            removeBgType: generationRemoveBgType,
            solidBgType: generationSolidBgType,
            customBgColor: generationCustomBgColor,
            addShadow: generationAddShadow,
            addReflection: generationAddReflection,
            modelTier: generationModelTier,
        } = generationRequest.settings;

        requestCancelledRef.current = false;
        setError(null);
        setProcessing(true);
        setCurrentStep(0);

        let steps = ['Analyzing primary image & references...', 'Synthesizing 4K composition...', 'Refining lighting & textures...'];
        if (generationGoal === 'remove_bg') {
            steps = ['Detecting product subject...', 'Isolating background...', 'Applying background & lighting...'];
        }
        setProcessingSteps(steps);

        const stepThrough = async () => {
            for (let i = 0; i < steps.length; i++) {
                if (requestCancelledRef.current) return;
                setCurrentStep(i);
                await new Promise(res => setTimeout(res, 800 + Math.random() * 500));
            }
        };
        stepThrough();

        try {
            // Helper to ensure we have a data URL for Gemini
            const ensureDataUrl = async (url: string, file?: File | null): Promise<string> => {
                if (!url || typeof url !== 'string') return url || '';
                if (url.startsWith('data:')) return url;
                try {
                    return await convertToFormat(url, (file?.type.split('/')[1] as any) || 'png');
                } catch (e) {
                    console.error("Failed to convert to data URL", e);
                    return url; // Fallback
                }
            };

            let processedImageUrl: string;

            // Collect up to 2 reference images (Ingredient + Model Context)
            const activeRefImages: ReferenceImageOption[] = [];
            if (ref1Url) {
                const dataUrl = await ensureDataUrl(ref1Url, ref1File);
                activeRefImages.push({
                    dataUrl,
                    mimeType: ref1File?.type || 'image/png',
                    type: 'ingredient',
                    label: ref1Label || 'Ingredient / Pattern'
                });
            }
            if (ref2Url) {
                const dataUrl = await ensureDataUrl(ref2Url, ref2File);
                activeRefImages.push({
                    dataUrl,
                    mimeType: ref2File?.type || 'image/png',
                    type: 'model',
                    label: ref2Label || 'Model / Setting Context'
                });
            }

            const mainImageDataUrl = await ensureDataUrl(generationImageUrl, generationFile);

            if (generationGoal === 'remove_bg' && generationRemoveBgType === 'image') {
                const backgroundUrl = backgroundSource === 'library' ? selectedLibraryBg : customBgUrl;
                const backgroundFile = backgroundSource === 'custom' ? customBgFile : null;

                if (!backgroundUrl) throw new Error("Please select or upload a background image.");

                const bgMimeType = backgroundFile ? backgroundFile.type : 'image/webp';
                const bgDataUrl = await ensureDataUrl(backgroundUrl, backgroundFile);

                processedImageUrl = await processBackgroundReplacement(ai.current, {
                    productImageDataUrl: mainImageDataUrl,
                    productMimeType: generationFile.type,
                    backgroundImageDataUrl: bgDataUrl,
                    backgroundMimeType: bgMimeType,
                    addShadow: generationAddShadow,
                    addReflection: generationAddReflection,
                    modelTier: generationModelTier
                });
            } else {
                const shouldResize = generationAspectRatio !== 'original' && (generationGoal === 'edit' || (generationGoal === 'remove_bg' && generationRemoveBgType !== 'image'));
                let imageForProcessing = { url: mainImageDataUrl, mimeType: generationFile.type };

                if (shouldResize) {
                    imageForProcessing.url = await resizeCanvas(mainImageDataUrl, generationAspectRatio);
                    imageForProcessing.mimeType = 'image/png';
                }

                let backgroundOptionForApi;
                if (generationGoal === 'remove_bg') {
                    if (generationRemoveBgType === 'transparent') {
                        backgroundOptionForApi = { type: 'transparent' as const };
                    } else if (generationRemoveBgType === 'solid' && generationSolidBgType === 'white') {
                        backgroundOptionForApi = { type: 'white' as const };
                    } else if (generationRemoveBgType === 'solid') {
                        backgroundOptionForApi = { type: 'custom' as const, color: generationCustomBgColor };
                    }
                }

                processedImageUrl = await processEditOrRemoveBg(ai.current, {
                    imageDataUrl: imageForProcessing.url,
                    mimeType: imageForProcessing.mimeType,
                    referenceImages: activeRefImages.length > 0 ? activeRefImages : undefined,
                    customPrompt: generationPrompt,
                    removeMannequin: generationRemoveMannequin,
                    removeWatermark: generationRemoveWatermark,
                    outputAspectRatio: generationAspectRatio,
                    addShadow: generationAddShadow,
                    addReflection: generationAddReflection,
                    primaryGoal: generationGoal === 'inpaint' ? 'edit' : generationGoal,
                    backgroundOption: backgroundOptionForApi,
                    modelTier: generationModelTier,
                    imageSize: generationResolution ?? targetResolution,
                });
            }

            if (requestCancelledRef.current) return;
            const croppedImageUrl = await cropBlackBars(processedImageUrl);

            if (requestCancelledRef.current) return;
            setRawFinalImageUrl(croppedImageUrl);
            setFinalImageUrl(croppedImageUrl);

            setHistory([croppedImageUrl]);
            setHistoryIndex(0);

            const img = new Image();
            img.onload = () => setOutputImageDimensions({ width: img.width, height: img.height });
            img.src = croppedImageUrl;

            const currentSettings: HistorySettings = {
                ...generationRequest.settings,
                primaryGoal: generationGoal === 'inpaint' ? 'edit' : generationGoal,
            };
            const newHistoryItem: HistoryItem = { id: `gen_${Date.now()}`, imageUrl: croppedImageUrl, settings: currentSettings };

            if (historySource) setSelectedGenerationSource(newHistoryItem);

            setSessionHistory(prev => {
                const nextHistory = [...prev, newHistoryItem];
                return nextHistory;
            });

        } catch (err: any) {
            if (requestCancelledRef.current) return;
            console.error(err);
            setError(err.message || "An unknown error occurred.");
        } finally {
            if (!requestCancelledRef.current) {
                setProcessing(false);
                setProcessingSteps([]);
            }
        }
    };

    const handleSendActiveImageToBatch = async () => {
        const activeImageUrl = rawFinalImageUrl || uploadedImageUrl;
        if (!activeImageUrl || isSendingToBatch) return;

        setIsSendingToBatch(true);
        try {
            const response = await fetch(activeImageUrl);
            if (!response.ok) throw new Error('The active editor image could not be read.');

            const imageBlob = await response.blob();
            const imageType = imageBlob.type || uploadedFile?.type || 'image/png';
            if (!imageType.startsWith('image/')) {
                throw new Error('The active editor image is not a supported image file.');
            }

            const extensionByType: Record<string, string> = {
                'image/jpeg': '.jpg',
                'image/png': '.png',
                'image/webp': '.webp',
                'image/svg+xml': '.svg',
            };
            const originalName = uploadedFile?.name || 'product-image';
            const baseName = originalName.replace(/\.[^/.]+$/, '') || 'product-image';
            const originalExtension = originalName.match(/\.[^/.]+$/)?.[0] || '.png';
            const file = new File([imageBlob], `${baseName}${extensionByType[imageType] || originalExtension}`, {
                type: imageType,
            });

            setIsSendingToBatch(false);
            navigate('/batch', {
                state: {
                    editorBatchHandoff: {
                        id: `editor-${Date.now()}-${Math.random().toString(36).slice(2)}`,
                        file,
                    },
                },
            });
        } catch (handoffError) {
            setError(handoffError instanceof Error ? handoffError.message : 'The active image could not be sent to Batch Studio.');
            setIsSendingToBatch(false);
        }
    };

    const renderLeftSidebar = () => (
        <aside className="main-editor-sidebar">
            <div className="sidebar-brand">
                <h2>Single Image Editor</h2>
                <span>Precision Product & Multi-Reference Editor</span>
            </div>

            <div className="sidebar-section">
                <h3>Primary Goal</h3>
                <div className="radio-group-vertical">
                    <label className={`radio-label ${primaryGoal === 'edit' ? 'active' : ''}`}>
                        <input type="radio" value="edit" checked={primaryGoal === 'edit'} onChange={() => setPrimaryGoal('edit')} />
                        AI Edit Scene & Composition
                    </label>
                    <label className={`radio-label ${primaryGoal === 'remove_bg' ? 'active' : ''}`}>
                        <input type="radio" value="remove_bg" checked={primaryGoal === 'remove_bg'} onChange={() => setPrimaryGoal('remove_bg')} />
                        Remove Background
                    </label>
                    <label className={`radio-label ${primaryGoal === 'inpaint' ? 'active' : ''}`}>
                        <input type="radio" value="inpaint" checked={primaryGoal === 'inpaint'} onChange={() => setPrimaryGoal('inpaint')} />
                        Inpaint / Touchup
                    </label>
                </div>
            </div>

            {/* Reference Images Section (Starting with 2 Reference Slots) */}
            <div className="sidebar-section reference-section-box">
                <div className="section-header-flex">
                    <h3>Reference Ingredients & Model</h3>
                    <span className="badge-beta">2 Reference Slots</span>
                </div>
                <p className="section-subtext">Add ingredient patterns (e.g., Aso-Oke) or model contexts alongside your product.</p>

                <div className="reference-cards-grid">
                    {/* Reference Slot 1: Ingredient / Pattern */}
                    <div className="reference-slot-card">
                        <div className="slot-title-bar">
                            <span className="slot-badge slot-1">Ref 1: Ingredient / Pattern</span>
                            {ref1Url && <button className="btn-text-danger" onClick={() => { setRef1Url(null); setRef1File(null); }}>Clear</button>}
                        </div>
                        {ref1Url ? (
                            <div className="ref-preview-container">
                                <img src={ref1Url} alt="Ref 1 Ingredient" className="ref-thumbnail" />
                                <input
                                    type="text"
                                    className="ref-label-input"
                                    value={ref1Label}
                                    onChange={(e) => setRef1Label(e.target.value)}
                                    placeholder="Label (e.g. Aso-Oke Fabric)"
                                />
                            </div>
                        ) : (
                            <div className="ref-empty-box" onClick={() => ref1InputRef.current?.click()}>
                                <span>+ Upload Ref 1 (e.g. Aso-Oke Pattern)</span>
                            </div>
                        )}
                        <input
                            type="file"
                            ref={ref1InputRef}
                            style={{ display: 'none' }}
                            accept="image/*"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleRef1Select(file);
                            }}
                        />
                        {!ref1Url && (
                            <button
                                className="btn-preset-sample"
                                onClick={() => {
                                    setRef1Url(generateAsoOkePatternSample());
                                    setRef1Label('Aso-Oke Pattern');
                                }}
                            >
                                ✨ Sample Aso-Oke Pattern
                            </button>
                        )}
                    </div>

                    {/* Reference Slot 2: Model / Subject Context */}
                    <div className="reference-slot-card">
                        <div className="slot-title-bar">
                            <span className="slot-badge slot-2">Ref 2: Model / Context</span>
                            {ref2Url && <button className="btn-text-danger" onClick={() => { setRef2Url(null); setRef2File(null); }}>Clear</button>}
                        </div>
                        {ref2Url ? (
                            <div className="ref-preview-container">
                                <img src={ref2Url} alt="Ref 2 Model Context" className="ref-thumbnail" />
                                <input
                                    type="text"
                                    className="ref-label-input"
                                    value={ref2Label}
                                    onChange={(e) => setRef2Label(e.target.value)}
                                    placeholder="Label (e.g. Female Model)"
                                />
                            </div>
                        ) : (
                            <div className="ref-empty-box" onClick={() => ref2InputRef.current?.click()}>
                                <span>+ Upload Ref 2 (e.g. Female Model)</span>
                            </div>
                        )}
                        <input
                            type="file"
                            ref={ref2InputRef}
                            style={{ display: 'none' }}
                            accept="image/*"
                            onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleRef2Select(file);
                            }}
                        />
                        {!ref2Url && (
                            <button
                                className="btn-preset-sample"
                                onClick={() => {
                                    setRef2Url(generateModelContextSample());
                                    setRef2Label('Female Model Context');
                                }}
                            >
                                ✨ Sample Female Model
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {primaryGoal === 'remove_bg' && (
                <div className="sidebar-section">
                    <h3>Background Options</h3>
                    <div className="radio-group-vertical" style={{ marginBottom: '1rem' }}>
                        <label className={`radio-label ${removeBgType === 'transparent' ? 'active' : ''}`}>
                            <input type="radio" value="transparent" checked={removeBgType === 'transparent'} onChange={() => setRemoveBgType('transparent')} />
                            Transparent PNG
                        </label>
                        <label className={`radio-label ${removeBgType === 'solid' ? 'active' : ''}`}>
                            <input type="radio" value="solid" checked={removeBgType === 'solid'} onChange={() => setRemoveBgType('solid')} />
                            Solid Color
                        </label>
                        <label className={`radio-label ${removeBgType === 'image' ? 'active' : ''}`}>
                            <input type="radio" value="image" checked={removeBgType === 'image'} onChange={() => setRemoveBgType('image')} />
                            Image Replacement
                        </label>
                    </div>

                    {removeBgType === 'solid' && (
                        <div className="control-subgroup">
                            <label>Pick Color</label>
                            <input type="color" value={customBgColor} onChange={(e) => {
                                const color = e.target.value;
                                setCustomBgColor(color);
                                setSolidBgType(color.toUpperCase() === '#FFFFFF' ? 'white' : 'custom');
                            }} style={{ width: '100%', height: '40px', borderRadius: '6px', cursor: 'pointer' }} />
                            {aiSuggestions.colors.length > 0 && (
                                <div className="suggested-colors" style={{ marginTop: '0.75rem' }}>
                                    <div className="suggested-colors-label">✨ AI Suggestions</div>
                                    <div className="suggested-colors-palette">
                                        {aiSuggestions.colors.map((color, i) => (
                                            <div
                                                key={i}
                                                className="color-swatch"
                                                style={{ backgroundColor: color }}
                                                title={color}
                                                onClick={() => handleSuggestedColorClick(color)}
                                            ></div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {removeBgType === 'image' && (
                        <div className="control-subgroup">
                            <div className="radio-group-vertical" style={{ width: '100%' }}>
                                <label className={`radio-label ${backgroundSource === 'library' ? 'active' : ''}`}>
                                    <input type="radio" value="library" checked={backgroundSource === 'library'} onChange={() => setBackgroundSource('library')} />
                                    From Library
                                </label>
                                <label className={`radio-label ${backgroundSource === 'custom' ? 'active' : ''}`}>
                                    <input type="radio" value="custom" checked={backgroundSource === 'custom'} onChange={() => setBackgroundSource('custom')} />
                                    Upload Custom
                                </label>
                            </div>

                            {backgroundSource === 'library' && (
                                <div className="background-library-grid">
                                    {BACKGROUND_IMAGES.map(bg => (
                                        <div
                                            key={bg.name}
                                            className={`background-thumbnail ${selectedLibraryBg === bg.src ? 'selected' : ''}`}
                                            onClick={() => setSelectedLibraryBg(bg.src)}
                                            title={bg.alt}
                                        >
                                            <img src={bg.src} alt={bg.alt} loading="lazy" />
                                        </div>
                                    ))}
                                </div>
                            )}

                            {backgroundSource === 'custom' && (
                                <div className="custom-background-uploader" style={{ width: '100%' }}>
                                    <input type="file" accept="image/*" onChange={onCustomBgFileSelect} ref={customBgInputRef} style={{ display: 'none' }} />
                                    <button className="btn-upload" onClick={() => customBgInputRef.current?.click()} style={{ width: '100%' }}>
                                        {customBgUrl ? 'Change Background' : 'Upload Background'}
                                    </button>
                                    {customBgUrl && <img src={customBgUrl} alt="Custom background preview" className="custom-background-preview" />}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {primaryGoal === 'edit' && (
                <div className="sidebar-section">
                    <h3>Output Aspect Ratio</h3>
                    <AspectRatioSelector
                        value={outputAspectRatio}
                        setValue={setOutputAspectRatio}
                    />
                </div>
            )}
        </aside>
    );

    const renderRightSidebar = () => (
        <aside className="main-editor-properties">
            {primaryGoal !== 'remove_bg' && (
                <div className="sidebar-section">
                    <h3>AI Prompt Direction</h3>
                    <div style={{ position: 'relative' }}>
                        <textarea
                            ref={promptTextareaRef}
                            className={`custom-prompt-textarea ${promptPulse ? 'pulse-focus' : ''}`}
                            placeholder="e.g., place the single diamond jewelry on Aso-Oke fabric worn by a female model with luxury studio lighting"
                            value={customPrompt}
                            onChange={handlePromptChange}
                            onFocus={handlePromptChange}
                            onKeyDown={(e) => e.key === 'Escape' && setShowSuggestions(false)}
                            rows={4}
                        />

                        {promptConflictWarning && (
                            <div className="prompt-warning">{promptConflictWarning}</div>
                        )}

                        {showSuggestions && Object.keys(filteredSuggestions).length > 0 && (
                            <div className="prompt-suggestions-container" ref={suggestionsContainerRef}>
                                {Object.entries(filteredSuggestions).map(([category, suggestions]) => (
                                    <div key={category}>
                                        <div className="suggestion-category">{category.replace(/([A-Z])/g, ' $1').trim()}</div>
                                        {suggestions.map(suggestion => (
                                            <div
                                                key={suggestion}
                                                className="suggestion-item"
                                                onMouseDown={() => handleSuggestionClick(suggestion)}
                                            >
                                                {suggestion}
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        )}

                        {(isAnalyzing || aiSuggestions.prompts.length > 0) && (
                            <div className="ai-suggestions-container">
                                {isAnalyzing && <div className="ai-suggestions-loader">Analyzing image for suggestions...</div>}
                                {aiSuggestions.prompts.length > 0 && (
                                    <>
                                        <h5 className="ai-suggestions-header">✨ AI Suggestions</h5>
                                        <div className="ai-suggestions-list">
                                            {aiSuggestions.prompts.map((prompt, index) => (
                                                <button
                                                    key={index}
                                                    className={`suggestion-card ${clickedSuggestionIndex === index ? 'clicked' : ''}`}
                                                    onClick={() => handleAiSuggestionClick(prompt, index)}
                                                >
                                                    <span className="suggestion-card-icon">+</span>
                                                    <span className="suggestion-card-text">{prompt}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="prompt-chips-container">
                        <span className="chip-label">Quick Ideas:</span>
                        <button
                            className="prompt-chip"
                            onClick={() => setCustomPrompt('Diamond jewelry placed on Aso-Oke traditional fabric backdrop with soft studio spotlight')}
                        >
                            💎 Jewelry + Aso-Oke
                        </button>
                        <button
                            className="prompt-chip"
                            onClick={() => setCustomPrompt('Female model wearing the product on a luxury podium with soft shadow')}
                        >
                            💃 Female Model Wear
                        </button>
                        <button
                            className="prompt-chip"
                            onClick={() => setCustomPrompt('Pristine 4K e-commerce display on warm marble pedestal')}
                        >
                            🏛️ Marble Pedestal 4K
                        </button>
                    </div>
                </div>
            )}

            <div className="sidebar-section">
                <h3>Target Quality & Resolution</h3>
                <div className="resolution-pills-grid">
                    <button
                        className={`res-pill ${targetResolution === '4K' ? 'active' : ''}`}
                        onClick={() => setTargetResolution('4K')}
                    >
                        <span className="res-title">4K Ultra HD</span>
                        <span className="res-desc">4096px Clean Quality</span>
                    </button>
                    <button
                        className={`res-pill ${targetResolution === '2K' ? 'active' : ''}`}
                        onClick={() => setTargetResolution('2K')}
                    >
                        <span className="res-title">2K QHD</span>
                        <span className="res-desc">2048px Standard HD</span>
                    </button>
                    <button
                        className={`res-pill ${targetResolution === '1K' ? 'active' : ''}`}
                        onClick={() => setTargetResolution('1K')}
                    >
                        <span className="res-title">1K Fast</span>
                        <span className="res-desc">1024px Quick Draft</span>
                    </button>
                </div>
            </div>

            <div className="sidebar-section">
                <h3>Refinement Toggles</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '0.5rem' }}>
                    <ToggleSwitch
                        id="add-shadow"
                        checked={addShadow}
                        onChange={(e) => setAddShadow(e.target.checked)}
                        label="Add Realistic Drop Shadow"
                    />
                    <ToggleSwitch
                        id="add-reflection"
                        checked={addReflection}
                        onChange={(e) => setAddReflection(e.target.checked)}
                        label="Add Surface Reflection"
                    />
                    <ToggleSwitch
                        id="remove-mannequin"
                        checked={removeMannequin}
                        onChange={(e) => setRemoveMannequin(e.target.checked)}
                        label="Remove Mannequin / Hanger"
                    />
                </div>
            </div>

            <div className="sidebar-section">
                <h3>Model Engine</h3>
                <div className="control-subgroup">
                    <select value={modelTier} onChange={(e) => setModelTier(e.target.value as ModelTier)} className="model-select">
                        <option value="pro">Gemini 3 Pro (High Quality Precision)</option>
                        <option value="standard">Standard (Fast Generation)</option>
                    </select>
                </div>
            </div>

            <div className="sidebar-section">
                <button
                    className="btn btn-primary btn-generate"
                    disabled={processing || (!selectedGenerationSource && !uploadedImageUrl)}
                    onClick={() => void handleProcessImage()}
                >
                    {processing ? 'Processing Composition...' : `Generate ${targetResolution} AI Image`}
                </button>
            </div>

            {rawFinalImageUrl && !processing && (
                <div className="sidebar-section" style={{ paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                    <div className="refinement-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <h3>Refine Result</h3>
                        <div className="history-actions" style={{ display: 'flex', gap: '0.5rem' }}>
                            <button className="history-btn" onClick={handleUndo} disabled={historyIndex <= 0} title="Undo">
                                ↺ Undo
                            </button>
                            <button className="history-btn" onClick={handleRedo} disabled={historyIndex >= history.length - 1} title="Redo">
                                ↻ Redo
                            </button>
                        </div>
                    </div>

                    <h3>✨ AI Touch-up</h3>
                    <div className="touchup-actions" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <button
                            className="btn btn-primary-outline"
                            onClick={() => setIsMaskingMode(true)}
                            disabled={!rawFinalImageUrl || isRefining}
                        >
                            🖌️ Remove Object
                        </button>
                        <div className="touchup-subgrid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                            <button
                                className="btn btn-primary-outline"
                                onClick={() => handleRefinement('scratches')}
                                disabled={isRefining}
                            >
                                Remove Scratches
                            </button>
                            <button
                                className="btn btn-primary-outline"
                                onClick={() => handleRefinement('wrinkles')}
                                disabled={isRefining}
                            >
                                Smooth Wrinkles
                            </button>
                            <button
                                className="btn btn-primary-outline"
                                onClick={() => handleRefinement('smudges')}
                                disabled={isRefining}
                            >
                                Remove Smudges
                            </button>
                            <button
                                className="btn btn-primary-outline"
                                onClick={handleUpscale4k}
                                disabled={isRefining}
                            >
                                Upscale 4K
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {finalImageUrl && !processing && (
                <>
                    <div className="sidebar-section" style={{ paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                        <WatermarkEditor options={watermarkOptions} setOptions={setWatermarkOptions} />
                    </div>
                    <div className="sidebar-section">
                        <DownloadOptions
                            format={downloadFormat}
                            setFormat={setDownloadFormat}
                        />
                        <button
                            type="button"
                            className="btn btn-primary"
                            style={{ marginTop: '0.75rem' }}
                            onClick={async () => {
                                if (!finalImageUrl) return;
                                try {
                                    const formatted = await convertToFormat(finalImageUrl, downloadFormat);
                                    const a = document.createElement('a');
                                    a.href = formatted;
                                    a.download = `product-canvas-4k-${Date.now()}.${downloadFormat}`;
                                    a.click();
                                } catch (e) {
                                    console.error('Download conversion failed:', e);
                                    const a = document.createElement('a');
                                    a.href = finalImageUrl;
                                    a.download = `product-canvas-4k-${Date.now()}.png`;
                                    a.click();
                                }
                            }}
                        >
                            Download {downloadFormat.toUpperCase()}
                        </button>
                    </div>
                </>
            )}
        </aside>
    );

    if (sessionLoadStatus === 'loading' || sessionLoadStatus === 'unavailable') {
        return (
            <div className="main-editor-page">
                <main
                    className="canvas-placeholder"
                    role={sessionLoadStatus === 'unavailable' ? 'alert' : 'status'}
                    aria-live="polite"
                    style={{ minHeight: 'calc(100vh - var(--header-height))', flexDirection: 'column', gap: '1rem' }}
                >
                    {sessionLoadStatus === 'loading' ? (
                        <p>Checking for a saved workspace…</p>
                    ) : (
                        <>
                            <h2>Saved workspace is temporarily unavailable</h2>
                            <p>Your local session could not be read. It has not been cleared. Retry to recover it before continuing.</p>
                            <button className="btn btn-primary" type="button" onClick={() => void loadSavedSession()}>
                                Retry session recovery
                            </button>
                        </>
                    )}
                </main>
            </div>
        );
    }

    return (
        <div className={`main-editor-page ${isMaskingMode ? 'is-masking' : ''}`}>
            {previewImage && (
                <ImagePreviewModal
                    src={previewImage.src}
                    alt={previewImage.alt}
                    onClose={() => setPreviewImage(null)}
                />
            )}
            {isMaskingMode && rawFinalImageUrl && (
                <MaskingCanvas
                    imageUrl={rawFinalImageUrl}
                    onApply={handleApplyMask}
                    onExit={() => setIsMaskingMode(false)}
                />
            )}
            {sessionPromptVisible && (
                <div className="restore-session-prompt" style={{ padding: '0.75rem 1rem', background: 'var(--panel-background)', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <p style={{ margin: 0, fontSize: '0.9rem' }}>
                        <strong>Welcome back!</strong> Your previous session was restored.
                    </p>
                    <div className="restore-session-actions" style={{ display: 'flex', gap: '0.5rem' }}>
                        <button className="btn-secondary-action" onClick={async () => { sessionReadVersionRef.current += 1; entryImageVersionRef.current += 1; await db.clearSession(); setSessionLoadStatus('ready-empty'); setSessionPromptVisible(false); setSelectedGenerationSource(null); setUploadedFile(null); setUploadedImageUrl(null); setRawFinalImageUrl(null); setFinalImageUrl(null); setSessionHistory([]); setHistory([]); setHistoryIndex(-1); }}>Start New</button>
                        <button className="btn-primary-action" onClick={() => setSessionPromptVisible(false)}>Restore Session</button>
                    </div>
                </div>
            )}
            <div className="main-editor-layout">
                <GlobalSidebar />

                {/* Sidebar / Tools */}
                {renderLeftSidebar()}

                {/* Canvas Area */}
                <main
                    className={`main-editor-canvas-area ${isDragging ? 'dragging' : ''}`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                >
                    {uploadedImageUrl && !processing && (
                        <div className="canvas-header-bar">
                            <div className="view-mode-tabs">
                                <button className={`tab-btn ${viewMode === 'result' ? 'active' : ''}`} onClick={() => setViewMode('result')}>
                                    Result AI
                                </button>
                                <button className={`tab-btn ${viewMode === 'original' ? 'active' : ''}`} onClick={() => setViewMode('original')}>
                                    Original Subject
                                </button>
                                <button className={`tab-btn ${viewMode === 'split' ? 'active' : ''}`} onClick={() => setViewMode('split')}>
                                    Side-by-Side Compare
                                </button>
                            </div>

                            {(finalImageUrl || rawFinalImageUrl) && (
                                <div className="canvas-quick-actions">
                                    <button className="btn-action-4k" onClick={handleUpscale4k}>
                                        ✨ Upscale to Clean 4K
                                    </button>
                                </div>
                            )}
                            {uploadedImageUrl && (
                                <div className="canvas-quick-actions">
                                    <button
                                        className="btn-secondary-action"
                                        type="button"
                                        onClick={handleSendActiveImageToBatch}
                                        disabled={processing || isSendingToBatch}
                                        aria-label="Send active image to Batch Studio"
                                    >
                                        {isSendingToBatch ? 'Preparing batch image…' : 'Send to Batch Studio'}
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {processing && (
                        <EnhancedLoader
                            processingSteps={processingSteps}
                            currentStep={currentStep}
                            onCancel={() => { requestCancelledRef.current = true; }}
                        />
                    )}
                    {!processing && error && (
                        <div className="canvas-error-overlay">
                            <p>{error}</p>
                            <button className="btn btn-primary-outline" onClick={() => setError(null)}>Dismiss</button>
                        </div>
                    )}
                    {!uploadedImageUrl && !finalImageUrl ? (
                        <div className="canvas-placeholder">
                            <div className="upload-prompt">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5, marginBottom: '0.5rem' }}>
                                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                                    <circle cx="8.5" cy="8.5" r="1.5"></circle>
                                    <polyline points="21 15 16 10 5 21"></polyline>
                                </svg>
                                <p style={{ fontWeight: 600, color: 'var(--text-color)', marginBottom: '0.25rem' }}>Drag and drop product image here</p>
                                <p className="text-sm" style={{ marginBottom: '1.25rem' }}>or click to browse from computer</p>
                                <button
                                    className="btn btn-primary"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    Upload Primary Product
                                </button>
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    style={{ display: 'none' }}
                                    accept="image/*"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleFileSelection(file);
                                    }}
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="canvas-workspace">
                            {viewMode === 'result' && (
                                <div className="image-display-wrapper">
                                    <img src={finalImageUrl || uploadedImageUrl || undefined} alt="Workspace Result" className="workspace-image" />
                                    {targetResolution === '4K' && finalImageUrl && (
                                        <div className="badge-4k-overlay">4K Ultra Quality</div>
                                    )}
                                </div>
                            )}

                            {viewMode === 'original' && (
                                <div className="image-display-wrapper">
                                    <img src={uploadedImageUrl || undefined} alt="Original Product" className="workspace-image" />
                                    <div className="badge-4k-overlay original">Original Product</div>
                                </div>
                            )}

                            {viewMode === 'split' && (
                                <div className="split-comparison-grid">
                                    <div className="split-card">
                                        <span className="split-label">Original Subject</span>
                                        <img src={uploadedImageUrl || undefined} alt="Original" />
                                    </div>
                                    <div className="split-card">
                                        <span className="split-label">Generated Composition</span>
                                        <img src={finalImageUrl || uploadedImageUrl || undefined} alt="Result" />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {sessionHistory.length > 0 && !processing && (
                        <div className="main-editor-history-tray">
                            <GenerationHistoryTray
                                images={sessionHistory}
                                activeImageUrl={rawFinalImageUrl}
                                activeImageId={selectedGenerationSource?.id ?? null}
                                onSelectImage={(item) => {
                                    const selected = selectEditorHistoryImage(item.imageUrl);
                                    setSelectedGenerationSource(item);
                                    setRawFinalImageUrl(selected.rawImageUrl);
                                    setFinalImageUrl(selected.displayedImageUrl);
                                    setHistory(selected.refinementHistory);
                                    setHistoryIndex(selected.refinementHistoryIndex);
                                    setViewMode(selected.viewMode);
                                    applyHistorySettings(item.settings);
                                }}
                                onDeleteImage={(item) => {
                                    const remainingHistory = sessionHistory.filter(h => h.id !== item.id);
                                    setSessionHistory(remainingHistory);
                                    if (selectedGenerationSource?.id === item.id || rawFinalImageUrl === item.imageUrl || finalImageUrl === item.imageUrl) {
                                        const fallback = remainingHistory[remainingHistory.length - 1];
                                        if (fallback) {
                                            const selected = selectEditorHistoryImage(fallback.imageUrl);
                                            setSelectedGenerationSource(fallback);
                                            setRawFinalImageUrl(selected.rawImageUrl);
                                            setFinalImageUrl(selected.displayedImageUrl);
                                            setHistory(selected.refinementHistory);
                                            setHistoryIndex(selected.refinementHistoryIndex);
                                            setViewMode(selected.viewMode);
                                            applyHistorySettings(fallback.settings);
                                        } else {
                                            setSelectedGenerationSource(null);
                                            setRawFinalImageUrl(null);
                                            setFinalImageUrl(uploadedImageUrl);
                                            setHistory([]);
                                            setHistoryIndex(-1);
                                            setViewMode('result');
                                        }
                                    }
                                }}
                                onPreviewImage={(item) => setPreviewImage({ src: item.imageUrl, alt: 'Generated result preview' })}
                                onDownloadImage={(item) => {
                                    const a = document.createElement('a');
                                    a.href = item.imageUrl;
                                    a.download = `product-canvas-history-${Date.now()}.png`;
                                    a.click();
                                }}
                                onRegenerate={(item) => {
                                    setSelectedGenerationSource(item);
                                    applyHistorySettings(item.settings);
                                    void handleProcessImage({
                                        source: item,
                                        settings: item.settings,
                                    });
                                }}
                            />
                        </div>
                    )}
                </main>

                {/* Right Panel / Properties */}
                {renderRightSidebar()}
            </div>
        </div>
    );
};

export default MainEditorPage;
