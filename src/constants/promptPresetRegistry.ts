import {
  PRODUCT_DOMAIN_IDS,
  PROMPT_PRESET_CATEGORY_IDS,
  type ProductDomain,
  type ProductDomainId,
  type PromptPresetCategory,
  type PromptPresetCategoryId,
  type PromptPresetRegistry,
  type PromptPresetRegistryValidationResult,
} from './promptPresetSchema';
import { PROMPT_PRESET_SEED_DATA } from './promptPresetSeedData';

export const PROMPT_PRESET_CATEGORIES = [
  {
    id: 'image',
    label: 'Image',
    description: 'Product image generation and image-editing prompts.',
    supportedWorkflows: ['image_generation', 'image_edit', 'batch_generation'],
  },
  {
    id: 'video_reel',
    label: 'Video / Reels',
    description: 'Short-form motion prompts for reels, ads, and product reveal clips.',
    supportedWorkflows: ['video_generation'],
  },
  {
    id: 'caption',
    label: 'Caption',
    description: 'Social captions and short product story starters.',
    supportedWorkflows: ['caption_generation'],
  },
  {
    id: 'ad_copy',
    label: 'Ad Copy',
    description: 'Conversion-focused product ad copy and campaign text starters.',
    supportedWorkflows: ['ad_copy_generation'],
  },
] satisfies readonly PromptPresetCategory[];

export const PRODUCT_DOMAINS = [
  {
    id: 'general',
    label: 'General Product',
    description: 'Reusable product photography prompts for everyday catalog and campaign scenes.',
  },
  {
    id: 'aso_oke',
    label: 'Aso-Oke',
    description: 'Traditional Aso-Oke fabric, outfit, model, and textile styling workflows.',
  },
  {
    id: 'aso_ebi',
    label: 'Aso-Ebi',
    description: 'Celebration, group styling, and event-fashion prompts for coordinated Aso-Ebi looks.',
  },
  {
    id: 'jewelry',
    label: 'Jewelry',
    description: "Angel's Blinks-style jewelry, accessory, close-up, and catalog presentation prompts.",
  },
  {
    id: 'combined_outfit_accessory',
    label: 'Outfit + Accessory',
    description: 'Combined fabric/model plus jewelry workflows that preserve each referenced product.',
  },
] satisfies readonly ProductDomain[];

export const PROMPT_PRESET_REGISTRY = {
  categories: PROMPT_PRESET_CATEGORIES,
  domains: PRODUCT_DOMAINS,
  presets: PROMPT_PRESET_SEED_DATA,
} satisfies PromptPresetRegistry;

const REQUIRED_CATEGORY_IDS: readonly PromptPresetCategoryId[] = PROMPT_PRESET_CATEGORY_IDS;
const REQUIRED_DOMAIN_IDS: readonly ProductDomainId[] = PRODUCT_DOMAIN_IDS;

function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();

  for (const value of values) {
    if (seen.has(value)) {
      duplicates.add(value);
      continue;
    }

    seen.add(value);
  }

  return [...duplicates].sort();
}

function isBlank(value: string): boolean {
  return value.trim().length === 0;
}

function requireIds(
  requiredIds: readonly string[],
  actualIds: ReadonlySet<string>,
  label: string,
  errors: string[],
): void {
  for (const id of requiredIds) {
    if (!actualIds.has(id)) {
      errors.push(`Missing required ${label}: ${id}`);
    }
  }
}

export function validatePromptPresetRegistry(
  registry: PromptPresetRegistry,
): PromptPresetRegistryValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const categoryIds = new Set(registry.categories.map((category) => category.id));
  const domainIds = new Set(registry.domains.map((domain) => domain.id));

  for (const duplicateId of findDuplicates(registry.categories.map((category) => category.id))) {
    errors.push(`Duplicate prompt preset category id: ${duplicateId}`);
  }

  for (const duplicateId of findDuplicates(registry.domains.map((domain) => domain.id))) {
    errors.push(`Duplicate product domain id: ${duplicateId}`);
  }

  requireIds(REQUIRED_CATEGORY_IDS, categoryIds, 'prompt preset category', errors);
  requireIds(REQUIRED_DOMAIN_IDS, domainIds, 'product domain', errors);

  for (const category of registry.categories) {
    if (isBlank(category.label)) {
      errors.push(`Prompt preset category ${category.id} is missing a label`);
    }

    if (isBlank(category.description)) {
      errors.push(`Prompt preset category ${category.id} is missing a description`);
    }

    if (category.supportedWorkflows.length === 0) {
      errors.push(`Prompt preset category ${category.id} must support at least one workflow`);
    }
  }

  for (const domain of registry.domains) {
    if (isBlank(domain.label)) {
      errors.push(`Product domain ${domain.id} is missing a label`);
    }

    if (isBlank(domain.description)) {
      errors.push(`Product domain ${domain.id} is missing a description`);
    }
  }

  for (const duplicateId of findDuplicates(registry.presets.map((preset) => preset.id))) {
    errors.push(`Duplicate prompt preset id: ${duplicateId}`);
  }

  for (const preset of registry.presets) {
    if (isBlank(preset.id)) {
      errors.push('Prompt preset is missing an id');
    }

    if (!categoryIds.has(preset.categoryId)) {
      errors.push(`Prompt preset ${preset.id} references unknown category: ${preset.categoryId}`);
    }

    if (!domainIds.has(preset.domainId)) {
      errors.push(`Prompt preset ${preset.id} references unknown product domain: ${preset.domainId}`);
    }

    if (isBlank(preset.title)) {
      errors.push(`Prompt preset ${preset.id} is missing a title`);
    }

    if (isBlank(preset.useCaseId)) {
      errors.push(`Prompt preset ${preset.id} is missing a use case id`);
    }

    if (isBlank(preset.useCaseLabel)) {
      errors.push(`Prompt preset ${preset.id} is missing a use case label`);
    }

    if (isBlank(preset.promptText)) {
      errors.push(`Prompt preset ${preset.id} is missing prompt text`);
    }

    if (preset.visibility.length === 0) {
      errors.push(`Prompt preset ${preset.id} must be visible in at least one app surface`);
    }

    for (const addOn of preset.addOns) {
      if (isBlank(addOn.id) || isBlank(addOn.label) || isBlank(addOn.text)) {
        errors.push(`Prompt preset ${preset.id} has an incomplete add-on`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}

export function assertValidPromptPresetRegistry(registry: PromptPresetRegistry): void {
  const result = validatePromptPresetRegistry(registry);

  if (!result.ok) {
    throw new Error(`Invalid prompt preset registry:\n${result.errors.join('\n')}`);
  }
}

assertValidPromptPresetRegistry(PROMPT_PRESET_REGISTRY);
