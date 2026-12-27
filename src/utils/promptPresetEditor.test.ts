import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PROMPT_PRESET_REGISTRY } from '../constants/promptPresetRegistry';
import { appendPromptAddOn, getVisiblePromptPresets } from './promptPresetEditor';

describe('prompt preset editor helpers', () => {
  it('returns only editor-visible presets', () => {
    const presets = getVisiblePromptPresets(PROMPT_PRESET_REGISTRY, 'editor');
    assert.ok(presets.length > 0);
    assert.ok(presets.every((preset) => preset.visibility.includes('editor')));
    assert.ok(presets.every((preset) => preset.categoryId === 'image'));
  });
  it('appends add-ons without duplicating existing text', () => {
    const basePrompt = 'Use the uploaded product as the exact reference.';
    const addOn = 'Preserve the uploaded product design, color, material, proportions, and visible details exactly.';
    const composedPrompt = appendPromptAddOn(basePrompt, addOn);
    assert.ok(composedPrompt.includes(basePrompt));
    assert.ok(composedPrompt.includes(addOn));
    assert.equal(appendPromptAddOn(composedPrompt, addOn), composedPrompt);
  });
  it('uses the add-on text directly when the prompt is empty', () => {
    assert.equal(appendPromptAddOn('   ', ' Keep the background simple. '), 'Keep the background simple.');
  });
});
