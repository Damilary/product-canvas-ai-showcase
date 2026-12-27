import * as fflate from 'fflate';
import {
  ExportOptions,
  NamingConfig,
  ExportFormat,
  ExportBatchItemInput,
  RenderedExportItem,
  ExportedFileSummary,
  FailedExportItem,
  ExportBatchResult
} from '../types/export';
import { resolveBatchFilenames } from './namingEngine';

interface ZipStreamEntry {
  push(chunk: Uint8Array, final?: boolean): void;
}

interface ZipStreamArchive {
  add(file: ZipStreamEntry): void;
  end(): void;
  terminate(): void;
}

// fflate 0.8.2's browser runtime exports Zip/ZipDeflate, but its package-level
// browser declarations omit those streaming classes. Keep the adapter narrow.
const fflateRuntime = fflate as typeof fflate & {
  Zip: new (callback: (error: Error | null, chunk: Uint8Array | null, final: boolean) => void) => ZipStreamArchive;
  ZipDeflate: new (filename: string, options: { level: number }) => ZipStreamEntry;
};
const { Zip, ZipDeflate } = fflateRuntime;

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  format: 'png',
  quality: 0.92,
  resolution: 'original',
  backgroundColor: '#FFFFFF',
  metadataPolicy: 'strip',
};

export const EXPORT_MANIFEST_FILENAME = 'export-manifest.json';

export interface ExportBatchProgress {
  completedItems: number;
  totalItems: number;
  filename: string;
}

export interface ExportBatchExecutionOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ExportBatchProgress) => void;
}

export interface ProcessExportImageExecutionOptions {
  signal?: AbortSignal;
  includeDataUrl?: boolean;
}

function createExportAbortError(): Error {
  const error = new Error('Batch export was canceled.');
  error.name = 'AbortError';
  return error;
}

function throwIfExportAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw createExportAbortError();
}

/**
 * Calculates target dimensions based on resolution setting and source width/height.
 */
export function calculateTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  options: ExportOptions
): { width: number; height: number } {
  if (options.customWidth && options.customHeight) {
    return { width: options.customWidth, height: options.customHeight };
  }

  if (!options.resolution || options.resolution === 'original') {
    return { width: sourceWidth, height: sourceHeight };
  }

  const maxDimension = parseInt(options.resolution, 10);
  if (isNaN(maxDimension) || sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: sourceWidth, height: sourceHeight };
  }

  const maxCurrent = Math.max(sourceWidth, sourceHeight);
  if (maxCurrent <= maxDimension) {
    return { width: sourceWidth, height: sourceHeight };
  }

  const scale = maxDimension / maxCurrent;
  return {
    width: Math.round(sourceWidth * scale),
    height: Math.round(sourceHeight * scale),
  };
}

/**
 * Converts a data URL or Blob URL to a rendered canvas export item.
 */
