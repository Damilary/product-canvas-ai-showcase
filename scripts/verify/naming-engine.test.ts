import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTemplate,
  applyCasing,
  sanitizeFilenamePart,
  resolveBatchFilenames,
} from '../../src/utils/namingUtils';

describe('Deterministic Naming Engine Contracts & Execution', () => {
  it('sanitizes illegal filesystem and web characters safely', () => {
    const dirty = 'Acme / Footwear: "Pro" <2026>? #1*';
    const clean = sanitizeFilenamePart(dirty);
    assert.equal(clean, 'Acme Footwear Pro 2026 1');
  });

  it('normalizes accents and diacritics to clean ASCII', () => {
    const accented = 'Café Éclat Schön';
    const clean = sanitizeFilenamePart(accented);
    assert.equal(clean, 'Cafe Eclat Schon');
  });

  it('applies deterministic casing transforms correctly', () => {
    const input = 'acme running sneaker navy blue';

    assert.equal(applyCasing(input, 'kebab-case'), 'acme-running-sneaker-navy-blue');
    assert.equal(applyCasing(input, 'snake_case'), 'acme_running_sneaker_navy_blue');
    assert.equal(applyCasing(input, 'PascalCase'), 'AcmeRunningSneakerNavyBlue');
    assert.equal(applyCasing(input, 'camelCase'), 'acmeRunningSneakerNavyBlue');
    assert.equal(applyCasing(input, 'Title Case'), 'Acme Running Sneaker Navy Blue');
  });

  it('replaces template tokens with provided values', () => {
    const template = '[Brand]_[Product]_[Color]';
    const tokens = {
      brand: 'Acme',
      product: 'Leather Sneaker',
      color: 'Navy Blue',
    };

    const formatted = formatTemplate(template, tokens, 'kebab-case');
    assert.equal(formatted, 'acme-leather-sneaker-navy-blue');
  });

  it('handles missing optional template tokens without leaving double delimiters', () => {
    const template = '[Brand]-[SKU]-[Product]';
    const tokens = {
      brand: 'Acme',
      // SKU omitted
      product: 'Tote Bag',
    };

    const formatted = formatTemplate(template, tokens, 'kebab-case');
    assert.equal(formatted, 'acme-tote-bag');
  });

  it('resolves batch filename collisions deterministically with zero-padded counters', () => {
    const batchItems = [
      { id: 'task-1', rawBaseName: 'acme-sneaker-navy', extension: 'png' },
      { id: 'task-2', rawBaseName: 'acme-sneaker-navy', extension: 'png' },
      { id: 'task-3', rawBaseName: 'acme-sneaker-navy', extension: 'png' },
      { id: 'task-4', rawBaseName: 'acme-tote-black', extension: 'jpg' },
    ];

    const resolved = resolveBatchFilenames(batchItems);

    assert.equal(resolved.get('task-1'), 'acme-sneaker-navy-01.png');
    assert.equal(resolved.get('task-2'), 'acme-sneaker-navy-02.png');
    assert.equal(resolved.get('task-3'), 'acme-sneaker-navy-03.png');
    // Non-colliding task retains natural name without unnecessary counter suffix
    assert.equal(resolved.get('task-4'), 'acme-tote-black.jpg');
  });

  it('guarantees unique filenames across a large batch of 50 colliding items', () => {
    const largeBatch = Array.from({ length: 50 }, (_, i) => ({
      id: `task-${i + 1}`,
      rawBaseName: 'studio-product-render',
      extension: 'webp',
    }));

    const resolved = resolveBatchFilenames(largeBatch);
    assert.equal(resolved.size, 50);

    const values = Array.from(resolved.values());
    const uniqueValues = new Set(values);
    assert.equal(uniqueValues.size, 50, 'All 50 filenames must be unique');

    assert.equal(resolved.get('task-1'), 'studio-product-render-01.webp');
    assert.equal(resolved.get('task-9'), 'studio-product-render-09.webp');
    assert.equal(resolved.get('task-10'), 'studio-product-render-10.webp');
    assert.equal(resolved.get('task-50'), 'studio-product-render-50.webp');
  });
});
