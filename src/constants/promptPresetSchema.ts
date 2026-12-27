export const PROMPT_PRESET_CATEGORY_IDS = [
  'image',
  'video_reel',
  'caption',
  'ad_copy',
] as const;

export const PRODUCT_DOMAIN_IDS = [
  'general',
  'aso_oke',
  'aso_ebi',
  'jewelry',
  'combined_outfit_accessory',
] as const;

export const PROMPT_PRESET_WORKFLOW_IDS = [
  'image_generation',
  'image_edit',
  'video_generation',
  'caption_generation',
  'ad_copy_generation',
  'batch_generation',
  'multi_reference_generation',
] as const;

export const PROMPT_PRESET_VISIBILITY_IDS = [
  'editor',
  'batch',
  'gallery',
  'copy_export',
  'hidden',
] as const;

export type PromptPresetCategoryId = typeof PROMPT_PRESET_CATEGORY_IDS[number];
export type ProductDomainId = typeof PRODUCT_DOMAIN_IDS[number];
export type PromptPresetWorkflowId = typeof PROMPT_PRESET_WORKFLOW_IDS[number];
export type PromptPresetVisibilityId = typeof PROMPT_PRESET_VISIBILITY_IDS[number];

export type NonEmptyReadonlyArray<T> = readonly [T, ...T[]];

export interface PromptPresetCategory {
  id: PromptPresetCategoryId;
  label: string;
  description: string;
  supportedWorkflows: NonEmptyReadonlyArray<PromptPresetWorkflowId>;
}

export interface ProductDomain {
  id: ProductDomainId;
  label: string;
  description: string;
}

export interface PromptPresetAddOn {
  id: string;
  label: string;
  text: string;
}

export interface PromptPreset {
  id: string;
  categoryId: PromptPresetCategoryId;
  domainId: ProductDomainId;
  useCaseId: string;
  useCaseLabel: string;
  title: string;
  promptText: string;
  addOns: readonly PromptPresetAddOn[];
  workflowNotes: readonly string[];
  visibility: NonEmptyReadonlyArray<PromptPresetVisibilityId>;
  tags: readonly string[];
}

export interface PromptPresetRegistry {
  categories: readonly PromptPresetCategory[];
  domains: readonly ProductDomain[];
  presets: readonly PromptPreset[];
}

export interface PromptPresetRegistryValidationResult {
  ok: boolean;
  errors: readonly string[];
  warnings: readonly string[];
}