export function processExportImage(
  sourceUrl: string,
  options: ExportOptions,
  executionOptions: ProcessExportImageExecutionOptions = {}
): Promise<{ dataUrl: string; blob: Blob; width: number; height: number; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const signal = executionOptions.signal;
    let image: HTMLImageElement | undefined;
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };
    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      action();
    };
    const onAbort = () => {
      if (image) {
        image.onload = null;
        image.onerror = null;
        image.src = '';
      }
      finish(() => reject(createExportAbortError()));
    };

    if (signal?.aborted) {
      finish(() => reject(createExportAbortError()));
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });

    if (options.metadataPolicy !== 'strip') {
      return finish(() => reject(new Error(
        `Metadata policy "${options.metadataPolicy}" is not supported. Only "strip" is currently supported.`
      )));
    }

    if (typeof window === 'undefined' || typeof document === 'undefined') {
      // In non-browser environments, return synthetic output for unit testing
      const mime = `image/${options.format === 'jpeg' ? 'jpeg' : options.format}`;
      const mockDataUrl = sourceUrl.startsWith('data:') ? sourceUrl : `data:${mime};base64,mockImageBytes`;
      const mockBlob = new Blob(['mockImageBytes'], { type: mime });
      return finish(() => resolve({
        dataUrl: executionOptions.includeDataUrl === false ? '' : mockDataUrl,
        blob: mockBlob,
        width: options.customWidth || 1024,
        height: options.customHeight || 1024,
        sizeBytes: mockBlob.size,
      }));
    }

    image = new Image();
    const img = image;
    if (!sourceUrl.startsWith('data:') && !sourceUrl.startsWith('blob:')) {
      img.crossOrigin = 'Anonymous';
    }

    img.onload = () => {
      if (signal?.aborted) {
        onAbort();
        return;
      }
      try {
        const { width, height } = calculateTargetDimensions(img.width, img.height, options);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return finish(() => reject(new Error('Failed to obtain canvas 2D rendering context')));
        }

        // Re-encoding decoded pixels does not carry the source image's metadata through.
        // JPEG fill background color for alpha removal
        if (options.format === 'jpeg') {
          ctx.fillStyle = options.backgroundColor || '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
        }

        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = `image/${options.format === 'jpeg' ? 'jpeg' : options.format}`;
        const quality = options.format === 'png' ? undefined : (options.quality || 0.92);

        const dataUrl = executionOptions.includeDataUrl === false
          ? ''
          : canvas.toDataURL(mimeType, quality);

        canvas.toBlob(
          (blob) => {
            if (signal?.aborted) {
              onAbort();
              return;
            }
            if (!blob) {
              return finish(() => reject(new Error(`Failed to encode image to ${options.format} format`)));
            }
            const dataUrlMimeType = executionOptions.includeDataUrl === false
              ? mimeType
              : /^data:([^;,]+)/i.exec(dataUrl)?.[1]?.toLowerCase();
            if (dataUrlMimeType !== mimeType || blob.type.toLowerCase() !== mimeType) {
              return finish(() => reject(new Error(
                `Browser encoder did not produce the requested ${options.format} format ` +
                `(data URL: ${dataUrlMimeType || 'unknown'}, Blob: ${blob.type || 'unknown'}).`
              )));
            }
            finish(() => resolve({
              dataUrl,
              blob,
              width,
              height,
              sizeBytes: blob.size,
            }));
          },
          mimeType,
          quality
        );
      } catch (err) {
        finish(() => reject(err instanceof Error ? err : new Error(String(err))));
      }
    };

    img.onerror = () => finish(() => reject(new Error('Failed to load source image for export processing')));
    img.src = sourceUrl;
  });
}

/**
 * Triggers a file download in browser environment.
 */
export function downloadSingleItem(item: RenderedExportItem): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = item.dataUrl;
  link.download = item.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Converts a Blob to Uint8Array for zip inclusion.
 */
async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  const arrayBuffer = await blob.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

/**
 * Preserves the single-format export API used by Batch Naming Studio.
 */
export async function exportBatchToZip(
  items: ExportBatchItemInput[],
  options: ExportOptions = DEFAULT_EXPORT_OPTIONS,
  namingConfig: NamingConfig,
  executionOptions: ExportBatchExecutionOptions = {}
): Promise<ExportBatchResult> {
  return exportBatchFormatsToZip(items, [options.format], options, namingConfig, executionOptions);
}

/**
 * Exports one or more format variants to a ZIP while incrementally adding each
 * rendered file to the archive. Only compressed archive chunks remain resident
 * across items; the full uncompressed file map is never retained. The compressed
 * chunks stay resident until the final Blob is constructed, so output memory is
 * still proportional to compressed ZIP size and browser Blob behavior.
 */
