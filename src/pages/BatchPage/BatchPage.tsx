/**
 * BatchPage implements a bulk-image processing pipeline.
 * It allows users to drop multiple images, configure common settings
 * (like smart cropping and background modification) and process them concurrently.
 * Also tracks estimated token cost and zip exports.
 */
import React, { FC, useState, useRef, useEffect, useCallback, DragEvent, MouseEvent, KeyboardEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createGeminiClient, type GeminiClient } from '../../services/geminiService';
import { processEditOrRemoveBg, getSubjectCoordinates, generateFilenameFromImage } from '../../services/geminiService';
import { cropBlackBars, getSubjectAwareCrop, cropToAspectRatio, resizeCanvas } from '../../utils/imageUtils';
import * as db from '../../utils/db';
import { runBatchQueue, admitBatchItems, isBatchTaskRetryable, estimateBatchCost, throwIfBatchTaskFailed, DEFAULT_CAPACITY_CONFIG, type BatchQueueTelemetry } from '../../utils/batchUtils';
import { useBatchHydrator } from '../../hooks/useBatchHydrator';
import { useBatchWriterLock } from '../../hooks/useBatchWriterLock';
import AspectRatioSelector from '../../components/AspectRatioSelector/AspectRatioSelector';
import ToggleSwitch from '../../components/ToggleSwitch/ToggleSwitch';
import BeforeAfterModal from '../../components/BeforeAfterModal/BeforeAfterModal';
import BatchHistoryModal from '../../components/BatchHistoryModal/BatchHistoryModal';
import QuotaGuideModal from '../../components/QuotaGuideModal/QuotaGuideModal';
import NotificationPermissionModal from '../../components/NotificationPermissionModal/NotificationPermissionModal';
import GlobalSidebar from '../../components/GlobalSidebar/GlobalSidebar';
import BatchNamingStudio from '../../components/BatchNamingStudio/BatchNamingStudio';
import { ExportBatchItemInput, ExportFormat, NamingConfig } from '../../types/export';
import { DEFAULT_NAMING_CONFIG } from '../../services/namingEngine';
import { DEFAULT_EXPORT_OPTIONS, exportBatchFormatsToZip } from '../../services/exportService';
import './BatchPage.css';

// --- CONSTANTS ---
const CAPACITY_LIMIT = DEFAULT_CAPACITY_CONFIG.defaultOperatingCapacity;
const ITEMS_PER_PAGE = 10;
const BATCH_SETTINGS_KEY = 'product_canvas_batch_settings';
const BATCH_EXPORT_NAMING_CONFIG: NamingConfig = {
    ...DEFAULT_NAMING_CONFIG,
    template: '[Product]',
    casing: 'none',
    collisionStrategy: 'number_suffix'
};

// Simple "Ding" sound (Base64 MP3)
const SUCCESS_SOUND = "data:audio/mp3;base64,//uQxAAAAANIAAAAAExBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//uQxAAAAANIAAAAAExBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq";

// --- WORKER CODE ---
const WORKER_CODE = `
self.onmessage = function(e) {
    if (e.data === 'START') {
        if (self.timer) clearInterval(self.timer);
        self.timer = setInterval(() => {
            self.postMessage('TICK');
        }, 1000);
    } else if (e.data === 'STOP') {
        if (self.timer) clearInterval(self.timer);
    }
};
`;

interface BatchTask {
    id: string;
    file: File | { name: string; type: string };
    name: string;
    imageUrl?: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    resultUrl?: string;
    error?: string;
    errorStatus?: number;
}

interface EditorBatchHandoff {
    id: string;
    file: File;
}

interface BatchPageProps {}

