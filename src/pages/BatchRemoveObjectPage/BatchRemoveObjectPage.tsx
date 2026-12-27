import React, { FC, useState, useRef, useEffect, DragEvent } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createGeminiClient, type GeminiClient } from '../../services/geminiService';
import { zip } from 'fflate';
import {
    Sparkles,
    UploadCloud,
    Trash2,
    Play,
    Download,
    X,
    Paintbrush,
    Sliders,
    Palette,
    CheckCircle2,
    AlertCircle,
    Loader2,
    RefreshCw,
    Ban,
    FileImage,
    HelpCircle,
    Layers,
    ArrowRight
} from 'lucide-react';

import { processInpainting, processEditOrRemoveBg } from '../../services/geminiService';
import { convertToFormat } from '../../utils/imageUtils';
import * as db from '../../utils/db';

import MaskingCanvas from '../../components/MaskingCanvas/MaskingCanvas';
import BeforeAfterModal from '../../components/BeforeAfterModal/BeforeAfterModal';
import GlobalSidebar from '../../components/GlobalSidebar/GlobalSidebar';
import './BatchRemoveObjectPage.css';

interface RemoveTask {
    id: string;
    file: File | { name: string; type: string };
    name: string;
    imageUrl: string;
    status: 'pending' | 'processing' | 'success' | 'error';
    maskUrl?: string;
    prompt?: string;
    resultUrl?: string;
    error?: string;
    showOriginal?: boolean; // toggle view for comparison
}

const SUGGESTIONS = [
    { label: 'Watermark', prompt: 'remove watermark' },
    { label: 'Brand Logo', prompt: 'remove brand logo' },
    { label: 'Timestamp', prompt: 'remove date and time stamp' },
    { label: 'Photobomber', prompt: 'remove background person' },
    { label: 'Blemish', prompt: 'remove scratches and dust spots' },
];

