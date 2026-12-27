import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import {
  calculateTargetDimensions,
  exportBatchToZip,
  exportBatchFormatsToZip,
  DEFAULT_EXPORT_OPTIONS,
  processExportImage,
  EXPORT_MANIFEST_FILENAME,
} from './exportService';
import { ExportOptions, NamingConfig, ExportBatchItemInput } from '../types/export';
import { DEFAULT_NAMING_CONFIG } from './namingEngine';

async function withMockCanvasEncoder<T>(
  dataUrlMimeType: string,
  blobMimeType: string,
  run: () => Promise<T>,
  loadImageImmediately = true,
): Promise<T> {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalImage = Object.getOwnPropertyDescriptor(globalThis, 'Image');

  class MockImage {
    width = 100;
    height = 80;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;

    set src(_value: string) {
      if (loadImageImmediately) this.onload?.();
    }
  }

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ({ fillStyle: '', fillRect: () => undefined, drawImage: () => undefined }) as unknown as CanvasRenderingContext2D,
    toDataURL: () => `data:${dataUrlMimeType};base64,AA==`,
    toBlob: (callback: BlobCallback) => callback(new Blob(['encoded-image'], { type: blobMimeType })),
  } as unknown as HTMLCanvasElement;

  const restore = (name: 'window' | 'document' | 'Image', descriptor: PropertyDescriptor | undefined) => {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  };

  Object.defineProperty(globalThis, 'window', { configurable: true, value: {} });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => canvas },
  });
  Object.defineProperty(globalThis, 'Image', { configurable: true, writable: true, value: MockImage });

  try {
    return await run();
  } finally {
    restore('window', originalWindow);
    restore('document', originalDocument);
    restore('Image', originalImage);
  }
}

