// FIX: Import FC and CSSProperties directly to fix 'Cannot find namespace React' error.
import React, { FC, CSSProperties } from 'react';
import './DownloadOptions.css';

type DownloadFormat = 'png' | 'jpeg' | 'webp';

interface DownloadOptionsProps {
    format: DownloadFormat;
    setFormat: (format: DownloadFormat) => void;
}

// FIX: Changed React.FC to FC.
const DownloadOptions: FC<DownloadOptionsProps> = ({ format, setFormat }) => {
    const options: DownloadFormat[] = ['png', 'jpeg', 'webp'];
    const activeIndex = options.indexOf(format);
    // FIX: Changed React.CSSProperties to CSSProperties.
    const indicatorStyle: CSSProperties = {
        width: `calc((100% - 0.7rem) / ${options.length})`,
        transform: `translateX(${activeIndex * 100}%)`,
    };

    return (
        <div className="radio-group">
            <input type="radio" id="fmt-png" name="format" value="png" checked={format === 'png'} onChange={() => setFormat('png')} />
            <label htmlFor="fmt-png">PNG</label>
            <input type="radio" id="fmt-jpeg" name="format" value="jpeg" checked={format === 'jpeg'} onChange={() => setFormat('jpeg')} />
            <label htmlFor="fmt-jpeg">JPG</label>
            <input type="radio" id="fmt-webp" name="format" value="webp" checked={format === 'webp'} onChange={() => setFormat('webp')} />
            <label htmlFor="fmt-webp">WebP</label>
            <div className="active-indicator" style={indicatorStyle}></div>
        </div>
    );
};

export default DownloadOptions;
