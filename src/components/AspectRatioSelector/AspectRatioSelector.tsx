// FIX: Import FC, CSSProperties, and Fragment directly to fix 'Cannot find namespace React' error.
import React, { FC, CSSProperties, Fragment } from 'react';
import { ASPECT_RATIO_OPTIONS } from '../../constants/editorConstants';
import './AspectRatioSelector.css';

interface AspectRatioSelectorProps {
    value: string;
    setValue: (value: string) => void;
}

// FIX: Changed React.FC to FC.
const AspectRatioSelector: FC<AspectRatioSelectorProps> = ({ value, setValue }) => {
    const activeIndex = ASPECT_RATIO_OPTIONS.findIndex(opt => opt.value === value);
    // FIX: Changed React.CSSProperties to CSSProperties.
    const indicatorStyle: CSSProperties = {
        width: `calc((100% - ${0.25 * (ASPECT_RATIO_OPTIONS.length - 1)}rem - 1rem) / ${ASPECT_RATIO_OPTIONS.length})`,
        transform: `translateX(calc(${activeIndex * 100}% + ${activeIndex * 0.25}rem))`,
    };

    return (
        <div className="radio-group aspect-ratio-selector">
            {ASPECT_RATIO_OPTIONS.map(option => (
                // FIX: Changed to React.Fragment to support the 'key' prop with the simplified global types.
                <React.Fragment key={option.value}>
                    <input
                        type="radio"
                        id={`ar-${option.value.replace(':', '-')}`}
                        name="aspect-ratio"
                        value={option.value}
                        checked={value === option.value}
                        onChange={() => setValue(option.value)}
                    />
                    <label
                        htmlFor={`ar-${option.value.replace(':', '-')}`}
                        data-tooltip={option.tooltip}
                    >
                        <span className="icon-wrapper">{option.icon}</span>
                        <span>{option.label}</span>
                    </label>
                </React.Fragment>
            ))}
            <div className="active-indicator" style={indicatorStyle}></div>
        </div>
    );
};

export default AspectRatioSelector;
