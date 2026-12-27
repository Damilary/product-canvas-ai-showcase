// FIX: Replaced JSX with React.createElement to fix parsing errors in a .ts file.
// Also imported FC directly to resolve 'Cannot find namespace React' error, following patterns seen in other fixed files.
import React, { FC } from 'react';

// A helper component for the icons
const RatioIcon: FC<{ width: number, height: number }> = ({ width, height }) => (
    React.createElement('svg', {
        viewBox: "0 0 24 24",
        width: "24",
        height: "24",
        fill: "none",
        xmlns: "http://www.w3.org/2000/svg",
        stroke: "currentColor",
        strokeWidth: "1.5"
    },
        React.createElement('rect', {
            x: (24 - (20 * width / Math.max(width, height))) / 2,
            y: (24 - (20 * height / Math.max(width, height))) / 2,
            width: 20 * width / Math.max(width, height),
            height: 20 * height / Math.max(width, height),
            rx: "2"
        })
    )
);


export const ASPECT_RATIO_OPTIONS = [
    { value: 'original', label: 'Original', tooltip: 'Keep the original aspect ratio', icon: React.createElement('svg', { viewBox: "0 0 24 24", width: "24", height: "24", fill: "none", xmlns: "http://www.w3.org/2000/svg", stroke: "currentColor", strokeWidth: "1.5" }, React.createElement('path', { d: "M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" })) },
    { value: '1:1', label: 'Square', tooltip: 'Ideal for Instagram posts (1:1)', icon: React.createElement(RatioIcon, { width: 1, height: 1 }) },
    { value: '4:5', label: 'Social', tooltip: 'Ideal for social media feeds (4:5)', icon: React.createElement(RatioIcon, { width: 4, height: 5 }) },
    { value: '2:3', label: 'Portrait', tooltip: 'Standard portrait photo (2:3)', icon: React.createElement(RatioIcon, { width: 2, height: 3 }) },
    { value: '9:16', label: 'Story', tooltip: 'Perfect for Instagram Stories & TikTok (9:16)', icon: React.createElement(RatioIcon, { width: 9, height: 16 }) },
    { value: '3:2', label: 'Photo', tooltip: 'Classic 35mm photo (3:2)', icon: React.createElement(RatioIcon, { width: 3, height: 2 }) },
    { value: '16:9', label: 'Widescreen', tooltip: 'Widescreen, for banners & video (16:9)', icon: React.createElement(RatioIcon, { width: 16, height: 9 }) },
];
