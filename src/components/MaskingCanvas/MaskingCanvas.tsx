import React, { FC, useState, useRef, useEffect, useCallback } from 'react';
import Konva from 'konva';
import { Application, RenderTexture, Sprite, Graphics, Assets } from 'pixi.js';
import './MaskingCanvas.css';

type Tool = 'brush' | 'eraser';

interface MaskingCanvasProps {
    imageUrl: string;
    onApply: (maskDataUrl: string) => void;
    onExit: () => void;
}

const MaskingCanvas: FC<MaskingCanvasProps> = ({ imageUrl, onApply, onExit }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const konvaContainerRef = useRef<HTMLDivElement>(null);

    // Core Konva Refs using safe dynamic typing to bypass version-specific declaration mismatches
    const stageRef = useRef<any>(null);
    const baseLayerRef = useRef<any>(null);
    const maskLayerRef = useRef<any>(null);
    const baseImageRef = useRef<any>(null);
    const konvaImageRef = useRef<any>(null);

    // Core PixiJS Refs
    const pixiAppRef = useRef<Application | null>(null);
    const renderTextureRef = useRef<RenderTexture | null>(null);
    const brushGraphicsRef = useRef<Graphics | null>(null);
    const eraserGraphicsRef = useRef<Graphics | null>(null);
    const lastPointRef = useRef<{ x: number; y: number } | null>(null);

    // Component States
    const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
    const [isDrawing, setIsDrawing] = useState(false);
    const [tool, setTool] = useState<Tool>('brush');
    const [brushSize, setBrushSize] = useState(40);
    // Constants & Memory Bounds
    const MAX_CANVAS_HISTORY = 15;
    const historyRef = useRef<string[]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [historyLength, setHistoryLength] = useState(0);

    const [transform, setTransform] = useState({ scale: 1, x: 0, y: 0 });
    const [showPanHelper, setShowPanHelper] = useState(false);
    const [brushPreview, setBrushPreview] = useState({ x: 0, y: 0, visible: false });

    // Save PixiJS canvas state as base64 to local history array (bounded)
    const saveToHistory = useCallback(async () => {
        const pixiApp = pixiAppRef.current;
        const rt = renderTextureRef.current;
        if (!pixiApp || !rt) return;

        try {
            const dataUrl = await pixiApp.renderer.extract.base64(rt);
            const currentList = historyRef.current.slice(0, historyIndex + 1);
            currentList.push(dataUrl);

            // Evict oldest snapshots beyond MAX_CANVAS_HISTORY to prevent unbounded memory growth
            while (currentList.length > MAX_CANVAS_HISTORY) {
                const evicted = currentList.shift();
                if (evicted) {
                    Assets.unload?.(evicted)?.catch?.(() => {});
                }
            }

            historyRef.current = currentList;
            const newIndex = currentList.length - 1;
            setHistoryIndex(newIndex);
            setHistoryLength(currentList.length);
        } catch (err) {
            console.error('Failed to save snapshot to history:', err);
        }
    }, [historyIndex]);

    // Restore PixiJS RenderTexture state from base64 history
    const restoreFromHistory = useCallback(async () => {
        const pixiApp = pixiAppRef.current;
        const rt = renderTextureRef.current;
        const list = historyRef.current;
        if (!pixiApp || !rt || list.length === 0 || historyIndex < 0 || historyIndex >= list.length) return;

        const dataUrl = list[historyIndex];
        if (!dataUrl) return;

        try {
            // Clear current WebGL RenderTexture
            pixiApp.renderer.render({
                container: new Graphics(),
                target: rt,
                clear: true,
            });

            // Load and render history snapshot
            const texture = await Assets.load(dataUrl);
            const tempSprite = new Sprite(texture);

            pixiApp.renderer.render({
                container: tempSprite,
                target: rt,
                clear: false,
            });

            maskLayerRef.current?.batchDraw();
        } catch (err) {
            console.error('Failed to restore snapshot from history:', err);
        }
    }, [historyIndex]);

    useEffect(() => {
        restoreFromHistory();
    }, [historyIndex]);

    const handleUndo = useCallback(() => {
        if (historyIndex > 0) setHistoryIndex(prev => prev - 1);
    }, [historyIndex]);

    const handleRedo = useCallback(() => {
        if (historyIndex < historyLength - 1) setHistoryIndex(prev => prev + 1);
    }, [historyIndex, historyLength]);

    const handleClear = useCallback(() => {
        const pixiApp = pixiAppRef.current;
        const rt = renderTextureRef.current;
        if (!pixiApp || !rt) return;

        pixiApp.renderer.render({
            container: new Graphics(),
            target: rt,
            clear: true,
        });
        maskLayerRef.current?.batchDraw();
        saveToHistory();
    }, [saveToHistory]);

    // Fit & Center base image inside Konva Stage bounds
    const fitAndCenterImage = useCallback((isResize = false) => {
        const stage = stageRef.current;
        const container = containerRef.current;
        if (!stage || !container || !imageSize) return;

        const containerRect = container.getBoundingClientRect();
        const imgAspectRatio = imageSize.width / imageSize.height;
        const containerAspectRatio = containerRect.width / containerRect.height;

        let newWidth, newHeight;
        if (imgAspectRatio > containerAspectRatio) {
            newWidth = containerRect.width;
            newHeight = newWidth / imgAspectRatio;
        } else {
            newHeight = containerRect.height;
            newWidth = newHeight * imgAspectRatio;
        }

        const scale = newWidth / imageSize.width;
        const x = (containerRect.width - newWidth) / 2;
        const y = (containerRect.height - newHeight) / 2;

        stage.scale({ x: scale, y: scale });
        stage.position({ x, y });
        stage.batchDraw();

        setTransform({ scale, x, y });
    }, [imageSize]);

    // Asynchronous Canvas Setup
    const initCanvas = async (imgWidth: number, imgHeight: number, imgElement: HTMLImageElement) => {
        if (!containerRef.current || !konvaContainerRef.current) return;

        try {
            // 1. Initialize PixiJS Application
            const pixiApp = new Application();
            await pixiApp.init({
                width: imgWidth,
                height: imgHeight,
                backgroundAlpha: 0,
                antialias: true,
                preference: 'webgl',
            });
            pixiAppRef.current = pixiApp;

            // 2. Setup WebGL RenderTexture
            const renderTexture = RenderTexture.create({ width: imgWidth, height: imgHeight });
            renderTextureRef.current = renderTexture;

            const mainSprite = new Sprite(renderTexture);
            pixiApp.stage.addChild(mainSprite);

            // 3. Initialize Drawing Graphics
            const brushGraphics = new Graphics();
            const eraserGraphics = new Graphics();
            (eraserGraphics as any).blendMode = 'erase';
            brushGraphicsRef.current = brushGraphics;
            eraserGraphicsRef.current = eraserGraphics;

            // 4. Initialize Konva Stage
            const containerRect = containerRef.current.getBoundingClientRect();
            const stage = new Konva.Stage({
                container: konvaContainerRef.current,
                width: containerRect.width,
                height: containerRect.height,
            });
            stageRef.current = stage;

            // Calculate Fit Zoom Scale
            const imgAspectRatio = imgWidth / imgHeight;
            const containerAspectRatio = containerRect.width / containerRect.height;
            let newWidth, newHeight;
            if (imgAspectRatio > containerAspectRatio) {
                newWidth = containerRect.width;
                newHeight = newWidth / imgAspectRatio;
            } else {
                newHeight = containerRect.height;
                newWidth = newHeight * imgAspectRatio;
            }
            const initialScale = newWidth / imgWidth;
            const initialX = (containerRect.width - newWidth) / 2;
            const initialY = (containerRect.height - newHeight) / 2;

            stage.scale({ x: initialScale, y: initialScale });
            stage.position({ x: initialX, y: initialY });
            setTransform({ scale: initialScale, x: initialX, y: initialY });

            // 5. Construct Layers
            const baseLayer = new Konva.Layer();
            const maskLayer = new Konva.Layer();
            stage.add(baseLayer);
            stage.add(maskLayer);
            baseLayerRef.current = baseLayer;
            maskLayerRef.current = maskLayer;

            const baseImageNode = new Konva.Image({
                image: imgElement,
                width: imgWidth,
                height: imgHeight,
            });
            baseLayer.add(baseImageNode);
            baseImageRef.current = baseImageNode;

            // Wrap PixiJS canvas output in Konva Image layer
            const maskImageNode = new Konva.Image({
                image: pixiApp.canvas,
                width: imgWidth,
                height: imgHeight,
            });
            maskLayer.add(maskImageNode);
            konvaImageRef.current = maskImageNode;

            // Event Listeners for Drawing, Zoom, Pan
            stage.on('pointerdown', handleStagePointerDown);
            stage.on('pointermove', handleStagePointerMove);
            stage.on('pointerup', handleStagePointerUp);
            stage.on('wheel', handleStageWheel);
            stage.on('dragmove', handleStageDragMove);

            baseLayer.draw();
            maskLayer.draw();

            // Store initial empty texture snapshot
            const initialBase64 = await pixiApp.renderer.extract.base64(renderTexture);
            historyRef.current = [initialBase64];
            setHistoryIndex(0);
            setHistoryLength(1);
        } catch (err) {
            console.error('Failed to initialize hybrid canvas:', err);
        }
    };

    // Mount uploaded image to resolve layout bounding box
    useEffect(() => {
        const img = new Image();
        img.onload = () => {
            setImageSize({ width: img.naturalWidth, height: img.naturalHeight });
            initCanvas(img.naturalWidth, img.naturalHeight, img);
        };
        img.src = imageUrl;

        return () => {
            // Unload cached snapshot textures from Pixi Assets
            historyRef.current.forEach(item => {
                Assets.unload?.(item)?.catch?.(() => {});
            });
            historyRef.current = [];
            if (pixiAppRef.current) {
                pixiAppRef.current.destroy(true, { children: true, texture: true });
                pixiAppRef.current = null;
            }
            if (stageRef.current) {
                stageRef.current.destroy();
                stageRef.current = null;
            }
        };
    }, [imageUrl]);

    // Handle window resize event
    useEffect(() => {
        const handleResize = () => {
            const container = containerRef.current;
            const stage = stageRef.current;
            if (!container || !stage) return;
            const rect = container.getBoundingClientRect();
            stage.width(rect.width);
            stage.height(rect.height);
            stage.batchDraw();
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Pointer Event Handlers
    const handleStagePointerDown = (e: any) => {
        if (showPanHelper || e.evt.button !== 0) return;

        const stage = stageRef.current;
        if (!stage) return;

        const pointer = stage.getPointerPosition();
        if (!pointer) return;

        const invertTransform = stage.getAbsoluteTransform().copy().invert();
        const localPos = invertTransform.point(pointer);

        setIsDrawing(true);
        lastPointRef.current = localPos;

        // Draw initial point stroke
        const pixiApp = pixiAppRef.current;
        const rt = renderTextureRef.current;
        if (pixiApp && rt) {
            const brush = brushGraphicsRef.current;
            const eraser = eraserGraphicsRef.current;
            const activeGraphics = tool === 'brush' ? brush : eraser;

            if (activeGraphics) {
                activeGraphics.clear();
                activeGraphics.circle(localPos.x, localPos.y, brushSize / 2).fill({
                    color: tool === 'brush' ? 0xff0080 : 0xffffff,
                });
                pixiApp.renderer.render({
                    container: activeGraphics,
                    target: rt,
                    clear: false,
                });
                maskLayerRef.current?.batchDraw();
            }
        }
    };

    const handleStagePointerMove = (e: any) => {
        const container = containerRef.current;
        if (container) {
            const rect = container.getBoundingClientRect();
            setBrushPreview(prev => ({
                ...prev,
                x: e.evt.clientX - rect.left,
                y: e.evt.clientY - rect.top,
            }));
        }

        if (!isDrawing) return;

        const stage = stageRef.current;
        const lastPos = lastPointRef.current;
        if (!stage || !lastPos) return;

        const pointer = stage.getPointerPosition();
        if (!pointer) return;

        const invertTransform = stage.getAbsoluteTransform().copy().invert();
        const currentPos = invertTransform.point(pointer);

        // Draw smooth connecting path stroke
        const pixiApp = pixiAppRef.current;
        const rt = renderTextureRef.current;
        if (pixiApp && rt) {
            const brush = brushGraphicsRef.current;
            const eraser = eraserGraphicsRef.current;
            const activeGraphics = tool === 'brush' ? brush : eraser;

            if (activeGraphics) {
                activeGraphics.clear();
                activeGraphics.moveTo(lastPos.x, lastPos.y);
                activeGraphics.lineTo(currentPos.x, currentPos.y);
                activeGraphics.stroke({
                    width: brushSize,
                    color: tool === 'brush' ? 0xff0080 : 0xffffff,
                    cap: 'round',
                    join: 'round',
                });

                pixiApp.renderer.render({
                    container: activeGraphics,
                    target: rt,
                    clear: false,
                });
                maskLayerRef.current?.batchDraw();
            }
        }

        lastPointRef.current = currentPos;
    };

    const handleStagePointerUp = () => {
        if (!isDrawing) return;
        setIsDrawing(false);
        lastPointRef.current = null;
        saveToHistory();
    };

    // Zoom Viewport Handler
    const handleStageWheel = (e: any) => {
        e.evt.preventDefault();
        const stage = stageRef.current;
        if (!stage) return;

        const oldScale = stage.scaleX();
        const pointer = stage.getPointerPosition();
        if (!pointer) return;

        const mousePointTo = {
            x: (pointer.x - stage.x()) / oldScale,
            y: (pointer.y - stage.y()) / oldScale,
        };

        const scaleBy = 1.05;
        const newScale = e.evt.deltaY < 0 ? oldScale * scaleBy : oldScale / scaleBy;
        const clampedScale = Math.min(Math.max(0.1, newScale), 10);

        stage.scale({ x: clampedScale, y: clampedScale });

        const newPos = {
            x: pointer.x - mousePointTo.x * clampedScale,
            y: pointer.y - mousePointTo.y * clampedScale,
        };
        stage.position(newPos);
        stage.batchDraw();

        setTransform({
            scale: clampedScale,
            x: newPos.x,
            y: newPos.y,
        });
    };

    // Pan Viewport Handlers
    const handleStageDragMove = () => {
        const stage = stageRef.current;
        if (!stage) return;
        setTransform(prev => ({
            ...prev,
            x: stage.x(),
            y: stage.y(),
        }));
    };

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === ' ') {
                setShowPanHelper(true);
                const stage = stageRef.current;
                if (stage) stage.draggable(true);
            }
            if (e.key === 'Escape') {
                onExit();
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) {
                    handleRedo();
                } else {
                    handleUndo();
                }
            } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                handleRedo();
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.key === ' ') {
                setShowPanHelper(false);
                const stage = stageRef.current;
                if (stage) stage.draggable(false);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [handleRedo, handleUndo, onExit]);

    // Export RenderTexture layer output to binary mask
    const handleApply = useCallback(async () => {
        const pixiApp = pixiAppRef.current;
        const rt = renderTextureRef.current;
        if (!pixiApp || !rt) return;

        try {
            // Extract PixiJS RenderTexture output to base64
            const base64Data = await pixiApp.renderer.extract.base64(rt);

            const tempImg = new Image();
            tempImg.onload = () => {
                const maskCanvas = document.createElement('canvas');
                maskCanvas.width = tempImg.width;
                maskCanvas.height = tempImg.height;
                const maskCtx = maskCanvas.getContext('2d');
                if (!maskCtx) return;

                maskCtx.drawImage(tempImg, 0, 0);

                const imageData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
                const data = imageData.data;

                // Threshold drawn elements into absolute white (#FFFFFF) and rest transparent black (#000000)
                for (let i = 0; i < data.length; i += 4) {
                    if (data[i + 3]! > 0) {
                        data[i] = 255;
                        data[i + 1] = 255;
                        data[i + 2] = 255;
                        data[i + 3] = 255;
                    } else {
                        data[i] = 0;
                        data[i + 1] = 0;
                        data[i + 2] = 0;
                        data[i + 3] = 255;
                    }
                }
                maskCtx.putImageData(imageData, 0, 0);
                onApply(maskCanvas.toDataURL('image/png'));
            };
            tempImg.src = base64Data;
        } catch (err) {
            console.error('Failed to export high-performance mask texture:', err);
        }
    }, [onApply]);

    const isPanMode = showPanHelper && !isDrawing;

    const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
        const container = containerRef.current;
        if (container) {
            const rect = container.getBoundingClientRect();
            setBrushPreview({
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
                visible: true,
            });
        }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const container = containerRef.current;
        if (container) {
            const rect = container.getBoundingClientRect();
            setBrushPreview(prev => ({
                ...prev,
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
            }));
        }
    };

    const handlePointerLeave = () => {
        setBrushPreview(prev => ({ ...prev, visible: false }));
    };

    return (
        <div className="masking-canvas-overlay" onContextMenu={e => e.preventDefault()}>
            <div className="masking-canvas-header">
                <h3>Remove Object</h3>
                <div className="header-actions">
                    <button onClick={onExit} data-tooltip="Discard changes and exit">Cancel</button>
                    <button className="apply-btn" onClick={handleApply} data-tooltip="Apply mask and remove objects">Apply</button>
                </div>
            </div>

            <div
                ref={containerRef}
                className={`canvas-wrapper ${isPanMode ? 'is-panning' : ''}`}
                onPointerEnter={handlePointerEnter}
                onPointerLeave={handlePointerLeave}
                onPointerMove={handlePointerMove}
                style={{ touchAction: 'none' }}
            >
                <div className="canvas-content">
                    <div ref={konvaContainerRef} />
                </div>
                {brushPreview.visible && !isPanMode && (
                    <div
                        className={`brush-preview-cursor ${tool === 'eraser' ? 'eraser' : ''}`}
                        style={{
                            width: brushSize * transform.scale,
                            height: brushSize * transform.scale,
                            left: brushPreview.x,
                            top: brushPreview.y,
                        }}
                    />
                )}
            </div>

            <span className={`pan-helper-text ${showPanHelper ? 'visible' : ''}`}>Hold Spacebar to Pan</span>

            <div className="masking-canvas-toolbar">
                <div className="toolbar-group">
                    <button className={`toolbar-btn ${tool === 'brush' ? 'active' : ''}`} onClick={() => setTool('brush')} data-tooltip="Brush (B)">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
                        </svg>
                    </button>
                    <button className={`toolbar-btn ${tool === 'eraser' ? 'active' : ''}`} onClick={() => setTool('eraser')} data-tooltip="Eraser (E)">
                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21H7Z" />
                            <path d="M18 9 15 6" />
                        </svg>
                    </button>
                </div>
                <div className="toolbar-divider" />
                <div className="toolbar-group toolbar-slider-group">
                    <label>Brush Size: {brushSize}px</label>
                    <input type="range" min="5" max="150" value={brushSize} onChange={e => setBrushSize(Number(e.target.value))} />
                </div>
                <div className="toolbar-divider" />
                <div className="toolbar-group">
                    <button className="toolbar-btn" onClick={handleUndo} disabled={historyIndex <= 0} data-tooltip="Undo (Ctrl+Z)">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 10v1a7 7 0 0 0 7 7h1.58" />
                            <path d="M3 11L7 7l4 4" />
                        </svg>
                    </button>
                    <button className="toolbar-btn" onClick={handleRedo} disabled={historyIndex >= historyLength - 1} data-tooltip="Redo (Ctrl+Y)">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 10v1a7 7 0 0 1-7 7h-1.58" />
                            <path d="M17 7l4 4-4 4" />
                        </svg>
                    </button>
                    <button className="toolbar-btn" onClick={handleClear} data-tooltip="Clear Mask">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M3 6h18" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <path d="M10 11v6" />
                            <path d="M14 11v6" />
                        </svg>
                    </button>
                </div>
                <div className="toolbar-divider" />
                <div className="toolbar-group">
                    <button className="toolbar-btn" onClick={() => fitAndCenterImage(false)} data-tooltip="Fit to Screen (F)">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default MaskingCanvas;
