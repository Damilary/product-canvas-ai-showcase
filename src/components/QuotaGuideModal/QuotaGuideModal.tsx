import React, { FC, useEffect } from 'react';
import * as FramerMotion from 'framer-motion';
const motion = (FramerMotion as any).motion;
import './QuotaGuideModal.css';

interface QuotaGuideModalProps {
    onClose: () => void;
}

const QuotaGuideModal: FC<QuotaGuideModalProps> = ({ onClose }) => {
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = '';
        };
    }, [onClose]);

    return (
        <motion.div
            className="modal-backdrop"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quota-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
        >
            <motion.div
                className="modal-content quota-modal"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
                initial={{ scale: 0.92, y: 15, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0.92, y: 15, opacity: 0 }}
                transition={{ type: 'spring', damping: 26, stiffness: 360 }}
            >
                <div className="quota-header">
                    <h2 id="quota-modal-title">Batch Studio Guide</h2>
                    <button className="modal-close-btn" onClick={onClose} aria-label="Close guide">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="18" y1="6" x2="6" y2="18"></line>
                            <line x1="6" y1="6" x2="18" y2="18"></line>
                        </svg>
                    </button>
                </div>

                <div className="quota-body">
                    <p className="quota-intro">
                        Product Canvas AI offers two processing tiers to balance speed and quality.
                        Understanding the difference helps you choose the right tool for your workflow.
                    </p>

                    <div className="tier-comparison-table">
                        <div className="table-header">
                            <div className="col-feature">Feature</div>
                            <div className="col-standard">Standard</div>
                            <div className="col-pro">Pro</div>
                        </div>
                        <div className="table-row">
                            <div className="col-feature">Mode</div>
                            <div className="col-standard">Fast edits and concepts</div>
                            <div className="col-pro">Higher-detail final images</div>
                        </div>
                        <div className="table-row">
                            <div className="col-feature">Best For</div>
                            <div className="col-standard">Volume, Concepts, Social Media</div>
                            <div className="col-pro">Final Studio Exports, Complex Lighting</div>
                        </div>
                        <div className="table-row">
                            <div className="col-feature">Speed</div>
                            <div className="col-standard"><strong>Fast</strong></div>
                            <div className="col-pro"><strong>More detailed</strong></div>
                        </div>
                        <div className="table-row">
                            <div className="col-feature">Output</div>
                            <div className="col-standard">Everyday product edits</div>
                            <div className="col-pro">Polished campaign-ready images</div>
                        </div>
                    </div>

                    <div className="quota-explanation">
                        <h3>Choosing a Quality Tier</h3>
                        <p>
                            Use Standard when you need quick variations or everyday cleanup. Use Pro when lighting,
                            composition, or final export quality matters more than speed.
                        </p>

                        <h3>How the Batch Queue Works</h3>
                        <p>
                            Product Canvas AI manages your batch queue automatically so larger jobs stay predictable.
                        </p>
                        <ul>
                            <li><strong>Standard batches:</strong> Process up to 4 images at a time for faster throughput.</li>
                            <li><strong>Pro batches:</strong> Process more carefully when detail and consistency are the priority.</li>
                        </ul>
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
};

export default QuotaGuideModal;
