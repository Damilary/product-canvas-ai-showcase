import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeFilename,
  applyCasing,
  generateFilenameForItem,
  resolveBatchFilenames,
  DEFAULT_NAMING_CONFIG
} from './namingEngine';
import { NamingConfig, ExportBatchItemInput } from '../types/export';

describe('NamingEngine', () => {
  describe('sanitizeFilename', () => {
    it('removes unsafe filesystem characters and sanitizes whitespace', () => {
      const input = 'My / Product : Name ? * < > | " % ';
      const sanitized = sanitizeFilename(input, '-');
      assert.strictEqual(sanitized, 'My-Product-Name');
    });
  });

  describe('applyCasing', () => {
    it('applies kebab-case', () => {
      assert.strictEqual(applyCasing('Acme Red Running Shoes', 'kebab-case'), 'acme-red-running-shoes');
    });

    it('applies snake_case', () => {
      assert.strictEqual(applyCasing('Acme Red Running Shoes', 'snake_case'), 'acme_red_running_shoes');
    });

    it('applies camelCase', () => {
      assert.strictEqual(applyCasing('Acme Red Running Shoes', 'camelCase'), 'acmeRedRunningShoes');
    });

    it('applies PascalCase', () => {
      assert.strictEqual(applyCasing('Acme Red Running Shoes', 'PascalCase'), 'AcmeRedRunningShoes');
    });

    it('applies UPPERCASE', () => {
      assert.strictEqual(applyCasing('Acme Red Running Shoes', 'UPPERCASE', '-'), 'ACME-RED-RUNNING-SHOES');
    });
  });

  describe('generateFilenameForItem', () => {
    it('expands template variables and formats extension', () => {
      const config: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        brandName: 'Acme',
        template: '[Brand]-[Product]-[Counter]',
        casing: 'kebab-case',
      };

      const item: ExportBatchItemInput = {
        id: '1',
        sourceUrl: 'data:image/png;base64,123',
        originalName: 'photo.png',
        aiSuggestedName: 'Leather Shoe',
      };

      const filename = generateFilenameForItem(item, 0, config, 'png');
      assert.strictEqual(filename, 'acme-leather-shoe-01.png');
    });

    it('uses customName over aiSuggestedName when provided', () => {
      const config: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: '[Product].[Extension]',
        casing: 'kebab-case',
      };

      const item: ExportBatchItemInput = {
        id: '1',
        sourceUrl: 'data:image/png;base64,123',
        originalName: 'photo.png',
        aiSuggestedName: 'Leather Shoe',
        customName: 'Custom Sneakers',
      };

      const filename = generateFilenameForItem(item, 0, config, 'jpeg');
      assert.strictEqual(filename, 'custom-sneakers.jpg');
    });
  });

  describe('resolveBatchFilenames', () => {
    it('handles duplicate collisions by appending number suffixes', () => {
      const config: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: 'product-item',
        casing: 'kebab-case',
        collisionStrategy: 'number_suffix',
      };

      const items: ExportBatchItemInput[] = [
        { id: '1', sourceUrl: '', originalName: '1.png' },
        { id: '2', sourceUrl: '', originalName: '2.png' },
        { id: '3', sourceUrl: '', originalName: '3.png' },
      ];

      const resolved = resolveBatchFilenames(items, config, 'png');
      assert.deepStrictEqual(resolved, [
        'product-item.png',
        'product-item-1.png',
        'product-item-2.png',
      ]);
    });

    it('reserves natural suffix names before resolving duplicates', () => {
      const config: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: '[Product]',
        casing: 'kebab-case',
        collisionStrategy: 'number_suffix',
      };
      const items: ExportBatchItemInput[] = [
        { id: '1', sourceUrl: '', originalName: 'one.png', customName: 'Product Item' },
        { id: '2', sourceUrl: '', originalName: 'two.png', customName: 'Product Item 1' },
        { id: '3', sourceUrl: '', originalName: 'three.png', customName: 'Product Item' },
      ];

      assert.deepStrictEqual(resolveBatchFilenames(items, config), [
        'product-item.png',
        'product-item-1.png',
        'product-item-2.png',
      ]);
    });

    it('generates repeatable hash suffixes and avoids later natural names', () => {
      const config: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: '[Product]',
        casing: 'kebab-case',
        collisionStrategy: 'hash_suffix',
      };
      const duplicateItems: ExportBatchItemInput[] = [
        { id: 'shoe-a', sourceUrl: '', originalName: 'one.png', customName: 'Leather Shoe' },
        { id: 'shoe-b', sourceUrl: '', originalName: 'two.png', customName: 'Leather Shoe' },
      ];
      const firstRun = resolveBatchFilenames(duplicateItems, config);
      const repeatedRun = resolveBatchFilenames(duplicateItems, config);

      assert.deepStrictEqual(repeatedRun, firstRun);
      assert.match(firstRun[1] || '', /^leather-shoe-[a-f0-9]{4}\.png$/);

      const generatedStem = (firstRun[1] || '').replace(/\.png$/, '');
      const withNaturalCollision = resolveBatchFilenames([
        ...duplicateItems,
        { id: 'natural', sourceUrl: '', originalName: 'third.png', customName: generatedStem },
      ], config);
      assert.strictEqual(withNaturalCollision[1], `${generatedStem}-1.png`);
      assert.strictEqual(withNaturalCollision[2], `${generatedStem}.png`);
    });

    it('keeps ZIP names unique for legacy overwrite strategy, case variants, and reserved entries', () => {
      const config: NamingConfig = {
        ...DEFAULT_NAMING_CONFIG,
        template: '[Product]',
        casing: 'none',
        collisionStrategy: 'overwrite',
      };
      const items: ExportBatchItemInput[] = [
        { id: '1', sourceUrl: '', originalName: 'one.png', customName: 'Product' },
        { id: '2', sourceUrl: '', originalName: 'two.png', customName: 'Product' },
        { id: '3', sourceUrl: '', originalName: 'three.png', customName: 'product' },
        { id: '4', sourceUrl: '', originalName: 'four.png', customName: 'export-manifest' },
      ];

      const resolved = resolveBatchFilenames(items, config, 'png', ['export-manifest.png']);
      assert.deepStrictEqual(resolved, [
        'Product.png',
        'Product-1.png',
        'product-2.png',
        'export-manifest-1.png',
      ]);
      assert.strictEqual(new Set(resolved.map(name => name.toLowerCase())).size, resolved.length);
    });
  });
});
