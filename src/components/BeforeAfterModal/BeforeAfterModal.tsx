import React, { useState, useEffect, useRef, FC, MouseEvent, TouchEvent } from 'react';
import '../ImagePreviewModal/ImagePreviewModal.css'; // Re-use some modal styles
import './BeforeAfterModal.css';

interface BeforeAfterModalProps {
    beforeSrc: string;
    afterSrc: string;
    alt: string;
    onClose: () => void;
}

const BeforeAfterModal: FC<BeforeAfterModalProps> = ({ beforeSrc, afterSrc, alt, onClose }) => {
    const [sliderPosition, setSliderPosition] = useState(50);
    const [isDragging, setIsDragging] = useState(false);
    const [imagesLoaded, setImagesLoaded] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);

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

    const handleImageLoad = () => {
        setImagesLoaded(prev => prev + 1);
    };

    const handleInteractionMove = (clientX: number) => {
        if (!containerRef.current) return;
        const rect = containerRef.current.getBoundingClientRect();
        const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
        const percent = (x / rect.width) * 100;
        setSliderPosition(percent);
    };

    const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
        if (!isDragging) return;
        handleInteractionMove(e.clientX);
    };

    const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleMouseUp = () => {
        setIsDragging(false);
    };

    // FIX: Changed React.TouchEvent to TouchEvent and imported the type.
    const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
        if (!isDragging) return;
        handleInteractionMove(e.touches[0].clientX);
    };

    // FIX: Changed React.TouchEvent to TouchEvent.
    const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const isLoading = imagesLoaded < 2;

    return (
        <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Before and after image comparison">
            <div className="modal-content comparison-modal" onClick={(e) => e.stopPropagation()}>
                <button className="modal-close-btn" onClick={onClose} aria-label="Close preview">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="18" y1="6" x2="6" y2="18"></line>
                        <line x1="6" y1="6" x2="18" y2="18"></line>
                    </svg>
                </button>
                <div
                    className="comparison-container"
                    ref={containerRef}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onMouseMove={handleMouseMove}
                    onTouchEnd={handleMouseUp}
                    onTouchCancel={handleMouseUp}
                    onTouchMove={handleTouchMove}
                >
                    {isLoading && (
                        <div className="comparison-loader">
                            <div className="loader spin"></div>
                        </div>
                    )}
                    <div className="comparison-image-wrapper" style={{visibility: isLoading ? 'hidden' : 'visible'}}>
                        <img src={beforeSrc} alt={`Before - ${alt}`} className="comparison-image" onLoad={handleImageLoad} />
                        <div className="image-label label-before">Before</div>
                    </div>
                    <div className="comparison-image-wrapper after-image" style={{ clipPath: `inset(0 0 0 ${sliderPosition}%)`, visibility: isLoading ? 'hidden' : 'visible' }}>
                        <img src={afterSrc} alt={`After - ${alt}`} className="comparison-image" onLoad={handleImageLoad} />
                        <div className="image-label label-after">After</div>
                    </div>
                    <div
                        className="comparison-slider"
                        style={{ left: `${sliderPosition}%`, visibility: isLoading ? 'hidden' : 'visible' }}
                        onMouseDown={handleMouseDown}
                        onTouchStart={handleTouchStart}
                    >
                        <div className="slider-handle"></div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default BeforeAfterModal;
