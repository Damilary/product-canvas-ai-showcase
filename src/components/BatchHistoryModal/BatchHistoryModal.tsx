
import React, { FC, useEffect, useState, MouseEvent } from 'react';
import { getBatchHistory, deleteArchivedBatch, ArchivedBatchMeta } from '../../utils/db';
import { useToast } from '../Toast/ToastContext';
import './BatchHistoryModal.css';

interface BatchHistoryModalProps {
    onClose: () => void;
    onLoadBatch: (id: string) => void;
    readOnly: boolean;
}

const BatchHistoryModal: FC<BatchHistoryModalProps> = ({ onClose, onLoadBatch, readOnly }) => {
    const [history, setHistory] = useState<ArchivedBatchMeta[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { showToast } = useToast();

    useEffect(() => {
        loadHistory();

        // Lock body scroll
        document.body.style.overflow = 'hidden';
        return () => { document.body.style.overflow = ''; };
    }, []);

    const loadHistory = async () => {
        setIsLoading(true);
        try {
            const data = await getBatchHistory();
            setHistory(data);
        } catch (e) {
            console.error("Failed to load history", e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = async (e: MouseEvent<HTMLButtonElement>, id: string) => {
        e.preventDefault();
        e.stopPropagation();
        if (readOnly) return;
        if (!window.confirm("Are you sure you want to delete this archived batch?")) return;

        try {
            await deleteArchivedBatch(id);
            setHistory(prev => prev.filter(item => item.id !== id));
        } catch (err) {
            console.error("Failed to delete batch", err);
            showToast("Failed to delete batch from history.", "error");
        }
    };

    // Helper to create object URL for thumbnail blob
    const getThumbnailUrl = (blob?: Blob) => {
        if (!blob) return undefined;
        return URL.createObjectURL(blob);
    };

    return (
        <div className="modal-backdrop" onClick={onClose}>
            <div className="modal-content batch-history-modal" onClick={e => e.stopPropagation()}>
                <div className="batch-history-header">
                    <h2>Archived Batches</h2>
                    <button className="modal-close-btn" style={{position: 'static'}} onClick={onClose}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    </button>
                </div>

                <div className="batch-history-list">
                    {isLoading ? (
                        <div className="history-empty-state">Loading...</div>
                    ) : history.length === 0 ? (
                        <div className="history-empty-state">
                            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><path d="M12 2v20M2 12h20"/></svg>
                            <p>No archived batches found.</p>
                        </div>
                    ) : (
                        history.map(item => {
                            const thumbUrl = getThumbnailUrl(item.thumbnailBlob);
                            return (
                                <div key={item.id} className="batch-history-item">
                                    <img
                                        src={thumbUrl || 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PC9zdmc+'}
                                        alt="Batch thumbnail"
                                        className="history-item-thumb"
                                        onLoad={() => thumbUrl && URL.revokeObjectURL(thumbUrl)} // Clean up immediately after load? Or rely on unmount. Better to let browser handle or useEffect. For simple list, simple cleanup might be tricky. Let's just create URL inline.
                                    />
                                    <div className="history-item-info">
                                        <span className="history-item-name">{item.name}</span>
                                        <span className="history-item-meta">{item.itemCount} items • {new Date(item.timestamp).toLocaleDateString()}</span>
                                    </div>
                                    <div className="history-item-actions">
                                        <button className="btn btn-primary-outline" onClick={() => onLoadBatch(item.id)} disabled={readOnly} style={{fontSize: '0.85rem', padding: '0.5rem 1rem'}}>
                                            Load
                                        </button>
                                        <button className="btn-icon-only" onClick={(e) => handleDelete(e, item.id)} title={readOnly ? 'Archive deletion is disabled in this tab' : 'Delete Archive'} disabled={readOnly}>
                                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default BatchHistoryModal;
