import type {
  PromptPreset,
  PromptPresetRegistry,
  PromptPresetVisibilityId,
} from '../constants/promptPresetSchema';

export function getVisiblePromptPresets(
  registry: PromptPresetRegistry,
  surface: PromptPresetVisibilityId,
): PromptPreset[] {
  return registry.presets
    .filter((preset) => preset.visibility.includes(surface))
    .slice()
    .sort((first, second) => {
      const categorySort = first.categoryId.localeCompare(second.categoryId);
      if (categorySort !== 0) return categorySort;

      const domainSort = first.domainId.localeCompare(second.domainId);
      if (domainSort !== 0) return domainSort;

      return first.title.localeCompare(second.title);
    });
}

export function appendPromptAddOn(currentPrompt: string, addOnText: string): string {
  const prompt = currentPrompt.trim();
  const addOn = addOnText.trim();

  if (!addOn) return prompt;
  if (!prompt) return addOn;

  return prompt.includes(addOn) ? prompt : `${prompt}\n\n${addOn}`;
}
