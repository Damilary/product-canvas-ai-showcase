import React, { FC, useState, useRef, useEffect, MouseEvent } from 'react';
import './GenerationHistoryTray.css';
import { HistoryItem } from '../../types/history';

interface GenerationHistoryTrayProps {
    images: HistoryItem[];
    activeImageUrl: string | null;
    activeImageId?: string | null;
    onSelectImage: (item: HistoryItem) => void;
    onDeleteImage: (item: HistoryItem) => void;
    onPreviewImage: (item: HistoryItem) => void;
    onDownloadImage: (item: HistoryItem) => void;
    onRegenerate: (item: HistoryItem) => void;
}

const GenerationHistoryTray: FC<GenerationHistoryTrayProps> = ({ images, activeImageUrl, activeImageId, onSelectImage, onDeleteImage, onPreviewImage, onDownloadImage, onRegenerate }) => {
    const [openMenuIndex, setOpenMenuIndex] = useState<number | null>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: globalThis.MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setOpenMenuIndex(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleMenu = (e: MouseEvent<HTMLButtonElement>, index: number) => {
        e.stopPropagation();
        setOpenMenuIndex(openMenuIndex === index ? null : index);
    };

    return (
        <div className="history-tray-wrapper">
            <h4 className="history-tray-header">Generation History</h4>
            <div className="history-tray-container">
                {images.map((item, index) => {
                    const isActive = activeImageId
                        ? item.id === activeImageId
                        : item.imageUrl === activeImageUrl;

                    return (
                    <div key={item.id} className="history-thumbnail-wrapper">
                        <div
                            className={`history-thumbnail ${isActive ? 'active' : ''}`}
                            onClick={() => onSelectImage(item)}
                            role="button"
                            aria-label={`Select generated image ${index + 1}`}
                        >
                            <img src={item.imageUrl} alt={`Generated result ${index + 1}`} />
                        </div>
                        <button className="history-options-btn" onClick={(e) => toggleMenu(e, index)} aria-label="More options">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"></path></svg>
                        </button>
                        {openMenuIndex === index && (
                            <div className="history-options-menu" ref={menuRef}>
                                {isActive ? (
                                    <button className="history-menu-item" disabled>Active</button>
                                ) : (
                                    <button className="history-menu-item" onClick={() => { onSelectImage(item); setOpenMenuIndex(null); }}>Set as Active</button>
                                )}
                                <button className="history-menu-item" onClick={() => { onPreviewImage(item); setOpenMenuIndex(null); }}>Preview</button>
                                <button className="history-menu-item" onClick={() => { onDownloadImage(item); setOpenMenuIndex(null); }}>Download</button>
                                <button className="history-menu-item regenerate" onClick={() => { onRegenerate(item); setOpenMenuIndex(null); }}>Regenerate</button>
                                <button className="history-menu-item delete" onClick={() => { onDeleteImage(item); setOpenMenuIndex(null); }}>Delete</button>
                            </div>
                        )}
                    </div>
                    );
                })}
            </div>
        </div>
    );
};

export default GenerationHistoryTray;
