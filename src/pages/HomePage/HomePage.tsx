import React, { useState, useEffect, FC, DragEvent, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ModelTier } from '../../services/geminiService';
import './HomePage.css';

interface HomePageProps {
  modelTier?: ModelTier;
  onChangeModelTier?: (tier: ModelTier) => void;
}

const HomePage: FC<HomePageProps> = ({ modelTier = 'standard', onChangeModelTier }) => {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [greeting, setGreeting] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFileUrl, setSelectedFileUrl] = useState<string | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);

  // Dynamic user profile settings (SaaS ready)
  const [userName, setUserName] = useState(() => localStorage.getItem('pca_user_name') || 'Creator');
  const [brandName, setBrandName] = useState(() => localStorage.getItem('pca_brand_name') || 'My Studio');

  useEffect(() => {
    const handleProfileUpdate = () => {
      setUserName(localStorage.getItem('pca_user_name') || 'Creator');
      setBrandName(localStorage.getItem('pca_brand_name') || 'My Studio');
    };
    window.addEventListener('user-profile-updated', handleProfileUpdate);
    return () => window.removeEventListener('user-profile-updated', handleProfileUpdate);
  }, []);

  const badges = [
    `Workspace: ${brandName} · ${userName}`,
    `${brandName} studio workflow`,
    "Scene styling, background cleanup, and outpainting",
    "Google Gemini image editing"
  ];
  const [badgeIndex, setBadgeIndex] = useState(0);

  useEffect(() => {
    const updateGreeting = () => {
      const hr = new Date().getHours();
      let timeGreeting = '';
      if (hr < 12) timeGreeting = 'Good morning';
      else if (hr < 18) timeGreeting = 'Good afternoon';
      else timeGreeting = 'Good evening';

      setGreeting(`${timeGreeting}, ${userName}`);
    };

    updateGreeting();
  }, [userName]);

  useEffect(() => {
    const interval = setInterval(() => {
      setBadgeIndex(prev => (prev + 1) % badges.length);
    }, 5000);

    return () => clearInterval(interval);
  }, [badges.length]);

  const handleDragEnter = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  };

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setInlineNotice('Please select an image file (PNG, JPG, WebP).');
      return;
    }
    setInlineNotice(null);
    const url = URL.createObjectURL(file);
    setSelectedFile(file);
    setSelectedFileUrl(url);
  };

  const handleRemoveFile = () => {
    if (selectedFileUrl) {
      URL.revokeObjectURL(selectedFileUrl);
    }
    setSelectedFile(null);
    setSelectedFileUrl(null);
    setInlineNotice(null);
  };

  const handleSendPrompt = () => {
    if (!selectedFileUrl || !selectedFile) {
      setInlineNotice('Please attach a product image below before starting scene styling.');
      return;
    }

    navigate('/main-editor', {
      state: {
        initialImageUrl: selectedFileUrl,
        initialFile: selectedFile,
        initialPrompt: customPrompt || 'Elegant studio lighting composition with realistic shadows',
      }
    });
  };

  const handleCardClick = (presetType: 'luxury' | 'asooke' | 'batch' | 'guides') => {
    if (presetType === 'batch') {
      navigate('/batch');
      return;
    }
    if (presetType === 'guides') {
      navigate('/features');
      return;
    }

    let prompt = '';
    if (presetType === 'luxury') {
      prompt = 'Soft gold and silver corporate styling, sophisticated direct lighting, marble floor background with high-end luxury reflection';
    } else if (presetType === 'asooke') {
      prompt = 'Model styled wearing traditional Nigerian Aso-Oke fabric, warm cultural atmosphere, highly detailed weave texture and premium catalog presentation';
    }

    if (selectedFileUrl && selectedFile) {
      navigate('/main-editor', {
        state: {
          initialImageUrl: selectedFileUrl,
          initialFile: selectedFile,
          initialPrompt: prompt,
        }
      });
    } else {
      navigate('/main-editor', {
        state: {
          initialPrompt: prompt,
        }
      });
    }
  };

  return (
    <div
      className={`workspace-home-container ${isDragActive ? 'drag-active' : ''}`}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Top Welcome Title & Greeting (Anti-slop clean typography) */}
      <section className="welcome-hero-section">
        <div className="welcome-kicker-row">
          <span className="welcome-status-indicator" aria-hidden="true" />
          <span className="welcome-kicker-text">{badges[badgeIndex]}</span>
        </div>
        <h1 className="welcome-greeting-text">{greeting}.</h1>
        <p className="welcome-subtitle-text">What product canvas are we building today?</p>
      </section>

      {/* Inline Notice for validation errors */}
      {inlineNotice && (
        <div className="home-inline-notice" role="alert">
          <span>{inlineNotice}</span>
          <button type="button" onClick={() => setInlineNotice(null)} className="notice-dismiss-btn" aria-label="Dismiss">×</button>
        </div>
      )}

      {/* Preset Cards Grid */}
      <section className="template-cards-section" aria-label="Quick Presets">
        <div
          className="template-card luxury-card"
          onClick={() => handleCardClick('luxury')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleCardClick('luxury')}
          title="Prefill Warm Luxury jewelry template"
        >
          <div className="card-icon-container" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path>
            </svg>
          </div>
          <h2 className="card-title">Warm Luxury Scene</h2>
          <p className="card-description">Create rich, glowing marble and reflection compositions for jewelry.</p>
        </div>

        <div
          className="template-card asooke-card"
          onClick={() => handleCardClick('asooke')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleCardClick('asooke')}
          title="Prefill Aso-Oke traditional fashion template"
        >
          <div className="card-icon-container" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path>
              <line x1="7" y1="7" x2="7.01" y2="7"></line>
            </svg>
          </div>
          <h2 className="card-title">Traditional Fashion</h2>
          <p className="card-description">Optimize Aso-Oke patterns and textured fabric outlines for catalogs.</p>
        </div>

        <div
          className="template-card batch-card"
          onClick={() => handleCardClick('batch')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleCardClick('batch')}
          title="Open high-throughput batch creator"
        >
          <div className="card-icon-container" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="2" width="20" height="8" rx="2" ry="2"></rect>
              <rect x="2" y="14" width="20" height="8" rx="2" ry="2"></rect>
              <line x1="6" y1="6" x2="6.01" y2="6"></line>
              <line x1="6" y1="18" x2="6.01" y2="18"></line>
            </svg>
          </div>
          <h2 className="card-title">Batch Processing</h2>
          <p className="card-description">Upload multiple product frames to generate clean studio scenes at once.</p>
        </div>

        <div
          className="template-card doc-card"
          onClick={() => handleCardClick('guides')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleCardClick('guides')}
          title="Explore user manuals and AI strategies"
        >
          <div className="card-icon-container" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
              <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
            </svg>
          </div>
          <h2 className="card-title">Exploration & Guides</h2>
          <p className="card-description">Read active visual strategies and campaign outreach proof instructions.</p>
        </div>
      </section>

      {/* Centralized Prompt Bar with Attachment Previews */}
      <section className={`central-prompt-input-container ${isDragActive ? 'drag-highlight' : ''}`} aria-label="Prompt Input">
        {selectedFileUrl && (
          <div className="attached-file-preview-card">
            <img src={selectedFileUrl} alt="Attached product preview" />
            <div className="attached-file-info">
              <span className="file-name-text">{selectedFile?.name}</span>
              <span className="file-size-text">{(selectedFile!.size / 1024).toFixed(1)} KB</span>
            </div>
            <button
              type="button"
              className="remove-attached-btn"
              onClick={handleRemoveFile}
              title="Remove attached image"
              aria-label="Remove attached image"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
        )}

        <div className="prompt-pill-bar">
          <button
            type="button"
            className="prompt-attach-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Attach a product image"
            aria-label="Attach product image"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept="image/*"
            style={{ display: 'none' }}
          />

          <textarea
            className="prompt-textarea-field"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="Ask Product Canvas to style your scene... (Attach photo to begin)"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendPrompt();
              }
            }}
          />

          <div className="prompt-model-selector-inline">
            <button
              type="button"
              className={`inline-model-btn ${modelTier === 'pro' ? 'pro-active' : 'standard-active'}`}
              onClick={() => onChangeModelTier?.(modelTier === 'standard' ? 'pro' : 'standard')}
              title={modelTier === 'pro' ? "Using Pro Thinking Engine" : "Using Standard Fast Engine"}
            >
              <svg className="gemini-spark-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 2L15 9L22 12L15 15L12 22L9 15L2 12L9 9L12 2Z" fill="currentColor"/>
              </svg>
              <span className="inline-model-label">
                {modelTier === 'pro' ? 'Thinking' : 'Standard'}
              </span>
            </button>
          </div>

          <button
            type="button"
            className="prompt-submit-btn"
            onClick={handleSendPrompt}
            disabled={!selectedFileUrl}
            title={selectedFileUrl ? "Start scene editor" : "Attach an image first"}
            aria-label="Submit prompt to editor"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </div>
        <p className="prompt-disclaimer-text">
          Product Canvas AI produces high-fidelity catalog imagery. Preview in the Canvas Studio.
        </p>
      </section>

      {/* Drag & Drop Overlay */}
      {isDragActive && (
        <div className="drag-drop-overlay">
          <div className="drag-drop-box">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="17 8 12 3 7 8"></polyline>
              <line x1="12" y1="3" x2="12" y2="15"></line>
            </svg>
            <span style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--primary-color)' }}>
              Drop Product Image
            </span>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-light-color)' }}>
              Release to attach image to your canvas workspace
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;
