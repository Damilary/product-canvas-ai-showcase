import {
  DifficultCaseCategory,
  FixtureCoverageReport,
  FixtureSpecification,
  ProductCategory
} from './types';

/**
 * Summarizes taxonomy coverage for the synthetic fixture specifications.
 * This is not an image-quality evaluation and cannot establish a baseline.
 */
export function summarizeFixtureSpecifications(
  fixtures: FixtureSpecification[]
): FixtureCoverageReport {
  const categoryCoverage: Record<ProductCategory, number> = {
    fashion_apparel: 0,
    electronics_gadgets: 0,
    cosmetics_beauty: 0,
    jewelry_watches: 0,
    home_furniture: 0,
    footwear: 0,
    food_beverage: 0
  };

  const difficultCaseCoverage: Record<DifficultCaseCategory, number> = {
    translucent_materials: 0,
    reflective_surface: 0,
    fine_details_stitching: 0,
    fine_text_logos: 0,
    thin_straps_edges: 0,
    harsh_shadows: 0,
    complex_background_clutter: 0
  };

  let syntheticSvgSpecificationCount = 0;

  for (const fixture of fixtures) {
    categoryCoverage[fixture.category] += 1;
    for (const difficultCase of fixture.difficultCases) {
      difficultCaseCoverage[difficultCase] += 1;
    }
    if (fixture.inputImageDataUrl.startsWith('data:image/svg+xml')) {
      syntheticSvgSpecificationCount += 1;
    }
  }

  return {
    evidenceStatus: 'FRAMEWORK ONLY',
    empiricalBaselineEstablished: false,
    fixtureSpecificationCount: fixtures.length,
    syntheticSvgSpecificationCount,
    categoryCoverage,
    difficultCaseCoverage,
    releaseThresholds: null
  };
}
