
import React, { FC, useState } from 'react';
import { GALLERY_IMAGES } from '../../constants/galleryData';
import { createGeminiClient, generateImage, processEditOrRemoveBg } from '../../services/geminiService';
import './GalleryGenerator.css';

interface GalleryItemState {
    original: typeof GALLERY_IMAGES[0];
    status: 'pending' | 'generating_before' | 'generating_after' | 'done' | 'error';
    generatedBefore: string | null;
    generatedAfter: string | null;
    error?: string;
}

const GalleryGenerator: FC = () => {
    const [items, setItems] = useState<GalleryItemState[]>(
        GALLERY_IMAGES.map(item => ({ original: item, status: 'pending', generatedBefore: null, generatedAfter: null }))
    );
    const [isGenerating, setIsGenerating] = useState(false);

    const handleGenerateAll = async () => {
        setIsGenerating(true);
        const ai = createGeminiClient();

        for (let i = 0; i < items.length; i++) {
            const currentItem = items[i];
            if (!currentItem || currentItem.status === 'done') continue;

            const updateStatus = (status: GalleryItemState['status'], before?: string, after?: string, err?: string) => {
                setItems(prev => {
                    const next = [...prev];
                    const item = next[i];
                    if (item) {
                        next[i] = {
                            ...item,
                            status,
                            error: err,
                            generatedBefore: before || item.generatedBefore,
                            generatedAfter: after || item.generatedAfter
                        };
                    }
                    return next;
                });
            };

            try {
                // Step 1: Generate "Before" Image
                updateStatus('generating_before');
                // Artificial delay to prevent rate limits
                await new Promise(r => setTimeout(r, 2000));

                const beforePrompt = `Professional product photography of ${currentItem.original.alt}, isolated on a pure white background, studio lighting, high resolution, 4k.`;
                const beforeUrl = await generateImage(ai, beforePrompt, 'standard');

                updateStatus('generating_after', beforeUrl);

                // Step 2: Generate "After" Image using the Preset
                // Artificial delay
                await new Promise(r => setTimeout(r, 2000));

                const afterUrl = await processEditOrRemoveBg(ai, {
                    imageDataUrl: beforeUrl,
                    mimeType: 'image/png',
                    primaryGoal: 'edit',
                    customPrompt: currentItem.original.preset.prompt,
                    removeMannequin: currentItem.original.preset.removeMannequin,
                    removeWatermark: false,
                    outputAspectRatio: currentItem.original.preset.aspectRatio,
                    addShadow: true,
                    addReflection: false,
                    modelTier: 'standard'
                });

                updateStatus('done', beforeUrl, afterUrl);

            } catch (error: any) {
                console.error(`Error generating item ${i}:`, error);
                updateStatus('error', undefined, undefined, error.message);
            }
        }
        setIsGenerating(false);
    };

    const getCodeOutput = () => {
        const data = items.map(item => ({
            before: item.generatedBefore || item.original.before,
            after: item.generatedAfter || item.original.after,
            alt: item.original.alt,
            preset: item.original.preset
        }));
        return `// A curated list of pre-generated, diverse product images to serve as inspiration.\n// This new structure supports before/after comparisons and editor presets.\nexport const GALLERY_IMAGES = ${JSON.stringify(data, null, 2)};`;
    };

    const handleDownload = () => {
        const code = getCodeOutput();
        const blob = new Blob([code], { type: 'text/typescript' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'galleryData.ts';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const completedCount = items.filter(i => i.status === 'done').length;
    const progress = (completedCount / items.length) * 100;

    return (
        <div className="gallery-generator-container">
            <div className="generator-header">
                <h1>Gallery Asset Generator</h1>
                <div style={{display:'flex', gap: '1rem'}}>
                    <button className="btn btn-primary-outline" onClick={handleDownload} disabled={completedCount === 0}>
                        Download galleryData.ts
                    </button>
                    <button className="btn" onClick={handleGenerateAll} disabled={isGenerating}>
                        {isGenerating ? 'Generating Batch...' : 'Batch Generate All'}
                    </button>
                </div>
            </div>

            <div className="generator-status-panel">
                <span>Progress: {completedCount} / {items.length}</span>
                <div className="progress-bar-container">
                    <div className="progress-bar" style={{ width: `${progress}%` }}></div>
                </div>
            </div>

            <table className="generator-table">
                <thead>
                    <tr>
                        <th>Item</th>
                        <th>Before (Generated)</th>
                        <th>After (Generated)</th>
                        <th>Status</th>
                    </tr>
                </thead>
                <tbody>
                    {items.map((item, idx) => (
                        <tr key={idx}>
                            <td>
                                <strong>{item.original.alt}</strong><br/>
                                <small>{item.original.preset.prompt.substring(0, 50)}...</small>
                            </td>
                            <td>
                                {item.generatedBefore ? (
                                    <img src={item.generatedBefore} className="generator-image-preview" alt="Generated Before" />
                                ) : (
                                    <div className="generator-image-preview" style={{display:'flex', alignItems:'center', justifyContent:'center'}}>Pending</div>
                                )}
                            </td>
                            <td>
                                {item.generatedAfter ? (
                                    <img src={item.generatedAfter} className="generator-image-preview" alt="Generated After" />
                                ) : (
                                    <div className="generator-image-preview" style={{display:'flex', alignItems:'center', justifyContent:'center'}}>Pending</div>
                                )}
                            </td>
                            <td>
                                <span className={`status-badge status-${item.status}`}>
                                    {item.status.replace('_', ' ')}
                                </span>
                                {item.error && <div style={{color:'red', fontSize:'0.8rem', marginTop:'0.5rem'}}>{item.error}</div>}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>

            <div className="generator-output-section">
                <div style={{display:'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem'}}>
                    <h3>Generated Config Code</h3>
                    <button className="btn-upload" style={{width: 'auto'}} onClick={handleDownload} disabled={completedCount === 0}>
                        Download as .ts File
                    </button>
                </div>
                <p>You can download the file above, or copy the code below if you prefer.</p>
                <textarea
                    className="code-textarea"
                    readOnly
                    value={getCodeOutput()}
                    onClick={(e: React.MouseEvent<HTMLTextAreaElement>) => (e.target as HTMLTextAreaElement).select()}
                />
            </div>
        </div>
    );
};

export default GalleryGenerator;