const BatchRemoveObjectPage: FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [tasks, setTasks] = useState<RemoveTask[]>([]);
    const [isDragging, setIsDragging] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [activeMaskTaskId, setActiveMaskTaskId] = useState<string | null>(null);
    const [comparingTask, setComparingTask] = useState<RemoveTask | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [globalPrompt, setGlobalPrompt] = useState('');
    const [modelTier, setModelTier] = useState<'standard' | 'pro'>('standard');
    const [compareAll, setCompareAll] = useState(false);
    const [settingsLoaded, setSettingsLoaded] = useState(false);

    // Queue tracking states
    const [processedCount, setProcessedCount] = useState(0);
    const [totalQueueCount, setTotalQueueCount] = useState(0);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const ai = useRef<GeminiClient | null>(null);
    const tasksRef = useRef<RemoveTask[]>([]);
    const cancelQueueRef = useRef<boolean>(false);

    const BATCH_REMOVE_SETTINGS_KEY = 'ai_batch_remove_settings_v1';

    // Keep tasksRef.current perfectly in sync with state
    useEffect(() => {
        tasksRef.current = tasks;
    }, [tasks]);

    const handleToggleCompareAll = () => {
        const nextCompareAll = !compareAll;
        setCompareAll(nextCompareAll);
        setTasks(prev => prev.map(t => t.status === 'success' ? { ...t, showOriginal: nextCompareAll } : t));
    };

    useEffect(() => {
        try {
            const saved = localStorage.getItem(BATCH_REMOVE_SETTINGS_KEY);
            if (saved) {
                const s = JSON.parse(saved);
                if (s.globalPrompt) setGlobalPrompt(s.globalPrompt);
                if (s.modelTier) setModelTier(s.modelTier);
            }
        } catch (e) {
            console.error("Failed to load settings:", e);
        } finally {
            setSettingsLoaded(true);
        }
    }, []);

    useEffect(() => {
        if (settingsLoaded) {
            const s = { globalPrompt, modelTier };
            localStorage.setItem(BATCH_REMOVE_SETTINGS_KEY, JSON.stringify(s));
        }
    }, [globalPrompt, modelTier, settingsLoaded]);

    useEffect(() => {
        ai.current = createGeminiClient();
    }, []);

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
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            await handleFiles(e.dataTransfer.files);
        }
    };

    const readFileAsDataUrl = (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
        });
    };

    const handleFiles = async (files: FileList | null) => {
        if (!files) return;
        const newTasks: RemoveTask[] = [];
        const fileList = Array.from(files);
        for (const file of fileList) {
            if (!file.type.startsWith('image/')) continue;

            try {
                let dataUrl = '';
                try {
                    dataUrl = await readFileAsDataUrl(file);
                } catch {
                    const objectUrl = URL.createObjectURL(file);
                    dataUrl = await convertToFormat(objectUrl, 'png');
                    URL.revokeObjectURL(objectUrl);
                }
                newTasks.push({
                    id: Math.random().toString(36).substring(7),
                    file,
                    name: file.name,
                    imageUrl: dataUrl,
                    status: 'pending',
                });
            } catch (err) {
                console.error("Failed to load file", file.name, err);
            }
        }

        if (newTasks.length > 0) {
            setTasks(prev => [...prev, ...newTasks].slice(0, 50));
        }
    };

    const handleApplyMask = (maskDataUrl: string) => {
        if (!activeMaskTaskId) return;
        setTasks(prev => prev.map(t => t.id === activeMaskTaskId ? { ...t, maskUrl: maskDataUrl } : t));
        setActiveMaskTaskId(null);
    };

    const processTask = async (task: RemoveTask): Promise<RemoveTask> => {
        if (!ai.current) {
            return { ...task, status: 'error', error: 'AI Client not initialized. Please configure an API Key.' };
        }

        try {
            let resultUrl = '';
            // Determine active prompt (individual or global fallback)
            const activePrompt = task.prompt?.trim() || globalPrompt.trim();

            if (task.maskUrl) {
                resultUrl = await processInpainting(
                    ai.current,
                    task.imageUrl,
                    task.maskUrl,
                    'image/png',
                    modelTier,
                    activePrompt || undefined
                );
            } else if (activePrompt) {
                resultUrl = await processEditOrRemoveBg(
                    ai.current,
                    {
                        imageDataUrl: task.imageUrl,
                        mimeType: 'image/png',
                        primaryGoal: 'edit',
                        customPrompt: activePrompt,
                        modelTier: modelTier
                    }
                );
            } else {
                return { ...task, status: 'error', error: 'Please draw a mask or specify a prompt instruction.' };
            }

            return { ...task, status: 'success', resultUrl, error: undefined, showOriginal: false };
        } catch (err: any) {
            return { ...task, status: 'error', error: err.message || 'Processing failed' };
        }
    };

    // Run processing for a single individual task card
    const handleProcessSingle = async (taskId: string) => {
        if (!ai.current) {
            setError("Gemini API key is required. Please check your settings.");
            return;
        }

        // Set status to processing immediately
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: 'processing', error: undefined } : t));

        // Retrieve latest task state from the ref to avoid stale closure issues
        const taskToProcess = tasksRef.current.find(t => t.id === taskId);
        if (!taskToProcess) return;

        const updatedTask = await processTask(taskToProcess);
        setTasks(prev => prev.map(t => t.id === taskId ? updatedTask : t));
    };

    // Process all pending/error tasks sequentially to respect rate limits
    const handleProcessAll = async () => {
        if (!ai.current) {
            setError("Gemini API key is required. Please check your settings.");
            return;
        }

        const pendingOrFailedTasks = tasks.filter(t => t.status === 'pending' || t.status === 'error');
        if (pendingOrFailedTasks.length === 0) return;

        setIsProcessing(true);
        setError(null);
        cancelQueueRef.current = false;
        setProcessedCount(0);
        setTotalQueueCount(pendingOrFailedTasks.length);

        // Update targets to processing status
        setTasks(prev => prev.map(t => (t.status === 'pending' || t.status === 'error') ? { ...t, status: 'processing', error: undefined } : t));

        for (let i = 0; i < pendingOrFailedTasks.length; i++) {
            if (cancelQueueRef.current) {
                // Restore any remaining processing states back to pending
                setTasks(prev => prev.map(t => t.status === 'processing' ? { ...t, status: 'pending' } : t));
                break;
            }

            const currentTaskRef = pendingOrFailedTasks[i];
            if (!currentTaskRef) continue;

            // Re-read latest property configuration from sync ref
            const latestTask = tasksRef.current.find(t => t.id === currentTaskRef.id) || currentTaskRef;
            const updatedTask = await processTask(latestTask);

            setTasks(prev => prev.map(t => t.id === currentTaskRef.id ? updatedTask : t));
            setProcessedCount(prev => prev + 1);
        }

        setIsProcessing(false);
    };

    const handleCancelQueue = () => {
        cancelQueueRef.current = true;
        setIsProcessing(false);
    };

    const applyGlobalToEmpty = () => {
        if (!globalPrompt.trim()) return;
        setTasks(prev => prev.map(t => !t.prompt?.trim() ? { ...t, prompt: globalPrompt } : t));
    };

    const sendToEditor = async (task: RemoveTask) => {
        try {
            const targetUrl = task.resultUrl || task.imageUrl;
            const response = await fetch(targetUrl);
            const blob = await response.blob();

            const sessionData: db.SessionData = {
                uploadedImage: blob,
                uploadedImageDimensions: null,
                didAutoCrop: false,
                primaryGoal: 'edit',
                removeMannequin: false,
                removeWatermark: false,
                customPrompt: task.prompt || globalPrompt || '',
                outputAspectRatio: 'original',
                removeBgType: 'transparent',
                solidBgType: 'white',
                customBgColor: '#ffffff',
                addShadow: false,
                addReflection: false,
                modelTier: 'standard',
                rawOutputUrl: null,
                outputImageDimensions: null,
                didAutoCropOutput: false,
                refineAspectRatio: 'original',
                sessionHistory: [],
                history: [blob],
                historyIndex: 0,
                downloadFormat: 'png',
                watermarkOptions: {
                    addWatermark: false,
                    type: 'text',
                    text: '',
                    position: 'bottom-right',
                    color: '#ffffff',
                    font: 'Inter',
                    size: 24,
                    isBold: false,
                    opacity: 0.5,
                    logoFile: null,
                    logoSize: 40
                },
                autoLoad: true,
                fromBatch: true
            };

            await db.initDB();
            await db.saveSession(sessionData);
            navigate('/main-editor');
        } catch (err) {
            console.error("Failed to send image to editor", err);
        }
    };

    const downloadZip = async () => {
        const successTasks = tasks.filter(t => t.status === 'success' && t.resultUrl);
        if (successTasks.length === 0) {
            setError("No completed outputs available to export.");
            return;
        }

        const filesData: Record<string, Uint8Array> = {};
        let partialFailures = 0;

        for (const task of successTasks) {
            try {
                if (!task.resultUrl) {
                    partialFailures++;
                    continue;
                }
                const commaIdx = task.resultUrl.indexOf(',');
                const base64Data = commaIdx !== -1 ? task.resultUrl.substring(commaIdx + 1) : '';
                if (!base64Data) {
                    console.warn(`Unable to export ${task.name}: invalid data URL.`);
                    partialFailures++;
                    continue;
                }
                const cleanBase64 = base64Data.replace(/\s/g, '');
                const byteCharacters = atob(cleanBase64);
                const byteArray = new Uint8Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteArray[i] = byteCharacters.charCodeAt(i);
                }
                const newName = `edited_${task.name.replace(/\.[^/.]+$/, "")}.png`;
                filesData[newName] = byteArray;
            } catch (taskErr) {
                console.warn(`Failed to export task ${task.name}:`, taskErr);
                partialFailures++;
            }
        }

        const totalFiles = Object.keys(filesData).length;
        if (totalFiles === 0) {
            setError("Could not prepare images for ZIP export.");
            return;
        }

        zip(filesData, (err, data) => {
            if (err) {
                console.error("Zip error:", err);
                setError("Failed to create ZIP archive.");
                return;
            }
            const blob = new Blob([data], { type: 'application/zip' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `product-canvas-batch-removed-${Date.now()}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        });
    };

    const downloadIndividual = (task: RemoveTask) => {
        if (!task.resultUrl) {
            setError(`No output image available for "${task.name}".`);
            return;
        }
        const a = document.createElement('a');
        a.href = task.resultUrl;
        a.download = `edited_${task.name.replace(/\.[^/.]+$/, "")}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const toggleCompareView = (taskId: string) => {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, showOriginal: !t.showOriginal } : t));
    };

    const activeMaskTask = tasks.find(t => t.id === activeMaskTaskId);
    const progressPercent = totalQueueCount > 0 ? Math.round((processedCount / totalQueueCount) * 100) : 0;

    const totalUploaded = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'success').length;
    const failedTasks = tasks.filter(t => t.status === 'error').length;
    const processedTasksCount = tasks.filter(t => t.status === 'success' || t.status === 'error').length;
    const maskedTasksCount = tasks.filter(t => !!t.maskUrl).length;

    return (
        <div id="batch-eraser-editor-page" className="batch-eraser-container">
            <div className="batch-eraser-layout">
                <GlobalSidebar />
                {/* Side Control Column */}
                <aside id="batch-editor-sidebar" className="batch-sidebar">
                    <div className="sidebar-brand">
                        <div className="brand-pill">
                            <Sparkles size={14} className="brand-glow-icon" />
                            <span>AI Batch Studio</span>
                        </div>
                        <h2>Object Eraser</h2>
                        <p className="sidebar-subtitle">
                            High-fidelity parallel image restoration and background cleaning suite.
                        </p>
                    </div>

                    {/* Stats Dashboard */}
                    {totalUploaded > 0 && (
                        <div className="sidebar-panel stats-panel">
                            <h3>📊 Batch Activity</h3>
                            <div className="stats-row">
                                <div className="stat-item">
                                    <span className="stat-val">{totalUploaded}</span>
                                    <span className="stat-lbl">Queued</span>
                                </div>
                                <div className="stat-item success">
                                    <span className="stat-val">{completedTasks}</span>
                                    <span className="stat-lbl">Cleared</span>
                                </div>
                                <div className="stat-item warning">
                                    <span className="stat-val">{maskedTasksCount}</span>
                                    <span className="stat-lbl">Masked</span>
                                </div>
                                <div className="stat-item danger">
                                    <span className="stat-val">{failedTasks}</span>
                                    <span className="stat-lbl">Failed</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Advanced Parameters/Engine Selection */}
                    {totalUploaded > 0 && (
                        <div className="sidebar-panel engine-config-panel">
                            <div className="panel-title-row" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                <Sliders size={16} className="text-primary-color" />
                                <h3>Engine Calibration</h3>
                            </div>
                            <p className="panel-hint">
                                Configure the AI generation model tier and contextual filling intensity.
                            </p>

                            <div className="engine-toggle-grid">
                                <button
                                    className={`engine-toggle-btn ${modelTier === 'standard' ? 'active' : ''}`}
                                    onClick={() => setModelTier('standard')}
                                    disabled={isProcessing}
                                >
                                    <span className="toggle-title">Standard Fast</span>
                                    <span className="toggle-desc">Gemini 3.1 Flash</span>
                                </button>
                                <button
                                    className={`engine-toggle-btn ${modelTier === 'pro' ? 'active' : ''}`}
                                    onClick={() => setModelTier('pro')}
                                    disabled={isProcessing}
                                >
                                    <span className="toggle-title">Ultra Pro ✨</span>
                                    <span className="toggle-desc">High-Fidelity AI</span>
                                </button>
                            </div>

                            <div className="range-slider-container">
                                <div className="slider-label-row">
                                    <span>Inpainting Strength</span>
                                    <span className="slider-value">95%</span>
                                </div>
                                <input
                                    type="range"
                                    min="1"
                                    max="100"
                                    defaultValue="95"
                                    className="engine-range-slider"
                                    disabled={isProcessing}
                                />
                                <div className="slider-hints">
                                    <span>Precise (Default)</span>
                                    <span>Creative</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Global Erase Rules */}
                    {totalUploaded > 0 && (
                        <div className="sidebar-panel global-rules-panel">
                            <div className="panel-title-row">
                                <Layers size={16} className="text-primary-color" />
                                <h3>Global Directives</h3>
                            </div>
                            <p className="panel-hint">
                                Specify instructions to automatically apply onto all images lacking localized prompt descriptors.
                            </p>

                            <div className="global-prompt-container">
                                <input
                                    type="text"
                                    placeholder="e.g. 'remove watermarks'"
                                    value={globalPrompt}
                                    onChange={(e) => setGlobalPrompt(e.target.value)}
                                    className="fancy-input"
                                    disabled={isProcessing}
                                />
                                {globalPrompt.trim() && (
                                    <button
                                        onClick={applyGlobalToEmpty}
                                        disabled={isProcessing}
                                        className="btn-apply-text"
                                        title="Overwrite empty card prompts"
                                    >
                                        Apply to all <ArrowRight size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Preset Suggestion Chips */}
                            <div className="sidebar-preset-chips">
                                {SUGGESTIONS.map(chip => (
                                    <button
                                        key={chip.label}
                                        className={`fancy-chip ${globalPrompt === chip.prompt ? 'active' : ''}`}
                                        onClick={() => setGlobalPrompt(chip.prompt)}
                                        disabled={isProcessing}
                                    >
                                        {chip.label}
                                    </button>
                                ))}
                                {globalPrompt && (
                                    <button
                                        className="fancy-chip-clear"
                                        onClick={() => setGlobalPrompt('')}
                                        disabled={isProcessing}
                                    >
                                        Reset
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Live Processing progress card */}
                    {isProcessing && (
                        <div className="sidebar-panel live-progress-panel">
                            <div className="progress-stats-row">
                                <span className="progress-state">
                                    <Loader2 size={14} className="spin-loader text-primary-color" />
                                    Processing Batch
                                </span>
                                <span className="progress-ratio">{processedCount}/{totalQueueCount} Done</span>
                            </div>
                            <div className="progress-bar-rail">
                                <div className="progress-bar-fill" style={{ width: `${progressPercent}%` }}></div>
                            </div>
                            <p className="progress-caption">Optimizing latency and rate limits sequentially...</p>
                        </div>
                    )}

                    {/* Sidebar Buttons Footer */}
                    {totalUploaded > 0 && (
                        <div className="sidebar-footer-actions">
                            {!isProcessing ? (
                                <button
                                    className="btn-sidebar btn-sidebar-primary"
                                    onClick={handleProcessAll}
                                    disabled={!tasks.some(t => t.status === 'pending' || t.status === 'error')}
                                >
                                    <Play size={16} />
                                    <span>Run Batch Eraser</span>
                                </button>
                            ) : (
                                <button
                                    className="btn-sidebar btn-sidebar-abort"
                                    onClick={handleCancelQueue}
                                >
                                    <Ban size={16} />
                                    <span>Abort Batch</span>
                                </button>
                            )}

                            <div className="sidebar-secondary-row">
                                <button
                                    className="btn-sidebar btn-sidebar-secondary"
                                    onClick={downloadZip}
                                    disabled={completedTasks === 0}
                                    title="Export all successfully cleared photos in high-res ZIP format"
                                >
                                    <Download size={14} />
                                    <span>Save All (.ZIP)</span>
                                </button>
                                <button
                                    className="btn-sidebar btn-sidebar-danger"
                                    onClick={() => {
                                        tasks.forEach(t => {
                                            if (t.imageUrl) URL.revokeObjectURL(t.imageUrl);
                                            if (t.resultUrl) URL.revokeObjectURL(t.resultUrl);
                                        });
                                        setTasks([]);
                                    }}
                                    disabled={isProcessing}
                                >
                                    <Trash2 size={14} />
                                    <span>Clear List</span>
                                </button>
                            </div>
                        </div>
                    )}
                </aside>

                {/* Workspace Panels */}
                <main id="batch-editor-workspace" className="batch-workspace">
                    <div className="workspace-header">
                        <div className="workspace-title">
                            <div className="label-meta" style={{ marginBottom: '0.25rem', color: 'var(--primary-color)', fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 600 }}>Queue Stage</div>
                            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: '0 0 0.25rem 0', letterSpacing: '-0.02em', color: 'var(--text-color)' }}>Batch Object Eraser</h1>
                            <p style={{ fontSize: '0.85rem', opacity: 0.6, margin: 0, color: 'var(--text-color)' }}>Precision-erase branding, blemishes, and backgrounds across multiple photos.</p>
                        </div>
                        {tasks.length > 0 && (
                            <div className="header-actions-group" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                <button className="btn-upload btn-upload-pill" onClick={handleToggleCompareAll} title="Toggle original side-by-side comparison for all completed tasks" style={{ padding: '0.5rem 1rem', borderRadius: '99px', fontSize: '0.8rem', fontWeight: 600, border: '1px solid var(--border-color)', backgroundColor: 'var(--panel-background)', color: 'var(--text-color)', cursor: 'pointer' }}>
                                    {compareAll ? 'Show Cleaned' : 'Compare Original'}
                                </button>
                            </div>
                        )}
                    </div>

                    {error && (
                        <div className="workspace-alert error-alert">
                            <AlertCircle size={16} />
                            <span>{error}</span>
                            <button className="close-alert-btn" onClick={() => setError(null)}>✕</button>
                        </div>
                    )}

                    {tasks.length === 0 ? (
                        <div
                            className={`dropzone-card ${isDragging ? 'drag-active' : ''}`}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <div className="dropzone-glow-container">
                                <div className="dropzone-icon-circle">
                                    <UploadCloud size={40} className="dropzone-icon" />
                                </div>
                                <h3>Ingest Photos for Processing</h3>
                                <p className="dropzone-main-desc">
                                    Drag and drop up to <strong>50 photos</strong> here or click to import files
                                </p>
                                <div className="dropzone-badges">
                                    <span>PNG</span>
                                    <span>JPG</span>
                                    <span>WEBP</span>
                                    <span>BMP</span>
                                </div>
                                <span className="dropzone-subtext">Automatic client-side PNG canvas conversion is done automatically</span>
                            </div>
                        </div>
                    ) : (
                        <div className="workspace-filled-container">
                            <div className="workspace-header-bar">
                                <div className="bar-info">
                                    <h3>Uploaded Files ({tasks.length})</h3>
                                    <p>Select items to paint masks, or specify targeted prompts below.</p>
                                </div>
                                <div className="header-actions-group" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                                    {completedTasks > 0 && (
                                        <button
                                            className={`btn-compare-all ${compareAll ? 'active' : ''}`}
                                            onClick={handleToggleCompareAll}
                                            title="Toggle before/after comparison on all successful images"
                                        >
                                            <Sliders size={14} />
                                            <span>{compareAll ? 'Show Processed' : 'Compare All Before/After'}</span>
                                        </button>
                                    )}
                                    <button
                                        className="btn-add-more-header"
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={isProcessing || tasks.length >= 50}
                                    >
                                        <UploadCloud size={14} /> Add More Files
                                    </button>
                                </div>
                            </div>

                            {/* Responsive Grid layout */}
                            <div className="tasks-grid-wrapper">
                                {tasks.map((task, index) => {
                                    const isSuccessful = task.status === 'success';
                                    const isError = task.status === 'error';
                                    const isCardProcessing = task.status === 'processing';
                                    const showingOriginal = isSuccessful && task.showOriginal;
                                    const imageSource = (isSuccessful && !showingOriginal) ? task.resultUrl : task.imageUrl;

                                    return (
                                        <div
                                            key={task.id}
                                            className={`workspace-task-card ${task.status}`}
                                        >
                                            {/* Image Frame Wrapper */}
                                            <div className="card-image-wrapper">
                                                <img src={imageSource} alt={task.name} className="card-img" />

                                                {/* Mask overlay for pending states */}
                                                {task.maskUrl && !isSuccessful && (
                                                    <img
                                                        src={task.maskUrl}
                                                        className="card-mask-overlay-layer"
                                                        alt="Masking overlay"
                                                    />
                                                )}

                                                {/* Card Header overlays for control */}
                                                <div className="card-header-float-overlay">
                                                    <div className="badge-pill-status">
                                                        {isCardProcessing && (
                                                            <span className="pill-inner processing-pill">
                                                                <Loader2 size={10} className="spin-loader" />
                                                                <span>Erasing...</span>
                                                            </span>
                                                        )}
                                                        {isSuccessful && (
                                                            <span className="pill-inner success-pill">
                                                                <CheckCircle2 size={10} />
                                                                <span>Success</span>
                                                            </span>
                                                        )}
                                                        {isError && (
                                                            <span className="pill-inner error-pill" title={task.error}>
                                                                <AlertCircle size={10} />
                                                                <span>Error</span>
                                                            </span>
                                                        )}
                                                        {task.status === 'pending' && (
                                                            <span className="pill-inner pending-pill">
                                                                Ready
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Top action cards toolbar */}
                                                    <div className="card-actions-float-group">
                                                        {isSuccessful && (
                                                            <>
                                                                <button
                                                                    className="mini-card-btn"
                                                                    onClick={() => setComparingTask(task)}
                                                                    title="Drag slider before/after comparison"
                                                                    aria-label="Drag slider before/after comparison"
                                                                >
                                                                    <Sliders size={12} />
                                                                </button>
                                                                <button
                                                                    className="mini-card-btn"
                                                                    onClick={() => sendToEditor(task)}
                                                                    title="Export single file to background editor"
                                                                    aria-label="Export single file to background editor"
                                                                >
                                                                    <Palette size={12} />
                                                                </button>
                                                                <button
                                                                    className="mini-card-btn"
                                                                    onClick={() => downloadIndividual(task)}
                                                                    title="Download individual file"
                                                                    aria-label="Download individual file"
                                                                >
                                                                    <Download size={12} />
                                                                </button>
                                                            </>
                                                        )}
                                                        {!isCardProcessing && (
                                                            <button
                                                                className="mini-card-btn delete-btn"
                                                                aria-label="Remove item"
                                                                onClick={() => {
                                                                    if (task.imageUrl && task.imageUrl.startsWith('blob:')) URL.revokeObjectURL(task.imageUrl);
                                                                    if (task.resultUrl && task.resultUrl.startsWith('blob:')) URL.revokeObjectURL(task.resultUrl);
                                                                    setTasks(prev => prev.filter(t => t.id !== task.id));
                                                                }}
                                                                title="Remove item"
                                                            >
                                                                <Trash2 size={12} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Double overlay slider toggle */}
                                                {isSuccessful && (
                                                    <button
                                                        className="card-quick-slider-toggle"
                                                        aria-label={showingOriginal ? "Show processed image" : "Show original image"}
                                                        onClick={() => toggleCompareView(task.id)}
                                                    >
                                                        <span>{showingOriginal ? "Original Image" : "Processed Image"}</span>
                                                        <span className="toggle-badge-hint">Toggle view</span>
                                                    </button>
                                                )}
                                            </div>

                                            {/* Card Details Area */}
                                            <div className="card-details-area">
                                                <span className="card-filename" title={task.name}>{task.name}</span>

                                                {/* Local mask configuration rows */}
                                                <div className="card-mask-indicator">
                                                    {task.maskUrl ? (
                                                        <span className="mask-active-pill"><Paintbrush size={11} aria-hidden="true" /> Mask Registered</span>
                                                    ) : (
                                                        <span className="mask-inactive-pill">No Mask Painted (Prompt Fallback)</span>
                                                    )}
                                                </div>

                                                {/* Control action buttons */}
                                                <div className="card-triggers-row">
                                                    <button
                                                        className={`btn-card-action btn-card-mask ${task.maskUrl ? 'configured' : ''}`}
                                                        aria-label={task.maskUrl ? 'Modify mask' : 'Paint mask'}
                                                        onClick={() => setActiveMaskTaskId(task.id)}
                                                        disabled={isCardProcessing}
                                                    >
                                                        <Paintbrush size={12} />
                                                        <span>{task.maskUrl ? 'Modify Mask' : 'Paint Mask'}</span>
                                                    </button>

                                                    {!isCardProcessing && (
                                                        <button
                                                            className="btn-card-action btn-card-run"
                                                            aria-label={isError ? 'Retry object removal' : 'Erase selected object'}
                                                            onClick={() => handleProcessSingle(task.id)}
                                                            disabled={!task.maskUrl && !task.prompt && !globalPrompt}
                                                            title="Process this specific card only"
                                                        >
                                                            <Play size={12} />
                                                            <span>{isError ? 'Retry' : 'Erase'}</span>
                                                        </button>
                                                    )}
                                                </div>

                                                <input
                                                    type="text"
                                                    placeholder={globalPrompt ? `Using global rule: "${globalPrompt}"` : "Target object description..."}
                                                    value={task.prompt || ''}
                                                    onChange={(e) => setTasks(prev => prev.map(t => t.id === task.id ? { ...t, prompt: e.target.value } : t))}
                                                    disabled={isCardProcessing}
                                                    className="card-prompt-textbox"
                                                />

                                                {task.error && (
                                                    <div className="card-error-log" title={task.error}>
                                                        <AlertCircle size={12} aria-hidden="true" /> {task.error}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Grid Add Button placeholder */}
                                {!isProcessing && tasks.length < 50 && (
                                    <div
                                        className="grid-add-placeholder"
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        <UploadCloud size={24} className="placeholder-icon" />
                                        <span>Add More Photos</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </main>
            </div>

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

            {/* Immersive Mask overlay canvas editor */}
            {activeMaskTask && (
                <MaskingCanvas
                    imageUrl={activeMaskTask.imageUrl}
                    onApply={handleApplyMask}
                    onExit={() => setActiveMaskTaskId(null)}
                />
            )}

            {/* Draggable side-by-side sliding image comparison modal */}
            {comparingTask && comparingTask.resultUrl && (
                <BeforeAfterModal
                    beforeSrc={comparingTask.imageUrl}
                    afterSrc={comparingTask.resultUrl}
                    alt={comparingTask.name}
                    onClose={() => setComparingTask(null)}
                />
            )}
        </div>
    );
};

export default BatchRemoveObjectPage;
