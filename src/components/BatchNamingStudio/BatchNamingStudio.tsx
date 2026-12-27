import React, { FC, useState, useMemo, ChangeEvent } from 'react';
import {
  ExportBatchItemInput,
  ExportOptions,
  NamingConfig,
  ExportFormat,
  ExportResolution,
  CasingStyle,
  CollisionStrategy
} from '../../types/export';
import {
  DEFAULT_NAMING_CONFIG,
  resolveBatchFilenames
} from '../../services/namingEngine';
import {
  DEFAULT_EXPORT_OPTIONS,
  EXPORT_MANIFEST_FILENAME,
  exportBatchToZip,
  downloadSingleItem,
  processExportImage
} from '../../services/exportService';
import './BatchNamingStudio.css';

export interface BatchNamingStudioProps {
  items: ExportBatchItemInput[];
  onUpdateItems?: (items: ExportBatchItemInput[]) => void;
  onAiSuggestItem?: (id: string) => Promise<void>;
  onAiSuggestAll?: () => Promise<void>;
  isAiLoading?: boolean;
  onClose?: () => void;
}

const TEMPLATE_VARIABLES = [
  '[Brand]',
  '[Product]',
  '[Category]',
  '[Color]',
  '[Date]',
  '[Counter]',
  '[OriginalName]'
];