const BatchPage: FC<BatchPageProps> = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const batchWriterState = useBatchWriterLock();
    const consumedEditorHandoffIdsRef = useRef(new Set<string>());
    const [tasks, setTasks] = useState<BatchTask[]>([]);
    const tasksRef = useRef<BatchTask[]>([]);

    useEffect(() => {
        tasksRef.current = tasks;
    }, [tasks]);

    const syncUpdateTasks = useCallback((updater: (prev: BatchTask[]) => BatchTask[]): BatchTask[] => {
        if (batchWriterState !== 'writer') return tasksRef.current;
        const next = updater(tasksRef.current);
        tasksRef.current = next;
        setTasks(next);
        return next;
    }, [batchWriterState]);

    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [isBatchRunning, setIsBatchRunning] = useState(false);
    const scopeStopRequestedRef = useRef(false);

    const [processingTaskIds, setProcessingTaskIds] = useState<Set<string>>(new Set());
    const [isZipping, setIsZipping] = useState(false);
    const [batchStateInitialized, setBatchStateInitialized] = useState(false);
    const [exportProgressText, setExportProgressText] = useState<string>('');
    const [isDragging, setIsDragging] = useState(false);
    const [notification, setNotification] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
    const [isFetchingUrl, setIsFetchingUrl] = useState(false);
    const [showUrlInput, setShowUrlInput] = useState(false);
    const [manualUrl, setManualUrl] = useState('');
    const [comparingTask, setComparingTask] = useState<BatchTask | null>(null);

    const [currentPage, setCurrentPage] = useState(0);

    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [showQuotaModal, setShowQuotaModal] = useState(false);
    const [showNotificationModal, setShowNotificationModal] = useState(false);
    const [isNamingStudioOpen, setIsNamingStudioOpen] = useState(false);
    const [isArchiving, setIsArchiving] = useState(false);

    const [editingNameId, setEditingNameId] = useState<string | null>(null);
    const [tempName, setTempName] = useState('');
    const [namingTasks, setNamingTasks] = useState<Set<string>>(new Set());

    const [primaryGoal, setPrimaryGoal] = useState<'edit' | 'remove_bg'>('edit');
    const [customPrompt, setCustomPrompt] = useState('');
    const [outputAspectRatio, setOutputAspectRatio] = useState('original');
    const [modelTier, setModelTier] = useState<'standard' | 'pro'>('standard');
    const [isSmartCropping, setIsSmartCropping] = useState(false);

    // Advanced settings
    const [removeMannequin, setRemoveMannequin] = useState(false);
    const [removeWatermark, setRemoveWatermark] = useState(false);
    const [addShadow, setAddShadow] = useState(true);
    const [addReflection, setAddReflection] = useState(false);
    const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K' | '512px'>('1K');

    // Telemetry state
    const [telemetry, setTelemetry] = useState<BatchQueueTelemetry | null>(null);

    // UI Interactive States (collapsible & more settings)
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
        aiEngine: false,
        backdrop: false,
        canvas: false,
        export: false
    });

    const [estimatedTokens, setEstimatedTokens] = useState(0);
    const [concurrencyLevel, setConcurrencyLevel] = useState(2);
    const concurrencyRef = useRef(2);
    const [showSpeedMenu, setShowSpeedMenu] = useState(false);

    const [avgTimePerTask, setAvgTimePerTask] = useState<number>(0);
    const completedTaskTimesRef = useRef<number[]>([]);

    const [removeBgType, setRemoveBgType] = useState<'transparent' | 'solid'>('transparent');
    const [solidBgType, setSolidBgType] = useState<'white' | 'custom'>('white');
    const [customBgColor, setCustomBgColor] = useState('#FFFFFF');

    const [exportFormats, setExportFormats] = useState<Set<string>>(new Set(['png']));
    const [settingsLoaded, setSettingsLoaded] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const ai = useRef<GeminiClient | null>(null);
    const urlInputRef = useRef<HTMLInputElement>(null);
    const saveTimeoutRef = useRef<number | null>(null);
    const speedMenuRef = useRef<HTMLDivElement>(null);
    const workerRef = useRef<Worker | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const ignorePermissionPromptRef = useRef(false);

    const taskControllersRef = useRef<Map<string, AbortController>>(new Map());
    const batchQueueAbortControllerRef = useRef<AbortController | null>(null);
    const exportAbortControllerRef = useRef<AbortController | null>(null);
    const isBatchPageActiveRef = useRef(true);

    useEffect(() => {
        isBatchPageActiveRef.current = true;
        return () => {
            isBatchPageActiveRef.current = false;
            batchQueueAbortControllerRef.current?.abort();
            taskControllersRef.current.forEach(controller => controller.abort());
            exportAbortControllerRef.current?.abort();
        };
    }, []);

    const visibleTasks = tasks.slice(currentPage * ITEMS_PER_PAGE, (currentPage + 1) * ITEMS_PER_PAGE);
    const hydrationTargets = visibleTasks.map(task => ({
        id: task.id,
        hasSourceFallback: !!task.imageUrl,
        hasResultFallback: !!task.resultUrl,
        expectsResult: task.status === 'success'
    }));
    const { hydratedData, isLoading: isHydrating, error: hydrationError } = useBatchHydrator(hydrationTargets);

    const showNotification = useCallback((text: string, type: 'error' | 'info' = 'error') => {
        setNotification({ text, type });
        setTimeout(() => setNotification(null), 5000);
    }, []);

    const ensureBatchWriter = useCallback(() => {
        if (batchWriterState === 'writer') return true;
        showNotification('This batch is read-only in this tab. Close the other batch tab and reload before making changes.', 'info');
        return false;
    }, [batchWriterState, showNotification]);

    const persistBatchState = useCallback(async (batchTasks: BatchTask[]) => {
        if (batchWriterState !== 'writer') return null;
        try {
            const report = await db.saveBatchState(batchTasks);
            if (report.issues.length > 0) {
                const affectedTasks = new Set(report.issues.map(issue => issue.taskId)).size;
                showNotification(
                    `Local recovery could not store ${report.issues.length} image file(s) across ${affectedTasks} item(s). Keep this tab open and retry before leaving.`,
                    'error'
                );
            }
            return report;
        } catch (error) {
            console.error('Failed to save batch recovery state', error);
            showNotification(error instanceof RangeError
                ? `${error.message} Remove items before adding more or saving changes.`
                : 'Batch recovery could not be saved locally. Keep this tab open and retry before leaving.', 'error');
            return null;
        }
    }, [batchWriterState, showNotification]);

    useEffect(() => {
        const blob = new Blob([WORKER_CODE], { type: 'application/javascript' });
        const url = URL.createObjectURL(blob);
        workerRef.current = new Worker(url);

        audioRef.current = new Audio(SUCCESS_SOUND);
        audioRef.current.volume = 0.5;

        return () => {
            workerRef.current?.terminate();
            URL.revokeObjectURL(url);
        };
    }, []);

    useEffect(() => {
        if (isBatchRunning || processingTaskIds.size > 0) {
            workerRef.current?.postMessage('START');
        } else {
            workerRef.current?.postMessage('STOP');
        }
    }, [isBatchRunning, processingTaskIds.size]);

    useEffect(() => {
        loadLastSettings();
        const loadState = async () => {
            try {
                await db.initDB();
                const savedTasks = await db.loadBatchState();
                if (savedTasks && savedTasks.length > 0) {
                    tasksRef.current = savedTasks;
                    setTasks(savedTasks);
                    const recoveryIssues = savedTasks.filter(task => task.error?.includes('missing from local recovery storage.')).length;
                    if (recoveryIssues > 0) {
                        showNotification(`Restored ${savedTasks.length} batch record(s); ${recoveryIssues} item(s) need local image recovery. Review the item messages.`, 'error');
                    } else if (savedTasks.length > CAPACITY_LIMIT) {
                        showNotification(`Restored all ${savedTasks.length} batch records. Remove items before adding more than the current ${CAPACITY_LIMIT}-item capacity.`, 'error');
                    } else {
                        showNotification("Previous batch session restored.", "info");
                    }
                }
                setBatchStateInitialized(true);
            } catch (e) {
                console.error("Failed to load batch state", e);
                showNotification('Saved batch records could not be loaded from local storage. The stored records were not changed.', 'error');
            }
        };
        loadState();
    }, [showNotification]);

    useEffect(() => {
        if (hydrationError) showNotification(hydrationError, 'error');
    }, [hydrationError, showNotification]);

    useEffect(() => {
        if (!batchStateInitialized || batchWriterState !== 'writer') {
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
            saveTimeoutRef.current = null;
            return;
        }

        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

        saveTimeoutRef.current = window.setTimeout(() => {
            if (tasks.length > 0) {
                void persistBatchState(tasks);
            } else {
                db.clearBatchState().catch(err => {
                    console.error("Failed to clear batch", err);
                    showNotification('Batch records could not be cleared from local recovery storage.', 'error');
                });
            }
        }, 1000);

        return () => {
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        };
    }, [tasks, persistBatchState, batchStateInitialized, batchWriterState, showNotification]);

    useEffect(() => {
        const maxPage = Math.max(0, Math.ceil(tasks.length / ITEMS_PER_PAGE) - 1);
        if (currentPage > maxPage) {
            setCurrentPage(maxPage);
        }
    }, [tasks.length, currentPage]);

    useEffect(() => {
        const pendingCount = tasks.filter(t => t.status === 'pending').length;
        const tokens = estimateBatchCost(pendingCount, customPrompt, modelTier);
        setEstimatedTokens(tokens);
    }, [tasks, customPrompt, modelTier]);

    useEffect(() => {
        const handleClickOutside = (event: globalThis.MouseEvent) => {
            if (speedMenuRef.current && !speedMenuRef.current.contains(event.target as Node)) {
                setShowSpeedMenu(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        const recommended = modelTier === 'pro' ? 4 : 2;
        updateConcurrency(recommended);
    }, [modelTier]);

    const updateConcurrency = (level: number) => {
        setConcurrencyLevel(level);
        concurrencyRef.current = level;
        setShowSpeedMenu(false);
    };

    const playSuccessSound = () => {
        if (audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(e => console.log("Audio play failed", e));
        }
    };

    const triggerFeedback = useCallback((successCount: number, errorCount: number, total: number, taskName?: string) => {
        playSuccessSound();

        const isBulk = total > 1;
        const title = isBulk ? "Batch Studio Complete" : "Task Finished";
        const message = isBulk
            ? `Processed ${total} images: ${successCount} successful${errorCount > 0 ? `, ${errorCount} failed` : ''}.`
            : errorCount > 0
                ? `Image '${taskName || 'unnamed'}' failed to process.`
                : `Image '${taskName || 'unnamed'}' processed successfully.`;

        if ("Notification" in window && Notification.permission === "granted") {
            try {
                new Notification(title, { body: message });
            } catch (e) {
                console.error("OS Notification failed", e);
            }
        }

        showNotification(message, errorCount > 0 ? 'error' : 'info');
    }, [showNotification]);

    const handleRunBatchClick = () => {
        if (ignorePermissionPromptRef.current) {
            runBatch();
            return;
        }

        if ("Notification" in window) {
            if (Notification.permission === 'granted' || Notification.permission === 'denied') {
                runBatch();
            } else {
                setShowNotificationModal(true);
            }
        } else {
            runBatch();
        }
    };

    const handleNotificationActivate = async () => {
        if ("Notification" in window) {
            await Notification.requestPermission();
        }
        setShowNotificationModal(false);
        runBatch();
    };

    const handleNotificationClose = () => {
        setShowNotificationModal(false);
        ignorePermissionPromptRef.current = true;
        runBatch();
    };

    const loadLastSettings = () => {
        try {
            const saved = localStorage.getItem(BATCH_SETTINGS_KEY);
            if (saved) {
                const s = JSON.parse(saved);
                setPrimaryGoal(s.primaryGoal || 'edit');
                setCustomPrompt(s.customPrompt || '');
                setOutputAspectRatio(s.outputAspectRatio || 'original');
                setModelTier(s.modelTier || 'standard');
                setIsSmartCropping(s.isSmartCropping || false);
                setRemoveBgType(s.removeBgType || 'transparent');
                setSolidBgType(s.solidBgType || 'white');
                setCustomBgColor(s.customBgColor || '#FFFFFF');
                setRemoveMannequin(s.removeMannequin ?? false);
                setRemoveWatermark(s.removeWatermark ?? false);
                setAddShadow(s.addShadow ?? true);
                setAddReflection(s.addReflection ?? false);
                setImageSize(s.imageSize ?? '1K');
                if (s.exportFormats) setExportFormats(new Set(s.exportFormats));
            }
        } catch (e) {
            console.error(e);
        } finally {
            setSettingsLoaded(true);
        }
    };

    const saveCurrentSettings = useCallback(() => {
        const s = {
            primaryGoal, customPrompt, outputAspectRatio, modelTier, isSmartCropping,
            removeBgType, solidBgType, customBgColor,
            removeMannequin, removeWatermark, addShadow, addReflection, imageSize,
            exportFormats: Array.from(exportFormats)
        };
        localStorage.setItem(BATCH_SETTINGS_KEY, JSON.stringify(s));
    }, [
        primaryGoal, customPrompt, outputAspectRatio, modelTier, isSmartCropping,
        removeBgType, solidBgType, customBgColor,
        removeMannequin, removeWatermark, addShadow, addReflection, imageSize,
        exportFormats
    ]);

    useEffect(() => {
        if (settingsLoaded) {
            saveCurrentSettings();
        }
    }, [saveCurrentSettings, settingsLoaded]);

    const handleFiles = useCallback((files: FileList | File[] | null) => {
        if (!files || files.length === 0) return;
        if (!ensureBatchWriter()) return;
        if (!batchStateInitialized) {
            showNotification('Saved batch recovery is still loading. Try adding images again in a moment.', 'error');
            return;
        }

        const validFiles = Array.from(files).filter(f => f.type.startsWith('image/'));
        if (validFiles.length < files.length) {
            showNotification(`${files.length - validFiles.length} non-image files were skipped.`);
        }

        const existingTasks = tasksRef.current;
        const admission = admitBatchItems(existingTasks, validFiles, CAPACITY_LIMIT);
        if (admission.rejected.length > 0) {
            showNotification(`Batch is at the ${CAPACITY_LIMIT}-image limit. ${admission.rejected.length} incoming image(s) were not added.`, 'error');
        }

        const newTasks: BatchTask[] = admission.accepted.map(file => ({
            id: Math.random().toString(36).substr(2, 9),
            file,
            name: file.name.replace(/\.[^/.]+$/, ""),
            imageUrl: URL.createObjectURL(file),
            status: 'pending'
        }));

        if (newTasks.length > 0) syncUpdateTasks(() => [...existingTasks, ...newTasks]);

    }, [ensureBatchWriter, showNotification, syncUpdateTasks, batchStateInitialized]);

    useEffect(() => {
        if (!batchStateInitialized) return;

        const routeState = location.state as { editorBatchHandoff?: unknown } | null;
        const candidate = routeState?.editorBatchHandoff;
        if (typeof candidate !== 'object' || candidate === null) return;

        const handoff = candidate as Partial<EditorBatchHandoff>;
        if (typeof handoff.id !== 'string' || !handoff.id) {
            showNotification('The image sent from the editor could not be identified. Please send it again.', 'error');
            navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
            return;
        }
        if (consumedEditorHandoffIdsRef.current.has(handoff.id)) return;

        consumedEditorHandoffIdsRef.current.add(handoff.id);
        if (typeof File === 'undefined' || !(handoff.file instanceof File)) {
            showNotification('The image sent from the editor could not be recovered. Please send it again.', 'error');
        } else {
            handleFiles([handoff.file]);
        }

        navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    }, [batchStateInitialized, handleFiles, location.pathname, location.search, location.state, navigate, showNotification]);

    const handleUrlIngest = useCallback(async (url: string) => {
        if (!ensureBatchWriter()) return;
        const cleanUrl = (url || '').trim();
        if (!cleanUrl || typeof cleanUrl !== 'string' || !cleanUrl.startsWith('http')) {
            showNotification("Please provide a valid image URL.");
            return;
        }
        setIsFetchingUrl(true);
        setShowUrlInput(false);
        try {
            const response = await fetch(cleanUrl);
            if (!response.ok) throw new Error('Failed to fetch image. Check URL or CORS settings.');
            const blob = await response.blob();
            if (!blob.type.startsWith('image/')) throw new Error('URL does not point to a valid image.');

            const filename = cleanUrl.split('/').pop()?.split('?')[0] || `url-image-${Date.now()}`;
            const file = new File([blob], filename, { type: blob.type });
            handleFiles([file]);
            setManualUrl('');
        } catch (err: any) {
            showNotification(err.message || "Failed to load image from URL.");
        } finally {
            setIsFetchingUrl(false);
        }
    }, [ensureBatchWriter, handleFiles, showNotification]);

    const handlePaste = useCallback(async () => {
        try {
            const clipboardItems = await navigator.clipboard.read();
            let found = false;

            for (const item of clipboardItems) {
                const imageType = item.types.find(t => t.startsWith('image/'));
                if (imageType) {
                    const blob = await item.getType(imageType);
                    const file = new File([blob], `pasted-${Date.now()}.png`, { type: imageType });
                    handleFiles([file]);
                    found = true;
                }
            }

            if (!found) {
                const text = await navigator.clipboard.readText();
                if (text && text.startsWith('http')) {
                    handleUrlIngest(text);
                } else {
                    showNotification("No image or URL found on clipboard.");
                }
            }
        } catch (err) {
            showNotification("Try using Ctrl+V to paste directly into the window.");
        }
    }, [handleFiles, handleUrlIngest, showNotification]);

    useEffect(() => {
        const onGlobalPaste = (e: ClipboardEvent) => {
            if (document.activeElement?.tagName === 'TEXTAREA' ||
               (document.activeElement?.tagName === 'INPUT' && document.activeElement !== document.body)) return;

            const files = e.clipboardData?.files;
            if (files && files.length > 0) {
                handleFiles(files);
                e.preventDefault();
                return;
            }

            const items = e.clipboardData?.items;
            if (!items) return;

            let fileFound = false;
            for (const item of items) {
                if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        handleFiles([file]);
                        fileFound = true;
                    }
                }
            }

            if (!fileFound) {
                const text = e.clipboardData?.getData('text');
                if (text && text.startsWith('http')) {
                    handleUrlIngest(text);
                }
            }
        };
        window.addEventListener('paste', onGlobalPaste);
        return () => window.removeEventListener('paste', onGlobalPaste);
    }, [handleFiles, handleUrlIngest]);

    const onDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
    };

    const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        if (e.clientX <= rect.left || e.clientX >= rect.right || e.clientY <= rect.top || e.clientY >= rect.bottom) {
            setIsDragging(false);
        }
    };

    const onDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
        } else {
            const text = e.dataTransfer.getData('text');
            if (text && text.startsWith('http')) {
                handleUrlIngest(text);
            }
        }
    };

    const startEditingName = (task: BatchTask) => {
        setEditingNameId(task.id);
        setTempName(task.name);
    };

    const saveTaskName = (id: string) => {
        if (!tempName || !tempName.trim()) {
            setEditingNameId(null);
            return;
        }
        syncUpdateTasks(prev => prev.map(t => t.id === id ? { ...t, name: tempName.trim() } : t));
        setEditingNameId(null);
    };

    const handleKeyDownName = (e: KeyboardEvent<HTMLInputElement>, id: string) => {
        if (e.key === 'Enter') {
            saveTaskName(id);
        } else if (e.key === 'Escape') {
            setEditingNameId(null);
        }
    };

    const handleAutoName = async (e: MouseEvent, task: BatchTask) => {
        e.stopPropagation();
        if (namingTasks.has(task.id)) return;

        setNamingTasks(prev => new Set(prev).add(task.id));
        ai.current = ai.current ?? createGeminiClient();

        try {
            const sourceDataUrl = await getTaskSourceDataUrl(task);
            if (!sourceDataUrl) throw new Error("Source not available");

            const newName = await generateFilenameFromImage(ai.current, sourceDataUrl, (task.file as any).type || 'image/png');

            if (newName) {
                syncUpdateTasks(prev => prev.map(t => t.id === task.id ? { ...t, name: newName } : t));
            }
        } catch (err) {
            console.error("Auto naming failed", err);
            showNotification("Failed to generate name from image.");
        } finally {
            setNamingTasks(prev => {
                const next = new Set(prev);
                next.delete(task.id);
                return next;
            });
        }
    };

    const handleBatchAutoName = async () => {
        const tasksToName = tasks.filter(t => selectedIds.has(t.id));
        if (tasksToName.length === 0) return;

        const availableTasks = tasksToName.filter(t => !namingTasks.has(t.id));
        if (availableTasks.length === 0) return;

        setNamingTasks(prev => {
            const next = new Set(prev);
            availableTasks.forEach(t => next.add(t.id));
            return next;
        });

        ai.current = ai.current ?? createGeminiClient();

        await Promise.all(availableTasks.map(async (task) => {
            try {
                const sourceDataUrl = await getTaskSourceDataUrl(task);
                if (!sourceDataUrl) return;

                const newName = await generateFilenameFromImage(ai.current!, sourceDataUrl, (task.file as any).type || 'image/png');

                if (newName) {
                    syncUpdateTasks(prev => prev.map(t => t.id === task.id ? { ...t, name: newName } : t));
                }
            } catch (err) {
                console.error(`Auto-name failed for ${task.id}`, err);
            } finally {
                setNamingTasks(prev => {
                    const next = new Set(prev);
                    next.delete(task.id);
                    return next;
                });
            }
        }));
    };

    const removeTask = (id: string) => {
        syncUpdateTasks(prev => {
            const task = prev.find(t => t.id === id);
            if (task && task.imageUrl) URL.revokeObjectURL(task.imageUrl);
            if (task && task.resultUrl) URL.revokeObjectURL(task.resultUrl);
            return prev.filter(t => t.id !== id);
        });
        setSelectedIds(prev => {
            const next = new Set(prev);
            next.delete(id);
            return next;
        });
        if (tasks.length - 1 <= currentPage * ITEMS_PER_PAGE && currentPage > 0) {
            setCurrentPage(currentPage - 1);
        }
    };

    const resetTask = useCallback((id: string): BatchTask[] => {
        return syncUpdateTasks(prev => prev.map(t => {
            if (t.id === id) {
                if (t.resultUrl) URL.revokeObjectURL(t.resultUrl);
                return { ...t, status: 'pending' as const, resultUrl: undefined, error: undefined };
            }
            return t;
        }));
    }, [syncUpdateTasks]);

    const resetTasks = useCallback((ids: Set<string>): BatchTask[] => {
        return syncUpdateTasks(prev => prev.map(t => {
            if (ids.has(t.id)) {
                if (t.resultUrl) URL.revokeObjectURL(t.resultUrl);
                return { ...t, status: 'pending' as const, resultUrl: undefined, error: undefined };
            }
            return t;
        }));
    }, [syncUpdateTasks]);

    const toggleSelection = (id: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === tasks.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(tasks.map(t => t.id)));
        }
    };

    const deleteSelected = () => {
        tasks.forEach(t => {
            if (selectedIds.has(t.id)) {
                if (t.imageUrl) URL.revokeObjectURL(t.imageUrl);
                if (t.resultUrl) URL.revokeObjectURL(t.resultUrl);
            }
        });
        syncUpdateTasks(prev => prev.filter(t => !selectedIds.has(t.id)));
        setSelectedIds(new Set());
    };

    const toggleFormat = (fmt: string) => {
        setExportFormats(prev => {
            const next = new Set(prev);
            if (next.has(fmt)) {
                if (next.size > 1) next.delete(fmt);
            } else {
                next.add(fmt);
            }
            return next;
        });
    };

    const fileToDataUrl = (file: File | Blob): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.onerror = (e) => reject(new Error("Failed to read file"));
            reader.readAsDataURL(file);
        });
    };

    const getTaskSourceDataUrl = async (task: BatchTask): Promise<string | undefined> => {
        const taskHydrated = hydratedData[task.id];
        if (taskHydrated?.imageUrl) {
            const res = await fetch(taskHydrated.imageUrl);
            const blob = await res.blob();
            return fileToDataUrl(blob);
        }

        if (task.imageUrl) {
             const res = await fetch(task.imageUrl);
             const blob = await res.blob();
             return fileToDataUrl(blob);
        }

        const sourceBlob = await db.getTaskSourceBlob(task.id);
        if (sourceBlob) {
            return fileToDataUrl(sourceBlob);
        }

        return undefined;
    };

    const processTaskImage = async (task: BatchTask, parentSignal?: AbortSignal): Promise<boolean> => {
        if (batchWriterState !== 'writer' || !isBatchPageActiveRef.current || task.status === 'success' || (parentSignal && parentSignal.aborted)) return false;

        const controller = new AbortController();
        const relayParentAbort = () => controller.abort(parentSignal?.reason);
        parentSignal?.addEventListener('abort', relayParentAbort, { once: true });
        if (parentSignal?.aborted) relayParentAbort();
        taskControllersRef.current.set(task.id, controller);
        setProcessingTaskIds(prev => new Set(prev).add(task.id));

        syncUpdateTasks(prev => prev.map(t => t.id === task.id ? {
            ...t,
            status: 'processing' as const,
            error: undefined,
            errorStatus: undefined
        } : t));

        const startTime = Date.now();

        try {
            const sourceDataUrl = await getTaskSourceDataUrl(task);
            if (!sourceDataUrl) throw new Error("Could not retrieve source image.");

            const croppedSource = await cropBlackBars(sourceDataUrl);

            const useSmartCropPath = isSmartCropping && outputAspectRatio !== 'original';
            const ratioForAI = useSmartCropPath ? 'original' : outputAspectRatio;

            let imageForAi = croppedSource;
            let mimeTypeForAi = (task.file as any).type || 'image/png';

            if (ratioForAI !== 'original') {
                imageForAi = await resizeCanvas(croppedSource, ratioForAI);
                mimeTypeForAi = 'image/png';
            }

            let backgroundOption;
            if (primaryGoal === 'remove_bg') {
                if (removeBgType === 'transparent') {
                    backgroundOption = { type: 'transparent' as const };
                } else {
                    backgroundOption = {
                        type: solidBgType,
                        color: solidBgType === 'custom' ? customBgColor : undefined
                    };
                }
            }

            const resultUrl = await processEditOrRemoveBg(ai.current!, {
                imageDataUrl: imageForAi,
                mimeType: mimeTypeForAi,
                primaryGoal,
                customPrompt,
                removeMannequin,
                removeWatermark,
                addShadow,
                addReflection,
                imageSize,
                outputAspectRatio: ratioForAI,
                backgroundOption,
                modelTier,
                signal: controller.signal
            });

            let finalResult = await cropBlackBars(resultUrl);

            if (useSmartCropPath) {
                const coords = await getSubjectCoordinates(ai.current!, finalResult, 'image/png');
                if (coords) {
                    finalResult = await getSubjectAwareCrop(finalResult, outputAspectRatio, coords);
                } else {
                    finalResult = await cropToAspectRatio(finalResult, outputAspectRatio);
                }
            }

            const duration = Date.now() - startTime;
            completedTaskTimesRef.current.push(duration);
            const totalTime = completedTaskTimesRef.current.reduce((a, b) => a + b, 0);
            setAvgTimePerTask(totalTime / completedTaskTimesRef.current.length);

            const res = await fetch(finalResult);
            const blob = await res.blob();
            const objUrl = URL.createObjectURL(blob);

            syncUpdateTasks(prev => prev.map(t => t.id === task.id ? {
                    ...t,
                    status: 'success' as const,
                    resultUrl: objUrl,
                    error: undefined,
                    errorStatus: undefined
                } : t));
            return true;

        } catch (err: any) {
            const isAborted = err?.name === 'AbortError' || controller.signal.aborted || (parentSignal && parentSignal.aborted);
            if (isAborted) {
                syncUpdateTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: 'pending' as const } : t));
            } else {
                console.error(`Task ${task.id} failed:`, err);
                const errorMessage = err instanceof Error ? err.message : String(err);
                const errorStatus = typeof err === 'object' && err !== null
                    ? (err as { status?: unknown; statusCode?: unknown }).status
                        ?? (err as { statusCode?: unknown }).statusCode
                    : undefined;
                syncUpdateTasks(prev => prev.map(t => t.id === task.id ? {
                        ...t,
                        status: 'error' as const,
                        error: errorMessage || 'Processing failed',
                        errorStatus: typeof errorStatus === 'number' ? errorStatus : undefined
                    } : t));
            }
            return false;
        } finally {
            parentSignal?.removeEventListener('abort', relayParentAbort);
            taskControllersRef.current.delete(task.id);
            setProcessingTaskIds(prev => {
                const next = new Set(prev);
                next.delete(task.id);
                return next;
            });
        }
    };

    const runBatch = async (taskListOverride?: BatchTask[]) => {
        if (!ensureBatchWriter() || !isBatchPageActiveRef.current) return;
        const requestedIds = taskListOverride ? new Set(taskListOverride.map(task => task.id)) : null;
        const queueToProcess = tasksRef.current.filter(task =>
            (!requestedIds || requestedIds.has(task.id))
            && (task.status === 'pending' || task.status === 'error')
        );
        if (queueToProcess.length === 0 || isBatchRunning) return;

        saveCurrentSettings();
        setIsBatchRunning(true);
        scopeStopRequestedRef.current = false;
        ai.current = ai.current ?? createGeminiClient();

        completedTaskTimesRef.current = [];
        setAvgTimePerTask(0);

        const totalInQueue = queueToProcess.length;
        const taskIdsInCurrentQueue = new Set(queueToProcess.map(q => q.id));

        batchQueueAbortControllerRef.current = new AbortController();
        const signal = batchQueueAbortControllerRef.current.signal;

        try {
            await runBatchQueue(
                queueToProcess,
                () => concurrencyRef.current,
                async (task, idx, taskSignal) => {
                    if (scopeStopRequestedRef.current || signal.aborted) return;
                    const itemSignal = taskSignal || signal;
                    const succeeded = await processTaskImage(task, itemSignal);
                    if (!succeeded) {
                        if (itemSignal.aborted) {
                            throw itemSignal.reason ?? Object.assign(new Error('AbortError'), { name: 'AbortError' });
                        }

                        const latestTask = tasksRef.current.find(current => current.id === task.id);
                        const taskError = new Error(latestTask?.error || 'Batch task failed.');
                        if (latestTask?.errorStatus !== undefined) {
                            Object.assign(taskError, { status: latestTask.errorStatus });
                        }
                        throwIfBatchTaskFailed(false, taskError);
                    }
                },
                signal,
                {
                    capacityConfig: DEFAULT_CAPACITY_CONFIG,
                    onTelemetryUpdate: (telem) => setTelemetry(telem),
                    onBackpressure: (active, pending) => {
                        console.info(`[BatchEngine Backpressure] Active workers: ${active}, Pending items: ${pending}`);
                    }
                }
            );

            if (!signal.aborted && !scopeStopRequestedRef.current) {
                const finalValidatedSuccess = tasksRef.current.filter(t =>
                    taskIdsInCurrentQueue.has(t.id) && t.status === 'success'
                ).length;

                const finalValidatedError = tasksRef.current.filter(t =>
                    taskIdsInCurrentQueue.has(t.id) && t.status === 'error'
                ).length;

                triggerFeedback(finalValidatedSuccess, finalValidatedError, totalInQueue);
            }
        } finally {
            setIsBatchRunning(false);
            batchQueueAbortControllerRef.current = null;
        }
    };

    const runSingleTask = async (task: BatchTask) => {
        if (!ensureBatchWriter() || !isBatchPageActiveRef.current) return;
        const currentTask = tasksRef.current.find(current => current.id === task.id);
        if (!currentTask || processingTaskIds.has(task.id)
            || (currentTask.status !== 'pending' && currentTask.status !== 'error')) return;
        ai.current = ai.current ?? createGeminiClient();

        const success = await processTaskImage(currentTask);
        triggerFeedback(success ? 1 : 0, success ? 0 : 1, 1, currentTask.name);
    };

    const handleRunSelected = () => {
        const readyToRun = tasksRef.current.filter(t => selectedIds.has(t.id) && t.status === 'pending');
        if (readyToRun.length === 0) {
            showNotification("Select pending items to start. Failed items can be retried with 'Retry Selected'.", "info");
            return;
        }
        runBatch(readyToRun);
    };

    const handleGlobalStop = () => {
        scopeStopRequestedRef.current = true;
        if (batchQueueAbortControllerRef.current) {
            batchQueueAbortControllerRef.current.abort();
        }
        taskControllersRef.current.forEach(c => c.abort());
        setIsBatchRunning(false);
        showNotification("Batch stopped by user.", "info");
    };

    const handleIndividualStop = (taskId: string) => {
        const controller = taskControllersRef.current.get(taskId);
        if (controller) {
            controller.abort();
        }
    };

    const handleRetryFailed = () => {
        if (!ensureBatchWriter()) return;
        const failedItems = tasksRef.current.filter(t => t.status === 'error');
        if (failedItems.length === 0) return;

        const resetList = resetTasks(new Set(failedItems.map(f => f.id)));
        const fencedQueue = resetList.filter(t => failedItems.some(f => f.id === t.id));
        runBatch(fencedQueue);
    };

    const handleRetrySelected = () => {
        if (!ensureBatchWriter()) return;
        if (selectedIds.size === 0) return;

        const retryableItems = tasksRef.current.filter(t => selectedIds.has(t.id) && isBatchTaskRetryable(t.status));

        if (retryableItems.length === 0) {
            showNotification("Select failed items to retry. Pending items can be started with 'Run Selected'.", "info");
            return;
        }

        const retryableIds = new Set(retryableItems.map(t => t.id));
        const skippedCount = selectedIds.size - retryableItems.length;

        if (skippedCount > 0) {
            showNotification(`Retrying ${retryableItems.length} failed item(s); skipped ${skippedCount} item(s) that are not failed.`, "info");
        } else {
            showNotification(`Retrying ${retryableItems.length} items.`, "info");
        }

        const resetList = resetTasks(retryableIds);
        const fencedQueue = resetList.filter(t => retryableIds.has(t.id));

        runBatch(fencedQueue);
        setSelectedIds(new Set());
    };

    const handleRetryIndividual = async (task: BatchTask) => {
        if (!ensureBatchWriter()) return;
        const currentTask = tasksRef.current.find(current => current.id === task.id);
        if (!currentTask || !isBatchTaskRetryable(currentTask.status)) {
            showNotification('Only failed items can be retried. Pending items can be started with Run Task.', 'info');
            return;
        }

        const updatedList = resetTask(currentTask.id);
        const freshTask = updatedList.find(current => current.id === currentTask.id);
        if (freshTask) {
            runSingleTask(freshTask);
        }
    };

    const getTaskResultUrl = async (task: BatchTask) => {
        const taskHydrated = hydratedData[task.id];
        if (taskHydrated?.resultUrl) return taskHydrated.resultUrl;
        if (task.resultUrl) return task.resultUrl;
        const blobs = await db.getBatchBlobs([task.id]);
        const blobData = blobs.get(task.id);
        if (blobData?.resultBlob) {
            return URL.createObjectURL(blobData.resultBlob);
        }
        return undefined;
    };

    const downloadIndividual = async (task: BatchTask) => {
        const url = await getTaskResultUrl(task);
        if (!url) {
            showNotification(`No image data found for "${task.name}".`, "error");
            return;
        }
        const a = document.createElement('a');
        a.href = url;
        a.download = `${task.name}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (url.startsWith('blob:') && !hydratedData[task.id]?.resultUrl && task.resultUrl !== url) {
            URL.revokeObjectURL(url);
        }
    };

    const downloadSelectedIndividually = () => {
        const toDownload = tasks.filter(t => selectedIds.has(t.id) && t.status === 'success');
        if (toDownload.length === 0) {
            showNotification("No completed items selected for download.", "error");
            return;
        }
        toDownload.forEach((task, index) => {
            setTimeout(() => downloadIndividual(task), index * 300);
        });
    };

    const handleEditInStudio = async (task: BatchTask) => {
        if (!ensureBatchWriter() || !isBatchPageActiveRef.current) return;
        const resultUrl = await getTaskResultUrl(task);
        const sourceUrl = await getTaskSourceDataUrl(task);

        if (!resultUrl || !sourceUrl) {
            showNotification("Could not load image data.");
            return;
        }

        try {
            const resultResponse = await fetch(resultUrl);
            const resultBlob = await resultResponse.blob();
            const sourceResponse = await fetch(sourceUrl);
            const sourceBlob = await sourceResponse.blob();

            const sessionData: db.SessionData = {
                uploadedImage: sourceBlob,
                uploadedImageDimensions: null,
                didAutoCrop: false,
                primaryGoal: 'edit',
                removeMannequin: false,
                removeWatermark: false,
                customPrompt: customPrompt,
                outputAspectRatio: 'original',
                removeBgType: 'transparent',
                solidBgType: 'white',
                customBgColor: '#F8F9FA',
                addShadow: false,
                addReflection: false,
                modelTier: modelTier,
                rawOutputUrl: resultBlob,
                outputImageDimensions: null,
                didAutoCropOutput: false,
                refineAspectRatio: 'original',
                sessionHistory: [],
                history: [resultBlob],
                historyIndex: 0,
                downloadFormat: 'png',
                watermarkOptions: {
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
                    logoSize: 10,
                },
                autoLoad: true,
                fromBatch: true
            };

            if (!isBatchPageActiveRef.current || !ensureBatchWriter()) return;
            await db.saveSession(sessionData);
            if (!isBatchPageActiveRef.current || !ensureBatchWriter()) return;
            await db.saveBatchState(tasksRef.current);
            navigate('/main-editor');

        } catch (e) {
            console.error("Failed to handover to editor", e);
            showNotification("Failed to open in editor.");
        }
    };

    const cancelZipExport = () => exportAbortControllerRef.current?.abort();

    const downloadAllAsZip = async () => {
        const successfulTasks = tasksRef.current.filter(t => t.status === 'success');
        if (successfulTasks.length === 0) {
            showNotification("No completed outputs available to export.", "error");
            return;
        }

        const controller = new AbortController();
        exportAbortControllerRef.current = controller;
        const objectUrlsToRevoke: string[] = [];
        setIsZipping(true);
        setExportProgressText('Preparing export...');

        try {
            const exportItems: ExportBatchItemInput[] = [];
            for (let index = 0; index < successfulTasks.length; index += 1) {
                if (controller.signal.aborted) throw Object.assign(new Error('Batch export was canceled.'), { name: 'AbortError' });
                const task = successfulTasks[index]!;
                setExportProgressText(`Preparing images ${index + 1} of ${successfulTasks.length}...`);
                const resultUrl = await getTaskResultUrl(task);
                if (resultUrl?.startsWith('blob:') && !hydratedData[task.id]?.resultUrl && task.resultUrl !== resultUrl) {
                    objectUrlsToRevoke.push(resultUrl);
                }

                exportItems.push({
                    id: task.id,
                    sourceUrl: resultUrl || '',
                    originalName: task.file.name || task.name || 'image',
                    customName: task.name !== task.file.name ? task.name : undefined
                });
            }

            const supportedFormats: ExportFormat[] = ['png', 'webp', 'jpeg'];
            const activeFormats = supportedFormats.filter(format => exportFormats.has(format));
            const formats = activeFormats.length > 0 ? activeFormats : ['png' as const];
            const result = await exportBatchFormatsToZip(
                exportItems,
                formats,
                DEFAULT_EXPORT_OPTIONS,
                BATCH_EXPORT_NAMING_CONFIG,
                {
                    signal: controller.signal,
                    onProgress: progress => setExportProgressText(
                        `Exporting ${progress.completedItems} of ${progress.totalItems} image variants...`
                    )
                }
            );
            if (controller.signal.aborted) throw Object.assign(new Error('Batch export was canceled.'), { name: 'AbortError' });

            if (result.zipBlob && result.zipFilename) {
                setExportProgressText('Preparing ZIP download...');
                const url = URL.createObjectURL(result.zipBlob);
                const link = document.createElement('a');
                link.href = url;
                link.download = result.zipFilename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);

                const { successCount, failureCount } = result.manifest;
                const failureSummary = failureCount > 0 ? ` ${failureCount} file(s) are listed as failed in the manifest.` : '';
                showNotification(`Exported ${successCount} file(s) in ZIP.${failureSummary}`, "info");
            } else {
                showNotification("Could not create the ZIP package.", "error");
            }
        } catch (err) {
            if (controller.signal.aborted || (err instanceof Error && err.name === 'AbortError')) {
                showNotification("ZIP export canceled.", "info");
            } else {
                console.error("Export failed", err);
                showNotification("Failed to process export.", "error");
            }
        } finally {
            objectUrlsToRevoke.forEach(url => URL.revokeObjectURL(url));
            if (exportAbortControllerRef.current === controller) exportAbortControllerRef.current = null;
            setIsZipping(false);
            setExportProgressText('');
        }
    };

    const handleArchiveBatch = async () => {
        if (!ensureBatchWriter()) return;
        if (tasks.length === 0) return;
        setIsArchiving(true);
        try {
            await db.archiveBatch(tasks);
            showNotification("Batch saved to history!", "info");
        } catch (e) {
            console.error("Failed to archive batch", e);
            showNotification("Failed to save batch to history.");
        } finally {
            setIsArchiving(false);
        }
    };

    const handleLoadArchivedBatch = async (id: string) => {
        if (!ensureBatchWriter()) return;
        try {
            const restoredTasks = await db.loadArchivedBatch(id);
            if (restoredTasks && isBatchPageActiveRef.current && ensureBatchWriter()) {
                tasks.forEach(t => {
                    if (t.imageUrl) URL.revokeObjectURL(t.imageUrl);
                    if (t.resultUrl) URL.revokeObjectURL(t.resultUrl);
                });
                tasksRef.current = restoredTasks;
                setTasks(restoredTasks);
                setShowHistoryModal(false);
                showNotification("Batch history loaded.", "info");
            }
        } catch (e) {
            console.error("Failed to load archived batch", e);
            showNotification("Failed to load selected batch.");
        }
    };

    const totalPages = Math.ceil(tasks.length / ITEMS_PER_PAGE);
    const completedCount = tasks.filter(t => t.status === 'success').length;
    const activeCount = tasks.filter(t => t.status === 'processing').length;
    const pendingCount = tasks.filter(t => t.status === 'pending').length;
    const failedCount = tasks.filter(t => t.status === 'error').length;
    const selectedCompletedCount = tasks.filter(t => selectedIds.has(t.id) && t.status === 'success').length;
    const retryableSelectedCount = tasks.filter(t => selectedIds.has(t.id) && isBatchTaskRetryable(t.status)).length;

    let etrString = '';
    if (isBatchRunning && pendingCount > 0) {
        const estMs = telemetry?.estimatedTimeRemainingMs || (avgTimePerTask > 0 ? (avgTimePerTask * pendingCount) / concurrencyLevel : 0);
        if (estMs > 0) {
            const totalSeconds = Math.ceil(estMs / 1000);
            if (totalSeconds < 60) {
                etrString = `~${totalSeconds}s`;
            } else {
                const mins = Math.floor(totalSeconds / 60);
                const secs = totalSeconds % 60;
                etrString = `~${mins}m ${secs}s`;
            }
        }
    }

    const openCompareModal = async (task: BatchTask) => {
        let sUrl = hydratedData[task.id]?.imageUrl || task.imageUrl;
        let rUrl = hydratedData[task.id]?.resultUrl || task.resultUrl;

        if (!sUrl) sUrl = await getTaskSourceDataUrl(task);
        if (!rUrl) rUrl = await getTaskResultUrl(task);

        if (sUrl && rUrl) {
            setComparingTask({ ...task, imageUrl: sUrl, resultUrl: rUrl });
        } else {
            showNotification("Image data not available for comparison.");
        }
    };

    return (
        <div className="batch-page-container">
            {comparingTask && comparingTask.resultUrl && (
                <BeforeAfterModal
                    beforeSrc={comparingTask.imageUrl!}
                    afterSrc={comparingTask.resultUrl}
                    alt={typeof comparingTask.file === 'string' ? 'Batch Image' : (comparingTask.file as any).name || 'Batch Image'}
                    onClose={() => setComparingTask(null)}
                />
            )}

            {showHistoryModal && (
                <BatchHistoryModal
                    onClose={() => setShowHistoryModal(false)}
                    onLoadBatch={handleLoadArchivedBatch}
                    readOnly={batchWriterState !== 'writer'}
                />
            )}

            {showQuotaModal && (
                <QuotaGuideModal onClose={() => setShowQuotaModal(false)} />
            )}

            {showNotificationModal && (
                <NotificationPermissionModal
                    onClose={handleNotificationClose}
                    onActivate={handleNotificationActivate}
                    onOpenSettings={() => {
                        setShowNotificationModal(false);
                        showNotification("Go to Settings via the gear icon in the header.", "info");
                    }}
                />
            )}

            {notification && (
                <div className={`batch-notification ${notification.type}`}>
                    {notification.text}
                </div>
            )}

            {batchWriterState !== 'writer' && (
                <div className="batch-tab-lock-banner" role="status" aria-live="polite">
                    {batchWriterState === 'acquiring'
                        ? 'Opening the local batch workspace…'
                        : batchWriterState === 'another-tab'
                            ? 'This batch workspace is active in another tab. This view is read-only. Close the other tab and reload to continue here.'
                            : 'This browser cannot safely coordinate batch editing across tabs, so this view is read-only.'}
                </div>
            )}

            {isNamingStudioOpen && (
                <div className="batch-modal-backdrop" onClick={() => setIsNamingStudioOpen(false)}>
                    <div className="batch-modal-content naming-studio-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '1100px', width: '95vw', padding: '1rem' }}>
                        <BatchNamingStudio
                            items={tasks.map(t => ({
                                id: t.id,
                                sourceUrl: t.resultUrl || t.imageUrl || '',
                                originalName: t.file.name,
                                customName: t.name !== t.file.name ? t.name : undefined,
                            }))}
                            onUpdateItems={(updated) => {
                                syncUpdateTasks(prev => prev.map(t => {
                                    const match = updated.find(u => u.id === t.id);
                                    if (match && match.customName) {
                                        return { ...t, name: match.customName };
                                    }
                                    return t;
                                }));
                            }}
                            onAiSuggestItem={async (id) => {
                                const task = tasks.find(t => t.id === id);
                                if (task) {
                                    const dummyEvt = { stopPropagation: () => {} } as any;
                                    await handleAutoName(dummyEvt, task);
                                }
                            }}
                            onAiSuggestAll={async () => {
                                setSelectedIds(new Set(tasks.map(t => t.id)));
                                await handleBatchAutoName();
                            }}
                            isAiLoading={namingTasks.size > 0}
                            onClose={() => setIsNamingStudioOpen(false)}
                        />
                    </div>
                </div>
            )}

            <main className="batch-layout" inert={batchWriterState !== 'writer'}>
                <GlobalSidebar />
                <section className="panel batch-settings-panel">
                    <div className="settings-sidebar-header">
                        <h2>Settings</h2>
                        <button className="btn-link-small" onClick={loadLastSettings} title="Load previous batch settings">
                            ↺ Load Last
                        </button>
                    </div>

                    {/* Section 1: AI Processing Engine */}
                    <div className={`sidebar-group-card ${collapsedSections.aiEngine ? 'collapsed' : ''}`}>
                        <div
                            className="sidebar-group-title"
                            onClick={() => setCollapsedSections(prev => ({ ...prev, aiEngine: !prev.aiEngine }))}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                        >
                            <span className="group-num">01</span>
                            <h3>AI Engine</h3>
                            <span className="collapse-chevron">{collapsedSections.aiEngine ? '▸' : '▾'}</span>
                        </div>

                        <div className="control-group">
                            <div className="settings-header-with-icon">
                                <label>Quality Tier</label>
                                <button className="info-icon-btn" onClick={(e) => { e.stopPropagation(); setShowQuotaModal(true); }} title="Learn about Tiers & Quotas">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
                                </button>
                            </div>
                            <div className="radio-group">
                                <input type="radio" id="b-tier-std" name="b-tier" checked={modelTier === 'standard'} onChange={() => setModelTier('standard')} />
                                <label htmlFor="b-tier-std">Standard</label>
                                <input type="radio" id="b-tier-pro" name="b-tier" checked={modelTier === 'pro'} onChange={() => setModelTier('pro')} />
                                <label htmlFor="b-tier-pro">Pro</label>
                                <div className="active-indicator" style={{ width: 'calc((100% - 0.7rem)/2)', transform: `translateX(${modelTier === 'standard' ? 0 : 100}%)` }}></div>
                            </div>
                        </div>

                        <div className="control-group">
                            <label>Concurrency Speed</label>
                            <div className="speed-selector-container" ref={speedMenuRef}>
                                <button className="concurrency-badge-btn" onClick={(e) => { e.stopPropagation(); setShowSpeedMenu(!showSpeedMenu); }}>
                                    ⚡ {concurrencyLevel}x Speed ({concurrencyLevel === 1 ? 'Sequential' : concurrencyLevel === 2 ? 'Balanced' : concurrencyLevel === 4 ? 'Turbo' : 'Extreme'}) ▾
                                </button>
                                {showSpeedMenu && (
                                    <div className="speed-selector-menu">
                                        <button onClick={() => updateConcurrency(1)} className={concurrencyLevel === 1 ? 'active' : ''}>
                                            <strong>1x Sequential</strong><br/>
                                            <small>Best for slow Wi-Fi</small>
                                        </button>
                                        <button onClick={() => updateConcurrency(2)} className={concurrencyLevel === 2 ? 'active' : ''}>
                                            <strong>2x Balanced</strong><br/>
                                            <small>Standard Speed</small>
                                        </button>
                                        <button onClick={() => updateConcurrency(4)} className={concurrencyLevel === 4 ? 'active' : ''}>
                                            <strong>4x Turbo</strong><br/>
                                            <small>Fast Generation</small>
                                        </button>
                                        {modelTier === 'standard' && (
                                            <button onClick={() => updateConcurrency(8)} className={concurrencyLevel === 8 ? 'active' : ''}>
                                                <strong>8x Extreme</strong><br/>
                                                <small>Requires strong connection</small>
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Section 2: Backdrop Studio */}
                    <div className={`sidebar-group-card ${collapsedSections.backdrop ? 'collapsed' : ''}`}>
                        <div
                            className="sidebar-group-title"
                            onClick={() => setCollapsedSections(prev => ({ ...prev, backdrop: !prev.backdrop }))}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                        >
                            <span className="group-num">02</span>
                            <h3>Backdrop Studio</h3>
                            <span className="collapse-chevron">{collapsedSections.backdrop ? '▸' : '▾'}</span>
                        </div>

                        <div className="control-group">
                            <label>Primary Goal</label>
                            <div className="radio-group">
                                <input type="radio" id="b-goal-edit" name="b-goal" checked={primaryGoal === 'edit'} onChange={() => setPrimaryGoal('edit')} />
                                <label htmlFor="b-goal-edit">Edit Scene</label>
                                <input type="radio" id="b-goal-bg" name="b-goal" checked={primaryGoal === 'remove_bg'} onChange={() => setPrimaryGoal('remove_bg')} />
                                <label htmlFor="b-goal-bg">Remove BG</label>
                                <div className="active-indicator" style={{ width: 'calc((100% - 0.7rem)/2)', transform: `translateX(${primaryGoal === 'edit' ? 0 : 100}%)` }}></div>
                            </div>
                        </div>

                        {primaryGoal === 'edit' && (
                            <div className="control-group animate-slide-down">
                                <label>AI Prompt</label>
                                <textarea
                                    className="custom-prompt-textarea"
                                    value={customPrompt}
                                    onChange={(e) => setCustomPrompt(e.target.value)}
                                    placeholder="Describe the consistent style for this batch..."
                                    style={{ minHeight: '80px', height: '80px' }}
                                />
                            </div>
                        )}

                        {primaryGoal === 'remove_bg' && (
                            <div className="control-group animate-slide-down">
                                <label>Background</label>
                                <div className="radio-group" style={{marginBottom: '0.75rem'}}>
                                    <input type="radio" id="bg-trans" name="bg-type" checked={removeBgType === 'transparent'} onChange={() => setRemoveBgType('transparent')} />
                                    <label htmlFor="bg-trans">Transparent</label>
                                    <input type="radio" id="bg-solid" name="bg-type" checked={removeBgType === 'solid'} onChange={() => setRemoveBgType('solid')} />
                                    <label htmlFor="bg-solid">Solid Color</label>
                                    <div className="active-indicator" style={{ width: 'calc((100% - 0.7rem)/2)', transform: `translateX(${removeBgType === 'transparent' ? 0 : 100}%)` }}></div>
                                </div>

                                {removeBgType === 'solid' && (
                                    <div className="solid-bg-options">
                                         <div className="radio-group small">
                                            <input type="radio" id="solid-white" name="solid-type" checked={solidBgType === 'white'} onChange={() => setSolidBgType('white')} />
                                            <label htmlFor="solid-white">White</label>
                                            <input type="radio" id="solid-custom" name="solid-type" checked={solidBgType === 'custom'} onChange={() => setSolidBgType('custom')} />
                                            <label htmlFor="solid-custom">Custom</label>
                                            <div className="active-indicator" style={{ width: 'calc((100% - 0.7rem)/2)', transform: `translateX(${solidBgType === 'white' ? 0 : 100}%)` }}></div>
                                         </div>
                                         {solidBgType === 'custom' && (
                                             <div className="color-picker-row">
                                                <div className="color-picker-input-wrapper">
                                                    <input type="color" value={customBgColor} onChange={(e) => setCustomBgColor(e.target.value)} />
                                                </div>
                                                <span className="color-hex-label">{customBgColor}</span>
                                             </div>
                                         )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Section 3: Canvas Calibration */}
                    <div className={`sidebar-group-card ${collapsedSections.canvas ? 'collapsed' : ''}`}>
                        <div
                            className="sidebar-group-title"
                            onClick={() => setCollapsedSections(prev => ({ ...prev, canvas: !prev.canvas }))}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                        >
                            <span className="group-num">03</span>
                            <h3>Canvas Settings</h3>
                            <span className="collapse-chevron">{collapsedSections.canvas ? '▸' : '▾'}</span>
                        </div>

                        <div className="control-group">
                            <label style={{display: 'flex', alignItems: 'center', gap: '0.5rem'}}>
                                <span>Output Ratio</span>
                                <div className="info-icon" data-tooltip="Standard selection uses AI Outpainting to expand the scene.">
                                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" /></svg>
                                </div>
                            </label>
                            <AspectRatioSelector value={outputAspectRatio} setValue={setOutputAspectRatio} />
                        </div>

                        <ToggleSwitch
                            id="smart-reframe"
                            checked={isSmartCropping}
                            onChange={(e) => setIsSmartCropping(e.target.checked)}
                            label="Smart Social Reframe"
                            note="Uses AI to detect the product and intelligently center the crop (No new pixels generated)."
                            disabled={outputAspectRatio === 'original'}
                        />
                    </div>

                    {/* Section 4: Export Formats */}
                    <div className={`sidebar-group-card ${collapsedSections.export ? 'collapsed' : ''}`}>
                        <div
                            className="sidebar-group-title"
                            onClick={() => setCollapsedSections(prev => ({ ...prev, export: !prev.export }))}
                            style={{ cursor: 'pointer', userSelect: 'none' }}
                        >
                            <span className="group-num">04</span>
                            <h3>Export Config</h3>
                            <span className="collapse-chevron">{collapsedSections.export ? '▸' : '▾'}</span>
                        </div>

                        <div className="control-group">
                            <label>Export Formats</label>
                            <div className="formats-checklist">
                                {['png', 'webp', 'jpeg'].map(f => (
                                    <label key={f} className="format-chip">
                                        <input
                                            type="checkbox"
                                            checked={exportFormats.has(f)}
                                            onChange={() => toggleFormat(f)}
                                        />
                                        <span>{f.toUpperCase()}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* Expanding Toggle for Advanced Settings */}
                    <div className="advanced-settings-toggle-container">
                        <button
                            type="button"
                            className={`btn-advanced-toggle ${showAdvanced ? 'active' : ''}`}
                            onClick={() => setShowAdvanced(!showAdvanced)}
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: showAdvanced ? 'rotate(45deg)' : 'none', transition: 'transform 0.3s' }}>
                                <circle cx="12" cy="12" r="3" />
                                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                            </svg>
                            <span>{showAdvanced ? 'Hide Advanced Settings' : 'Show Advanced Settings'}</span>
                            <span className="toggle-indicator-arrow">{showAdvanced ? '▲' : '▼'}</span>
                        </button>
                    </div>

                    {showAdvanced && (
                        <div className="sidebar-group-card advanced-settings-card animate-slide-down">
                            <div className="sidebar-group-title">
                                <span className="group-num">⚙️</span>
                                <h3>Advanced Config</h3>
                            </div>

                            <ToggleSwitch
                                id="remove-mannequin"
                                checked={removeMannequin}
                                onChange={(e) => setRemoveMannequin(e.target.checked)}
                                label="Clothing Mount & Mannequin Erase"
                                note="Intelligently removes dress forms, hanger hooks, or hand mounts supporting the product."
                            />

                            <ToggleSwitch
                                id="remove-watermark"
                                checked={removeWatermark}
                                onChange={(e) => setRemoveWatermark(e.target.checked)}
                                label="Watermark Eraser"
                                note="Cleans up existing text, logos, or timestamp overlays from original photos."
                            />

                            <ToggleSwitch
                                id="add-reflection"
                                checked={addReflection}
                                onChange={(e) => setAddReflection(e.target.checked)}
                                label="Enable Surface Reflections"
                                note="Adds highly polished, natural mirroring below the product on solid or studio scenes."
                            />

                            <ToggleSwitch
                                id="add-shadow"
                                checked={addShadow}
                                onChange={(e) => setAddShadow(e.target.checked)}
                                label="Drop Shadows"
                                note="Injects contact lighting shadows to root the product naturally."
                            />

                            <div className="control-group">
                                <label>Image Resolution</label>
                                <div className="radio-group size-selector">
                                    <input
                                        type="radio"
                                        id="size-1k"
                                        name="img-size"
                                        checked={imageSize === '1K'}
                                        onChange={() => setImageSize('1K')}
                                    />
                                    <label htmlFor="size-1k" title="Standard web optimization">Standard (1K)</label>

                                    <input
                                        type="radio"
                                        id="size-2k"
                                        name="img-size"
                                        checked={imageSize === '2K'}
                                        onChange={() => setImageSize('2K')}
                                    />
                                    <label htmlFor="size-2k" title="High resolution product view">HD (2K)</label>

                                    <input
                                        type="radio"
                                        id="size-4k"
                                        name="img-size"
                                        checked={imageSize === '4K'}
                                        onChange={() => setImageSize('4K')}
                                    />
                                    <label htmlFor="size-4k" title="Ultra high fidelity resolution">UHD (4K)</label>

                                    <div className="active-indicator" style={{
                                        width: 'calc((100% - 1.4rem)/3)',
                                        transform: `translateX(${imageSize === '1K' ? 0 : imageSize === '2K' ? 100 : 200}%)`
                                    }}></div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Execution Controls */}
                    <div className="sidebar-execution-card">
                        <div className="cost-estimator">
                            <span className="token-cost-badge">
                                ~{estimatedTokens.toLocaleString()} Est. Tokens
                            </span>
                        </div>
                        <button className="btn btn-primary btn-run-all" onClick={handleRunBatchClick} disabled={tasks.length === 0 || isBatchRunning}>
                            {isBatchRunning ? 'Processing Batch...' : '⚡ Run Batch Studio'}
                        </button>
                        {(isBatchRunning || processingTaskIds.size > 0) && (
                            <button className="btn btn-stop-all" onClick={handleGlobalStop} title="Halt all processes immediately">
                                Halt All Processes
                            </button>
                        )}
                    </div>
                </section>

                <section
                    className={`batch-tasks-panel ${isDragging ? 'is-dragging' : ''}`}
                    onDragOver={onDragOver}
                    onDragLeave={onDragLeave}
                    onDrop={onDrop}
                >
                    {isDragging && <div className="drop-overlay">Drop images to add to batch</div>}
                    {isFetchingUrl && <div className="fetching-overlay">Fetching image from URL...</div>}

                    {tasks.length > 0 && (() => {
                        const progressPercent = Math.round(((completedCount + failedCount) / tasks.length) * 100);
                        return (
                            <div className="batch-status-bar">
                                <div className="overall-progress-info">
                                    <div className="select-all-row">
                                        <input
                                            type="checkbox"
                                            id="select-all"
                                            checked={selectedIds.size === tasks.length && tasks.length > 0}
                                            onChange={toggleSelectAll}
                                        />
                                        <label htmlFor="select-all" className="overall-progress-label">
                                            Select All ({selectedIds.size}/{tasks.length})
                                        </label>
                                    </div>
                                    <div className="batch-status-segments">
                                        {completedCount > 0 && (
                                            <div className="status-segment segment-done">
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                                                Done: {completedCount}
                                            </div>
                                        )}
                                        {(activeCount > 0 || processingTaskIds.size > 0) && (
                                            <div className="status-segment segment-active">
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
                                                Active: {Math.max(activeCount, processingTaskIds.size)}
                                            </div>
                                        )}
                                        {pendingCount > 0 && (
                                            <div className="status-segment segment-pending">
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                                Pending: {pendingCount}
                                            </div>
                                        )}
                                        {failedCount > 0 && (
                                            <div className="status-segment segment-error">
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                                                Failed: {failedCount}
                                            </div>
                                        )}
                                        {isBatchRunning && etrString && (
                                            <div className="status-segment segment-etr">
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                                {etrString} left
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="batch-progress-bar-container">
                                    <div className="batch-progress-bar-track">
                                        <div className="batch-progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
                                    </div>
                                    <span className="batch-progress-bar-text">
                                        {progressPercent}% Completed {exportProgressText ? `| ${exportProgressText}` : ''}
                                    </span>
                                </div>
                            <div className="batch-toolbar-container">
                                {/* Segment 1: Actions on Checked/Selected Items */}
                                {selectedIds.size > 0 && (
                                    <div className="toolbar-action-group selection-group">
                                        <div className="group-buttons">
                                            <button
                                                className="batch-toolbar-btn btn-run-selected"
                                                onClick={handleRunSelected}
                                                disabled={isBatchRunning}
                                                title="Run only the selected tasks"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style={{ marginRight: '0.35rem' }}><path d="M8 5v14l11-7z"></path></svg>
                                                Run Selected
                                            </button>
                                            <button
                                                className="batch-toolbar-btn btn-autoname-selected"
                                                onClick={handleBatchAutoName}
                                                disabled={isBatchRunning || Array.from(selectedIds).some(id => namingTasks.has(id))}
                                                title="Auto-generate names for selected images"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><path d="M15 4V2M15 16v-2M8 9h2M20 9h-2M17.8 5.2l-1.4 1.4M7.6 15.4l-1.4 1.4M17.8 15.4l-1.4-1.4M7.6 5.2l-1.4 1.4M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>
                                                Auto-Name
                                            </button>
                                            {retryableSelectedCount > 0 && (
                                                <button
                                                    className="batch-toolbar-btn btn-retry-selected"
                                                    onClick={handleRetrySelected}
                                                    disabled={isBatchRunning}
                                                    title="Retry selected tasks"
                                                >
                                                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
                                                    Retry Selected
                                                </button>
                                            )}
                                            <button
                                                className="batch-toolbar-btn btn-delete-selected"
                                                onClick={deleteSelected}
                                                disabled={isBatchRunning}
                                                title="Delete selected images from batch"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                                                Delete Selected
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* Segment 2: Error recovery controls */}
                                {failedCount > 0 && (
                                    <div className="toolbar-action-group recovery-group">

                                        <button
                                            className="batch-toolbar-btn btn-retry-failed-all"
                                            onClick={handleRetryFailed}
                                            disabled={isBatchRunning}
                                            title="Retry all failed tasks"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
                                            Retry All Failed ({failedCount})
                                        </button>
                                    </div>
                                )}

                                {/* Segment 3: Export Batch */}
                                <div className="toolbar-action-group export-group">

                                    <div className="group-buttons">
                                        <button
                                            className="batch-toolbar-btn btn-naming-studio"
                                            onClick={() => setIsNamingStudioOpen(true)}
                                            disabled={tasks.length === 0}
                                            title="Open Batch Naming Studio for AI Naming & Export Rules"
                                        >
                                            🏷️ Batch Naming Studio
                                        </button>
                                        <button
                                            className="batch-toolbar-btn btn-zip-export"
                                            onClick={downloadAllAsZip}
                                            disabled={completedCount === 0 || isZipping}
                                            title="Download all successful results in one ZIP"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><line x1="16.5" y1="9.4" x2="7.5" y2="4.21"></line><polygon points="12 22.08 12 12 3 6.92 3 17.08 12 22.08"></polygon><polygon points="12 12 21 6.92 21 17.08 12 22.08"></polygon><polygon points="12 2 3 6.92 12 12 21 6.92 12 2"></polygon><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
                                            {isZipping ? 'Converting...' : `Export ZIP (${exportFormats.size} Fmt)`}
                                        </button>
                                        {isZipping && (
                                            <button
                                                type="button"
                                                className="batch-toolbar-btn"
                                                onClick={cancelZipExport}
                                                aria-label="Cancel ZIP export"
                                            >
                                                Cancel export
                                            </button>
                                        )}
                                        <button
                                            className="batch-toolbar-btn btn-individual-export"
                                            onClick={downloadSelectedIndividually}
                                            disabled={selectedCompletedCount === 0}
                                            title="Download checked results as individual files"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                                            Download Checked ({selectedCompletedCount})
                                        </button>
                                        <button
                                            className="batch-toolbar-btn btn-save-history"
                                            onClick={handleArchiveBatch}
                                            disabled={isBatchRunning || isArchiving}
                                            title="Save this batch to history"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
                                            {isArchiving ? 'Saving...' : 'Save to History'}
                                        </button>
                                        <button
                                            className="batch-toolbar-btn btn-open-history"
                                            onClick={() => setShowHistoryModal(true)}
                                            title="Open Batch History"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginRight: '0.35rem' }}><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                            History
                                        </button>
                                    </div>
                                </div>

                                {/* Segment 4: Clear all */}
                                <div className="toolbar-action-group clear-group">
                                    <button
                                        className="batch-toolbar-btn btn-clear-all"
                                        onClick={() => {
                                            tasks.forEach(t => {
                                                if (t.imageUrl) URL.revokeObjectURL(t.imageUrl);
                                                if (t.resultUrl) URL.revokeObjectURL(t.resultUrl);
                                            });
                                            syncUpdateTasks(() => []);
                                            setSelectedIds(new Set());
                                        }}
                                        disabled={isBatchRunning || !batchStateInitialized}
                                        title="Clear all tasks from this batch"
                                    >
                                        Clear Workspace
                                    </button>
                                </div>
                            </div>
                        </div>
                        );
                    })()}

                    {tasks.length === 0 ? (
                        <div className="bulk-uploader" onClick={() => !showUrlInput && fileInputRef.current?.click()}>
                            <span className="icon">📂</span>
                            <h3>Select images (up to {CAPACITY_LIMIT})</h3>
                            <p>Drag & drop images here or use the buttons below</p>

                            {showUrlInput ? (
                                <div className="url-input-area" onClick={(e) => e.stopPropagation()}>
                                    <input
                                        type="text"
                                        ref={urlInputRef}
                                        placeholder="Paste image URL here..."
                                        value={manualUrl}
                                        onChange={(e) => setManualUrl(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleUrlIngest(manualUrl)}
                                        autoFocus
                                    />
                                    <button className="btn-url-submit" onClick={() => handleUrlIngest(manualUrl)}>Import</button>
                                    <button className="btn-url-cancel" onClick={() => setShowUrlInput(false)}>Cancel</button>
                                </div>
                            ) : (
                                <div className="uploader-buttons">
                                    <button className="btn btn-upload" onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}>
                                        Select Files
                                    </button>
                                    <button className="btn btn-upload" onClick={(e) => { e.stopPropagation(); handlePaste(); }}>
                                        Paste Image
                                    </button>
                                    <button className="btn btn-upload" onClick={(e) => { e.stopPropagation(); setShowUrlInput(true); }}>
                                        Import URL
                                    </button>
                                    <button className="btn btn-upload" onClick={(e) => { e.stopPropagation(); setShowHistoryModal(true); }}>
                                        <span style={{marginRight: '0.5rem'}}>
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                        </span>
                                        History
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className="task-list">
                                {visibleTasks.map(task => {
                                    const isTargetingOriginal = outputAspectRatio === 'original';
                                    const activeModeLabel = isTargetingOriginal
                                        ? null
                                        : (isSmartCropping ? "Mode: Smart Crop" : "Mode: AI Outpaint");
                                    const isNaming = namingTasks.has(task.id);
                                    const isProcessingThis = processingTaskIds.has(task.id) || task.status === 'processing';

                                    const displaySourceUrl = hydratedData[task.id]?.imageUrl || task.imageUrl;
                                    const displayResultUrl = hydratedData[task.id]?.resultUrl || task.resultUrl;

                                    return (
                                        <div key={task.id} className={`task-card ${selectedIds.has(task.id) ? 'selected' : ''}`}>
                                            <div className="task-selector">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.has(task.id)}
                                                    onChange={() => toggleSelection(task.id)}
                                                />
                                            </div>

                                            <div className="task-visuals">
                                                <div className="visual-stage source" title="Original Source">
                                                    {displaySourceUrl ? (
                                                        <img src={displaySourceUrl} alt="Source" />
                                                    ) : (
                                                        <div className="pending-placeholder">...</div>
                                                    )}
                                                    <span className="stage-label">In</span>
                                                </div>

                                                <div className="visual-arrow">
                                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                                                </div>

                                                <div className={`visual-stage result ${task.status}`}>
                                                    {task.status === 'success' && displayResultUrl ? (
                                                        <img src={displayResultUrl} alt="Result" />
                                                    ) : isProcessingThis ? (
                                                        <div className="processing-placeholder"><div className="spinner"></div></div>
                                                    ) : task.status === 'error' ? (
                                                        <div className="error-placeholder">!</div>
                                                    ) : (
                                                        <div className="pending-placeholder">...</div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="task-info">
                                                {editingNameId === task.id ? (
                                                    <input
                                                        type="text"
                                                        className="task-name-input"
                                                        value={tempName}
                                                        onChange={(e) => setTempName(e.target.value)}
                                                        onKeyDown={(e) => handleKeyDownName(e, task.id)}
                                                        onBlur={() => saveTaskName(task.id)}
                                                        autoFocus
                                                    />
                                                ) : (
                                                    <div className="task-name-wrapper">
                                                        <div
                                                            className="task-name editable"
                                                            onClick={() => startEditingName(task)}
                                                            title="Click to rename"
                                                        >
                                                            {task.name}
                                                            <svg className="edit-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                                                        </div>
                                                        <button
                                                            className={`magic-wand-btn ${isNaming ? 'is-loading' : ''}`}
                                                            onClick={(e) => handleAutoName(e, task)}
                                                            disabled={isNaming}
                                                            title="Auto-generate name with AI"
                                                        >
                                                            {isNaming ? (
                                                                <div className="mini-spinner"></div>
                                                            ) : (
                                                                <span className="wand-icon" aria-hidden="true">AI</span>
                                                            )}
                                                        </button>
                                                    </div>
                                                )}
                                                <div className="task-status">
                                                    <span className={`status-indicator status-${task.status}`}>
                                                        {task.status}
                                                    </span>
                                                    {activeModeLabel && task.status !== 'error' && (
                                                        <span className="task-mode-tag">{activeModeLabel}</span>
                                                    )}
                                                    {(task.error || hydratedData[task.id]?.error) && (
                                                        <small className="task-error-text">{task.error || hydratedData[task.id]?.error}</small>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="task-actions">
                                                {isProcessingThis ? (
                                                    <button className="task-btn stop-btn" onClick={() => handleIndividualStop(task.id)} title="Stop this task" aria-label="Stop this task">
                                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12"></rect></svg>
                                                    </button>
                                                ) : (
                                                    <>
                                                        {task.status === 'success' && (
                                                            <>
                                                                <button className="task-btn" onClick={() => handleEditInStudio(task)} title="Edit in Studio" aria-label="Edit in Studio">
                                                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
                                                                </button>
                                                                <button className="task-btn" onClick={() => openCompareModal(task)} title="Compare with original" aria-label="Compare with original">
                                                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="12" y1="3" x2="12" y2="21"></line></svg>
                                                                </button>
                                                                <button className="task-btn" onClick={() => downloadIndividual(task)} title="Download individual file" aria-label="Download individual file">
                                                                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                                                                </button>
                                                            </>
                                                        )}
                                                        {task.status === 'pending' && (
                                                            <button
                                                                className="task-btn run-task-btn"
                                                                onClick={() => runSingleTask(task)}
                                                                title="Run Task"
                                                                aria-label="Run task"
                                                            >
                                                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
                                                            </button>
                                                        )}
                                                        {task.status === 'error' && (
                                                            <button className="task-btn" onClick={() => handleRetryIndividual(task)} title="Retry this task" aria-label="Retry this task">
                                                                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>
                                                            </button>
                                                        )}
                                                        <button className="task-btn delete" onClick={() => removeTask(task.id)} disabled={isBatchRunning} title="Remove from batch" aria-label="Remove from batch">
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {totalPages > 1 && (
                                <div className="pagination-controls">
                                    <button
                                        className="btn-pagination"
                                        disabled={currentPage === 0}
                                        onClick={() => setCurrentPage(p => Math.max(0, p - 1))}
                                    >
                                        &larr; Prev
                                    </button>
                                    <span className="pagination-info">
                                        Page {currentPage + 1} of {totalPages}
                                    </span>
                                    <button
                                        className="btn-pagination"
                                        disabled={currentPage >= totalPages - 1}
                                        onClick={() => setCurrentPage(p => Math.min(totalPages - 1, p + 1))}
                                    >
                                        Next &rarr;
                                    </button>
                                </div>
                            )}

                            {tasks.length < CAPACITY_LIMIT && !isBatchRunning && (
                                <div className="add-more-container">
                                    {showUrlInput ? (
                                        <div className="url-input-area inline">
                                            <input
                                                type="text"
                                                placeholder="Paste image URL..."
                                                value={manualUrl}
                                                onChange={(e) => setManualUrl(e.target.value)}
                                                onKeyDown={(e) => e.key === 'Enter' && handleUrlIngest(manualUrl)}
                                                autoFocus
                                            />
                                            <button className="btn-url-submit" onClick={() => handleUrlIngest(manualUrl)}>Import</button>
                                            <button className="btn-url-cancel" onClick={() => setShowUrlInput(false)}>Cancel</button>
                                        </div>
                                    ) : (
                                        <div className="add-more-actions">
                                            <button className="add-more-btn-part" onClick={() => fileInputRef.current?.click()}>
                                                <span>+</span> Upload Files
                                            </button>
                                            <button className="add-more-btn-part" onClick={handlePaste}>
                                                <span aria-hidden="true">+</span> Paste
                                            </button>
                                            <button className="add-more-btn-part" onClick={() => setShowUrlInput(true)}>
                                                <span aria-hidden="true">@</span> URL
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                    <input
                        type="file"
                        multiple
                        accept="image/*"
                        ref={fileInputRef}
                        onChange={(e) => {
                            handleFiles(e.target.files);
                            e.target.value = '';
                        }}
                        style={{ display: 'none' }}
                    />
                </section>
            </main>
        </div>
    );
};

export default BatchPage;
