// FIX: Import types directly from 'react' to resolve namespace errors.
import React, { useRef, ChangeEvent, FC, Fragment } from 'react';
import { useToast } from '../Toast/ToastContext';
import './WatermarkEditor.css';

// Define a more specific type for watermark options
export interface WatermarkOptions {
    addWatermark: boolean;
    type: 'text' | 'image';
    text: string;
    position: string;
    color: string;
    font: string;
    size: number;
    isBold: boolean;
    opacity: number;
    logoUrl: string | null;
    logoSize: number;
    logoFile: File | null;
}

// FIX: Replaced React.Dispatch<React.SetStateAction<T>> with its function signature to avoid namespace errors.
// Type for the state updater function
type StateUpdater<T> = (value: T | ((prevState: T) => T)) => void;

interface WatermarkEditorProps {
    options: WatermarkOptions;
    setOptions: StateUpdater<WatermarkOptions>;
}

// FIX: Changed React.FC to FC.
const WatermarkEditor: FC<WatermarkEditorProps> = ({ options, setOptions }) => {
    const watermarkLogoInputRef = useRef<HTMLInputElement>(null);
    const { showToast } = useToast();

    const handleOptionChange = <K extends keyof WatermarkOptions>(key: K, value: WatermarkOptions[K]) => {
        setOptions(prev => ({ ...prev, [key]: value }));
    };

    // FIX: Changed React.ChangeEvent to ChangeEvent.
    const handleWatermarkLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && file.type.startsWith('image/')) {
            if (options.logoUrl) { URL.revokeObjectURL(options.logoUrl); }
            setOptions(prev => ({
                ...prev,
                logoFile: file,
                logoUrl: URL.createObjectURL(file),
            }));
        } else if (file) {
            showToast('Please upload a valid image file for the watermark logo.', 'error');
        }
    };

    return (
        <div className="watermark-editor panel-inset">
            <div className="control-group">
                <label className="checkbox-label" htmlFor="add-watermark">
                    <input type="checkbox" id="add-watermark" checked={options.addWatermark} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('addWatermark', e.target.checked)} />
                    Add Watermark
                </label>
            </div>
            {options.addWatermark && (
                <div className="watermark-controls">
                    <div className="radio-group">
                        <input type="radio" id="wm-type-text" name="wm-type" value="text" checked={options.type === 'text'} onChange={() => handleOptionChange('type', 'text')} />
                        <label htmlFor="wm-type-text">Text</label>
                        <input type="radio" id="wm-type-image" name="wm-type" value="image" checked={options.type === 'image'} onChange={() => handleOptionChange('type', 'image')} />
                        <label htmlFor="wm-type-image">Image</label>
                        <div className="active-indicator" style={{
                            width: 'calc((100% - 0.7rem) / 2)',
                            transform: `translateX(${options.type === 'text' ? 0 : 100}%)`,
                        }}></div>
                    </div>

                    {options.type === 'text' && (
                        <div className="watermark-form-sections">
                            <div className="watermark-section">
                                <label className="section-label">Content</label>
                                <div className="control-row">
                                    <label htmlFor="watermark-text">Text</label>
                                    <input type="text" id="watermark-text" value={options.text} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('text', e.target.value)} />
                                </div>
                            </div>
                            <div className="watermark-section">
                                <label className="section-label">Style</label>
                                <div className="grid-2-col">
                                    <div className="control-row">
                                        <label htmlFor="watermark-font">Font</label>
                                        <select id="watermark-font" className="font-select" value={options.font} onChange={(e: ChangeEvent<HTMLSelectElement>) => handleOptionChange('font', e.target.value)}>
                                            <option>Inter</option>
                                            <option>Arial</option>
                                            <option>Verdana</option>
                                            <option>Georgia</option>
                                            <option>Times New Roman</option>
                                        </select>
                                    </div>
                                    <div className="control-row">
                                        <label htmlFor="watermark-color">Color</label>
                                        <div className="color-picker-wrapper">
                                            <input type="color" id="watermark-color" value={options.color} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('color', e.target.value)} />
                                        </div>
                                    </div>
                                </div>
                                <label className="checkbox-label" htmlFor="watermark-bold" style={{marginTop: '0.75rem'}}>
                                    <input type="checkbox" id="watermark-bold" checked={options.isBold} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('isBold', e.target.checked)} />
                                    Bold
                                </label>
                            </div>
                            <div className="watermark-section">
                                <label className="section-label">Properties</label>
                                <div className="control-row slider-group">
                                    <label htmlFor="watermark-size">Size <span>{options.size}%</span></label>
                                    <input type="range" id="watermark-size" min="1" max="20" value={options.size} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('size', Number(e.target.value))} />
                                </div>
                                <div className="control-row slider-group" style={{marginTop: '1rem'}}>
                                    <label htmlFor="watermark-opacity">Opacity <span>{Math.round(options.opacity * 100)}%</span></label>
                                    <input type="range" id="watermark-opacity" min="0" max="1" step="0.05" value={options.opacity} onChange={(e) => handleOptionChange('opacity', Number(e.target.value))} />
                                </div>
                            </div>
                        </div>
                    )}

                    {options.type === 'image' && (
                        <div className="watermark-form-sections">
                           <div className="watermark-section">
                                <label className="section-label">Logo</label>
                                <div className="control-row logo-preview-wrapper">
                                    <input type="file" id="logo-upload" accept="image/*" onChange={handleWatermarkLogoChange} ref={watermarkLogoInputRef} style={{ display: 'none' }} />
                                    <button className="btn-upload small-upload" onClick={() => watermarkLogoInputRef.current?.click()}>
                                        {options.logoUrl ? 'Change Logo' : 'Upload Logo'}
                                    </button>
                                    {options.logoUrl && <img src={options.logoUrl} alt="Logo preview" className="logo-preview" />}
                                </div>
                           </div>
                           <div className="watermark-section">
                                <label className="section-label">Properties</label>
                                <div className="control-row slider-group">
                                    <label htmlFor="watermark-logo-size">Size <span>{options.logoSize}%</span></label>
                                    <input type="range" id="watermark-logo-size" min="2" max="50" value={options.logoSize} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('logoSize', Number(e.target.value))} />
                                </div>
                                 <div className="control-row slider-group" style={{marginTop: '1rem'}}>
                                    <label htmlFor="watermark-opacity">Opacity <span>{Math.round(options.opacity * 100)}%</span></label>
                                    <input type="range" id="watermark-opacity" min="0" max="1" step="0.05" value={options.opacity} onChange={(e: ChangeEvent<HTMLInputElement>) => handleOptionChange('opacity', Number(e.target.value))} />
                                </div>
                           </div>
                        </div>
                    )}

                    <div className="watermark-section" style={{marginTop: '1.25rem'}}>
                        <label className="section-label">Position</label>
                        <div className="control-row">
                            <div className="radio-group-small">
                            {['top-left', 'top-right', 'center', 'bottom-left', 'bottom-right'].map(pos => (
                                // FIX: Changed to React.Fragment to support the 'key' prop with the simplified global types.
                                <React.Fragment key={pos}>
                                    <input type="radio" id={`pos-${pos}`} name="position" value={pos} checked={options.position === pos} onChange={() => handleOptionChange('position', pos)} />
                                    <label htmlFor={`pos-${pos}`} className={`position-label pos-${pos}`} title={pos}></label>
                                </React.Fragment>
                            ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default WatermarkEditor;
