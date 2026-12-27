import React, { FC, DragEvent, MouseEvent } from 'react';
import './AssetDrawer.css';
import { ImagePart } from '../../services/geminiService';

interface AssetDrawerProps {
    assets: ImagePart[];
    onClose: () => void;
}

const AssetDrawer: FC<AssetDrawerProps> = ({ assets, onClose }) => {

    const handleDragStart = (e: DragEvent<HTMLDivElement>, asset: ImagePart) => {
        const dataUrl = `data:${asset.inlineData.mimeType};base64,${asset.inlineData.data}`;
        e.dataTransfer.setData("text/plain", dataUrl);
        // You can also set a drag image if you want
    };

    // FIX: Imported MouseEvent type and changed React.MouseEvent to MouseEvent.
    // FIX: Provided the required generic type argument for MouseEvent.
    const handleDownload = (e: MouseEvent<HTMLButtonElement>, asset: ImagePart) => {
        e.stopPropagation();
        const link = document.createElement('a');
        link.href = `data:${asset.inlineData.mimeType};base64,${asset.inlineData.data}`;
        link.download = `isolated_asset_${Date.now()}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="asset-drawer-backdrop" onClick={onClose}>
            <div className="asset-drawer-panel" onClick={(e) => e.stopPropagation()}>
                <div className="asset-drawer-header">
                    <h4>Isolated Assets</h4>
                    <button className="asset-drawer-close-btn" onClick={onClose} aria-label="Close asset drawer">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                </div>
                <div className="asset-grid">
                    {assets.map((asset, index) => (
                        <div
                            key={index}
                            className="asset-item"
                            draggable="true"
                            onDragStart={(e) => handleDragStart(e, asset)}
                            title="Drag this asset onto the canvas"
                        >
                            <img src={`data:${asset.inlineData.mimeType};base64,${asset.inlineData.data}`} alt={`Isolated product ${index + 1}`} />
                            <button className="asset-download-btn" onClick={(e) => handleDownload(e, asset)} title="Download this asset">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            </button>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default AssetDrawer;
