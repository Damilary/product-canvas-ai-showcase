import React, { FC, useState, useRef, DragEvent, MouseEvent, useEffect } from 'react';
import './InteractiveCanvas.css';

interface Asset {
    id: string;
    src: string;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
}

interface InteractiveCanvasProps {
    backgroundUrl: string | null;
    getFinalComposition: () => Promise<string | null>;
}

const InteractiveCanvas: FC<InteractiveCanvasProps> = ({ backgroundUrl, getFinalComposition }) => {
    const [assets, setAssets] = useState<Asset[]>([]);
    const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
    const canvasRef = useRef<HTMLDivElement>(null);
    const interactionState = useRef<{
        type: 'move' | 'resize' | 'rotate' | null;
        startX: number;
        startY: number;
        assetStart: Asset | null;
        center: { x: number; y: number } | null;
    }>({ type: null, startX: 0, startY: 0, assetStart: null, center: null });

    // Expose the getFinalComposition function via the ref
    useEffect(() => {
        (getFinalComposition as any).current = async () => {
            if (!canvasRef.current) return null;

            // Temporarily deselect asset to hide handles
            const currentSelected = selectedAssetId;
            setSelectedAssetId(null);

            // Allow DOM to update before capturing
            await new Promise(res => setTimeout(res, 50));

            try {
                // Use html-to-image or similar library if available, otherwise a simple canvas capture
                const canvas = document.createElement('canvas');
                const rect = canvasRef.current.getBoundingClientRect();
                canvas.width = rect.width;
                canvas.height = rect.height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return null;

                // 1. Draw background
                const bgImg = new Image();
                bgImg.crossOrigin = "Anonymous";
                await new Promise((res, rej) => {
                    bgImg.onload = res;
                    bgImg.onerror = rej;
                    bgImg.src = backgroundUrl || '';
                });
                ctx.drawImage(bgImg, 0, 0, canvas.width, canvas.height);

                // 2. Draw each asset
                for (const asset of assets) {
                    const assetImg = new Image();
                    assetImg.crossOrigin = "Anonymous";
                    await new Promise((res, rej) => {
                        assetImg.onload = res;
                        assetImg.onerror = rej;
                        assetImg.src = asset.src;
                    });

                    ctx.save();
                    ctx.translate(asset.x + asset.width / 2, asset.y + asset.height / 2);
                    ctx.rotate(asset.rotation * Math.PI / 180);
                    ctx.drawImage(assetImg, -asset.width / 2, -asset.height / 2, asset.width, asset.height);
                    ctx.restore();
                }

                return canvas.toDataURL('image/png');
            } catch (error) {
                console.error("Failed to capture canvas:", error);
                return null;
            } finally {
                // Restore selection
                setSelectedAssetId(currentSelected);
            }
        };
    }, [assets, backgroundUrl, selectedAssetId]);


    // FIX: Provided the required generic type argument for DragEvent.
    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        const dataUrl = e.dataTransfer.getData("text/plain");
        if (!dataUrl || !canvasRef.current) return;

        const rect = canvasRef.current.getBoundingClientRect();
        const img = new Image();
        img.onload = () => {
            const aspectRatio = img.width / img.height;
            const newWidth = Math.min(img.width, rect.width * 0.3); // Start at 30% of canvas width
            const newHeight = newWidth / aspectRatio;
            const newAsset: Asset = {
                id: `asset-${Date.now()}`,
                src: dataUrl,
                x: e.clientX - rect.left - newWidth / 2,
                y: e.clientY - rect.top - newHeight / 2,
                width: newWidth,
                height: newHeight,
                rotation: 0,
            };
            setAssets(prev => [...prev, newAsset]);
            setSelectedAssetId(newAsset.id);
        };
        img.src = dataUrl;
    };

    // FIX: Provided the required generic type argument for MouseEvent.
    const handleInteractionStart = (e: MouseEvent<HTMLDivElement>, assetId: string, type: 'move' | 'resize' | 'rotate') => {
        e.preventDefault();
        e.stopPropagation();
        if (!canvasRef.current) return;

        setSelectedAssetId(assetId);
        const asset = assets.find(a => a.id === assetId);
        if (!asset) return;

        interactionState.current = {
            type,
            startX: e.clientX,
            startY: e.clientY,
            assetStart: { ...asset },
            center: {
                x: asset.x + asset.width / 2,
                y: asset.y + asset.height / 2,
            }
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
    };

    const handleMouseMove = (e: globalThis.MouseEvent) => {
        const { type, startX, startY, assetStart } = interactionState.current;
        if (!type || !assetStart) return;

        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        setAssets(prevAssets => prevAssets.map(asset => {
            if (asset.id !== assetStart.id) return asset;

            const updatedAsset = { ...asset };

            if (type === 'move') {
                updatedAsset.x = assetStart.x + dx;
                updatedAsset.y = assetStart.y + dy;
            } else if (type === 'resize') {
                 const newWidth = Math.max(20, assetStart.width + dx * 2);
                 const aspectRatio = assetStart.width / assetStart.height;
                 updatedAsset.width = newWidth;
                 updatedAsset.height = newWidth / aspectRatio;
                 updatedAsset.x = assetStart.x;
                 updatedAsset.y = assetStart.y;
            } else if (type === 'rotate') {
                const center = interactionState.current.center!;
                const angleStart = Math.atan2(startY - center.y, startX - center.x) * 180 / Math.PI;
                const angleNow = Math.atan2(e.clientY - center.y, e.clientX - center.x) * 180 / Math.PI;
                updatedAsset.rotation = assetStart.rotation + (angleNow - angleStart);
            }
            return updatedAsset;
        }));
    };

    const handleMouseUp = () => {
        interactionState.current.type = null;
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    };

    return (
        <div
            ref={canvasRef}
            className="interactive-canvas-container"
            style={{ backgroundImage: `url(${backgroundUrl})` }}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => setSelectedAssetId(null)}
        >
            {assets.map(asset => (
                <div
                    key={asset.id}
                    className={`canvas-asset-wrapper ${selectedAssetId === asset.id ? 'is-selected' : ''}`}
                    style={{
                        left: `${asset.x}px`,
                        top: `${asset.y}px`,
                        width: `${asset.width}px`,
                        height: `${asset.height}px`,
                        transform: `rotate(${asset.rotation}deg)`,
                    }}
                    onMouseDown={(e) => handleInteractionStart(e, asset.id, 'move')}
                    onClick={(e) => { e.stopPropagation(); setSelectedAssetId(asset.id); }}
                >
                    <img src={asset.src} alt="Product asset" className="canvas-asset" />
                    <div
                        className="resize-handle bottom-right"
                        onMouseDown={(e) => handleInteractionStart(e, asset.id, 'resize')}
                    />
                    <div
                        className="rotate-handle"
                        onMouseDown={(e) => handleInteractionStart(e, asset.id, 'rotate')}
                    />
                </div>
            ))}
        </div>
    );
};

export default InteractiveCanvas;