export async function exportBatchFormatsToZip(
  items: ExportBatchItemInput[],
  formats: ExportFormat[],
  options: ExportOptions = DEFAULT_EXPORT_OPTIONS,
  namingConfig: NamingConfig,
  executionOptions: ExportBatchExecutionOptions = {}
): Promise<ExportBatchResult> {
  const uniqueFormats = Array.from(new Set(formats.length > 0 ? formats : [options.format]));
  const totalCount = items.length * uniqueFormats.length;
  const firstFormat = uniqueFormats[0] || options.format;
  const primaryOptions: ExportOptions = { ...options, format: firstFormat };
  const succeeded: ExportedFileSummary[] = [];
  const failed: FailedExportItem[] = [];
  const timestamp = new Date().toISOString();
  const zipChunks: Uint8Array[] = [];
  let archiveError: Error | undefined;
  let resolveArchive: (blob: Blob) => void = () => undefined;
  let rejectArchive: (error: Error) => void = () => undefined;
  let archiveSettled = false;

  const archivePromise = new Promise<Blob>((resolve, reject) => {
    resolveArchive = resolve;
    rejectArchive = reject;
  });
  // The archive stream can report an error before it is finalized. Attach a
  // handler immediately while preserving the rejection for the awaited result.
  void archivePromise.catch(() => undefined);

  const archive = new Zip((error, chunk, final) => {
    if (archiveSettled) return;
    if (error) {
      archiveError = error;
      archiveSettled = true;
      rejectArchive(error);
      return;
    }
    if (!chunk) return;

    zipChunks.push(chunk);
    if (final && !archiveSettled) {
      archiveSettled = true;
      const blob = new Blob(zipChunks, { type: 'application/zip' });
      zipChunks.length = 0;
      resolveArchive(blob);
    }
  });

  const addFile = (filename: string, bytes: Uint8Array) => {
    if (archiveError) throw archiveError;
    const file = new ZipDeflate(filename, { level: 1 });
    archive.add(file);
    file.push(bytes, true);
    if (archiveError) throw archiveError;
  };

  let completedItems = 0;
  try {
    for (const format of uniqueFormats) {
      const exportOptions = { ...options, format };
      const filenames = resolveBatchFilenames(items, namingConfig, format, [EXPORT_MANIFEST_FILENAME]);

      for (let index = 0; index < items.length; index += 1) {
        throwIfExportAborted(executionOptions.signal);
        const item = items[index]!;
        const filename = filenames[index]!;

        try {
          if (!item.sourceUrl.trim()) throw new Error('Missing source image URL for export.');
          const rendered = await processExportImage(item.sourceUrl, exportOptions, {
            signal: executionOptions.signal,
            includeDataUrl: false,
          });
          throwIfExportAborted(executionOptions.signal);
          const bytes = await blobToUint8Array(rendered.blob);
          throwIfExportAborted(executionOptions.signal);
          addFile(filename, bytes);
          succeeded.push({
            id: item.id,
            filename,
            format,
            width: rendered.width,
            height: rendered.height,
            sizeBytes: rendered.sizeBytes,
          });
        } catch (err) {
          if (executionOptions.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
            throw createExportAbortError();
          }
          if (archiveError) throw archiveError;
          failed.push({
            id: item.id,
            originalName: item.originalName,
            error: err instanceof Error ? err.message : String(err),
            format,
          });
        }

        completedItems += 1;
        executionOptions.onProgress?.({ completedItems, totalItems: totalCount, filename });
        await new Promise<void>(resolve => setTimeout(resolve, 0));
      }
    }

    throwIfExportAborted(executionOptions.signal);
    const manifest = {
      timestamp,
      totalCount,
      successCount: succeeded.length,
      failureCount: failed.length,
      exportOptions: primaryOptions,
      namingConfig,
      formats: uniqueFormats,
      succeededFiles: succeeded,
      failedFiles: failed,
    };
    addFile(EXPORT_MANIFEST_FILENAME, new TextEncoder().encode(JSON.stringify(manifest, null, 2)));
    archive.end();

    const zipBlob = await archivePromise;
    throwIfExportAborted(executionOptions.signal);

    return {
      succeeded,
      failed,
      zipBlob,
      zipFilename: `product-canvas-batch-${Date.now()}.zip`,
      manifest,
    };
  } catch (err) {
    if (!archiveSettled) {
      archiveSettled = true;
      rejectArchive(err instanceof Error ? err : new Error(String(err)));
    }
    archive.terminate();
    zipChunks.length = 0;
    throw err;
  }
}
