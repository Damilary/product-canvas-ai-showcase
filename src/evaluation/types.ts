export type ProductCategory =
  | 'fashion_apparel'
  | 'electronics_gadgets'
  | 'cosmetics_beauty'
  | 'jewelry_watches'
  | 'home_furniture'
  | 'footwear'
  | 'food_beverage';

export type DifficultCaseCategory =
  | 'translucent_materials'
  | 'reflective_surface'
  | 'fine_details_stitching'
  | 'fine_text_logos'
  | 'thin_straps_edges'
  | 'harsh_shadows'
  | 'complex_background_clutter';

/**
 * Hypothetical fixture specification for rubric design. This type does not
 * represent a verified product photo, a model output, or empirical ground truth.
 */
export interface FixtureSpecification {
  id: string;
  title: string;
  category: ProductCategory;
  difficultCases: DifficultCaseCategory[];
  description: string;
  targetWorkflow: 'studio_background' | 'shadow_generation' | 'object_removal' | 'batch_recrop' | 'relighting';
  inputImageDataUrl: string;
  expectedAttributes: string[];
}

/**
 * Coverage metadata only. It intentionally contains no image scores, pass rate,
 * baseline result, or release threshold.
 */
export interface FixtureCoverageReport {
  evidenceStatus: 'FRAMEWORK ONLY';
  empiricalBaselineEstablished: false;
  fixtureSpecificationCount: number;
  syntheticSvgSpecificationCount: number;
  categoryCoverage: Record<ProductCategory, number>;
  difficultCaseCoverage: Record<DifficultCaseCategory, number>;
  releaseThresholds: null;
}
