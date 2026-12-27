import React, { FC, useState } from 'react';
import { StyleCategory } from '../../services/geminiService';
import './StyleExplorer.css';

interface StyleExplorerProps {
    productType: string;
    categories: StyleCategory[];
    onSelectPrompt: (prompt: string) => void;
}

const StyleExplorer: FC<StyleExplorerProps> = ({ productType, categories, onSelectPrompt }) => {
    const [activeTabId, setActiveTabId] = useState<string>(categories[0]?.id || '');

    const firstCategory = categories[0];
    if (!firstCategory) {
        return null;
    }

    const activeCategory = categories.find(cat => cat.id === activeTabId) || firstCategory;

    return (
        <div className="style-explorer-container">
            <div className="style-explorer-header">
                <h4 className="style-explorer-title">✨ AI Creative Direction</h4>
                <p className="style-explorer-subtitle">
                    Select a curated style palette designed specifically for your <strong>{productType}</strong>:
                </p>
            </div>

            {/* Horizontal tab pills list */}
            <div className="style-explorer-tabs-wrapper">
                <div className="style-explorer-tabs">
                    {categories.map((category) => {
                        const isActive = category.id === activeTabId;
                        return (
                            <button
                                key={category.id}
                                className={`style-tab-pill ${isActive ? 'active' : ''}`}
                                onClick={() => setActiveTabId(category.id)}
                                type="button"
                            >
                                <span className="style-tab-label">{category.label}</span>
                                <span className="style-tab-desc">{category.description}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Prompts list in the selected category */}
            <div className="style-prompts-container">
                <div className="style-prompts-list">
                    {activeCategory.prompts.map((prompt: string, index: number) => (
                        <button
                            key={index}
                            className="style-prompt-card"
                            onClick={() => onSelectPrompt(prompt)}
                            type="button"
                        >
                            <div className="style-prompt-card-icon">+</div>
                            <div className="style-prompt-card-text">{prompt}</div>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default StyleExplorer;
