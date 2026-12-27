import React, { useState, useEffect, useRef, FC, MouseEvent, WheelEvent, CSSProperties } from 'react';
import * as FramerMotion from 'framer-motion';
const motion = (FramerMotion as any).motion;
import './ImagePreviewModal.css';

interface ImagePreviewModalProps {
    src: string;
    alt: string;
    onClose: () => void;
}

const ImagePreviewModal: FC<ImagePreviewModalProps> = ({ src, alt, onClose }) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [isPanning, setIsPanning] = useState(false);
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const handleZoom = (delta: number) => {
    setZoom(prevZoom => Math.max(0.5, prevZoom + delta));
  };

  const handleRotate = () => {
      setRotation(prev => (prev - 90) % 360);
  }

  const handleMouseDown = (e: MouseEvent<HTMLImageElement>) => {
    if (zoom <= 1) return;
    e.preventDefault();
    setIsPanning(true);
    setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!isPanning) return;
    e.preventDefault();
    setPan({
      x: e.clientX - startPan.x,
      y: e.clientY - startPan.y,
    });
  };

  const handleMouseUpOrLeave = () => {
    setIsPanning(false);
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const scaleAmount = 0.1;
    const newZoom = Math.max(0.5, zoom - (e.deltaY > 0 ? scaleAmount : -scaleAmount));
    setZoom(newZoom);
    if(newZoom <= 1) {
      if (newZoom >= 1) {
        setPan({x: 0, y: 0});
      }
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
  };

  const handleDoubleClick = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (zoom > 1.2) {
      resetView();
    } else {
      setZoom(2);
    }
  };

  const handleDownload = () => {
      const link = document.createElement('a');
      link.href = src;
      link.download = alt.replace(/ /g, '_') || 'downloaded_image';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  }

  const imageStyle: CSSProperties = {
    cursor: zoom > 1 ? (isPanning ? 'grabbing' : 'grab') : 'zoom-in',
    transition: isPanning ? 'none' : 'transform 0.1s ease-out',
    transformOrigin: 'center center',
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
  };

  const isDefaultView = zoom === 1 && pan.x === 0 && pan.y === 0 && rotation === 0;

  return (
    <motion.div
        className="modal-backdrop"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Image preview"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
    >
      <motion.div
        className="modal-content"
        ref={containerRef}
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        transition={{ type: 'spring', damping: 28, stiffness: 380 }}
      >
        <button className="modal-close-btn" onClick={onClose} aria-label="Close preview">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        </button>
        <div className="modal-image-container" onWheel={handleWheel} onDoubleClick={handleDoubleClick}>
            <img
              src={src}
              alt={alt}
              className="modal-image"
              style={imageStyle}
              onMouseDown={handleMouseDown}
            />
        </div>
         <div className="modal-toolbar">
            <button className="toolbar-btn" onClick={handleRotate} data-tooltip="Rotate Left (90deg)">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4"/></svg>
            </button>
            <div className="toolbar-divider"></div>
            <button className="toolbar-btn" onClick={() => handleZoom(-0.25)} data-tooltip="Zoom Out">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
             <button className="toolbar-btn" onClick={resetView} disabled={isDefaultView} data-tooltip={isDefaultView ? "Fit to Width" : "Reset View"}>
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
            </button>
            <button className="toolbar-btn" onClick={() => handleZoom(0.25)} data-tooltip="Zoom In">
                 <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            </button>
            <div className="toolbar-divider"></div>
            <button className="toolbar-btn" onClick={handleDownload} data-tooltip="Download Image">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default ImagePreviewModal;
