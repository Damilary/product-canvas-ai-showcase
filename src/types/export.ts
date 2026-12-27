/**
 * Export and Naming Engine V1 Type Definitions and Contracts
 */

export type ExportFormat = 'png' | 'jpeg' | 'webp';

export type ExportResolution = 'original' | '512' | '1024' | '2048' | '3840';

export type MetadataPolicy = 'strip' | 'keep_basic' | 'preserve_all';

export type CasingStyle = 'kebab-case' | 'snake_case' | 'camelCase' | 'PascalCase' | 'lowercase' | 'UPPERCASE' | 'none';

export type CollisionStrategy = 'number_suffix' | 'counter_pad' | 'hash_suffix' | 'overwrite';

export interface ExportOptions {
  format: ExportFormat;
  quality: number; // 0.1 to 1.0 (default 0.92)
  resolution: ExportResolution;
  customWidth?: number;
  customHeight?: number;
  backgroundColor?: string; // Fill color for non-alpha formats like JPEG (default '#FFFFFF')
  metadataPolicy: MetadataPolicy;
}

export interface NamingTemplateVariables {
  Brand?: string;
  Product?: string;
  Category?: string;
  Color?: string;
  Date?: string;
  Time?: string;
  Counter?: string | number;
  OriginalName?: string;
  Extension?: string;
  Width?: number;
  Height?: number;
  Resolution?: string;
}

export interface NamingConfig {
  brandName?: string;
  template: string; // e.g. "[Brand]-[Product]-[Date]-[Counter]"
  casing: CasingStyle;
  spaceReplacement: '-' | '_' | '';
  sanitizeSpecialChars: boolean;
  collisionStrategy: CollisionStrategy;
  counterPadding: number; // e.g. 2 for 01, 02 or 3 for 001
}

export interface ExportBatchItemInput {
  id: string;
  sourceUrl: string; // Data URL or Blob URL or image URL
  originalName: string;
  aiSuggestedName?: string;
  customName?: string;
  variables?: Partial<NamingTemplateVariables>;
}

export interface RenderedExportItem {
  id: string;
  filename: string;
  blob: Blob;
  dataUrl: string;
  format: ExportFormat;
  width: number;
  height: number;
  sizeBytes: number;
}

/** ZIP results retain file facts without keeping each rendered Blob and data URL alive. */
export type ExportedFileSummary = Omit<RenderedExportItem, 'blob' | 'dataUrl'>;

export interface FailedExportItem {
  id: string;
  originalName: string;
  error: string;
  format?: ExportFormat;
}

export interface ExportBatchResult {
  succeeded: ExportedFileSummary[];
  failed: FailedExportItem[];
  zipBlob?: Blob;
  zipFilename?: string;
  manifest: {
    timestamp: string;
    totalCount: number;
    successCount: number;
    failureCount: number;
    exportOptions: ExportOptions;
    namingConfig: NamingConfig;
    formats: ExportFormat[];
    succeededFiles: ExportedFileSummary[];
    failedFiles: FailedExportItem[];
  };
}