export const BatchNamingStudio: FC<BatchNamingStudioProps> = ({
  items,
  onUpdateItems,
  onAiSuggestItem,
  onAiSuggestAll,
  isAiLoading = false,
  onClose
}) => {
  const [namingConfig, setNamingConfig] = useState<NamingConfig>(DEFAULT_NAMING_CONFIG);
  const [exportOptions, setExportOptions] = useState<ExportOptions>(DEFAULT_EXPORT_OPTIONS);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  // Calculated resolved filenames in real-time
  const previewFilenames = useMemo(() => {
    return resolveBatchFilenames(items, namingConfig, exportOptions.format, [EXPORT_MANIFEST_FILENAME]);
  }, [items, namingConfig, exportOptions.format]);

  const handleBrandChange = (e: ChangeEvent<HTMLInputElement>) => {
    setNamingConfig(prev => ({ ...prev, brandName: e.target.value }));
  };

  const handleTemplateChange = (e: ChangeEvent<HTMLInputElement>) => {
    setNamingConfig(prev => ({ ...prev, template: e.target.value }));
  };

  const handleInsertVariable = (variable: string) => {
    setNamingConfig(prev => ({
      ...prev,
      template: prev.template ? `${prev.template}-${variable}` : variable
    }));
  };

  const handleCasingChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setNamingConfig(prev => ({ ...prev, casing: e.target.value as CasingStyle }));
  };

  const handleCollisionChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setNamingConfig(prev => ({ ...prev, collisionStrategy: e.target.value as CollisionStrategy }));
  };

  const handleCustomNameChange = (id: string, name: string) => {
    if (!onUpdateItems) return;
    const updated = items.map(item => item.id === id ? { ...item, customName: name } : item);
    onUpdateItems(updated);
  };

  const handleFormatChange = (fmt: ExportFormat) => {
    setExportOptions(prev => ({ ...prev, format: fmt }));
  };

  const handleResolutionChange = (e: ChangeEvent<HTMLSelectElement>) => {
    setExportOptions(prev => ({ ...prev, resolution: e.target.value as ExportResolution }));
  };

  const handleQualityChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setExportOptions(prev => ({ ...prev, quality: val }));
  };

  const handleDownloadItem = async (index: number) => {
    const item = items[index];
    const filename = previewFilenames[index];
    if (!item || !filename) return;

    try {
      setExportMessage(`Preparing download for ${filename}...`);
      const rendered = await processExportImage(item.sourceUrl, exportOptions);
      downloadSingleItem({
        id: item.id,
        filename,
        blob: rendered.blob,
        dataUrl: rendered.dataUrl,
        format: exportOptions.format,
        width: rendered.width,
        height: rendered.height,
        sizeBytes: rendered.sizeBytes,
      });
      setExportMessage(`Downloaded ${filename}`);
      setTimeout(() => setExportMessage(null), 3000);
    } catch (err) {
      console.error('Download item failed', err);
      setExportMessage(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportZip = async () => {
    if (items.length === 0) return;
    try {
      setIsExportingZip(true);
      setExportMessage('Generating ZIP package with manifest...');
      const result = await exportBatchToZip(items, exportOptions, namingConfig);

      if (result.zipBlob && result.zipFilename) {
        const url = URL.createObjectURL(result.zipBlob);
        const link = document.createElement('a');
        link.href = url;
        link.download = result.zipFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        const failureSummary = result.manifest.failureCount > 0
          ? ` ${result.manifest.failureCount} failed file(s) are recorded in the manifest.`
          : '';
        setExportMessage(`Exported ${result.manifest.successCount} files in ZIP archive.${failureSummary}`);
      } else {
        setExportMessage('Failed to create ZIP package.');
      }
    } catch (err) {
      console.error('Export ZIP error', err);
      setExportMessage(`ZIP Export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsExportingZip(false);
      setTimeout(() => setExportMessage(null), 5000);
    }
  };

  return (
    <div className="batch-naming-studio">
      <div className="studio-header">
        <div className="header-titles">
          <h2>Batch Naming Studio</h2>
          <p className="subtitle">AI Semantic Vision Naming & Deterministic Production Export Rules</p>
        </div>
        {onClose && (
          <button className="btn-close" onClick={onClose} aria-label="Close Studio">
            &times;
          </button>
        )}
      </div>

      <div className="studio-controls-grid">
        {/* Panel 1: Naming Rules & Templates */}
        <div className="studio-panel">
          <h3 className="panel-title">1. Naming Template & Brand Rules</h3>

          <div className="control-group">
            <label htmlFor="brand-input">Brand Prefix / Name (`[Brand]`):</label>
            <input
              id="brand-input"
              type="text"
              placeholder="e.g. AcmeCorp"
              value={namingConfig.brandName || ''}
              onChange={handleBrandChange}
              className="studio-input"
            />
          </div>

          <div className="control-group">
            <label htmlFor="template-input">Naming Pattern Template:</label>
            <input
              id="template-input"
              type="text"
              value={namingConfig.template}
              onChange={handleTemplateChange}
              className="studio-input template-input"
            />
          </div>

          <div className="chips-container">
            <span className="chips-label">Insert Token:</span>
            {TEMPLATE_VARIABLES.map(v => (
              <button
                key={v}
                type="button"
                className="chip-btn"
                onClick={() => handleInsertVariable(v)}
              >
                + {v}
              </button>
            ))}
          </div>

          <div className="control-row">
            <div className="control-group">
              <label htmlFor="casing-select">Casing Rule:</label>
              <select
                id="casing-select"
                value={namingConfig.casing}
                onChange={handleCasingChange}
                className="studio-select"
              >
                <option value="kebab-case">kebab-case (web-safe)</option>
                <option value="snake_case">snake_case</option>
                <option value="camelCase">camelCase</option>
                <option value="PascalCase">PascalCase</option>
                <option value="lowercase">lowercase</option>
                <option value="UPPERCASE">UPPERCASE</option>
                <option value="none">Preserve Raw Case</option>
              </select>
            </div>

            <div className="control-group">
              <label htmlFor="collision-select">Duplicate Resolution:</label>
              <select
                id="collision-select"
                value={namingConfig.collisionStrategy}
                onChange={handleCollisionChange}
                className="studio-select"
              >
                <option value="number_suffix">Number Suffix (-1, -2)</option>
                <option value="counter_pad">Padded Counter (-01, -02)</option>
                <option value="hash_suffix">Deterministic Item Hash</option>
                <option value="overwrite">Unique Suffix (ZIP-safe)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Panel 2: Production Export Options */}
        <div className="studio-panel">
          <h3 className="panel-title">2. Export Options & Compression</h3>

          <div className="control-group">
            <label>Format:</label>
            <div className="format-toggle">
              {(['png', 'jpeg', 'webp'] as ExportFormat[]).map(fmt => (
                <button
                  key={fmt}
                  type="button"
                  className={`format-btn ${exportOptions.format === fmt ? 'active' : ''}`}
                  onClick={() => handleFormatChange(fmt)}
                >
                  {fmt.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="control-row">
            <div className="control-group">
              <label htmlFor="resolution-select">Target Resolution:</label>
              <select
                id="resolution-select"
                value={exportOptions.resolution}
                onChange={handleResolutionChange}
                className="studio-select"
              >
                <option value="original">Original Size</option>
                <option value="512">512px (Thumbnail)</option>
                <option value="1024">1024px (1K Standard)</option>
                <option value="2048">2048px (2K High-Res)</option>
                <option value="3840">3840px (4K UHD)</option>
              </select>
            </div>

            {exportOptions.format !== 'png' && (
              <div className="control-group">
                <label htmlFor="quality-slider">
                  Quality Compression: {Math.round((exportOptions.quality || 0.92) * 100)}%
                </label>
                <input
                  id="quality-slider"
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  value={exportOptions.quality || 0.92}
                  onChange={handleQualityChange}
                  className="studio-slider"
                />
              </div>
            )}
          </div>

          <div className="actions-bar">
            {onAiSuggestAll && (
              <button
                type="button"
                className="btn-ai-suggest"
                onClick={onAiSuggestAll}
                disabled={isAiLoading || items.length === 0}
              >
                {isAiLoading ? 'Analyzing Images...' : '✨ AI Suggest All Product Names'}
              </button>
            )}

            <button
              type="button"
              className="btn-export-zip"
              onClick={handleExportZip}
              disabled={isExportingZip || items.length === 0}
            >
              {isExportingZip ? 'Packaging ZIP...' : `📦 Export Renamed Batch ZIP (${items.length})`}
            </button>
          </div>

          {exportMessage && (
            <div className="export-status-banner">
              {exportMessage}
            </div>
          )}
        </div>
      </div>

      {/* Preview Table */}
      <div className="studio-preview-section">
        <h3 className="panel-title">3. Batch Item Preview & Manual Overrides</h3>
        <div className="preview-table-container">
          <table className="preview-table">
            <thead>
              <tr>
                <th>Thumbnail</th>
                <th>Original File</th>
                <th>AI Suggestion (`[Product]`)</th>
                <th>Manual Name Override</th>
                <th>Calculated Output Filename</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="cell-thumb">
                    <img src={item.sourceUrl} alt={item.originalName} className="thumb-img" />
                  </td>
                  <td className="cell-original">{item.originalName}</td>
                  <td className="cell-ai">
                    {item.aiSuggestedName ? (
                      <span className="badge-ai">{item.aiSuggestedName}</span>
                    ) : (
                      <span className="badge-empty">
                        {onAiSuggestItem ? (
                          <button
                            type="button"
                            className="btn-link-ai"
                            onClick={() => onAiSuggestItem(item.id)}
                            disabled={isAiLoading}
                          >
                            Suggest AI Name
                          </button>
                        ) : 'None'}
                      </span>
                    )}
                  </td>
                  <td className="cell-override">
                    <input
                      type="text"
                      placeholder="Override name..."
                      value={item.customName || ''}
                      onChange={(e) => handleCustomNameChange(item.id, e.target.value)}
                      className="studio-input input-table"
                    />
                  </td>
                  <td className="cell-preview-name">
                    <code>{previewFilenames[idx]}</code>
                  </td>
                  <td className="cell-action">
                    <button
                      type="button"
                      className="btn-single-download"
                      onClick={() => handleDownloadItem(idx)}
                      title="Download individual file"
                    >
                      Download
                    </button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-table-msg">
                    No items uploaded in batch. Add images to configure names and export.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default BatchNamingStudio;
