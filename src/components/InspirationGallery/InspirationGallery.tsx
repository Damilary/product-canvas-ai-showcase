// FIX: Import FC directly to fix 'Cannot find namespace React' error.
import React, { FC } from 'react';
import './InspirationGallery.css';

interface Image {
    src: string;
    alt: string;
}

interface InspirationGalleryProps {
    images: Image[];
    onImageClick: (image: Image) => void;
    className?: string;
}

// FIX: Changed React.FC to FC.
const InspirationGallery: FC<InspirationGalleryProps> = ({ images, onImageClick, className = '' }) => {
  return (
    <div className={`inspiration-gallery ${className}`}>
      {images.map((image, index) => (
        <div key={index} className="gallery-item" onClick={() => onImageClick(image)} role="button" aria-label={`View larger version of ${image.alt}`}>
          <img src={image.src} alt={image.alt} loading="lazy" />
        </div>
      ))}
    </div>
  );
};

export default InspirationGallery;
