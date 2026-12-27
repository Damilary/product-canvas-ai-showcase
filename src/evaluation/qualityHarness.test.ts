import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHETIC_FIXTURE_SPECIFICATIONS } from './fixtures/syntheticFixtureSpecifications';
import { summarizeFixtureSpecifications } from './qualityHarness';

describe('Image quality fixture framework boundary', () => {
  it('covers the seven specified product categories', () => {
    const report = summarizeFixtureSpecifications(SYNTHETIC_FIXTURE_SPECIFICATIONS);
    assert.equal(Object.values(report.categoryCoverage).filter(count => count > 0).length, 7);
  });

  it('covers the specified difficult optical cases', () => {
    const report = summarizeFixtureSpecifications(SYNTHETIC_FIXTURE_SPECIFICATIONS);
    assert.equal(Object.values(report.difficultCaseCoverage).filter(count => count > 0).length, 7);
  });

  it('labels generated SVG fixtures as synthetic and reports framework-only status', () => {
    const report = summarizeFixtureSpecifications(SYNTHETIC_FIXTURE_SPECIFICATIONS);
    assert.equal(report.evidenceStatus, 'FRAMEWORK ONLY');
    assert.equal(report.empiricalBaselineEstablished, false);
    assert.equal(report.fixtureSpecificationCount, SYNTHETIC_FIXTURE_SPECIFICATIONS.length);
    assert.equal(report.syntheticSvgSpecificationCount, SYNTHETIC_FIXTURE_SPECIFICATIONS.length);
    assert.equal(report.releaseThresholds, null);
    assert.equal('overallPassRate' in report, false);
  });
});
