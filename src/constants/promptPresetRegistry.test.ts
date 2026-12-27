import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCT_DOMAIN_IDS, PROMPT_PRESET_CATEGORY_IDS, type PromptPreset, type PromptPresetCategoryId, type ProductDomainId } from './promptPresetSchema';
import { PROMPT_PRESET_REGISTRY, validatePromptPresetRegistry } from './promptPresetRegistry';

const REQUIRED_DOMAIN_COVERAGE = ['general', 'aso_oke', 'aso_ebi', 'jewelry', 'combined_outfit_accessory'] as const;

describe('prompt preset registry', () => {
  it('contains required starter categories and product domains', () => {
    const result = validatePromptPresetRegistry(PROMPT_PRESET_REGISTRY);
    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
    assert.deepEqual(PROMPT_PRESET_REGISTRY.categories.map((category) => category.id), [...PROMPT_PRESET_CATEGORY_IDS]);
    assert.deepEqual(PROMPT_PRESET_REGISTRY.domains.map((domain) => domain.id), [...PRODUCT_DOMAIN_IDS]);
  });
  it('covers required categories and product domains', () => {
    const categoryIds = new Set(PROMPT_PRESET_REGISTRY.presets.map((preset) => preset.categoryId));
    const domainIds = new Set(PROMPT_PRESET_REGISTRY.presets.map((preset) => preset.domainId));
    for (const id of PROMPT_PRESET_CATEGORY_IDS) assert.equal(categoryIds.has(id), true);
    for (const id of REQUIRED_DOMAIN_COVERAGE) assert.equal(domainIds.has(id), true);
  });
  it('keeps text categories separate from video presets', () => {
    const categoryCounts = PROMPT_PRESET_REGISTRY.presets.reduce<Record<string, number>>((counts, preset) => ({ ...counts, [preset.categoryId]: (counts[preset.categoryId] ?? 0) + 1 }), {});
    assert.ok(categoryCounts.video_reel > 0);
    assert.ok(categoryCounts.caption > 0);
    assert.ok(categoryCounts.ad_copy > 0);
    const textPresetIds = PROMPT_PRESET_REGISTRY.presets.filter((p) => p.categoryId === 'caption' || p.categoryId === 'ad_copy').map((p) => p.id);
    assert.ok(textPresetIds.every((id) => !id.includes('reel')));
  });
  it('requires workflow metadata on every preset', () => {
    for (const preset of PROMPT_PRESET_REGISTRY.presets) {
      assert.ok(preset.useCaseId.trim());
      assert.ok(preset.useCaseLabel.trim());
      assert.ok(preset.promptText.trim().length > 40);
    }
  });
  it('keeps seed data free of obvious secrets and local paths', () => {
    const serialized = JSON.stringify(PROMPT_PRESET_REGISTRY);
    assert.doesNotMatch(serialized, /AIza|ghp_|github_pat_|atkn_|password|secret|token/i);
    assert.doesNotMatch(serialized, /[A-Z]:\\/);
  });
  it('accepts a fully typed workflow preset', () => {
    const preset: PromptPreset = {
      id: 'general-clean-catalog-image', categoryId: 'image', domainId: 'general',
      useCaseId: 'catalog', useCaseLabel: 'Catalog', title: 'Clean Catalog Image',
      promptText: 'Create a clean catalog product image on a bright studio background.',
      addOns: [{ id: 'make-product-visible', label: 'Product Visibility', text: 'Keep the full product clearly visible with realistic shadows.' }],
      workflowNotes: ['Use for product images where the uploaded subject should remain the focus.'],
      visibility: ['editor', 'batch', 'copy_export'], tags: ['catalog', 'studio', 'starter'],
    };
    const result = validatePromptPresetRegistry({ ...PROMPT_PRESET_REGISTRY, presets: [preset] });
    assert.equal(result.ok, true);
    assert.deepEqual(result.errors, []);
  });
  it('reports incomplete presets and unknown references', () => {
    const invalid: PromptPreset = {
      id: 'broken-preset', categoryId: 'unknown' as PromptPresetCategoryId, domainId: 'unknown' as ProductDomainId,
      useCaseId: '', useCaseLabel: '', title: '', promptText: ' ',
      addOns: [{ id: 'missing-label', label: '', text: 'Make the image brighter.' }],
      workflowNotes: [], visibility: ['editor'], tags: [],
    };
    const result = validatePromptPresetRegistry({ ...PROMPT_PRESET_REGISTRY, presets: [invalid] });
    assert.equal(result.ok, false);
    for (const message of [
      'Prompt preset broken-preset references unknown category: unknown',
      'Prompt preset broken-preset references unknown product domain: unknown',
      'Prompt preset broken-preset is missing a use case id',
      'Prompt preset broken-preset is missing a use case label',
      'Prompt preset broken-preset is missing a title',
      'Prompt preset broken-preset is missing prompt text',
      'Prompt preset broken-preset has an incomplete add-on',
    ]) assert.ok(result.errors.includes(message), message);
  });
});