describe('ExportService', () => {
  describe('calculateTargetDimensions', () => {
    it('preserves original dimensions when resolution is original', () => {
      const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, resolution: 'original' };
      const dims = calculateTargetDimensions(1920, 1080, options);
      assert.deepStrictEqual(dims, { width: 1920, height: 1080 });
    });

    it('scales dimensions down proportionally when resolution preset is exceeded', () => {
      const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, resolution: '1024' };
      const dims = calculateTargetDimensions(2048, 1024, options);
      assert.deepStrictEqual(dims, { width: 1024, height: 512 });
    });

    it('does not scale up when original image is smaller than target resolution preset', () => {
      const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, resolution: '2048' };
      const dims = calculateTargetDimensions(800, 600, options);
      assert.deepStrictEqual(dims, { width: 800, height: 600 });
    });

    it('respects custom width and custom height overrides', () => {
      const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, customWidth: 1200, customHeight: 800 };
      const dims = calculateTargetDimensions(500, 500, options);
      assert.deepStrictEqual(dims, { width: 1200, height: 800 });
    });
  });

  describe('exportBatchToZip', () => {
    it('creates zip archive and manifest report for batch items', async () => {
      const namingConfig: NamingConfig = { ...DEFAULT_NAMING_CONFIG, brandName: 'TestBrand', template: '[Brand]-[Product]' };
      const items: ExportBatchItemInput[] = [
        { id: '1', sourceUrl: 'data:image/png;base64,AAA', originalName: 'shoe.png', aiSuggestedName: 'Running Shoe' },
        { id: '2', sourceUrl: 'data:image/png;base64,BBB', originalName: 'bag.png', aiSuggestedName: 'Tote Bag' },
      ];

      const result = await exportBatchToZip(items, DEFAULT_EXPORT_OPTIONS, namingConfig);

      assert.strictEqual(result.succeeded.length, 2);
      assert.strictEqual(result.failed.length, 0);
      assert.ok(result.zipBlob);
      assert.ok(result.zipFilename?.endsWith('.zip'));
      assert.strictEqual(result.manifest.successCount, 2);
      assert.strictEqual(result.manifest.failureCount, 0);
      assert.strictEqual(result.succeeded[0]?.filename, 'test-brand-running-shoe.png');
      assert.strictEqual(result.succeeded[1]?.filename, 'test-brand-tote-bag.png');
    });

    it('keeps duplicate image names and the manifest as separate ZIP entries', async () => {
      const namingConfig: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: 'catalog-image',
        collisionStrategy: 'overwrite',
      };
      const validPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6WsAAAAASUVORK5CYII=';
      const items: ExportBatchItemInput[] = [
        { id: 'shoe-1', sourceUrl: validPngDataUrl, originalName: 'shoe-a.png' },
        { id: 'shoe-2', sourceUrl: validPngDataUrl, originalName: 'shoe-b.png' },
        { id: 'shoe-3', sourceUrl: validPngDataUrl, originalName: 'shoe-c.png' },
      ];

      const result = await exportBatchToZip(items, DEFAULT_EXPORT_OPTIONS, namingConfig);
      assert.ok(result.zipBlob);
      assert.deepStrictEqual(result.succeeded.map(item => item.filename), [
        'catalog-image.png',
        'catalog-image-1.png',
        'catalog-image-2.png',
      ]);

      const entries = unzipSync(new Uint8Array(await result.zipBlob.arrayBuffer()));
      const entryNames = Object.keys(entries).sort();
      assert.deepStrictEqual(entryNames, [
        'catalog-image-1.png',
        'catalog-image-2.png',
        'catalog-image.png',
        EXPORT_MANIFEST_FILENAME,
      ]);
      assert.strictEqual(result.manifest.successCount, 3);
      assert.strictEqual(result.manifest.failureCount, 0);
    });

    it('records an unsupported metadata policy as per-item failures', async () => {
      const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, metadataPolicy: 'preserve_all' };
      const namingConfig: NamingConfig = { ...DEFAULT_NAMING_CONFIG, template: '[Product]' };
      const items: ExportBatchItemInput[] = [
        { id: '1', sourceUrl: 'data:image/png;base64,AA==', originalName: 'one.png' },
        { id: '2', sourceUrl: 'data:image/png;base64,AA==', originalName: 'two.png' },
      ];

      const result = await exportBatchToZip(items, options, namingConfig);
      assert.strictEqual(result.succeeded.length, 0);
      assert.deepStrictEqual(result.failed.map(item => item.id), ['1', '2']);
      assert.ok(result.failed.every(item => item.error.includes('Only "strip" is currently supported')));
      assert.strictEqual(result.manifest.successCount, 0);
      assert.strictEqual(result.manifest.failureCount, 2);
      assert.ok(result.zipBlob);
    });

    it('surfaces one Blob-read failure while preserving other successful ZIP items', async () => {
      const NativeBlob = globalThis.Blob;
      let imageBlobReads = 0;
      class FailSecondImageBlobRead extends NativeBlob {
        async arrayBuffer(): Promise<ArrayBuffer> {
          if (this.type.startsWith('image/')) {
            imageBlobReads += 1;
            if (imageBlobReads === 2) throw new Error('fixture Blob read failed');
          }
          return super.arrayBuffer();
        }
      }

      const namingConfig: NamingConfig = { ...DEFAULT_NAMING_CONFIG, template: '[Product]' };
      const items: ExportBatchItemInput[] = [
        { id: 'first', sourceUrl: 'data:image/png;base64,AA==', originalName: 'first.png', customName: 'First' },
        { id: 'failed', sourceUrl: 'data:image/png;base64,AA==', originalName: 'failed.png', customName: 'Failed' },
        { id: 'last', sourceUrl: 'data:image/png;base64,AA==', originalName: 'last.png', customName: 'Last' },
      ];

      globalThis.Blob = FailSecondImageBlobRead;
      let result: Awaited<ReturnType<typeof exportBatchToZip>>;
      try {
        result = await exportBatchToZip(items, DEFAULT_EXPORT_OPTIONS, namingConfig);
      } finally {
        globalThis.Blob = NativeBlob;
      }

      assert.deepStrictEqual(result.succeeded.map(item => item.id), ['first', 'last']);
      assert.deepStrictEqual(result.failed.map(item => item.id), ['failed']);
      assert.match(result.failed[0]?.error || '', /fixture Blob read failed/);
      assert.ok(result.zipBlob);
      const entries = unzipSync(new Uint8Array(await result.zipBlob.arrayBuffer()));
      assert.deepStrictEqual(Object.keys(entries).sort(), [
        'export-manifest.json',
        'first.png',
        'last.png',
      ]);
    });
  });

  describe('exportBatchFormatsToZip', () => {
    it('uses deterministic naming for multiple formats and records dimensions and partial failures', async () => {
      const options: ExportOptions = {
        ...DEFAULT_EXPORT_OPTIONS,
        quality: 0.8,
        customWidth: 640,
        customHeight: 480,
      };
      const namingConfig: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: '[Product]',
        collisionStrategy: 'number_suffix',
      };
      const items: ExportBatchItemInput[] = [
        { id: 'first', sourceUrl: 'data:image/png;base64,AA==', originalName: 'first.png', customName: 'Catalog Item' },
        { id: 'second', sourceUrl: 'data:image/png;base64,AA==', originalName: 'second.png', customName: 'Catalog Item' },
        { id: 'missing', sourceUrl: '', originalName: 'missing.png' },
      ];
      const progress: Array<{ completedItems: number; totalItems: number }> = [];

      const result = await exportBatchFormatsToZip(
        items,
        ['png', 'jpeg'],
        options,
        namingConfig,
        { onProgress: ({ completedItems, totalItems }) => progress.push({ completedItems, totalItems }) }
      );

      assert.deepEqual(result.succeeded.map(item => item.filename), [
        'catalog-item.png',
        'catalog-item-1.png',
        'catalog-item.jpg',
        'catalog-item-1.jpg',
      ]);
      assert.deepEqual(result.succeeded.map(item => item.format), ['png', 'png', 'jpeg', 'jpeg']);
      assert.ok(result.succeeded.every(item => item.width === 640 && item.height === 480));
      assert.deepEqual(result.failed.map(item => item.format), ['png', 'jpeg']);
      assert.equal(result.manifest.totalCount, 6);
      assert.equal(result.manifest.successCount, 4);
      assert.equal(result.manifest.failureCount, 2);
      assert.deepEqual(result.manifest.formats, ['png', 'jpeg']);
      assert.equal(result.manifest.exportOptions.metadataPolicy, 'strip');
      assert.equal(result.manifest.exportOptions.quality, 0.8);
      assert.deepEqual(progress, Array.from({ length: 6 }, (_, index) => ({ completedItems: index + 1, totalItems: 6 })));
      assert.ok(result.zipBlob);

      const entries = unzipSync(new Uint8Array(await result.zipBlob.arrayBuffer()));
      assert.deepEqual(Object.keys(entries).sort(), [
        'catalog-item-1.jpg',
        'catalog-item-1.png',
        'catalog-item.jpg',
        'catalog-item.png',
        EXPORT_MANIFEST_FILENAME,
      ]);
      const archiveManifest = JSON.parse(new TextDecoder().decode(entries[EXPORT_MANIFEST_FILENAME]!));
      assert.equal(archiveManifest.totalCount, 6);
      assert.equal(archiveManifest.failureCount, 2);
      assert.deepEqual(archiveManifest.formats, ['png', 'jpeg']);
    });

    it('cancels between streamed files and does not return a partial ZIP', async () => {
      const controller = new AbortController();
      const items: ExportBatchItemInput[] = [
        { id: 'first', sourceUrl: 'data:image/png;base64,AA==', originalName: 'first.png' },
        { id: 'second', sourceUrl: 'data:image/png;base64,AA==', originalName: 'second.png' },
      ];

      await assert.rejects(
        exportBatchFormatsToZip(
          items,
          ['png'],
          DEFAULT_EXPORT_OPTIONS,
          DEFAULT_NAMING_CONFIG,
          {
            signal: controller.signal,
            onProgress: progress => {
              if (progress.completedItems === 1) controller.abort();
            },
          }
        ),
        error => error instanceof Error && error.name === 'AbortError'
      );
    });
  });

  describe('processExportImage metadata policy', () => {
    it('rejects metadata retention policies that the canvas encoder cannot honor', async () => {
      const sourceUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/6WsAAAAASUVORK5CYII=';
      await assert.rejects(
        processExportImage(sourceUrl, { ...DEFAULT_EXPORT_OPTIONS, metadataPolicy: 'keep_basic' }),
        /Metadata policy "keep_basic" is not supported/
      );
      await assert.rejects(
        processExportImage(sourceUrl, { ...DEFAULT_EXPORT_OPTIONS, metadataPolicy: 'preserve_all' }),
        /Metadata policy "preserve_all" is not supported/
      );
    });
  });

  describe('processExportImage output format', () => {
    it('rejects when canvas silently falls back to a different MIME type', async () => {
      await withMockCanvasEncoder('image/png', 'image/png', async () => {
        await assert.rejects(
          processExportImage('data:image/png;base64,AA==', { ...DEFAULT_EXPORT_OPTIONS, format: 'webp' }),
          /Browser encoder did not produce the requested webp format/,
        );
      });
    });

    it('accepts an encoded output only when both representations match the requested MIME type', async () => {
      await withMockCanvasEncoder('image/jpeg', 'image/jpeg', async () => {
        const result = await processExportImage(
          'data:image/png;base64,AA==',
          { ...DEFAULT_EXPORT_OPTIONS, format: 'jpeg' },
        );
        assert.equal(result.blob.type, 'image/jpeg');
        assert.match(result.dataUrl, /^data:image\/jpeg;/);
      });
    });

    it('omits the temporary data URL for ZIP rendering and aborts a pending image load', async () => {
      await withMockCanvasEncoder('image/png', 'image/png', async () => {
        const rendered = await processExportImage(
          'data:image/png;base64,AA==',
          DEFAULT_EXPORT_OPTIONS,
          { includeDataUrl: false }
        );
        assert.equal(rendered.dataUrl, '');
        assert.equal(rendered.blob.type, 'image/png');
      });

      await withMockCanvasEncoder('image/png', 'image/png', async () => {
        const controller = new AbortController();
        const renderPromise = processExportImage(
          'https://example.test/pending.png',
          DEFAULT_EXPORT_OPTIONS,
          { signal: controller.signal }
        );
        controller.abort();
        await assert.rejects(
          renderPromise,
          error => error instanceof Error && error.name === 'AbortError'
        );
      }, false);
    });
  });
});
